'use client';
/**
 * Design 054 «New chat» (26 Dec 2026; the operator chose form B of docs/plan/fichas/054-nuevo-chat.md).
 * Every «New chat» (the More menu, the desktop button, ChatPickPane and FirstSyncPanel) opens this
 * sheet; the list search stays for searching, and Ctrl/⌘ K still goes to it (045).
 *
 *   Back · «New chat»            LdHeader, one h1; Escape, the scrim and the phone's back close it
 *   field                        filters your contacts on this device (lib/chat/new-chat.ts)
 *   «Message …»                  an exact @username, a Ledger Chat link or an address: the same row
 *                                and the same function as the list search had
 *   «Search Ledger Chat»         opens «Add a contact» (184) with what you typed; only then does the
 *                                text reach our server, as before
 *   New community · Scan a code  the sheets that already exist
 *   Contacts                     A to Z; «Verified person» only next to the gold tick
 *
 * Not from the board: «New group» (no screen creates a chat group; 104 and 105 were retired on
 * 16-12-2026) and «Persona verificada» under every row (only where the gold tick backs it).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign, ChevronRight, QrCode, ScanQrCode, Search, Users, Wallet, WifiOff } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdHeader } from '@/components/ledger-ds';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTick } from '@/components/personhood/GoldTick';
import { useVerifiedNamesVersion, verifiedNameOf } from '@/lib/personhood/verified-names';
import { shortAddress } from '@/lib/ui/format';
import type { SavedContact } from '@/lib/chat/contacts-list';
import { filterNewChatContacts, startTarget } from '@/lib/chat/new-chat';

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

export function NewChatSheet({
  contacts,
  verifiedName = verifiedNameOf,
  starting = false,
  onOpenContact,
  onStart,
  onSearchNetwork,
  onNewCommunity,
  onScan,
  onClose,
}: {
  contacts: readonly SavedContact[];
  /** Who carries the gold tick; the harness passes its fixtures. */
  verifiedName?: (address: string) => string | null | undefined;
  /** A chat is being opened from a @username, a link or an address. */
  starting?: boolean;
  onOpenContact: (peer: string) => void;
  /** Opens the chat the typed @username, link or address points to (LedgerChatV2's start function). */
  onStart: (text: string) => void;
  /** «Add a contact» (184) with the text typed so far. */
  onSearchNetwork: (query: string) => void;
  onNewCommunity: () => void;
  onScan: () => void;
  onClose: () => void;
}) {
  const tr = useT();
  const online = useOnline();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useVerifiedNamesVersion();

  // Typing is still the first thing: the field takes the focus when the sheet opens.
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rows = useMemo(() => filterNewChatContacts(contacts, query, verifiedName), [contacts, query, verifiedName]);
  const target = startTarget(query);
  const hasContacts = contacts.length > 0;
  const q = query.trim();

  return (
    <div className="lg-scrim fixed inset-0 z-[100000] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("New chat")}
        data-testid="new-chat-sheet"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg lg-sheet rounded-t-[24px] sm:rounded-[24px] overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh]"
      >
        <LdHeader title={tr("New chat")} onBack={onClose} backLabel={tr("Back")} />

        <div className="px-4 pb-3 flex flex-col gap-3" style={{ borderBottom: '1px solid var(--ld-divider)' }}>
          <label htmlFor="new-chat-query" className="sr-only">{tr("Username or name")}</label>
          <div className="flex items-center h-12 px-3 gap-2 rounded-[10px] border bg-[var(--ld-surface)]" style={{ borderColor: 'var(--ld-control-line)' }}>
            <Search size={18} aria-hidden="true" style={{ color: 'var(--ld-text-3)' }} className="shrink-0" />
            <input
              id="new-chat-query"
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && target && online && !starting) onStart(q); }}
              placeholder={tr("Username or name")}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="flex-1 min-w-0 bg-transparent outline-none ld-body"
              style={{ color: 'var(--ld-ink)' }}
            />
          </div>
          {!online && (
            <p className="ld-meta flex items-center gap-1.5" role="status" data-testid="new-chat-offline">
              <WifiOff size={14} aria-hidden="true" />
              {tr("You are offline. Your contacts still filter here; opening someone new or searching Ledger Chat needs a connection.")}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3">
          {target && (
            <button
              type="button"
              onClick={() => onStart(q)}
              disabled={starting || !online}
              data-testid="new-chat-start"
              className="ld-card w-full flex items-center gap-3 px-3 min-h-[56px] text-left disabled:opacity-60"
            >
              <span className="w-8 h-8 rounded-full grid place-items-center shrink-0" style={{ background: 'var(--ld-ink)', color: 'var(--ld-surface)' }} aria-hidden="true">
                {target.kind === 'link' ? <QrCode size={15} strokeWidth={2} /> : target.kind === 'address' ? <Wallet size={15} strokeWidth={2} /> : <AtSign size={15} strokeWidth={2} />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block ld-body truncate" style={{ fontWeight: 600, color: 'var(--ld-ink)' }}>
                  {starting ? tr("Opening…") : target.kind === 'link' ? tr("Open this Ledger Chat link") : target.kind === 'address' ? tr("Message {name}", { name: shortAddress(target.address) }) : tr("Message @{username}", { username: target.username })}
                </span>
                <span className="block ld-meta">{target.kind === 'username' ? tr("Exact username, unique to one person") : target.kind === 'link' ? tr("Opens the chat its owner shared") : tr("Wallet address")}</span>
              </span>
            </button>
          )}

          <div className="ld-card" data-testid="new-chat-actions">
            <button type="button" onClick={() => onSearchNetwork(q)} disabled={!online} className="ld-row w-full text-left disabled:opacity-60" data-testid="new-chat-search-network">
              <span className="w-9 h-9 rounded-full grid place-items-center shrink-0" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }} aria-hidden="true"><Search size={17} strokeWidth={1.9} /></span>
              <span className="flex-1 min-w-0">
                <span className="block ld-body" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>{tr("Search Ledger Chat")}</span>
                <span className="block ld-meta">{tr("Looks up @usernames and addresses on our server. Filtering your contacts stays on this device.")}</span>
              </span>
              <ChevronRight size={16} strokeWidth={1.9} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
            </button>
            <button type="button" onClick={onNewCommunity} className="ld-row w-full text-left" data-testid="new-chat-new-community">
              <span className="w-9 h-9 rounded-full grid place-items-center shrink-0" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }} aria-hidden="true"><Users size={17} strokeWidth={1.9} /></span>
              <span className="flex-1 min-w-0 block ld-body" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>{tr("New community")}</span>
              <ChevronRight size={16} strokeWidth={1.9} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
            </button>
            <button type="button" onClick={onScan} className="ld-row w-full text-left" data-testid="new-chat-scan">
              <span className="w-9 h-9 rounded-full grid place-items-center shrink-0" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }} aria-hidden="true"><ScanQrCode size={17} strokeWidth={1.9} /></span>
              <span className="flex-1 min-w-0 block ld-body" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>{tr("Scan a code")}</span>
              <ChevronRight size={16} strokeWidth={1.9} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
            </button>
          </div>

          <section aria-labelledby="new-chat-contacts" data-testid="new-chat-contacts">
            <h3 id="new-chat-contacts" className="ld-label pt-1 pb-1.5">{tr("Contacts")}</h3>
            {!hasContacts ? (
              <p className="ld-meta" data-testid="new-chat-no-contacts">{tr("You have no contacts yet. Search Ledger Chat to find someone by @username.")}</p>
            ) : rows.length === 0 ? (
              <p className="ld-meta" data-testid="new-chat-no-match">{tr("No contact matches \"{query}\".", { query: q })}</p>
            ) : (
              <ul className="ld-card list-none m-0 p-0 overflow-hidden">
                {rows.map((c, i) => (
                  <li key={c.peerAddress}>
                    <button
                      type="button"
                      onClick={() => onOpenContact(c.peerAddress)}
                      className="w-full min-h-[64px] px-3 py-2.5 flex items-center gap-3 text-left active:bg-[var(--ld-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ld-ink)]"
                      style={i > 0 ? { borderTop: '1px solid var(--ld-divider)' } : undefined}
                    >
                      <UserAvatar address={c.peerAddress} size={44} />
                      <span className="flex-1 min-w-0">
                        <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>
                          <span className="truncate">{c.name && !c.name.startsWith('0x') ? c.name : shortAddress(c.peerAddress)}</span>
                          {c.verified ? <GoldTick size={15} /> : null}
                        </span>
                        <span className="ld-meta block tabular-nums truncate">{c.verified ? tr("Verified person") : shortAddress(c.peerAddress)}</span>
                      </span>
                      <ChevronRight size={16} strokeWidth={1.9} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
