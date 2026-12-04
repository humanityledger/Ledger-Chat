'use client';
import React, { useState } from 'react';
import {
  Phone, Video, Star, PhoneIncoming, PhoneOutgoing, PhoneMissed, Lock, Plus, MessageCircle, CalendarPlus,
} from 'lucide-react';
import { PeerAvatar, SectionLabel, EmptyState, PrimaryButton, IconButton, SearchField, Sheet, shortAddr } from './ui/kit';
import { describeCountdown, describeMeetingTime, meetingPhase, type StoredMeeting } from '@/lib/chat/meeting';
import { useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { prefetchVerifiedNames, useVerifiedNamesVersion, verifiedNameOf } from '@/lib/personhood/verified-names';
import { syncLocal } from '@/lib/sync/syncBridge';
import { ScrollRow } from '@/components/shared/ScrollRow';

interface CallRecord {
  id: string;
  peerAddress: string;
  peerName?: string;
  type: 'voice' | 'video';
  direction: 'incoming' | 'outgoing';
  missed?: boolean;
  duration?: number;
  timestamp: number;
}

interface Contact {
  peerAddress: string;
  name?: string;
}

interface LedgerCallsTabProps {
  callHistory: CallRecord[];
  myAddress: string;
  contacts: Contact[];
  onStartCall: (address: string, type: 'voice' | 'video') => void;
  onOpenChat: (address: string) => void;
  onNew: () => void;
  onSchedule: () => void;
  onKeypad: () => void;
  onFavorites: () => void;
  /** Scheduled calls on this device that have not ended (lib/chat/meeting.ts). */
  upcoming?: StoredMeeting[];
  onJoinMeeting?: (m: StoredMeeting) => void;
  /** Opens the chat with this person and the Schedule a call sheet. */
  onScheduleCall?: (address: string) => void;
}

const formatDuration = (seconds: number) => {
  if (seconds < 60) return `${seconds} s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

const formatTime = (ts: number) => {
  const d = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= startOfToday) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (ts >= startOfToday - 86400000) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const getFavorites = (): string[] => {
  try { return JSON.parse(localStorage.getItem('ledger_call_favorites') || '[]'); } catch { return []; }
};
const saveFavorites = (favs: string[]) => {
  try { localStorage.setItem('ledger_call_favorites', JSON.stringify(favs)); } catch {}
};

export const LedgerCallsTab: React.FC<LedgerCallsTabProps> = ({ callHistory, myAddress, contacts, onStartCall, onOpenChat, upcoming = [], onJoinMeeting, onScheduleCall }) => {
  const t = useT();
  const [showNewCall, setShowNewCall] = useState(false);
  // The contact sheet serves both "New call" and "Schedule a call".
  const [pickFor, setPickFor] = useState<'call' | 'schedule'>('call');
  const [contactSearch, setContactSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>(getFavorites);

  React.useEffect(() => {
    const onSync = () => setFavorites(getFavorites());
    window.addEventListener('hl:device-sync', onSync);
    return () => window.removeEventListener('hl:device-sync', onSync);
  }, []);

  // A person verified with ZKPassport is shown with the name of their document (the gold tick).
  useVerifiedNamesVersion();
  React.useEffect(() => { prefetchVerifiedNames([...contacts.map((c) => c.peerAddress), ...callHistory.map((c) => c.peerAddress)]); }, [contacts, callHistory]);
  const nameOf = (addr: string, fallback?: string) =>
    verifiedNameOf(addr) || fallback || contacts.find(c => c.peerAddress.toLowerCase() === addr.toLowerCase())?.name || shortAddr(addr);

  const q = contactSearch.trim().toLowerCase();
  const filteredContacts = contacts.filter(c => !q || c.name?.toLowerCase().includes(q) || c.peerAddress.toLowerCase().includes(q));
  const favoriteContacts = contacts.filter(c => favorites.includes(c.peerAddress.toLowerCase()));

  const toggleFavorite = (addr: string) => {
    const key = addr.toLowerCase();
    const added = !favorites.includes(key);
    const next = added ? [...favorites, key] : favorites.filter(f => f !== key);
    setFavorites(next);
    saveFavorites(next);
    if (myAddress) syncLocal(myAddress, { [`callfav:${key}`]: added ? true : null });
  };

  return (
    <div className="flex-1 overflow-y-auto flex flex-col bg-transparent">
      <div className="px-4 pt-3 pb-1 flex flex-col">
        <button
          type="button"
          onClick={() => { setPickFor('call'); setShowNewCall(true); }}
          className="lg-pill w-full flex items-center gap-3 px-3 py-2.5 rounded-[18px] transition text-left"
        >
          <span className="w-11 h-11 rounded-full bg-[#15171c] lg-ink text-white flex items-center justify-center shrink-0" aria-hidden="true">
            <Plus size={20} strokeWidth={2} />
          </span>
          <span className="text-[15.5px] font-medium text-[#15171c]">{t("New call")}</span>
        </button>
        {onScheduleCall && (
          <button
            type="button"
            onClick={() => { setPickFor('schedule'); setShowNewCall(true); }}
            className="lg-pill w-full flex items-center gap-3 px-3 py-2.5 rounded-[18px] transition text-left"
          >
            <span className="w-11 h-11 rounded-full lg-tile text-[#15171c] flex items-center justify-center shrink-0" aria-hidden="true">
              <CalendarPlus size={19} strokeWidth={1.9} />
            </span>
            <span className="text-[15.5px] font-medium text-[#15171c]">{t("Schedule a call")}</span>
          </button>
        )}
      </div>

      {upcoming.length > 0 && (
        <>
          <SectionLabel>{t("Upcoming")}</SectionLabel>
          <ul className="px-2">
            {upcoming.map((m) => {
              const phase = meetingPhase(m.invite);
              const canJoin = phase === 'joinable' || phase === 'live';
              return (
                <li key={`${m.peer}-${m.invite.id}`}>
                  <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#f7f8fa] transition-colors">
                    <button type="button" onClick={() => onOpenChat(m.peer)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                      <span className="w-11 h-11 rounded-full lg-tile text-[#15171c] flex items-center justify-center shrink-0" aria-hidden="true">
                        {m.invite.kind === 'video' ? <Video size={18} strokeWidth={1.8} /> : <Phone size={18} strokeWidth={1.8} />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15.5px] font-medium text-[#15171c] truncate">{m.invite.title}</span>
                        <span className="block mt-0.5 text-[13.5px] text-[#727a88] truncate">
                          {nameOf(m.peer)}<GoldTickFor address={m.peer} size={12} className="ml-1" />, {t(describeMeetingTime(m.invite))}
                        </span>
                      </span>
                    </button>
                    {canJoin && onJoinMeeting ? (
                      <button type="button" onClick={() => onJoinMeeting(m)} className="icon-btn h-9 px-4 rounded-full bg-[#12a150] hover:bg-[#0f8a44] text-white text-[13.5px] font-semibold shrink-0">
                        {t("Join")}
                      </button>
                    ) : (
                      <span className="text-[13px] text-[#a3a9b4] shrink-0">{t(describeCountdown(m.invite))}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {favoriteContacts.length > 0 && (
        <>
          <SectionLabel>{t("Favourites")}</SectionLabel>
          {/* shrink-0: this row scrolls sideways, so its min-height is 0 and, inside the tab's vertical
              scroller, a long call list squeezed it to a sliver (3 Dec 2026). */}
          <ScrollRow className="shrink-0" rowClassName="gap-4 px-4 pt-1 pb-2" ariaLabel={t("Favourites")} testId="call-favourites">
            {favoriteContacts.map(c => (
              <button
                type="button"
                key={c.peerAddress}
                onClick={() => onStartCall(c.peerAddress, 'voice')}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16"
                aria-label={t("Call {value}", { value: c.name || shortAddr(c.peerAddress) })}
              >
                <PeerAvatar address={c.peerAddress} name={c.name} size={52} />
                <span className="text-[12.5px] text-[#15171c] max-w-full inline-flex items-center gap-1 min-w-0"><span className="truncate">{nameOf(c.peerAddress, c.name)}</span><GoldTickFor address={c.peerAddress} size={12} /></span>
              </button>
            ))}
          </ScrollRow>
        </>
      )}

      <SectionLabel>{t("Recent")}</SectionLabel>
      {callHistory.length === 0 ? (
        <EmptyState
          icon={<Phone size={20} strokeWidth={1.8} />}
          title={t("No calls yet")}
          text={t("Calls you make and receive will show up here.")}
          action={<PrimaryButton onClick={() => { setPickFor('call'); setShowNewCall(true); }}>{t("Start a call")}</PrimaryButton>}
        />
      ) : (
        <ul className="px-2">
          {callHistory.map(call => {
            const video = call.type === 'video';
            const label = call.missed
              ? (video ? t("Missed video call") : t("Missed call"))
              : call.direction === 'incoming'
                ? (video ? t("Incoming video call") : t("Incoming call"))
                : (video ? t("Outgoing video call") : t("Outgoing call"));
            const DirIcon = call.missed ? PhoneMissed : call.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
            return (
              <li key={call.id}>
                <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#f7f8fa] transition-colors">
                  <button type="button" onClick={() => onOpenChat(call.peerAddress)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                    <PeerAvatar address={call.peerAddress} name={call.peerName} size={44} />
                    <span className="flex-1 min-w-0">
                      <span className={`flex items-center gap-1 text-[15.5px] font-medium min-w-0 ${call.missed ? 'text-[#d93036]' : 'text-[#15171c]'}`}>
                        <span className="truncate">{nameOf(call.peerAddress, call.peerName)}</span>
                        <GoldTickFor address={call.peerAddress} size={15} />
                      </span>
                      <span className="flex items-center gap-1.5 mt-0.5 text-[13.5px] text-[#727a88] min-w-0">
                        <DirIcon size={13} strokeWidth={2} className={call.missed ? 'text-[#d93036]' : 'text-[#727a88]'} aria-hidden="true" />
                        <span className="truncate">
                          {label}
                          {call.duration ? <span className="tabular-nums">, {formatDuration(call.duration)}</span> : null}
                        </span>
                      </span>
                    </span>
                  </button>
                  <span className="text-[13px] text-[#a3a9b4] tabular-nums shrink-0">{formatTime(call.timestamp)}</span>
                  <IconButton
                    label={call.type === 'video' ? t("Video call") : t("Voice call")}
                    onClick={() => onStartCall(call.peerAddress, call.type)}
                  >
                    {call.type === 'video' ? <Video size={18} strokeWidth={1.8} /> : <Phone size={18} strokeWidth={1.8} />}
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-auto px-4 py-6 flex items-center justify-center gap-1.5 text-[13px] text-[#a3a9b4]">
        <Lock size={12} strokeWidth={2} aria-hidden="true" />{" "}{t("Calls are encrypted end to end")}
      </p>

      <Sheet open={showNewCall} onClose={() => setShowNewCall(false)} title={pickFor === 'schedule' ? t("Schedule a call") : t("New call")} subtitle={pickFor === 'schedule' ? t("Choose who to invite") : undefined}>
        <div className="px-4 pb-2">
          <SearchField value={contactSearch} onChange={setContactSearch} placeholder={t("Search contacts")} autoFocus />
        </div>
        {filteredContacts.length === 0 ? (
          <EmptyState
            icon={<MessageCircle size={20} strokeWidth={1.8} />}
            title={contacts.length === 0 ? t("No contacts yet") : t("No matches")}
            text={contacts.length === 0 ? t("Send someone a message first, then you can call them from here.") : t("Try another name or address.")}
          />
        ) : (
          <ul className="px-2 pb-3">
            {filteredContacts.map(c => {
              const fav = favorites.includes(c.peerAddress.toLowerCase());
              return (
                <li key={c.peerAddress} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#f7f8fa]">
                  <PeerAvatar address={c.peerAddress} name={c.name} size={42} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1 text-[15px] font-medium text-[#15171c] min-w-0"><span className="truncate">{nameOf(c.peerAddress, c.name)}</span><GoldTickFor address={c.peerAddress} size={15} /></span>
                    <span className="block text-[13px] text-[#727a88] truncate tabular-nums">{shortAddr(c.peerAddress)}</span>
                  </span>
                  {pickFor === 'schedule' && onScheduleCall ? (
                    <PrimaryButton onClick={() => { onScheduleCall(c.peerAddress); setShowNewCall(false); }} className="h-9 px-4 text-[13.5px]">
                      {t("Choose")}
                    </PrimaryButton>
                  ) : (<>
                  <IconButton label={t("Message")} onClick={() => { onOpenChat(c.peerAddress); setShowNewCall(false); }}>
                    <MessageCircle size={18} strokeWidth={1.8} />
                  </IconButton>
                  <IconButton label={t("Voice call")} onClick={() => { onStartCall(c.peerAddress, 'voice'); setShowNewCall(false); }}>
                    <Phone size={18} strokeWidth={1.8} />
                  </IconButton>
                  <IconButton label={t("Video call")} onClick={() => { onStartCall(c.peerAddress, 'video'); setShowNewCall(false); }}>
                    <Video size={18} strokeWidth={1.8} />
                  </IconButton>
                  <IconButton label={fav ? t("Remove from favourites") : t("Add to favourites")} onClick={() => toggleFavorite(c.peerAddress)} aria-pressed={fav}>
                    <Star size={18} strokeWidth={1.8} className={fav ? 'fill-[#15171c]' : 'text-[#a3a9b4]'} />
                  </IconButton>
                  </>)}
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
    </div>
  );
};
