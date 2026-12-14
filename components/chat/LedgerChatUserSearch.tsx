"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, UserPlus, MapPin, Check, Clock, MessageCircle, AlertCircle, UserX } from 'lucide-react';
import { getLocalContacts, saveLocalContact } from '@/lib/wallet/localAddressBook';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { setPeerProfile } from '@/lib/chat/peerProfiles';
import { GoldTickFor } from '@/components/personhood/GoldTick';

interface LedgerChatUserSearchProps {
  myAddress: string;
  onClose: () => void;
  onAddContact: (address: string) => void;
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

const TIER_BADGE: Record<string, { label: string; color: string }> = {
  GENESIS:    { label: 'Genesis',    color: 'text-purple-600 bg-purple-50 border-purple-200' },
  SOVEREIGN:  { label: 'Sovereign',  color: 'text-indigo-600 bg-indigo-50 border-indigo-200' },
  AMBASSADOR: { label: 'Ambassador', color: 'text-amber-600 bg-amber-50 border-amber-200' },
  PRO:        { label: 'Pro',        color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  EXPLORER:   { label: 'Explorer',   color: 'text-gray-500 bg-gray-50 border-gray-200' },
};

export function LedgerChatUserSearch({ myAddress, onClose, onAddContact }: LedgerChatUserSearchProps) {
  const t = useT();
  const [query, setQuery] = useState('');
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
        toast.error(res.status === 403 ? t("This user is unavailable.") : (data.error || t("Could not send request")));
        setRequestStatuses(prev => ({ ...prev, [addr]: 'none' }));
        return;
      }

      const chosenName = user.nickname || user.name || (user.address.slice(0, 6) + '…' + user.address.slice(-4));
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

  const tierInfo = (tier?: string) => TIER_BADGE[tier ?? 'EXPLORER'] ?? TIER_BADGE.EXPLORER;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="lg-scrim fixed inset-0 z-[100000] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg lg-sheet rounded-[32px] overflow-hidden flex flex-col max-h-[80vh]"
      >
        {/* Header Search Bar */}
        <div className="p-6 border-b border-black/5 bg-[#f9f9fb] flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-black">{t("Find People")}</h2>
              <p className="text-[12px] text-[#5b606b] mt-0.5">{t("Search by @username or 0x wallet address")}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-black/5 rounded-full transition-colors">
              <X size={20} className="text-[#5b606b]" />
            </button>
          </div>

          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#15171c]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("@username or 0x address...")}
              className="w-full bg-white border-2 border-[#15171c] focus:border-[#15171c] rounded-2xl py-3.5 pl-11 pr-4 text-[16px] font-semibold text-black outline-none transition shadow-sm placeholder:font-normal placeholder:text-[#5b606b]"
            />
            {query.length > 0 && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-black/5 transition-colors"
              >
                <X size={14} className="text-[#5b606b]" />
              </button>
            )}
          </div>
        </div>

