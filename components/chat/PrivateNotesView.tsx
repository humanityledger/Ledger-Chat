'use client';

/**
 * Private Notes — the pinned chat with yourself (lib/chat/private-notes.ts).
 * Notes, checklist items, photos, voice and files, encrypted on this device and synced only to your own
 * devices over the end to end encrypted device-sync channel (lib/sync/runtime.ts). No server can read them.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, Copy, Download, ListChecks, Lock, MoreHorizontal, Paperclip, Pin, Search, Square, Star, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import {
  PRIVATE_NOTES_NAME, PRIVATE_NOTES_UPDATED_EVENT,
  formatExport, getNotesStore, linkify, notifyPrivateNotesUpdated, searchNotes, sortNotes,
  type ExportFormat, type Note, type PrivateNotesStore,
} from '@/lib/chat/private-notes';
import { syncDeviceSync, syncPrivateNoteDelete, syncPrivateNoteOp, syncPrivateNotesClear } from '@/lib/sync/runtime';
import { PrivateNotesAvatar, VerifiedBlueCheckBadge } from './PrivateNotesIcons';
import { CameraIcon, MicIcon, PlusIcon, SendArrowIcon, StickerIcon } from './ComposerIcons';
import { BodyPortal } from './ui/BodyPortal';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { noteWhen } from '@/lib/chat/note-when';

const fmtSize = (n?: number) => (!n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** Object URLs for attachment notes, revoked when the note leaves or the view closes. */
function useBlobUrls(notes: Note[]): Map<string, string> {
  const urls = useRef(new Map<string, string>());
  const [, bump] = useState(0);
  useEffect(() => {
    const live = new Set(notes.filter((n) => n.blob).map((n) => n.id));
    let changed = false;
    for (const [id, u] of urls.current) if (!live.has(id)) { URL.revokeObjectURL(u); urls.current.delete(id); changed = true; }
    for (const n of notes) if (n.blob && !urls.current.has(n.id)) { urls.current.set(n.id, URL.createObjectURL(n.blob)); changed = true; }
    if (changed) bump((x) => x + 1);
  }, [notes]);
  useEffect(() => () => { for (const u of urls.current.values()) URL.revokeObjectURL(u); urls.current.clear(); }, []);
  return urls.current;
}

export interface PrivateNotesViewProps {
  wallet: string;
  onClose: () => void;
  /** Inactivity lock / app lock active: content is hidden. */
  locked?: boolean;
  /** 'screen' covers the whole screen (phones), 'pane' fills the conversation pane (wide screens). */
  variant?: 'screen' | 'pane';
}

