'use client';
/**
 * Files and links of one chat (design 060, 22 Dec 2026; ficha docs/plan/fichas/060-archivos-y-enlaces.md).
 *
 * Opened from Contact info › Media and files. Three tabs as on the board: photos and videos (a grid
 * by month; each tile is decrypted on this device when it scrolls into view, the viewer is the one
 * of the communities), files (type, name, who sent it, size, date; download for encrypted
 * attachments) and links (opened by the browser). The list is made on this device from the
 * messages already loaded (lib/chat/chat-files.ts); nothing is sent to make it.
 *
 * Not from the board: the storage used by the chat with «Free up» (no per-chat figure exists) and
 * the length of a video on its tile (the attachment does not carry it).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Link2, Lock, Search, ShieldCheck } from 'lucide-react';
import { useLocale, useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { LdHeader, LdSegmented } from '@/components/ledger-ds';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { searchMedia, type MediaItem } from '@/lib/communities/media-index';
import { Tile, Viewer, downloadAttachment } from '@/components/communities/CommunityMediaSheet';
import {
  AUTHOR_ME, buildChatFiles, fileBadge, formatFileSize, groupByMonth, linkLabel,
  type ChatFilesTab, type ChatSelf,
} from '@/lib/chat/chat-files';

type MediaEntry = Extract<MediaItem, { tab: 'media' }>;
type FileEntry = Extract<MediaItem, { tab: 'files' }>;
type LinkEntry = Extract<MediaItem, { tab: 'links' }>;

export function ChatFilesSheet({ messages, self, title, peerLabel, initialTab = 'media', onClose }: {
  messages: readonly any[];
  self: ChatSelf;
  /** The chat's name, under the title. */
  title: string;
  /** Who the other side is in a chat of two; absent in a group (no name is guessed). */
  peerLabel?: string;
  initialTab?: ChatFilesTab;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const index = useMemo(() => buildChatFiles(messages, self), [messages, self]);
  const [tab, setTab] = useState<ChatFilesTab>(initialTab);
  const [q, setQ] = useState('');
  const [viewer, setViewer] = useState<number | null>(null);
  const items = useMemo(() => searchMedia(index[tab], q), [index, tab, q]);

  const close = useCallback(() => { if (viewer !== null) setViewer(null); else onClose(); }, [viewer, onClose]);
  useBackLayer(true, close);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && viewer === null) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [viewer, onClose]);

  const day = (ms: number) => {
    if (!ms) return '';
    try {
      const d = new Date(ms);
      return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    } catch { return ''; }
  };
  const who = (author?: string) => (author === AUTHOR_ME ? t('You') : peerLabel || '');
  const meta = (...parts: string[]) => parts.filter(Boolean).join(' · ');

  const media = items as MediaEntry[];
  const months = tab === 'media' ? groupByMonth(media, locale) : [];
  const empty = q ? t('Nothing matches your search.') : tab === 'media' ? t('No photos or videos yet') : tab === 'files' ? t('No files yet') : t('No links yet');

  return (
    <BodyPortal>
      <div className="lg-scrim fixed inset-0 z-[260000] flex justify-end" role="dialog" aria-modal="true" aria-labelledby="chat-files-title" onClick={onClose} data-testid="chat-files-sheet">
        <div className="w-full sm:max-w-[520px] h-[100dvh] flex flex-col pt-[env(safe-area-inset-top)]" style={{ background: 'var(--ld-canvas)' }} onClick={(e) => e.stopPropagation()}>
          <LdHeader title={<span id="chat-files-title">{t('Files and links')}</span>} subtitle={title} onBack={close} backLabel={t('Back')} />
          <div className="flex-none flex flex-col gap-3 px-4 py-3" style={{ background: 'var(--ld-surface)', borderBottom: '1px solid var(--ld-line)' }}>
            <div className="flex items-center gap-2 h-11 px-3 rounded-[10px]" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-text-3)' }}>
              <Search size={16} aria-hidden="true" />
              <label htmlFor="chat-files-q" className="sr-only">{t('Search files and links')}</label>
              <input id="chat-files-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search files and links')} className="flex-1 min-w-0 bg-transparent outline-none text-[15px]" style={{ color: 'var(--ld-ink)' }} />
            </div>
            <LdSegmented<ChatFilesTab>
              label={t('Files and links')}
              value={tab}
              onChange={(next) => { setTab(next); setViewer(null); }}
              options={[
                { value: 'media', label: t('Photos and videos') },
                { value: 'files', label: t('Files') },
                { value: 'links', label: t('Links') },
              ]}
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-3 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            {items.length === 0 ? (
              <p className="ld-body text-center py-12" role="status" style={{ color: 'var(--ld-text-2)' }}>{empty}</p>
            ) : tab === 'media' ? (
              <div className="flex flex-col gap-3" data-testid="chat-files-media">
                {months.map((g) => (
                  <section key={g.key} aria-label={g.label || undefined} className="flex flex-col gap-2">
                    {g.label && <h2 className="ld-label">{g.label}</h2>}
                    <div className="grid grid-cols-3 gap-1 rounded-[12px] overflow-hidden">
                      {g.items.map((it) => <Tile key={it.id} att={it.att} video={it.video} onOpen={() => setViewer(media.indexOf(it))} />)}
                    </div>
                  </section>
                ))}
              </div>
            ) : tab === 'files' ? (
              <ul className="ld-card list-none m-0 p-0" data-testid="chat-files-files">
                {(items as FileEntry[]).map((it) => (
                  <li key={`f:${it.id}:${it.name}`} className="ld-row">
                    <span className="ld-row__icon text-[12px] font-semibold" style={{ color: 'var(--ld-text-2)' }} aria-hidden="true">{fileBadge(it.name, it.mime)}</span>
                    <span className="ld-row__text">
                      <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{it.name}</span>
                      <span className="ld-small block tabular-nums">{meta(who(it.author), formatFileSize(it.size, locale), day(it.at))}</span>
                    </span>
                    {it.att ? (
                      <button type="button" className="ld-icon-btn" onClick={() => void downloadAttachment(it.att!).catch(() => {})} aria-label={t('Download {name}', { name: it.name })}>
                        <Download size={18} aria-hidden="true" />
                      </button>
                    ) : (
                      // A large file downloads from the chat; here it only shows what it is.
                      <span className="ld-icon-btn" aria-hidden="true" style={{ cursor: 'default', color: 'var(--ld-text-3)' }}><FileText size={18} /></span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <ul className="ld-card list-none m-0 p-0" data-testid="chat-files-links">
                  {(items as LinkEntry[]).map((it) => (
                    <li key={`l:${it.id}:${it.url}`}>
                      <a href={it.url} target="_blank" rel="noopener noreferrer nofollow" className="ld-row">
                        <span className="ld-row__icon" aria-hidden="true"><Link2 size={18} /></span>
                        <span className="ld-row__text">
                          <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{linkLabel(it.url)}</span>
                          <span className="ld-small block">{meta(who(it.author), day(it.at))}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
                <div className="ld-note">
                  <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} aria-hidden="true" /></span>
                  <span>{t('A link opens in your browser. That site sees your IP address, as on any visit.')}</span>
                </div>
              </>
            )}
            <div className="flex-1" />
            <div className="ld-note">
              <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} aria-hidden="true" /></span>
              <span>{t('From the messages already on this device. Photos and files download encrypted and are decrypted here.')}</span>
            </div>
          </div>
        </div>
      </div>
      {/* Outside the scrim, so a tap in the viewer never closes the sheet underneath. */}
      {viewer !== null && media[viewer] && <Viewer items={media} start={viewer} onClose={() => setViewer(null)} />}
    </BodyPortal>
  );
}

export default ChatFilesSheet;
