'use client';
import React, { useState } from 'react';
import { GlassTabs } from '@/components/ui/GlassTabs';
import {
  Phone, Video, Star, PhoneIncoming, PhoneOutgoing, PhoneMissed, Lock, Plus, MessageCircle, CalendarPlus,
} from 'lucide-react';
import { PeerAvatar, SectionLabel, EmptyState, PrimaryButton, IconButton, SearchField, Sheet, shortAddr } from './ui/kit';
import { describeCountdown, describeMeetingTime, meetingPhase, type StoredMeeting } from '@/lib/chat/meeting';
import { useLocale, useT } from '@/lib/i18n/client';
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

const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(); };

/** Design 160: the time today, the weekday this week, the date before; in the app's language. */
const formatTime = (ts: number, locale: string, yesterday: string) => {
  const d = new Date(ts);
  const today = startOfToday();
  if (ts >= today) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (ts >= today - 86400000) return yesterday;
  if (ts >= today - 6 * 86400000) return d.toLocaleDateString(locale, { weekday: 'short' });
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
};

/** Design 160 groups the history by day: today, the last seven days, earlier. */
type CallGroup = 'today' | 'week' | 'earlier';
const groupOf = (ts: number): CallGroup => {
  const today = startOfToday();
  return ts >= today ? 'today' : ts >= today - 6 * 86400000 ? 'week' : 'earlier';
};

const getFavorites = (): string[] => {
  try { return JSON.parse(localStorage.getItem('ledger_call_favorites') || '[]'); } catch { return []; }
};
const saveFavorites = (favs: string[]) => {
  try { localStorage.setItem('ledger_call_favorites', JSON.stringify(favs)); } catch {}
};

