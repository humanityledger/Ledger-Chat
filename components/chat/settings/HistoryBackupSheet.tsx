'use client';

/**
 * components/chat/settings/HistoryBackupSheet.tsx — export and restore the chat history of this
 * device as a file sealed with a passphrase only the person knows (lib/backup/encrypted-archive.ts).
 *
 * Nothing is uploaded. The file contains the messages and conversations this browser keeps
 * (lib/chat/indexeddb.ts); keys and sessions are not in it. Restoring merges: it never deletes.
 *
 * Designs 031 (backup) and 032 (restore), 15 Dec 2026: the backup is the main page, with one action;
 * restoring is a row that opens its own page (Back returns), which shows the chosen file before the
 * passphrase. Failures come through lib/backup/messages.ts so they are translated. Not on the board
 * and kept (NORMA §1.6): the GDPR download of what our server holds. Not from the board: the date
 * the backup was made (it is inside the encrypted file, unreadable before the passphrase) and the
 * ".lcbak" name (the file is ".lcarchive").
 */

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Download, FileUp, Lock, X } from 'lucide-react';
import { openArchive, passphraseProblem, sealArchive } from '@/lib/backup/encrypted-archive';
import { backupErrorMessage, backupProblem, type BackupMessage } from '@/lib/backup/messages';
import { restoreChatHistory, snapshotChatHistory, type ChatHistorySnapshot } from '@/lib/chat/indexeddb';
import { formatBytes } from '@/lib/storage/usage';
import { useT } from '@/lib/i18n/client';

const FIELD = 'w-full h-12 rounded-[10px] border px-4 text-[15px] outline-none';
const FIELD_STYLE: React.CSSProperties = { borderColor: 'var(--ld-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)' };
const ERROR_STYLE: React.CSSProperties = { color: 'var(--ld-danger)' };

export type HistoryBackupMode = 'export' | 'restore';