export function PrivateNotesView({ wallet, onClose, locked = false, variant = 'screen' }: PrivateNotesViewProps) {
  const tr = useT();
  const store = useMemo(() => getNotesStore(wallet), [wallet]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState('');
  const [checkMode, setCheckMode] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [hiddenTab, setHiddenTab] = useState(false);
  const [rec, setRec] = useState<{ r: MediaRecorder; started: number } | null>(null);
  const [recSecs, setRecSecs] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const filePick = useRef<HTMLInputElement>(null);
  const camPick = useRef<HTMLInputElement>(null);
  const urls = useBlobUrls(notes);

  useEffect(() => {
    let live = true;
    const reload = () => {
      store.list().then((n) => { if (live) { setNotes(n); setLoaded(true); } }).catch(() => { if (live) setLoaded(true); });
    };
    reload();
    void syncDeviceSync(true).catch(() => {});
    const onUpdated = (e: Event) => {
      const w = (e as CustomEvent<{ wallet?: string }>).detail?.wallet;
      if (!w || w === wallet.toLowerCase()) reload();
    };
    // Also refresh notes when any device-sync cycle completes (e.g. another device edited a note).
    const onDeviceSync = () => {
      void syncDeviceSync(false).catch(() => {});
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(PRIVATE_NOTES_UPDATED_EVENT, onUpdated);
      window.addEventListener('hl:device-sync', onDeviceSync);
    }
    // Poll device-sync periodically while this view is open so notes converge even
    // when the global poll cycle is slow or the stream missed a sync-group message.
    const pollId = setInterval(() => {
      void syncDeviceSync(false).catch(() => {});
    }, 5_000);
    return () => {
      live = false;
      clearInterval(pollId);
      if (typeof window !== 'undefined') {
        window.removeEventListener(PRIVATE_NOTES_UPDATED_EVENT, onUpdated);
        window.removeEventListener('hl:device-sync', onDeviceSync);
      }
    };
  }, [store, wallet]);

  // Hidden from the app switcher's snapshot and while the tab is in the background.
  useEffect(() => {
    const on = () => setHiddenTab(document.visibilityState !== 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !menu && !drawer && !confirmClear) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, menu, drawer, confirmClear]);

  const scrollEnd = useCallback(() => {
    requestAnimationFrame(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; });
  }, []);
  useEffect(() => { if (loaded) scrollEnd(); }, [loaded, scrollEnd]);

  const add = useCallback(async (input: Parameters<PrivateNotesStore['add']>[0]) => {
    try {
      const n = await store.add(input);
      setNotes((prev) => sortNotes([...prev, n]));
      scrollEnd();
      notifyPrivateNotesUpdated(wallet);
      if (wallet) void syncPrivateNoteOp(wallet, n);
    } catch {
      toast.error(tr('The note was not saved. Try again.'));
    }
  }, [store, wallet, scrollEnd, tr]);

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    void add({ kind: checkMode ? 'check' : 'text', text });
    field.current?.focus();
  }, [draft, checkMode, add]);

  const patch = useCallback(async (n: Note, p: Partial<Pick<Note, 'pinned' | 'starred' | 'done'>>) => {
    const next = await store.update(n, p).catch(() => null);
    if (next) {
      const nextWithBlob = n.blob ? { ...next, blob: n.blob } : next;
      setNotes((prev) => sortNotes(prev.map((x) => (x.id === n.id ? { ...next, blob: x.blob } : x))));
      notifyPrivateNotesUpdated(wallet);
      if (wallet) void syncPrivateNoteOp(wallet, nextWithBlob, { skipMediaUpload: true });
    }
  }, [store, wallet]);

  const remove = useCallback(async (n: Note) => {
    await store.remove(n.id).catch(() => {});
    setNotes((prev) => prev.filter((x) => x.id !== n.id));
    notifyPrivateNotesUpdated(wallet);
    if (wallet) syncPrivateNoteDelete(wallet, n.id);
  }, [store, wallet]);

  const exportAs = useCallback((format: ExportFormat) => {
    setMenu(false);
    const body = formatExport(notes, format);
    const blob = new Blob([body], { type: format === 'json' ? 'application/json' : format === 'md' ? 'text/markdown' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `private-notes.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }, [notes]);

  const attach = useCallback(async (files: File[]) => {
    for (const f of files) {
      if (f.size > 50 * 1024 * 1024) { toast.error(tr('Files up to 50 MB can be kept in notes.')); continue; }
      await add({ blob: f, name: f.name });
    }
  }, [add, tr]);

  const startVoice = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
        if (blob.size) void add({ blob, name: tr('Voice note') });
      };
      r.start();
      setRec({ r, started: Date.now() });
    } catch {
      toast.error(tr('Microphone access is needed to record a voice note.'));
    }
  }, [add, tr]);
  const stopVoice = useCallback((save: boolean) => {
    if (!rec) return;
    if (!save) rec.r.ondataavailable = null;
    if (!save) rec.r.onstop = () => rec.r.stream.getTracks().forEach((t) => t.stop());
    rec.r.stop();
    setRec(null);
  }, [rec]);
  useEffect(() => {
    if (!rec) { setRecSecs(0); return; }
    const t = setInterval(() => setRecSecs(Math.floor((Date.now() - rec.started) / 1000)), 250);
    return () => clearInterval(t);
  }, [rec]);

  const shown = useMemo(() => searchNotes(notes, query), [notes, query]);
  const veiled = locked || hiddenTab;
  const hasText = draft.trim().length > 0;

  const shell = (
    <div
      role="region"
      aria-label={tr(PRIVATE_NOTES_NAME)}
      data-private-notes=""
      className={variant === 'screen'
        ? 'lg-canvas fixed inset-0 z-[240000] flex flex-col'
        : 'lg-canvas absolute inset-0 z-[40] flex flex-col'}
      style={variant === 'screen' ? { height: '100dvh' } : undefined}
    >
      {/* Header */}
      <header className="lg-bar sticky top-0 z-10 shrink-0 pt-[max(8px,env(safe-area-inset-top))]">
        <div className="h-[60px] flex items-center gap-2 px-2">
          <button type="button" onClick={onClose} aria-label={tr('Back')} className="w-11 h-11 min-w-[44px] rounded-full flex items-center justify-center text-[#141900] hover:bg-black/[0.05] active:scale-95 transition">
            <ArrowLeft size={22} strokeWidth={1.8} />
          </button>
          <PrivateNotesAvatar size={40} />
          <div className="flex-1 min-w-0">
            <h1 className="flex items-center gap-1.5 text-[16px] font-semibold text-[#141900] leading-tight">
              <span className="truncate">{tr(PRIVATE_NOTES_NAME)}</span>
              <VerifiedBlueCheckBadge size={16} title={tr('Verified')} />
            </h1>
            <p className="text-[12.5px] text-[#626554] truncate">{tr('Only on your devices · Not even we can read it')}</p>
          </div>
          <button type="button" onClick={() => { setSearching((s) => !s); setQuery(''); }} aria-label={tr('Search notes')} aria-pressed={searching}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#141900] hover:bg-black/[0.05]">
            <Search size={20} strokeWidth={1.8} />
          </button>
          <div className="relative">
            <button type="button" onClick={() => setMenu((m) => !m)} aria-label={tr('More')} aria-expanded={menu}
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#141900] hover:bg-black/[0.05]">
              <MoreHorizontal size={20} strokeWidth={1.8} />
            </button>
            <AnimatePresence>
              {menu && (
                <motion.div role="menu" initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: -4 }}
                  transition={{ type: 'spring', damping: 30, stiffness: 420 }}
                  className="lg-sheet absolute right-0 top-12 w-[230px] rounded-[20px] p-1.5 z-20 origin-top-right">
                  {(['md', 'txt', 'json'] as ExportFormat[]).map((f) => (
                    <button key={f} role="menuitem" type="button" onClick={() => exportAs(f)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[14px] text-[14.5px] text-[#141900] hover:bg-black/[0.05]">
                      <Download size={17} strokeWidth={1.8} /> {tr('Export as .{ext}', { ext: f })}
                    </button>
                  ))}
                  <button role="menuitem" type="button" onClick={() => { setMenu(false); setConfirmClear(true); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[14px] text-[14.5px] text-[#c0362c] hover:bg-[#c0362c]/[0.06]">
                    <Trash2 size={17} strokeWidth={1.8} /> {tr('Clear notes')}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        {searching && (
          <div className="px-3 pb-2.5">
            <label className="lg-recessed flex items-center gap-2 h-11 rounded-full px-4">
              <Search size={17} strokeWidth={1.8} className="text-[#626554]" aria-hidden="true" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search notes')}
                className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-[#141900] placeholder:text-[#757869]" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label={tr('Clear search')}><X size={16} className="text-[#626554]" /></button>}
            </label>
          </div>
        )}
      </header>

      {/* Notes */}
      <div ref={listRef} data-hl-scroll className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 py-4 ${veiled ? 'blur-xl select-none pointer-events-none' : ''}`}>
        {/* Design 075: notes are kept encrypted in their own store and synced only to your own devices over the end-to-end
            encrypted device-sync channel; large files go as ciphertext whose key travels in that channel. That channel is an
            XMTP group, so a copy of each synced note is also in XMTP's database here, which is not encrypted
            (docs/security/XMTP_DB_KEY.md): do not write "encrypted on this device" (25 Dec 2026). */}
        <div className="ld-note mx-auto mb-4 max-w-[760px]" data-notes-privacy="">
          <Lock size={16} strokeWidth={2} aria-hidden="true" className="mt-[2px] shrink-0" />
          <span>{tr('Sent end-to-end encrypted, and only to your other devices. Not even we can read it. On this device, your screen lock protects it, as it protects your messages.')}</span>
        </div>
        {!loaded && (
          <div className="flex flex-col gap-2 max-w-[760px] mx-auto" role="status" aria-label={tr('Loading notes')}>
            {[0, 1].map((i) => <div key={i} aria-hidden="true" className="ld-card h-[76px]" />)}
          </div>
        )}
        {loaded && notes.length === 0 && (
          <div className="flex flex-col items-center text-center pt-10 pb-6">
            <PrivateNotesAvatar size={84} />
            <p className="mt-4 text-[17px] font-semibold text-[#141900]">{tr('Your private space')}</p>
            <p className="mt-1 max-w-[290px] text-[14.5px] leading-relaxed text-[#4b4f3b]">{tr('Write reminders, keep links, photos and voice notes, or make a checklist. Only you can see them.')}</p>
          </div>
        )}
        {query && shown.length === 0 && <p className="text-center text-[14px] text-[#626554] py-8">{tr('No notes match your search.')}</p>}
        <ul className="flex flex-col gap-2 max-w-[760px] mx-auto">
          {shown.map((n) => (
            <li key={n.id} data-note="">
              <div className="ld-card ld-card--pad">
                  <p className="ld-meta !mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span>{noteWhen(n.createdAt, Date.now(), { today: tr('Today'), yesterday: tr('Yesterday') })}</span>
                    {n.pinned && <span className="flex items-center gap-1 font-semibold"><Pin size={12} aria-hidden="true" /> {tr('Pinned')}</span>}
                    {n.starred && <span className="flex items-center gap-1 font-semibold"><Star size={12} className="fill-current" aria-hidden="true" /> {tr('Starred')}</span>}
                  </p>
                  {n.kind === 'check' ? (
                    <button type="button" role="checkbox" onClick={() => void patch(n, { done: !n.done })} className="w-full min-h-[44px] flex items-center gap-3 text-left" aria-checked={!!n.done}>
                      <span aria-hidden="true" className={`w-[22px] h-[22px] rounded-[6px] flex items-center justify-center shrink-0 ${n.done ? 'bg-[#141900] text-white' : 'border-2 border-[#626554]'}`}>
                        {n.done ? <Check size={14} strokeWidth={3} /> : null}
                      </span>
                      <span className={`text-[15.5px] leading-relaxed whitespace-pre-wrap break-words ${n.done ? 'line-through text-[#626554]' : 'text-[#141900]'}`}>{n.text}</span>
                    </button>
                  ) : n.kind === 'image' && urls.get(n.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img decoding="async" src={urls.get(n.id)} alt={n.name || tr('Photo')} className="rounded-[14px] max-h-[320px] w-auto object-contain" />
                  ) : n.kind === 'audio' && urls.get(n.id) ? (
                    <audio controls src={urls.get(n.id)} className="w-[240px] max-w-full" />
                  ) : n.kind === 'file' && urls.get(n.id) ? (
                    <a href={urls.get(n.id)} download={n.name || 'file'} className="flex items-center gap-2 text-[14.5px] text-[#141900] underline-offset-2 hover:underline">
                      <Paperclip size={16} /> <span className="break-all">{n.name || tr('File')}</span> <span className="text-[#626554] no-underline">{fmtSize(n.size)}</span>
                    </a>
                  ) : (
                    <p className="text-[15.5px] leading-relaxed text-[#141900] whitespace-pre-wrap break-words">
                      {linkify(n.text).map((part, i) => part.href
                        ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 break-all">{part.text}</a>
                        : <React.Fragment key={i}>{part.text}</React.Fragment>)}
                    </p>
                  )}
                <div className="mt-2 -mb-1 flex items-center justify-end gap-1" data-note-actions="">
                  <button type="button" onClick={() => void patch(n, { pinned: !n.pinned })} aria-label={n.pinned ? tr('Unpin') : tr('Pin')} aria-pressed={!!n.pinned} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4b4f3b] hover:bg-black/[0.06]"><Pin size={16} /></button>
                  <button type="button" onClick={() => void patch(n, { starred: !n.starred })} aria-label={n.starred ? tr('Remove star') : tr('Star')} aria-pressed={!!n.starred} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4b4f3b] hover:bg-black/[0.06]"><Star size={16} className={n.starred ? 'fill-current' : ''} /></button>
                  {n.text && <button type="button" onClick={() => { void navigator.clipboard?.writeText(n.text); toast.success(tr('Copied')); }} aria-label={tr('Copy')} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4b4f3b] hover:bg-black/[0.06]"><Copy size={16} /></button>}
                  <button type="button" onClick={() => void remove(n)} aria-label={tr('Delete note')} className="w-9 h-9 rounded-full flex items-center justify-center text-[#c0362c] hover:bg-[#c0362c]/[0.07]"><Trash2 size={16} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Composer: + circle and the message pill (Liquid Porcelain Glass) */}
      <div className="shrink-0 px-3 sm:px-6 pt-2 pb-[max(10px,env(safe-area-inset-bottom))]">
        <AnimatePresence>
          {drawer && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', damping: 30, stiffness: 420 }}
              className="lg-sheet max-w-[760px] mx-auto mb-2 rounded-[22px] p-1.5 grid grid-cols-3 gap-1">
              <button type="button" onClick={() => { setDrawer(false); filePick.current?.click(); }} className="flex flex-col items-center gap-1 py-2.5 rounded-[16px] text-[13px] text-[#141900] hover:bg-black/[0.05]"><Paperclip size={20} strokeWidth={1.8} />{tr('File')}</button>
              <button type="button" onClick={() => { setDrawer(false); camPick.current?.click(); }} className="flex flex-col items-center gap-1 py-2.5 rounded-[16px] text-[13px] text-[#141900] hover:bg-black/[0.05]"><CameraIcon size={20} strokeWidth={1.8} />{tr('Photo')}</button>
              <button type="button" onClick={() => { setDrawer(false); setCheckMode((c) => !c); field.current?.focus(); }} aria-pressed={checkMode} className={`flex flex-col items-center gap-1 py-2.5 rounded-[16px] text-[13px] text-[#141900] ${checkMode ? 'lg-active-capsule' : 'hover:bg-black/[0.05]'}`}><ListChecks size={20} strokeWidth={1.8} />{tr('Checklist')}</button>
            </motion.div>
          )}
        </AnimatePresence>
        <input ref={filePick} type="file" multiple className="hidden" onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void attach(fs); }} />
        <input ref={camPick} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void attach(fs); }} />
        <form className="max-w-[760px] mx-auto flex items-end gap-2.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <button type="button" onClick={() => setDrawer((d) => !d)} aria-label={drawer ? tr('Close') : tr('Attach')} aria-expanded={drawer}
            className="lg-orb w-[46px] h-[46px] shrink-0 rounded-full flex items-center justify-center text-[#141900] active:scale-95 transition">
            <motion.span animate={{ rotate: drawer ? 45 : 0 }} transition={{ type: 'spring', damping: 22, stiffness: 380 }} className="flex"><PlusIcon size={24} strokeWidth={1.75} /></motion.span>
          </button>
          {rec ? (
            <div className="lg-composer flex-1 min-w-0 h-[46px] rounded-full flex items-center gap-3 pl-4 pr-1.5">
              <MicIcon size={18} className="text-[#c0362c] shrink-0" />
              <span className="tabular-nums text-[15px] text-[#141900]">{Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}</span>
              <span className="flex-1 text-[14px] text-[#626554] truncate">{tr('Recording…')}</span>
              <button type="button" onClick={() => stopVoice(false)} aria-label={tr('Cancel')} className="w-9 h-9 rounded-full flex items-center justify-center text-[#4b4f3b] hover:bg-black/[0.05]"><X size={18} /></button>
              <button type="button" onClick={() => stopVoice(true)} aria-label={tr('Save voice note')} className="lg-ink w-9 h-9 rounded-full flex items-center justify-center text-white"><Square size={14} className="fill-current" /></button>
            </div>
          ) : (
            <div className={`lg-composer flex-1 min-w-0 flex items-end gap-1 pl-4 pr-1.5 py-[5px] ${draft.includes('\n') || draft.length > 38 ? 'rounded-[24px]' : 'rounded-full'}`}>
              {checkMode && <span className="self-center mr-0.5 w-[17px] h-[17px] rounded-[5px] border-[1.5px] border-[#141900]/60 shrink-0" aria-hidden="true" />}
              <textarea
                ref={field}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send(); } }}
                rows={1}
                placeholder={checkMode ? tr('Checklist item') : tr('Note')}
                aria-label={tr('Write a note')}
                className="flex-1 min-w-0 max-h-[140px] bg-transparent outline-none resize-none py-[7px] text-[16px] leading-[22px] text-[#141900] placeholder:text-[#757869]"
                style={{ fieldSizing: 'content' } as React.CSSProperties}
              />
              <AnimatePresence initial={false} mode="popLayout">
                {hasText ? (
                  <motion.button key="send" type="submit" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: 'spring', damping: 24, stiffness: 460 }} aria-label={tr('Save note')}
                    className="lg-ink w-9 h-9 mb-[1px] rounded-full flex items-center justify-center text-white shrink-0">
                    <SendArrowIcon size={18} />
                  </motion.button>
                ) : (
                  <motion.div key="tools" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center text-[#141900] shrink-0">
                    <button type="button" onClick={() => setCheckMode((c) => !c)} aria-label={tr('Checklist item')} aria-pressed={checkMode} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/[0.05]"><StickerIcon size={22} /></button>
                    <button type="button" onClick={() => camPick.current?.click()} aria-label={tr('Photo')} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/[0.05]"><CameraIcon size={22} /></button>
                    <button type="button" onClick={() => void startVoice()} aria-label={tr('Record a voice note')} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/[0.05]"><MicIcon size={22} /></button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title={tr('Clear all notes?')}
        text={tr('Every note is deleted on this device and on your other devices. This cannot be undone.')}
        confirmLabel={tr('Clear notes')}
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => { await store.clear().catch(() => {}); setNotes([]); setConfirmClear(false); notifyPrivateNotesUpdated(wallet); if (wallet) syncPrivateNotesClear(wallet, Date.now()); }}
      />
    </div>
  );

  return variant === 'screen' ? <BodyPortal>{shell}</BodyPortal> : shell;
}

/** The pinned row at the top of Chats. */
export function PrivateNotesRow({ active, onOpen, preview }: { active: boolean; onOpen: () => void; preview?: string }) {
  const tr = useT();
  return (
    <button type="button" onClick={onOpen} data-private-notes-row="" aria-label={tr('Open Private Notes')}
      className={`lg-row-card w-full md:w-[calc(100%-20px)] md:mx-2.5 text-left px-4 py-3 md:px-3 md:py-2.5 rounded-none md:rounded-2xl flex items-center gap-3 transition-colors ${active ? 'lg-active-capsule' : ''}`}>
      <PrivateNotesAvatar size={48} />
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="text-[15.5px] font-semibold text-[#141900] truncate">{tr(PRIVATE_NOTES_NAME)}</span>
          <VerifiedBlueCheckBadge size={15} title={tr('Verified')} />
        </span>
        <span className="block text-[13.5px] text-[#626554] truncate">{preview || tr('Only on your devices')}</span>
      </span>
      <Pin size={14} className="text-[#93958a] shrink-0" aria-label={tr('Pinned')} />
    </button>
  );
}
