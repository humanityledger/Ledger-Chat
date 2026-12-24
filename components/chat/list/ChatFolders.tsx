'use client';
/**
 * Design 052 (22 Dec 2026): chat folders. The sheet that lists them (with the automatic Payments
 * filter) and the sheet that creates or edits one. Pure, so the chat list harness
 * (/chat?e2e=chatlist&state=folders | folder-edit) mounts the same markup; LedgerChatV2 reads the
 * folders from the device-sync store and writes the changes (lib/chat/chat-folders.ts).
 * Ficha: docs/plan/fichas/052-carpetas.md.
 */
import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Folder, FolderPlus, Lock, Pencil, Receipt, Trash2, Users } from 'lucide-react';
import { LdSheet } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { useT } from '@/lib/i18n/client';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import {
  MAX_FOLDERS, MAX_FOLDER_NAME, cleanFolderName, folderCountLabel, folderNameProblem, folderProblemText,
  type ChatFolder,
} from '@/lib/chat/chat-folders';

const ICON = { size: 20, strokeWidth: 1.9, 'aria-hidden': true } as const;

export function ChatFoldersSheet({ open, folders, countOf, onClose, onOpenFolder, onEditFolder, onPayments, onNewFolder }: {
  open: boolean;
  folders: ReadonlyArray<ChatFolder>;
  /** How many chats of the folder are in your list now. */
  countOf: (f: ChatFolder) => number;
  onClose: () => void;
  onOpenFolder: (id: string) => void;
  onEditFolder: (id: string) => void;
  onPayments: () => void;
  onNewFolder: () => void;
}) {
  const tr = useT();
  const money = useMoneyInApp();
  const full = folders.length >= MAX_FOLDERS;
  const [fullKey, fullParams] = folderProblemText('too-many');
  return (
    <LdSheet open={open} title={tr("Folders")} onClose={onClose}>
      <div data-chat-folders="">
        <p className="ld-meta" style={{ margin: '-6px 0 12px' }}>{tr("Sort your chats your way.")}</p>
        <div className="ld-card" style={{ overflow: 'hidden' }}>
          {folders.map((f, i) => {
            const [key, params] = folderCountLabel(countOf(f));
            return (
              <div key={f.id} className="flex items-center" style={i ? { borderTop: '1px solid var(--ld-divider)' } : undefined} data-chat-folder={f.id}>
                <button type="button" className="ld-row flex-1 min-w-0" onClick={() => onOpenFolder(f.id)}>
                  <span className="ld-row__icon"><Folder {...ICON} /></span>
                  <span className="ld-row__text min-w-0">
                    <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{f.name}</span>
                    <span className="ld-small block">{tr(key, params)}</span>
                  </span>
                </button>
                <button type="button" className="ld-icon-btn shrink-0 mr-2" onClick={() => onEditFolder(f.id)} aria-label={tr("Edit {name}", { name: f.name })}>
                  <Pencil size={18} strokeWidth={1.9} aria-hidden="true" />
                </button>
              </div>
            );
          })}
          {money && <button type="button" className="ld-row w-full" style={folders.length ? { borderTop: '1px solid var(--ld-divider)' } : undefined} onClick={onPayments} data-chat-folder="payments">
            <span className="ld-row__icon"><Receipt {...ICON} /></span>
            <span className="ld-row__text min-w-0">
              <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("Payments")}</span>
              <span className="ld-small block">{tr("Chats whose last message is a payment · automatic")}</span>
            </span>
          </button>}
        </div>
        {folders.length === 0 && (
          <p className="ld-small" style={{ margin: '10px 4px 0' }}>{tr("You have no folders yet. Make one for work, family or anything else.")}</p>
        )}
        <div style={{ marginTop: 16 }}>
          <button type="button" className="ld-btn ld-btn--secondary w-full" onClick={onNewFolder} disabled={full}>
            <FolderPlus size={18} strokeWidth={1.9} aria-hidden="true" />{tr("New folder")}
          </button>
          {full && <p className="ld-small" role="status" style={{ margin: '8px 4px 0' }}>{tr(fullKey, fullParams)}</p>}
        </div>
        <div className="ld-note" style={{ marginTop: 16 }}>
          <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} strokeWidth={2} aria-hidden="true" /></span>
          <span>{tr("Folders are kept on this device and reach your other devices end-to-end encrypted. The people in your chats do not see your folders.")}</span>
        </div>
      </div>
    </LdSheet>
  );
}

export interface FolderChatOption {
  peer: string;
  label: string;
  avatar?: React.ReactNode;
}