        {/* Results Area */}
        <div className="flex-1 overflow-y-auto bg-white min-h-[280px]">
          <AnimatePresence mode="wait">
            {isSearching ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center gap-4 text-[#15171c] p-8"
              >
                <div className="icon-btn w-8 h-8 border-4 border-[#15171c] border-t-[#25D366] rounded-full animate-spin" />
                <p className="text-[13px] font-semibold text-[#5b606b]">{t("Searching network...")}</p>
              </motion.div>
            ) : error ? (
              <motion.div
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center"
              >
                <AlertCircle size={28} strokeWidth={1.75} className="text-[#d93036]" aria-hidden="true" />
                <p className="text-[13px] font-medium text-[#d93036]">{error}</p>
              </motion.div>
            ) : query.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center gap-3 text-[#5b606b] p-8 text-center"
              >
                <Search size={44} className="opacity-20" />
                <p className="text-[14px] font-medium">{t("Type a name or address to search the network.")}</p>
                <p className="text-[12px] text-[#5b606b]">{t("You can search with {0} or paste a wallet address.", { 0: <strong className="font-semibold">{t("@username")}</strong> })}</p>
              </motion.div>
            ) : results.length === 0 ? (
              <motion.div
                key="no-results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center"
              >
                <UserX size={28} strokeWidth={1.75} className="text-[#5b606b]" aria-hidden="true" />
                <p className="text-[14px] font-medium text-[#5b606b]">{t("No users found for \"{0}\"", { 0: <strong>{query}</strong> })}</p>
                <p className="text-[12px] text-[#5b606b]">{t("Try searching by wallet address (0x...) or exact username.")}</p>
              </motion.div>
            ) : (
              <motion.div
                key="results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="p-4 space-y-2"
              >
                {results.map(user => {
                  const tier = tierInfo(user.tier);
                  const addr = user.address.toLowerCase();
                  const reqStatus = requestStatuses[addr] ?? 'none';

                  return (
                    <div
                      key={user.address}
                      className="flex items-center justify-between p-4 rounded-2xl border border-black/[0.06] hover:border-[#15171c] hover:bg-[#eff1f4] transition group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar address={user.address} photo={user.avatarUrl || user.avatar || undefined} size={44} />
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[15px] font-semibold text-black truncate">{user.name}</span>
                            {/* The gold tick (ZKPassport), as everywhere else. */}
                            <GoldTickFor address={user.address} size={15} />
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {user.username ? (
                              <span className="text-[12.5px] text-[#5b606b] truncate">@{user.username}{user.exact ? t(" · exact match") : ''}</span>
                            ) : (
                              <span className="text-[12.5px] text-[#5b606b] tabular-nums">{user.address.slice(0, 6)}…{user.address.slice(-4)}</span>
                            )}
                            {user.country && user.country !== 'Unknown' && (
                              <span className="flex items-center gap-0.5 text-[12.5px] text-[#5b606b]">
                                <MapPin size={9} />
                                {user.country}
                              </span>
                            )}
                            <span className={`text-[12px] font-semibold px-1.5 py-0.5 rounded border ${tier.color}`}>
                              {t(tier.label)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Dynamic action button */}
                      {reqStatus === 'accepted' ? (
                        <button
                          onClick={() => {
                            const chosenName = user.nickname || user.name || (user.address.slice(0, 6) + '…' + user.address.slice(-4));
                            saveLocalContact(myAddress, { peerAddress: user.address.toLowerCase(), name: chosenName, avatar: user.avatarUrl || user.avatar || '' });
                            setPeerProfile(user.address.toLowerCase(), { avatarUrl: user.avatarUrl || user.avatar || '', displayName: chosenName });
                            try {
                              localStorage.setItem(`peer_profile_${user.address.toLowerCase()}`, JSON.stringify({ displayName: chosenName, avatarUrl: user.avatarUrl || user.avatar || '' }));
                            } catch {}
                            onAddContact(user.address);
                            onClose();
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-[#30d158] text-white rounded-full font-semibold text-[12px] shadow-sm shrink-0 ml-2"
                        >
                          <MessageCircle size={14} />
                          <span>{t("Message")}</span>
                        </button>
                      ) : reqStatus === 'pending' ? (
                        <div className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-100 text-zinc-500 rounded-full font-semibold text-[12px] shrink-0 ml-2">
                          <Clock size={14} />
                          <span>{t("Pending")}</span>
                        </div>
                      ) : reqStatus === 'sending' ? (
                        <div className="flex items-center gap-1.5 px-3.5 py-2 lg-recessed text-[#15171c] rounded-full font-semibold text-[12px] shrink-0 ml-2">
                          <div className="w-3 h-3 border-2 border-[#15171c] border-t-[#25D366] rounded-full animate-spin" />
                          <span>{t("Sending...")}</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleSendRequest(user)}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-[#15171c] lg-ink hover:bg-emerald-600 text-white rounded-full font-semibold text-[12px] transition-colors shadow-sm shrink-0 ml-2"
                        >
                          <UserPlus size={14} />
                          <span>{t("Connect")}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}

