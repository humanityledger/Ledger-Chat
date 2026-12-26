'use client';

/**
 * Design 216 (23 Dec 2026): export one chat, from the chat's info › Export chat.
 * Ficha: docs/plan/fichas/216-exportar-un-chat.md.
 *
 * Every message of this chat that this device keeps (not only the ones on screen), sealed with a
 * passphrase the person chooses (lib/backup/chat-export.ts over lib/backup/encrypted-archive.ts).
 * The browser saves the file where it keeps downloads; nothing is uploaded. "Restore a backup"
 * (design 032) opens it on a device signed in to the same account and adds the chat.
 *
 * Kept from before (NORMA §1.6): saving the chat as plain text, now a second, labelled choice that
 * says anyone with the file can read it. Not from the board: "Include files" (photos and files are
 * not copied into the file: a message keeps only its reference, as in the full backup), so the
 * board's size line goes too.
 */

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileText, Lock, Paperclip } from 'lucide-react';
import { passphraseProblem, sealArchive } from '@/lib/backup/encrypted-archive';
import { backupErrorMessage, backupProblem, type BackupMessage } from '@/lib/backup/messages';
import { chatExportFileName, chatExportSnapshot, countVisibleMessages } from '@/lib/backup/chat-export';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { useT } from '@/lib/i18n/client';

const FIELD = 'w-full h-12 rounded-[10px] border px-4 text-[15px] outline-none';
const FIELD_STYLE: React.CSSProperties = { borderColor: 'var(--ld-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)' };
const ERROR_STYLE: React.CSSProperties = { color: 'var(--ld-danger)' };

export interface ChatExportSheetProps {
  /** The chat: a wallet address or a group id. */
  peer: string;
  /** The name shown for it. */
  name: string;
  /** The signed-in account; the file is marked with it, so only that account restores it. */
  account?: string;
  onClose: () => void;
  /** The plain-text export that already existed. Omitted, the choice is not offered. */
  onPlainText?: () => void;
}

export function ChatExportSheet({ peer, name, account, onClose, onPlainText }: ChatExportSheetProps) {
  const t = useT();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<BackupMessage | null>(null);

  // Sealing takes seconds. Closed meanwhile is "no": no file is saved after that.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const weak = pass ? backupProblem(passphraseProblem(pass)) : null;
  const mismatch: BackupMessage | null = confirm && confirm !== pass ? { key: "The two passphrases differ." } : null;
  const shown: BackupMessage | null = error || weak || mismatch;

  const doExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const { snapshotChatHistory } = await import('@/lib/chat/indexeddb');
      const snap = chatExportSnapshot(await snapshotChatHistory(undefined, account), peer);
      if (countVisibleMessages(snap.messages) === 0) { setError({ key: "Nothing to export yet" }); return; }
      const sealed = await sealArchive(snap, pass);
      if (!here.current) return;
      const blob = new Blob([JSON.stringify(sealed)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = chatExportFileName(name);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast.success(t("Exported {length} messages, encrypted", { length: countVisibleMessages(snap.messages) }));
      onClose();
    } catch (e) {
      setError(backupErrorMessage(e, "Export failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="chat-export">
      <div className="ld-card">
        <div className="ld-row">
          <span className="ld-row__icon"><UserAvatar address={peer} size={40} /></span>
          <span className="ld-row__text">
            <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{name}</span>
            <span className="ld-small block">{t("The messages this device keeps of this chat")}</span>
          </span>
        </div>
      </div>
      <div>
        <label className="ld-label block !mb-1.5" htmlFor="chat-export-pass">{t("Passphrase to encrypt the file")}</label>
        <input id="chat-export-pass" type="password" autoComplete="new-password" value={pass} onChange={(e) => { setPass(e.target.value); setError(null); }} className={FIELD} style={FIELD_STYLE} />
      </div>
      <div>
        <label className="ld-label block !mb-1.5" htmlFor="chat-export-pass2">{t("Repeat it")}</label>
        <input id="chat-export-pass2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(null); }} className={FIELD} style={FIELD_STYLE} />
      </div>
      {shown ? <p role="alert" className="ld-meta" style={ERROR_STYLE}>{t(shown.key, shown.params)}</p> : null}
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} aria-hidden="true" /></span>
        <span>{t("The file is encrypted with your passphrase and saved where your browser keeps downloads. Without it nobody can open the file, not even us.")}</span>
      </div>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Paperclip size={16} aria-hidden="true" /></span>
        <span>{t("Photos and files are not copied into it. Restore a backup opens it on a device signed in to this account.")}</span>
      </div>
      <button type="button" className="ld-btn ld-btn--primary" disabled={busy || !!weak || !pass || confirm !== pass} onClick={doExport} data-testid="chat-export-go">
        {busy ? t("Encrypting…") : <><Download size={16} aria-hidden="true" />{t("Export")}</>}
      </button>
      {onPlainText ? (
        <div className="ld-card">
          <button type="button" className="ld-row w-full text-left" onClick={onPlainText} data-testid="chat-export-plain">
            <span className="ld-row__icon" aria-hidden="true"><FileText size={18} /></span>
            <span className="ld-row__text">
              <span className="ld-body block" style={{ fontWeight: 500 }}>{t("Save as plain text instead")}</span>
              <span className="ld-small block">{t("Not encrypted: anyone with the file can read it. Only the messages already loaded in the chat.")}</span>
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