export function HistoryBackupSheet({ onClose, account, initialMode = 'export' }: { onClose: () => void; account?: string; initialMode?: HistoryBackupMode }) {
  const t = useT();
  const [mode, setMode] = useState<HistoryBackupMode>(initialMode);
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BackupMessage | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Sealing and opening take seconds. Closed meanwhile is "no": nothing is saved, restored or closed after that.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const say = (m: BackupMessage) => t(m.key, m.params);
  const weak = mode === 'export' && pass ? backupProblem(passphraseProblem(pass)) : null;
  const mismatch = mode === 'export' && confirm && confirm !== pass ? { key: "The two passphrases differ." } : null;
  const shown = error || weak || mismatch;

  const go = (next: HistoryBackupMode) => { setMode(next); setError(null); setPass(''); setConfirm(''); };

  const doExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const snap = await snapshotChatHistory(undefined, account);
      const sealed = await sealArchive(snap, pass);
      if (!here.current) return;
      const blob = new Blob([JSON.stringify(sealed)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ledger-chat-history-${new Date().toISOString().slice(0, 10)}.lcarchive`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast.success(t("Exported {length} messages, encrypted", { length: snap.messages.length }));
      onClose();
    } catch (e) {
      setError(backupErrorMessage(e, "Export failed."));
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    if (!file) { setError({ key: "Choose the archive file first." }); return; }
    setBusy(true);
    setError(null);
    try {
      const sealed = JSON.parse(await file.text());
      const snap = await openArchive<ChatHistorySnapshot>(sealed, pass);
      if (!here.current) return;
      const n = await restoreChatHistory(snap, undefined, account);
      toast.success(t("Restored {messages} messages in {conversations} conversations", { messages: n.messages, conversations: n.conversations }));
      if (here.current) onClose();
    } catch (e) {
      setError(backupErrorMessage(e, "Restore failed."));
    } finally {
      setBusy(false);
    }
  };

  const alert = shown ? <p role="alert" className="ld-meta" style={ERROR_STYLE}>{say(shown)}</p> : null;

  if (mode === 'restore') {
    const size = file ? formatBytes(file.size) : null;
    return (
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="history-restore">
        <div className="flex items-start gap-1">
          <button type="button" onClick={() => go('export')} className="ld-icon-btn" aria-label={t("Back")} style={{ marginLeft: -10 }}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <div className="flex-1 min-w-0 pt-[11px]">
            <h3 className="ld-title">{t("Restore a backup")}</h3>
            <p className="ld-meta !mt-1">{t("Adds to what you already have")}</p>
          </div>
        </div>
        <input ref={fileRef} type="file" accept=".lcarchive,application/json" className="sr-only" aria-label={t("Archive file")} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} />
        <div className="ld-card">
          <button type="button" className="ld-row w-full text-left" onClick={() => fileRef.current?.click()} data-testid="restore-file">
            <span className="ld-row__icon" aria-hidden="true">{file ? <Archive size={18} /> : <FileUp size={18} />}</span>
            <span className="ld-row__text">
              <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{file ? file.name : t("Choose the backup file")}</span>
              <span className="ld-small block tabular-nums">{size ? `${size.value} ${t(size.unit)}` : t("The .lcarchive file you downloaded")}</span>
            </span>
            <span className="ld-meta shrink-0">{file ? t("Change") : null}</span>
          </button>
        </div>
        <div>
          <label className="ld-label block !mb-1.5" htmlFor="hist-pass">{t("Backup passphrase")}</label>
          <input id="hist-pass" type="password" autoComplete="current-password" placeholder={t("The one you set when you made it")} value={pass} onChange={(e) => setPass(e.target.value)} className={FIELD} style={FIELD_STYLE} />
        </div>
        {alert}
        <div className="ld-note">
          <span style={{ flex: 'none', marginTop: 2 }}><ArchiveRestore size={16} aria-hidden="true" /></span>
          <span>{t("Restoring never deletes: it adds the chats and messages in the backup to this device.")}</span>
        </div>
        <button type="button" className="ld-btn ld-btn--primary" disabled={busy || !file || !pass} onClick={doRestore}>
          {busy ? t("Opening…") : t("Restore")}
        </button>
      </div>
    );
  }

  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="history-backup">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="ld-title">{t("Chat history backup")}</h3>
          <p className="ld-meta !mt-1">{t("A file encrypted with your passphrase")}</p>
        </div>
        <button type="button" onClick={onClose} className="ld-icon-btn" aria-label={t("Close")} style={{ marginRight: -10, marginTop: -10 }}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="ld-card ld-card--pad flex gap-3 items-start">
        <span className="ld-row__icon" aria-hidden="true"><Archive size={18} /></span>
        <p className="ld-meta">{t("It holds the messages and chats this device keeps. It does not include your keys or sessions, and it is not uploaded anywhere.")}</p>
      </div>
      <div>
        <label className="ld-label block !mb-1.5" htmlFor="hist-pass">{t("Passphrase for the backup")}</label>
        <input id="hist-pass" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} className={FIELD} style={FIELD_STYLE} />
      </div>
      <div>
        <label className="ld-label block !mb-1.5" htmlFor="hist-pass2">{t("Repeat it")}</label>
        <input id="hist-pass2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={FIELD} style={FIELD_STYLE} />
      </div>
      {alert}
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} aria-hidden="true" /></span>
        <span>{t("Without the passphrase nobody can open the file, not even us. If you forget it, the backup cannot be recovered.")}</span>
      </div>
      <div className="ld-card">
        <button type="button" className="ld-row w-full text-left" onClick={() => go('restore')} data-testid="open-restore">
          <span className="ld-row__icon" aria-hidden="true"><ArchiveRestore size={18} /></span>
          <span className="ld-row__text">
            <span className="ld-body block" style={{ fontWeight: 500 }}>{t("Restore a backup")}</span>
            <span className="ld-small block">{t("Adds to what you already have; it never deletes anything")}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />
        </button>
      </div>
      <button type="button" className="ld-btn ld-btn--primary" disabled={busy || !!weak || !pass || confirm !== pass} onClick={doExport}>
        {busy ? t("Encrypting…") : <><Download size={16} aria-hidden="true" />{t("Download the backup")}</>}
      </button>
      {/* GDPR art. 20: what the server holds about this account (GET /api/user/export, signed session). */}
      <div className="ld-card ld-card--pad mt-2" data-testid="server-data-export">
        <p className="ld-body" style={{ fontWeight: 500 }}>{t("What our server holds about you")}</p>
        <p className="ld-small !mt-1">{t("Your profile, community memberships, public community posts and contact list, as a JSON file. Private messages are not on our server.")}</p>
        <a href="/api/user/export" download className="ld-btn ld-btn--secondary w-full mt-3 no-underline">{t("Download my server data")}</a>
      </div>
    </div>
  );
}
