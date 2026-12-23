'use client';
/**
 * Design 154 (23 Dec 2026): the archive of your own stories on this device (lib/chat/story-archive.ts).
 *
 * With `enabled` (the synced `story_archive` setting) on, every active story of yours in `mine` that
 * is not archived yet is copied once: text as it is, photos and videos through the same download and
 * decryption as the viewer. A media copy that fails is not kept and is tried again next time. A save
 * that the browser refuses (storage full, IndexedDB blocked) sets `saveFailed`, which the sheet says.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { archiveEntryFor, storiesToArchive, storyArchive, type ArchivedStory, type StoryLike } from '@/lib/chat/story-archive';
import { loadStatusMediaBlob, parseStatusMedia } from '@/lib/chat/status-media';

export function useStoryArchive(me: string, mine: readonly StoryLike[], enabled: boolean) {
  const [entries, setEntries] = useState<ArchivedStory[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const busy = useRef(false);
  // Ids tried while this tab is open, so a copy that fails is not retried in a loop (only next time).
  const tried = useRef<Set<string>>(new Set());
  // Ids deleted while this tab is open: a copy still being taken is not saved after its story was deleted.
  const forgotten = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    if (!me) return;
    try {
      setEntries(await storyArchive(me).list());
    } catch {
      setEntries([]);
    }
    setLoaded(true);
  }, [me]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!enabled || !me || !loaded || busy.current) return;
    const todo = storiesToArchive(mine, me, new Set([...entries.map((e) => e.id), ...tried.current]), Date.now());
    if (todo.length === 0) return;
    busy.current = true;
    (async () => {
      const store = storyArchive(me);
      let failed = false;
      for (const s of todo) {
        tried.current.add(s.id);
        const entry = archiveEntryFor(s, Date.now());
        if (!entry) continue;
        if (entry.kind !== 'text') {
          const media = parseStatusMedia(s.contentUrl);
          if (!media) continue;
          try {
            entry.blob = await loadStatusMediaBlob(media);
            entry.mime = media.mime;
          } catch {
            continue; // not available now: tried again the next time the tab opens
          }
        }
        if (forgotten.current.has(entry.id)) continue;
        try {
          await store.put(entry);
        } catch {
          failed = true;
          todo.forEach((t) => tried.current.add(t.id)); // the browser refused: no retry loop
          break;
        }
      }
      busy.current = false;
      setSaveFailed(failed);
      void refresh();
    })();
  }, [enabled, me, mine, loaded, entries, refresh]);

  /** Removes one copy (also called when you delete an active story: deleting is deleting). */
  const forget = useCallback(async (id: string) => {
    if (!me) return;
    forgotten.current.add(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
    try { await storyArchive(me).remove(id); } catch { /* nothing kept to remove */ }
  }, [me]);

  const clearAll = useCallback(async () => {
    if (!me) return;
    setEntries([]);
    try { await storyArchive(me).clear(); } catch { /* already empty */ }
  }, [me]);

  return { entries, loaded, saveFailed, forget, clearAll };
}
