'use client';

/**
 * Design 217 (23 Dec 2026): notification exceptions, from Settings › Notifications › Exceptions.
 * Ficha: docs/plan/fichas/217-excepciones-de-notificaciones.md.
 *
 * Two kinds of chat, one row each, with their action visible (never behind hover or a swipe):
 *  - "Always notify": the chat alerts you even with Do not disturb (lib/chat/notify-exceptions.ts).
 *    "Remove" takes the exception away.
 *  - Muted: the same muted chats as design 053 (lib/chat/mute.ts), with until when, and "Unmute".
 * "Add an exception" lists the chats this device keeps (lib/chat/indexeddb.ts) that are not one yet;
 * choosing one makes it "Always notify". Everything lives in the account's device store and reaches
 * your other devices by device sync; our server never sees it.
 *
 * Not from the board: "also in quiet hours" (the app has Do not disturb, not scheduled quiet hours,
 * so the row says Do not disturb), and communities in the list (a community cannot be muted or made
 * an exception yet: design 146).
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, ChevronLeft, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale, useT } from '@/lib/i18n/client';
import { DEVICE_SYNC_EVENT, getDeviceStore, getSynced, setSynced } from '@/lib/sync/runtime';
import { resolveContactName } from '@/lib/wallet/localAddressBook';
import { getPeerProfile } from '@/lib/chat/peerProfiles';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { muteUntilLabel } from '@/lib/chat/muted-list';
import { isPrivateNotesPeer } from '@/lib/chat/private-notes';
import {
  ALWAYS_NOTIFY_LEGACY_PREFIX, addableChats, alwaysNotifyChange, exceptionRows, isAlwaysNotifyKey, type ExceptionRow,
} from '@/lib/chat/notify-exceptions';

const ADDRESS = /^0x[0-9a-f]{40}$/i;

type Chat = { peerAddress: string };

function legacyPeers(prefix: string): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith(prefix)) out.push(k.slice(prefix.length));
    }
  } catch { /* storage blocked */ }
  return out;
}

function readRows(account: string): ExceptionRow[] {
  const store = account ? getDeviceStore(account) : null;
  if (store) return exceptionRows(store.peersWhere('alwaysnotify'), store.peersWhere('muted'), (p) => getSynced(account, `muteuntil:${p}`));
  // No device store (no account yet): the keys the chat reads.
  return exceptionRows(legacyPeers(ALWAYS_NOTIFY_LEGACY_PREFIX), legacyPeers('ledger_muted_'), (p) => {
    try { const v = localStorage.getItem(`ledger_muteuntil_${p}`); return v ? Number(v) : undefined; } catch { return undefined; }
  });
}

async function readChats(): Promise<Chat[]> {
  try {
    const { chatDB } = await import('@/lib/chat/indexeddb');
    const rows = await chatDB.getConversations();
    return (Array.isArray(rows) ? rows : [])
      .filter((c: any) => c && typeof c.peerAddress === 'string' && !isPrivateNotesPeer(c.peerAddress))
      .sort((a: any, b: any) => Number(b.lastAt || 0) - Number(a.lastAt || 0));
  } catch {
    return [];
  }
}

export interface NotificationExceptionsSheetProps {
  account: string;
  onClose: () => void;
  /** Do not disturb is on: the page says the exceptions are what alerts now. */
  doNotDisturb?: boolean;
  /** The chats to add from; read from this device when not given (the harness gives fixtures). */
  chats?: Chat[];
}

