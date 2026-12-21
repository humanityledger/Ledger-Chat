'use client';

/**
 * Design 053 (15 Dec 2026): the muted chats, from Settings › Notifications. One row per muted chat
 * with until when, and "Unmute" beside it (not hidden behind hover or a swipe). Same store as the
 * chat list (lib/chat/mute.ts): `muted:<peer>` and `muteuntil:<peer>` in the account's device store,
 * synced to the person's other devices; the chat list follows through the device-sync event.
 *
 * Not from the board: nothing. Its "Until Monday" style labels come from the stored end
 * (lib/chat/muted-list.ts); a mute made with "Always" says so.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BellOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale, useT } from '@/lib/i18n/client';
import { DEVICE_SYNC_EVENT, getDeviceStore, getSynced, setSynced } from '@/lib/sync/runtime';
import { resolveContactName } from '@/lib/wallet/localAddressBook';
import { getPeerProfile } from '@/lib/chat/peerProfiles';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { mutedRows, muteUntilLabel, type MutedRow } from '@/lib/chat/muted-list';

const ADDRESS = /^0x[0-9a-f]{40}$/i;

function readRows(account: string): MutedRow[] {
  const store = account ? getDeviceStore(account) : null;
  if (store) return mutedRows(store.peersWhere('muted'), (p) => getSynced(account, `muteuntil:${p}`));
  // No device store (no account yet): the legacy keys the chat list falls back to.
  const peers: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('ledger_muted_')) peers.push(k.slice('ledger_muted_'.length));
    }
  } catch { /* storage blocked */ }
  return mutedRows(peers, (p) => { try { const v = localStorage.getItem(`ledger_muteuntil_${p}`); return v ? Number(v) : undefined; } catch { return undefined; } });
}

export function MutedChatsSheet({ account, onClose }: { account: string; onClose: () => void }) {
  const tr = useT();
  const locale = useLocale();
  const [rows, setRows] = useState<MutedRow[] | null>(null);

  const refresh = useCallback(() => setRows(readRows(account)), [account]);
  useEffect(() => {
    refresh();
    const me = account.toLowerCase();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<{ account: string; keys: string[] }>).detail;
      if (d?.account === me && d.keys.some((k) => k.startsWith('muted:') || k.startsWith('muteuntil:'))) refresh();
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [account, refresh]);

  // The same change as "Unmute" in the chat (applyMute in LedgerChatV2).
  const unmute = (peer: string) => {
    if (account && getDeviceStore(account)) {
      setSynced(account, { [`muted:${peer}`]: null, [`muteuntil:${peer}`]: null });
    } else {
      try { localStorage.removeItem(`ledger_muted_${peer}`); localStorage.removeItem(`ledger_muteuntil_${peer}`); } catch { /* storage blocked */ }
    }
    setRows((prev) => (prev ?? []).filter((r) => r.peer !== peer));
    toast.success(tr("Unmuted"));
  };

  const nameOf = (peer: string) => {
    const saved = account ? resolveContactName(account, peer) : null;
    const profile = getPeerProfile(peer)?.displayName;
    if (saved) return saved;
    if (profile) return profile;
    return ADDRESS.test(peer) ? `${peer.slice(0, 6)}…${peer.slice(-4)}` : tr("Group chat");
  };

  const count = rows?.length ?? 0;
  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="muted-list">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="ld-title">{tr("Muted chats")}</h3>
          {rows && rows.length > 0 ? <p className="ld-small">{count === 1 ? tr("1 chat") : tr("{count} chats", { count })}</p> : null}
        </div>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} aria-hidden="true" /></button>
      </div>
      {rows === null ? (
        <p className="ld-meta text-center py-8" role="status">{tr("Loading…")}</p>
      ) : rows.length === 0 ? (
        <div className="py-8 flex flex-col items-center gap-2 text-center">
          <BellOff size={32} className="text-[var(--ld-text-3)]" aria-hidden="true" />
          <p className="ld-title">{tr("No muted chats")}</p>
          <p className="ld-meta max-w-[300px]">{tr("Mute a chat from its info or by swiping it in the list.")}</p>
        </div>
      ) : (
        <ul className="ld-card list-none m-0 p-0 max-h-[360px] overflow-y-auto">
          {rows.map((r) => {
            const label = muteUntilLabel(r.until, Date.now(), locale);
            const name = nameOf(r.peer);
            return (
              <li key={r.peer} className="ld-row">
                <span className="ld-row__icon"><UserAvatar address={r.peer} size={40} /></span>
                <span className="ld-row__text">
                  <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{name}</span>
                  <span className="ld-small block">{'params' in label ? tr(label.key, label.params) : tr(label.key)}</span>
                </span>
                <button type="button" onClick={() => unmute(r.peer)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto', minHeight: 44 }} aria-label={tr("Unmute {name}", { name })}>
                  {tr("Unmute")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><BellOff size={16} aria-hidden="true" /></span>
        <span>{tr("A muted chat does not alert you. Its messages still arrive, and the change reaches your other devices.")}</span>
      </div>
    </div>
  );
}