export const LedgerCallsTab: React.FC<LedgerCallsTabProps> = ({ callHistory, myAddress, contacts, onStartCall, onOpenChat, upcoming = [], onJoinMeeting, onScheduleCall }) => {
  const t = useT();
  const locale = useLocale();
  const [show, setShow] = useState<'all' | 'missed'>('all');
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
          <span className="w-11 h-11 rounded-full bg-[#141900] lg-ink text-white flex items-center justify-center shrink-0" aria-hidden="true">
            <Plus size={20} strokeWidth={2} />
          </span>
          <span className="text-[15.5px] font-medium text-[#141900]">{t("New call")}</span>
        </button>
        {onScheduleCall && (
          <button
            type="button"
            onClick={() => { setPickFor('schedule'); setShowNewCall(true); }}
            className="lg-pill w-full flex items-center gap-3 px-3 py-2.5 rounded-[18px] transition text-left"
          >
            <span className="w-11 h-11 rounded-full lg-tile text-[#141900] flex items-center justify-center shrink-0" aria-hidden="true">
              <CalendarPlus size={19} strokeWidth={1.9} />
            </span>
            <span className="text-[15.5px] font-medium text-[#141900]">{t("Schedule a call")}</span>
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
                  <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#f9f3ea] transition-colors">
                    <button type="button" onClick={() => onOpenChat(m.peer)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                      <span className="w-11 h-11 rounded-full lg-tile text-[#141900] flex items-center justify-center shrink-0" aria-hidden="true">
                        {m.invite.kind === 'video' ? <Video size={18} strokeWidth={1.8} /> : <Phone size={18} strokeWidth={1.8} />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15.5px] font-medium text-[#141900] truncate">{m.invite.title}</span>
                        <span className="block mt-0.5 text-[13.5px] text-[#626554] truncate">
                          {nameOf(m.peer)}<GoldTickFor address={m.peer} size={12} className="ml-1" />, {t(describeMeetingTime(m.invite))}
                        </span>
                      </span>
                    </button>
                    {canJoin && onJoinMeeting ? (
                      <button type="button" onClick={() => onJoinMeeting(m)} className="icon-btn h-9 px-4 rounded-full bg-[#6f9400] hover:bg-[#3d6b00] text-white text-[13.5px] font-semibold shrink-0">
                        {t("Join")}
                      </button>
                    ) : (
                      <span className="text-[13px] text-[#626554] shrink-0">{t(describeCountdown(m.invite))}</span>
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
                <span className="text-[12.5px] text-[#141900] max-w-full inline-flex items-center gap-1 min-w-0"><span className="truncate">{nameOf(c.peerAddress, c.name)}</span><GoldTickFor address={c.peerAddress} size={12} /></span>
              </button>
            ))}
          </ScrollRow>
        </>
      )}

      {/* Design 160: All or Missed, then the history by day, each day one card of rows. */}
      {callHistory.length > 0 && (
        <div className="px-4 pt-3">
          <GlassTabs className="ld-segmented" role="tablist" aria-label={t("Calls")}>
            {([['all', t("All")], ['missed', t("Missed")]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={show === id} className="ld-segmented__item" onClick={() => setShow(id)}>{label}</button>
            ))}
          </GlassTabs>
        </div>
      )}
      {callHistory.length === 0 ? (
        <EmptyState
          icon={<Phone size={20} strokeWidth={1.8} />}
          title={t("No calls yet")}
          text={t("Calls you make and receive will show up here.")}
          action={<PrimaryButton onClick={() => { setPickFor('call'); setShowNewCall(true); }}>{t("Start a call")}</PrimaryButton>}
        />
      ) : (() => {
        const shown = show === 'missed' ? callHistory.filter((c) => c.missed) : callHistory;
        if (shown.length === 0) return <EmptyState icon={<PhoneMissed size={20} strokeWidth={1.8} />} title={t("No missed calls")} />;
        const groups: [CallGroup, string][] = [['today', t("Today")], ['week', t("This week")], ['earlier', t("Earlier")]];
        return groups.map(([g, title]) => {
          const items = shown.filter((c) => groupOf(c.timestamp) === g);
          if (items.length === 0) return null;
          return (
            <section key={g} aria-label={title} className="px-4">
              <SectionLabel className="!px-1">{title}</SectionLabel>
              <ul className="ld-card">
                {items.map(call => {
                  const video = call.type === 'video';
                  const label = call.missed
                    ? (video ? t("Missed video call") : t("Missed call"))
                    : call.direction === 'incoming'
                      ? (video ? t("Incoming video call") : t("Incoming call"))
                      : (video ? t("Outgoing video call") : t("Outgoing call"));
                  const DirIcon = call.missed ? PhoneMissed : call.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
                  return (
                    <li key={call.id} className="ld-row" style={{ paddingTop: 8, paddingBottom: 8, paddingRight: 8 }}>
                      <button type="button" onClick={() => onOpenChat(call.peerAddress)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                        <PeerAvatar address={call.peerAddress} name={call.peerName} size={40} />
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-1 min-w-0 ld-body" style={{ fontWeight: 500, color: call.missed ? 'var(--ld-danger)' : 'var(--ld-ink)' }}>
                            <span className="truncate">{nameOf(call.peerAddress, call.peerName)}</span>
                            <GoldTickFor address={call.peerAddress} size={15} />
                          </span>
                          <span className="flex items-center gap-1.5 min-w-0 ld-small" style={{ fontSize: 13, color: call.missed ? 'var(--ld-danger)' : undefined }}>
                            <DirIcon size={13} strokeWidth={2} aria-hidden="true" />
                            <span className="truncate">
                              {label}
                              {call.duration ? <span className="tabular-nums"> · {formatDuration(call.duration)}</span> : null}
                            </span>
                          </span>
                        </span>
                      </button>
                      <span className="ld-meta tabular-nums shrink-0">{formatTime(call.timestamp, locale, t("Yesterday"))}</span>
                      <IconButton
                        label={call.type === 'video' ? t("Video call") : t("Voice call")}
                        onClick={() => onStartCall(call.peerAddress, call.type)}
                      >
                        {call.type === 'video' ? <Video size={18} strokeWidth={1.8} /> : <Phone size={18} strokeWidth={1.8} />}
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        });
      })()}

      <div className="px-4 pt-4 pb-6">
        <p className="ld-note">
          <Lock size={14} strokeWidth={2} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <span>{t("Calls are encrypted end to end")}</span>
        </p>
      </div>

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
                <li key={c.peerAddress} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#f9f3ea]">
                  <PeerAvatar address={c.peerAddress} name={c.name} size={42} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1 text-[15px] font-medium text-[#141900] min-w-0"><span className="truncate">{nameOf(c.peerAddress, c.name)}</span><GoldTickFor address={c.peerAddress} size={15} /></span>
                    <span className="block text-[13px] text-[#626554] truncate tabular-nums">{shortAddr(c.peerAddress)}</span>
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
                    <Star size={18} strokeWidth={1.8} className={fav ? 'fill-[#141900]' : 'text-[#626554]'} />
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
