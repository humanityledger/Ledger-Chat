"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, X, UserPlus, MessageCircle, AlertCircle, UserX, ScanQrCode, QrCode } from 'lucide-react';
import { getLocalContacts, saveLocalContact } from '@/lib/wallet/localAddressBook';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { setPeerProfile } from '@/lib/chat/peerProfiles';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { LdCard, LdNote, LdRow, LdSection, LdStatus } from '@/components/ledger-ds';
import { profileNameOrNull } from '@/lib/chat/chat-list';

interface LedgerChatUserSearchProps {
  myAddress: string;
  onClose: () => void;
  onAddContact: (address: string) => void;
  /** "Other ways" (board 184): open the code scanner, or your own QR code and link. Rows show only when given. */
  onScan?: () => void;
  onShareLink?: () => void;
  /** Design 054: what was typed in the New chat sheet before «Search Ledger Chat». */
  initialQuery?: string;
}

interface SearchUser {
  address: string;
  nickname: string;
  /** The unique username, when the person has one (lib/chat/usernames.ts). */
  username?: string | null;
  /** True for the account that owns exactly the username or address typed. */
  exact?: boolean;
  name: string;
  country: string;
  isVerified?: boolean;
  tier?: string;
  avatarUrl?: string;
  avatar?: string;
}

type RequestStatus = 'none' | 'sending' | 'pending' | 'accepted';