/**
 * Create (folder = null) or edit a folder: its name and its chats, as checkboxes. Deleting asks
 * first with ConfirmDialog; the chats stay in the list. Mount it with key={folder id or 'new'} so
 * each folder starts from its own values.
 */
export function ChatFolderEditor({ open, folder, folders, chats, onSave, onDelete, onClose }: {
  open: boolean;
  folder: ChatFolder | null;
  folders: ReadonlyArray<ChatFolder>;
  chats: ReadonlyArray<FolderChatOption>;
  onSave: (name: string, peers: string[]) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const tr = useT();
  const [name, setName] = useState(folder?.name ?? '');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(folder?.peers ?? []));
  const [tried, setTried] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const problem = useMemo(() => folderNameProblem(name, folders, folder?.id), [name, folders, folder?.id]);
  const shownProblem = problem && (tried || problem === 'duplicate') ? folderProblemText(problem) : null;
  const toggle = (peer: string) => setPicked(prev => {
    const next = new Set(prev);
    const k = peer.toLowerCase();
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const save = () => {
    setTried(true);
    if (problem) return;
    onSave(cleanFolderName(name), [...picked]);
  };
  const inputId = 'ld-folder-name';
  return (
    <>
      <LdSheet open={open && !askDelete} title={folder ? tr("Edit folder") : tr("New folder")} onClose={onClose}>
        <div data-chat-folder-editor={folder ? 'edit' : 'new'}>
          <label htmlFor={inputId} className="ld-label block" style={{ margin: '0 4px 6px' }}>{tr("Name")}</label>
          <input
            id={inputId}
            type="text"
            value={name}
            maxLength={MAX_FOLDER_NAME}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
            placeholder={tr("For example, Work")}
            aria-invalid={!!shownProblem}
            aria-describedby={shownProblem ? `${inputId}-problem` : undefined}
            className="w-full h-12 px-4 rounded-[10px] text-[15px] text-[var(--ld-ink)] bg-[var(--ld-surface)] border border-[var(--ld-line)] focus:outline focus:outline-2 focus:outline-[var(--ld-ink)]"
          />
          {shownProblem && (
            <p id={`${inputId}-problem`} className="ld-small flex items-center gap-1.5" role="alert" style={{ margin: '6px 4px 0', color: 'var(--ld-danger)' }}>
              <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />{tr(shownProblem[0], shownProblem[1])}
            </p>
          )}
          <p className="ld-label" style={{ margin: '18px 4px 6px' }}>
            {tr("Chats")}<span className="tabular-nums">{' · '}{picked.size}</span>
          </p>
          {chats.length === 0 ? (
            <p className="ld-small" style={{ margin: '0 4px' }}>{tr("You have no chats to add yet.")}</p>
          ) : (
            <div className="ld-card" style={{ overflow: 'hidden' }} role="group" aria-label={tr("Chats in this folder")}>
              {chats.map((c, i) => {
                const on = picked.has(c.peer.toLowerCase());
                return (
                  <button
                    key={c.peer}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    className="ld-row w-full"
                    style={i ? { borderTop: '1px solid var(--ld-divider)' } : undefined}
                    onClick={() => toggle(c.peer)}
                  >
                    {c.avatar ? <span className="shrink-0">{c.avatar}</span> : <span className="ld-row__icon"><Users {...ICON} /></span>}
                    <span className="ld-row__text min-w-0"><span className="ld-body block truncate" style={{ fontWeight: 500 }}>{c.label}</span></span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center"
                      style={on ? { background: 'var(--ld-ink)', color: 'var(--ld-on-ink)' } : { border: '1.5px solid var(--ld-control-line)' }}
                    >
                      {on ? <Check size={14} strokeWidth={2.6} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="ld-btn ld-btn--primary" onClick={save}>{folder ? tr("Save") : tr("Create folder")}</button>
            {folder && onDelete && (
              <button type="button" className="ld-btn ld-btn--secondary ld-btn--danger w-full" onClick={() => setAskDelete(true)}>
                <Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />{tr("Delete folder")}
              </button>
            )}
          </div>
        </div>
      </LdSheet>
      <ConfirmDialog
        open={open && askDelete && !!folder}
        title={tr("Delete the folder “{name}”?", { name: folder?.name ?? '' })}
        text={tr("The chats stay in your list. Only the folder is removed, on all your devices.")}
        confirmLabel={tr("Delete folder")}
        onConfirm={() => { setAskDelete(false); onDelete?.(); }}
        onCancel={() => setAskDelete(false)}
      />
    </>
  );
}
