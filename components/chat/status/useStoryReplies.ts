'use client';

/**
 * Design 158: the replies to your stories, read from the messages this device keeps
 * (lib/chat/indexeddb.ts) each time your Status opens. Nothing is fetched and nothing is stored:
 * the rows come from lib/chat/story-replies.ts. Null while it is being worked out.
 */
import { useEffect, useState } from 'react';
import { groupStoryReplies, storyRepliesFrom, type StoredMessageLike, type StoryReply } from '@/lib/chat/story-replies';

export function useStoryReplies(myAddress: string, stories: ReadonlyArray<{ id: string }>, active: boolean): Map<string, StoryReply[]> | null {
  const [byStory, setByStory] = useState<Map<string, StoryReply[]> | null>(null);
  const ids = stories.map((s) => s.id).join(',');
  useEffect(() => {
    if (!active) { setByStory(null); return; }
    let live = true;
    setByStory(null);
    (async () => {
      let messages: StoredMessageLike[] = [];
      try {
        const { chatDB } = await import('@/lib/chat/indexeddb');
        messages = await chatDB.getAll('messages');
      } catch {
        messages = []; // the store did not open: no replies, no error
      }
      if (!live) return;
      setByStory(groupStoryReplies(storyRepliesFrom(messages, { me: myAddress, storyIds: ids ? ids.split(',') : [] })));
    })();
    return () => { live = false; };
  }, [myAddress, ids, active]);
  return byStory;
}
