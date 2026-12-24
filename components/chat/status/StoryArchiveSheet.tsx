'use client';
/**
 * Design 154 (23 Dec 2026): Archived stories. Ficha docs/plan/fichas/154-historias-archivadas.md.
 *
 * The board: the title, "Only you see them", the stories by the day they were posted, and the
 * "Archive my stories" switch with its line. The copies live on this device only
 * (lib/chat/story-archive.ts); the sheet shows the ones whose 24 hours are up. Opening one shows it
 * large, with "Delete from archive"; "Delete archive" empties it. Both ask first (ConfirmDialog).
 */
import React, { useEffect, useState } from 'react';
import { Sheet } from '@/components/chat/ui/kit';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { LdButton, LdIcon, LdNote, LdToggleRow } from '@/components/ledger-ds';
import { useLocale, useT } from '@/lib/i18n/client';
import { archiveDayLabel, expiredArchive, type ArchivedStory } from '@/lib/chat/story-archive';

function useBlobUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

function ArchivedBody({ entry, large = false }: { entry: ArchivedStory; large?: boolean }) {
  const t = useT();
  const url = useBlobUrl(entry.blob);
  const box: React.CSSProperties = large
    ? { width: '100%', maxHeight: '60vh', borderRadius: 16, objectFit: 'contain', background: 'var(--ld-subtle)' }
    : { width: '100%', aspectRatio: '3 / 4', borderRadius: 12, objectFit: 'cover', background: 'var(--ld-subtle)' };
  if (entry.kind === 'text') {
    return (
      <span
        className={large ? 'ld-body' : 'ld-small'}
        style={{ ...box, display: 'block', padding: large ? 16 : 8, overflow: 'hidden', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--ld-ink)', textAlign: 'left' }}
      >
        {entry.text}
      </span>
    );
  }
  if (!url) return <span className="ld-small" style={{ ...box, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ld-text-3)' }}>{entry.kind === 'video' ? t('Video') : t('Photo')}</span>;
  return entry.kind === 'video'
    ? <video src={url} style={{ ...box, display: 'block' }} controls={large} muted playsInline preload="metadata" />
    : <img decoding="async" loading="lazy" src={url} alt={t('Status photo')} style={{ ...box, display: 'block' }} />;
}

export interface StoryArchiveSheetProps {
  open: boolean;
  onClose: () => void;
  entries: readonly ArchivedStory[];
  /** The synced `story_archive` setting. */
  enabled: boolean;
  onToggle: (next: boolean) => void;
  onForget: (id: string) => void;
  onClearAll: () => void;
  /** The browser refused the last copy (storage full or blocked). */
  saveFailed?: boolean;
  /** For tests and the harness. */
  now?: number;
}

export function StoryArchiveSheet({ open, onClose, entries, enabled, onToggle, onForget, onClearAll, saveFailed = false, now }: StoryArchiveSheetProps) {
  const t = useT();
  const locale = useLocale();
  const at = now ?? Date.now();
  const shown = expiredArchive(entries, at);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'one' | 'all' | null>(null);
  const current = openId ? shown.find((e) => e.id === openId) ?? null : null;

  useEffect(() => { if (!open) { setOpenId(null); setConfirm(null); } }, [open]);

  return (
    <>
      <Sheet
        open={open}
        onClose={current ? () => setOpenId(null) : onClose}
        title={t('Archived stories')}
        subtitle={t('Only you see them')}
      >
        <div data-testid="story-archive" className="px-5 pb-4 flex flex-col gap-4">
          {saveFailed && (
            <LdNote icon="alert">
              <span role="status">{t('Not kept: this device refused to store the last story. Its storage may be full.')}</span>
            </LdNote>
          )}

          {current ? (
            <section aria-label={archiveDayLabel(current.createdAt, locale, at)} className="flex flex-col gap-3" data-testid="story-archive-open">
              <ArchivedBody entry={current} large />
              <p className="ld-meta">{archiveDayLabel(current.createdAt, locale, at)}</p>
              <div className="flex flex-wrap gap-2">
                <LdButton variant="secondary" onClick={() => setOpenId(null)}>{t('Back to the archive')}</LdButton>
                <LdButton variant="text" onClick={() => setConfirm('one')}>{t('Delete from archive')}</LdButton>
              </div>
            </section>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center text-center px-6 py-8" data-testid="story-archive-empty">
              <span className="ld-icon-btn" aria-hidden="true" style={{ width: 48, height: 48, background: 'var(--ld-subtle)' }}><LdIcon name="clock" size={22} /></span>
              <p className="ld-title !mt-3">{t('No archived stories')}</p>
              <p className="ld-meta !mt-1" style={{ maxWidth: 300 }}>
                {enabled ? t('Your stories appear here when their 24 hours are up.') : t('Turn on Archive my stories to keep a copy of the next ones.')}
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-2" data-testid="story-archive-grid">
              {shown.map((e) => {
                const day = archiveDayLabel(e.createdAt, locale, at);
                return (
                  <li key={e.id}>
                    <button type="button" onClick={() => setOpenId(e.id)} aria-label={t('Story from {date}', { date: day })} className="block w-full text-left" style={{ minHeight: 44 }}>
                      <ArchivedBody entry={e} />
                      <span className="ld-small block !mt-1">{day}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!current && (
            <>
              <LdToggleRow
                title={t('Archive my stories')}
                subtitle={t('Each of your devices that opens Stories keeps a copy and shows it here when the 24 hours are up.')}
                checked={enabled}
                onChange={onToggle}
              />
              <p className="ld-small">{t('Copies stay in this browser, are not encrypted on this device and are not sent anywhere. Delete all data removes them.')}</p>
              {entries.length > 0 && (
                <div>
                  <LdButton variant="text" onClick={() => setConfirm('all')}>{t('Delete archive')}</LdButton>
                </div>
              )}
            </>
          )}
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'all' ? t('Delete the archive?') : t('Delete this story from the archive?')}
        text={confirm === 'all' ? t('The copies on this device are deleted. Your other devices keep theirs.') : t('The copy on this device is deleted. Your other devices keep theirs.')}
        confirmLabel={t('Delete')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'all') onClearAll();
          else if (current) { onForget(current.id); setOpenId(null); }
          setConfirm(null);
        }}
      />
    </>
  );
}