export function NotificationExceptionsSheet({ account, onClose, doNotDisturb, chats: givenChats }: NotificationExceptionsSheetProps) {
  const tr = useT();
  const locale = useLocale();
  const [rows, setRows] = useState<ExceptionRow[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [chats, setChats] = useState<Chat[] | null>(givenChats ?? null);

  const refresh = useCallback(() => setRows(readRows(account)), [account]);
  useEffect(() => {
    refresh();
    const me = account.toLowerCase();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<{ account: string; keys: string[] }>).detail;
      if (d?.account === me && d.keys.some((k) => isAlwaysNotifyKey(k) || k.startsWith('muted:') || k.startsWith('muteuntil:'))) refresh();
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [account, refresh]);

  useEffect(() => {
    if (!adding || givenChats) return;
    let live = true;
    void readChats().then((c) => { if (live) setChats(c); });
    return () => { live = false; };
  }, [adding, givenChats]);

  const write = (changes: Record<string, true | null>, legacy: Record<string, boolean>) => {
    if (account && getDeviceStore(account)) setSynced(account, changes);
    else {
      try { for (const [k, on] of Object.entries(legacy)) { if (on) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } } catch { /* storage blocked */ }
    }
  };

  const nameOf = (peer: string) => {
    const saved = account ? resolveContactName(account, peer) : null;
    const profile = getPeerProfile(peer)?.displayName;
    if (saved) return saved;
    if (profile) return profile;
    return ADDRESS.test(peer) ? `${peer.slice(0, 6)}…${peer.slice(-4)}` : tr("Group chat");
  };

  const add = (peer: string) => {
    const p = peer.toLowerCase();
    write(alwaysNotifyChange(p, true), { [ALWAYS_NOTIFY_LEGACY_PREFIX + p]: true });
    setAdding(false);
    refresh();
    toast.success(tr("{name} will always notify you", { name: nameOf(p) }));
  };

  const remove = (peer: string) => {
    write(alwaysNotifyChange(peer, false), { [ALWAYS_NOTIFY_LEGACY_PREFIX + peer]: false });
    setRows((prev) => (prev ?? []).filter((r) => !(r.peer === peer && r.kind === 'always')));
    toast.success(tr("Exception removed"));
  };

  // The same change as "Unmute" in the chat and in Muted chats (053).
  const unmute = (peer: string) => {
    if (account && getDeviceStore(account)) setSynced(account, { [`muted:${peer}`]: null, [`muteuntil:${peer}`]: null });
    else {
      try { localStorage.removeItem(`ledger_muted_${peer}`); localStorage.removeItem(`ledger_muteuntil_${peer}`); } catch { /* storage blocked */ }
    }
    setRows((prev) => (prev ?? []).filter((r) => !(r.peer === peer && r.kind === 'muted')));
    toast.success(tr("Unmuted"));
  };

  if (adding) {
    const options = chats ? addableChats(chats, rows ?? []) : null;
    return (
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="notify-exceptions-add">
        <div className="flex items-start gap-1">
          <button type="button" onClick={() => setAdding(false)} className="ld-icon-btn" aria-label={tr("Back")} style={{ marginLeft: -10 }}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <div className="flex-1 min-w-0 pt-[11px]">
            <h3 className="ld-title">{tr("Add an exception")}</h3>
            <p className="ld-meta !mt-1">{tr("The chat you choose alerts you even with Do not disturb.")}</p>
          </div>
        </div>
        {options === null ? (
          <p className="ld-meta text-center py-8" role="status">{tr("Loading…")}</p>
        ) : options.length === 0 ? (
          <p className="ld-meta text-center py-8">{tr("No other chats on this device.")}</p>
        ) : (
          <ul className="ld-card list-none m-0 p-0 max-h-[360px] overflow-y-auto">
            {options.map((c) => {
              const peer = c.peerAddress.toLowerCase();
              const name = nameOf(peer);
              return (
                <li key={peer}>
                  <button type="button" className="ld-row w-full text-left" onClick={() => add(peer)} aria-label={tr("Always notify for {name}", { name })}>
                    <span className="ld-row__icon"><UserAvatar address={peer} size={40} /></span>
                    <span className="ld-row__text"><span className="ld-body block truncate" style={{ fontWeight: 500 }}>{name}</span></span>
                    <Plus size={18} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="notify-exceptions">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="ld-title">{tr("Exceptions")}</h3>
          <p className="ld-small">{tr("Notifications")}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} aria-hidden="true" /></button>
      </div>
      {rows === null ? (
        <p className="ld-meta text-center py-8" role="status">{tr("Loading…")}</p>
      ) : rows.length === 0 ? (
        <div className="py-8 flex flex-col items-center gap-2 text-center">
          <Bell size={32} className="text-[var(--ld-text-3)]" aria-hidden="true" />
          <p className="ld-title">{tr("No exceptions")}</p>
          <p className="ld-meta max-w-[300px]">{tr("Every chat follows your notification settings.")}</p>
        </div>
      ) : (
        <ul className="ld-card list-none m-0 p-0 max-h-[360px] overflow-y-auto">
          {rows.map((r) => {
            const name = nameOf(r.peer);
            let status: string;
            if (r.kind === 'always') status = tr("Always notify, also with Do not disturb");
            else if (r.until === null) status = tr("Muted");
            else {
              const label = muteUntilLabel(r.until, Date.now(), locale);
              status = tr("Muted · {until}", { until: 'params' in label ? tr(label.key, label.params) : tr(label.key) });
            }
            return (
              <li key={`${r.kind}:${r.peer}`} className="ld-row" data-kind={r.kind}>
                <span className="ld-row__icon"><UserAvatar address={r.peer} size={40} /></span>
                <span className="ld-row__text">
                  <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{name}</span>
                  <span className="ld-small flex items-center gap-1">
                    {r.kind === 'always' ? <BellRing size={13} aria-hidden="true" style={{ flex: 'none' }} /> : <BellOff size={13} aria-hidden="true" style={{ flex: 'none' }} />}
                    <span>{status}</span>
                  </span>
                </span>
                {r.kind === 'always' ? (
                  <button type="button" onClick={() => remove(r.peer)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto', minHeight: 44 }} aria-label={tr("Remove the exception for {name}", { name })}>
                    {tr("Remove")}
                  </button>
                ) : (
                  <button type="button" onClick={() => unmute(r.peer)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto', minHeight: 44 }} aria-label={tr("Unmute {name}", { name })}>
                    {tr("Unmute")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="ld-btn ld-btn--secondary" onClick={() => setAdding(true)} data-testid="notify-exceptions-add-open">
        <Plus size={16} aria-hidden="true" />{tr("Add an exception")}
      </button>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><BellRing size={16} aria-hidden="true" /></span>
        <span>
          {doNotDisturb ? tr("Do not disturb is on: only the chats that always notify alert you about messages now.") + ' ' : ''}
          {tr("A muted chat stays silent. Exceptions reach your other devices; our server does not see them.")}
        </span>
      </div>
    </div>
  );
}