export function LedgerChatUserSearch({ myAddress, onClose, onAddContact, onScan, onShareLink, initialQuery = '' }: LedgerChatUserSearchProps) {
  const t = useT();
  const [query, setQuery] = useState(initialQuery.trim());
  const [results, setResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestStatuses, setRequestStatuses] = useState<Record<string, RequestStatus>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const performSearch = useCallback(async (q: string) => {
    if (!q) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    abortRef.current?.abort();
    abortRef.current = new AbortController();

    setIsSearching(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/chat/users/search?q=${encodeURIComponent(q)}`,
        { signal: abortRef.current.signal }
      );

      if (!res.ok) throw new Error('Search failed');

      const data = await res.json();
      // Filter out self
      const filtered = (data.users ?? []).filter(
        (u: SearchUser) => u.address.toLowerCase() !== myAddress?.toLowerCase()
      );
      setResults(filtered);
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setError(t("Search unavailable — check your connection."));
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }, [myAddress]);

  useEffect(() => {
    const timer = setTimeout(() => performSearch(query), 400);
    return () => clearTimeout(timer);
  }, [query, performSearch]);

  // Send a contact request (Instagram-style)
  const handleSendRequest = async (user: SearchUser) => {
    const addr = user.address.toLowerCase();
    setRequestStatuses(prev => ({ ...prev, [addr]: 'sending' }));

    try {
      const res = await fetch('/api/chat/contacts/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toAddress: addr }),
      });
      const data = await res.json();

      if (!res.ok) {
        // 403 = a block in either direction; the server never says which.
        toast.error(res.status === 403 ? t("This user is unavailable.") : serverWords(data?.error, t("Could not send request"), t));
        setRequestStatuses(prev => ({ ...prev, [addr]: 'none' }));
        return;
      }

      const chosenName = profileNameOrNull(user.nickname) ?? profileNameOrNull(user.name) ?? (user.address.slice(0, 6) + '…' + user.address.slice(-4)); // A18
      saveLocalContact(myAddress, { peerAddress: addr, name: chosenName, avatar: user.avatarUrl || user.avatar || '' });
      setPeerProfile(addr, { avatarUrl: user.avatarUrl || user.avatar || '', displayName: chosenName });
      try {
        localStorage.setItem(`peer_profile_${addr}`, JSON.stringify({ displayName: chosenName, avatarUrl: user.avatarUrl || user.avatar || '' }));
      } catch {}

      if (data.status === 'ALREADY_CONNECTED') {
        // Already contacts — open chat immediately
        onAddContact(addr);
        onClose();
        return;
      }

      if (data.status === 'SENT' || data.status === 'ALREADY_PENDING') {
        setRequestStatuses(prev => ({ ...prev, [addr]: 'pending' }));
        toast.success(data.status === 'ALREADY_PENDING'
          ? t("Request already sent — waiting for them to accept.")
          : t("Request sent to {value}!", { value: user.nickname || user.name })
        );
      }
    } catch {
      toast.error(t("Network error — please try again."));
      setRequestStatuses(prev => ({ ...prev, [addr]: 'none' }));
    }
  };

  // Design 184 (14 Dec 2026): the board's structure with the ld pieces. A state is an icon and a word
  // (LdStatus), nothing spins, and the actions do not depend on hover. Left out of the board: nothing
  // is invented; tier badges and country (always empty from the search route) are gone.
  const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  const openChat = (user: SearchUser) => {
    const chosenName = profileNameOrNull(user.nickname) ?? profileNameOrNull(user.name) ?? shortAddr(user.address); // A18
    saveLocalContact(myAddress, { peerAddress: user.address.toLowerCase(), name: chosenName, avatar: user.avatarUrl || user.avatar || '' });
    setPeerProfile(user.address.toLowerCase(), { avatarUrl: user.avatarUrl || user.avatar || '', displayName: chosenName });
    try {
      localStorage.setItem(`peer_profile_${user.address.toLowerCase()}`, JSON.stringify({ displayName: chosenName, avatarUrl: user.avatarUrl || user.avatar || '' }));
    } catch {}
    onAddContact(user.address);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="lg-scrim fixed inset-0 z-[100000] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-contact-title"
        data-testid="add-contact"
        initial={{ y: 12 }}
        animate={{ y: 0 }}
        exit={{ y: 12 }}
        transition={{ duration: 0.2 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg lg-sheet rounded-[24px] overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="px-4 pt-4 pb-3 flex flex-col gap-3" style={{ borderBottom: '1px solid var(--ld-divider)' }}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="add-contact-title" className="ld-title">{t("Add a contact")}</h2>
              <p className="ld-meta !mt-0.5">{t("Search by @username or 0x wallet address")}</p>
            </div>
            <button type="button" onClick={onClose} className="ld-icon-btn shrink-0" aria-label={t("Close")}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div>
            <label htmlFor="add-contact-query" className="ld-label block !mb-2">{t("Username")}</label>
            <div className="flex items-center h-12 px-3 gap-2 rounded-[10px] border bg-[var(--ld-surface)]" style={{ borderColor: 'var(--ld-control-line)' }}>
              <Search size={18} aria-hidden="true" style={{ color: 'var(--ld-text-3)' }} className="shrink-0" />
              <input
                id="add-contact-query"
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t("@username or 0x address...")}
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 bg-transparent outline-none ld-body"
                style={{ color: 'var(--ld-ink)', fontSize: 16 }}
              />
              {query.length > 0 && (
                <button type="button" onClick={() => setQuery('')} className="ld-icon-btn shrink-0 -mr-2" aria-label={t("Clear")}>
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3 min-h-[240px]">
          {isSearching ? (
            <p className="ld-meta text-center py-8" role="status">{t("Searching network...")}</p>
          ) : error ? (
            <p className="flex justify-center py-8" role="alert">
              <span className="ld-status ld-status--danger"><AlertCircle size={16} aria-hidden="true" />{error}</span>
            </p>
          ) : query.length === 0 ? (
            <div className="text-center py-6 px-2">
              <p className="ld-body" style={{ fontWeight: 500 }}>{t("Type a name or address to search the network.")}</p>
              <p className="ld-meta !mt-1">{t("You can search with {0} or paste a wallet address.", { 0: <strong className="font-semibold">{t("@username")}</strong> })}</p>
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-6 px-2" role="status">
              <UserX size={24} strokeWidth={1.75} aria-hidden="true" className="mx-auto mb-2" style={{ color: 'var(--ld-text-3)' }} />
              <p className="ld-body" style={{ fontWeight: 500 }}>{t("No users found for \"{0}\"", { 0: <strong>{query}</strong> })}</p>
              <p className="ld-meta !mt-1">{t("Try searching by wallet address (0x...) or exact username.")}</p>
            </div>
          ) : (
            <ul className="ld-card" data-testid="add-contact-results">
              {results.map(user => {
                const addr = user.address.toLowerCase();
                const reqStatus = requestStatuses[addr] ?? 'none';
                return (
                  <li key={user.address} className="ld-row">
                    <UserAvatar address={user.address} photo={user.avatarUrl || user.avatar || undefined} size={40} />
                    <span className="ld-row__text">
                      <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500 }}>
                        <span className="truncate">{user.name}</span>
                        {/* The gold tick (ZKPassport), as everywhere else. */}
                        <GoldTickFor address={user.address} size={15} />
                      </span>
                      <span className="ld-small flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {user.username
                          ? <span className="truncate">@{user.username}{user.exact ? t(" · exact match") : ''}</span>
                          : <span className="tabular-nums">{shortAddr(user.address)}</span>}
                        {user.isVerified
                          ? <LdStatus kind="ok">{t("Verified person")}</LdStatus>
                          : <LdStatus kind="muted">{t("Not verified")}</LdStatus>}
                      </span>
                    </span>
                    {reqStatus === 'accepted' ? (
                      <button type="button" onClick={() => openChat(user)} className="ld-btn ld-btn--secondary ld-btn--compact shrink-0">
                        <MessageCircle size={16} aria-hidden="true" />
                        {t("Message")}
                      </button>
                    ) : reqStatus === 'pending' ? (
                      <span className="shrink-0"><LdStatus kind="muted">{t("Request sent")}</LdStatus></span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSendRequest(user)}
                        disabled={reqStatus === 'sending'}
                        aria-busy={reqStatus === 'sending' || undefined}
                        className="ld-btn ld-btn--secondary ld-btn--compact shrink-0"
                      >
                        <UserPlus size={16} aria-hidden="true" />
                        {reqStatus === 'sending' ? t("Sending...") : t("Send request")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <LdNote icon="check">{t("Only people whose @username, name or address starts with what you type appear.")}</LdNote>

          {(onScan || onShareLink) && (
            <>
              <LdSection>{t("Other ways")}</LdSection>
              <LdCard>
                {onScan && <LdRow leading={<ScanQrCode size={18} aria-hidden="true" />} title={t("Scan a code")} onClick={onScan} />}
                {onShareLink && <LdRow leading={<QrCode size={18} aria-hidden="true" />} title={t("My QR code or link")} onClick={onShareLink} />}
              </LdCard>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
