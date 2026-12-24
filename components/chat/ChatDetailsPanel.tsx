'use client';

import { BoundedLRU } from '@/lib/core/BoundedLRU';
import React, { useEffect, useState } from 'react';
import { BellOff, Bell, Phone, Video, Wallet } from 'lucide-react';
import { PeerAvatar, shortAddr } from './ui/kit';
import { GLYPH_COUNT, safetyGlyphs, type InboxDevices } from '@/lib/chat/safety-glyphs';
import { groupMetaLine, type GroupSummary } from '@/lib/chat/group-roster';
import { ContactInfoSections } from './ContactInfoPanel';
import { ChatCredit } from './ChatCredit';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { LdStatus } from '@/components/ledger-ds';
import { useVerifiedName } from '@/lib/personhood/verified-names';

/**
 * ChatDetailsPanel — the details column beside a conversation on wide screens.
 *
 * The person, four actions, the safety glyphs both people can compare, and under them the whole
 * contact info (About, Media and files, Personalization, Privacy, Actions), the same sections the
 * Contact info sheet shows on narrow screens. The credit closes the column at the bottom right of
 * /chat. Everything is read from this device: the messages already loaded, and the two XMTP inbox
 * states for the glyphs (lib/chat/safety-glyphs.ts).
 *
 * Design 061 (15 Dec 2026): the third column of the desktop layout, 360 wide (NORMA §2). The head
 * follows the board: the avatar, the name as the column title, the address as metadata and, when
 * the account is verified, «Verified person» as icon and word beside the gold tick. The sections
 * below are cards (ContactInfoSections, column variant).
 */

/** A group conversation id (32 hex), not a person: no verified status, no safety glyphs. */
const isGroupId = (id: string | null | undefined) => /^[0-9a-f]{32}$/i.test((id || '').trim());

const glyphCache = new BoundedLRU<string, string[]>({ max: 48, name: 'chat.glyphCache' });

export function ChatDetailsPanel({
  peerAddress,
  peerName,
  peerInboxId,
  client,
  messages,
  myAddress,
  isMuted,
  onCall,
  onPay,
  onToggleMute,
  onBlock,
  onGift,
  onReport,
  onClearChat,
  group,
}: {
  peerAddress: string;
  peerName: string;
  peerInboxId?: string | null;
  client: any;
  messages: any[];
  myAddress: string;
  isMuted: boolean;
  onCall: (type: 'audio' | 'video') => void;
  /** Not in the Android app (lib/platform/play-edition.ts). */
  onPay?: () => void;
  onToggleMute: () => void;
  onBlock: () => void;
  onGift?: () => void;
  onReport?: () => void;
  onClearChat?: () => void;
  /** Design 106: who is in the group. Only for a group chat. */
  group?: GroupSummary;
}) {
  const t = useT();
  const inPlayApp = usePlayEdition();
  const { verified } = useVerifiedName(isGroupId(peerAddress) ? null : peerAddress);
  const selfInboxId: string | undefined = client?.inboxId;
  const isGroup = isGroupId(peerAddress);
  const [glyphs, setGlyphs] = useState<string[] | null>(null);
  const [glyphState, setGlyphState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    setGlyphs(null);
    if (!client || !selfInboxId || isGroup) {
      setGlyphState('unavailable');
      return;
    }
    setGlyphState('loading');
    let live = true;
    let cached: string[] | undefined;
    (async () => {
      try {
        // The peer's inbox is looked up from this chat's own address, never taken
        // from shared state that may still hold the previous chat's inbox.
        let peerId: string | undefined;
        try {
          peerId = (await client.findInboxIdByIdentifier({ identifier: peerAddress.toLowerCase(), identifierKind: 'Ethereum' })) || undefined;
        } catch { /* fall back to the inbox seen in this chat's messages */ }
        if (!peerId) peerId = peerInboxId || undefined;
        if (!live) return;
        if (!peerId) { setGlyphState('unavailable'); return; }
        const key = [selfInboxId, peerId].sort().join('|');
        cached = glyphCache.get(key);
        if (cached) { setGlyphs(cached); setGlyphState('ready'); }
        const states: any[] = await client.preferences.inboxStateFromInboxIds([selfInboxId, peerId], true);
        if (!states.some((st) => String(st.inboxId) === peerId)) throw new Error('peer inbox missing');
        const devices: InboxDevices[] = states.map((s) => ({
          inboxId: String(s.inboxId),
          installationIds: (s.installations || []).map((i: any) => String(i.id)),
        }));
        if (devices.length !== 2 || devices.some((d) => !d.installationIds.length)) throw new Error('incomplete');
        const g = await safetyGlyphs(devices[0], devices[1]);
        glyphCache.set(key, g);
        if (live) {
          setGlyphs(g);
          setGlyphState('ready');
        }
      } catch {
        if (live && !cached) setGlyphState('unavailable');
      }
    })();
    return () => {
      live = false;
    };
  }, [client, selfInboxId, peerAddress, peerInboxId]);

  const ic = { size: 19, strokeWidth: 1.75, 'aria-hidden': true } as const;
  const actions = [
    { id: 'call', label: t("Call"), icon: <Phone {...ic} />, onClick: () => onCall('audio') },
    { id: 'video', label: t("Video"), icon: <Video {...ic} />, onClick: () => onCall('video') },
    ...(onPay && !inPlayApp ? [{ id: 'pay', label: t("Pay"), icon: <Wallet {...ic} />, onClick: onPay }] : []),
    { id: 'mute', label: isMuted ? t("Unmute") : t("Mute"), icon: isMuted ? <Bell {...ic} /> : <BellOff {...ic} />, onClick: onToggleMute, pressed: isMuted },
  ];

  return (
    <aside
      id="chat-details-column"
      tabIndex={-1}
      aria-label={t("About {peerName}", { peerName })}
      className="hidden min-[1400px]:flex w-[360px] shrink-0 flex-col gap-4 border-l border-black/[0.06] lg-canvas px-4 pt-6 pb-6 overflow-y-auto outline-none"
      data-chat-details-column=""
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <PeerAvatar address={peerAddress} name={peerName} size={72} />
        <div className="min-w-0 max-w-full mt-2">
          <h2 className="ld-title inline-flex items-center gap-1.5 max-w-full"><span className="truncate">{peerName}</span><GoldTickFor address={peerAddress} size={17} /></h2>
          <p className={`ld-meta ${isGroup ? '' : 'font-mono tabular-nums'}`}>{isGroup ? groupMetaLine(group?.roster, t) : shortAddr(peerAddress)}</p>
        </div>
        {verified && <div className="mt-1"><LdStatus kind="ok">{t("Verified person")}</LdStatus></div>}
      </div>

      <div className="grid grid-cols-4 gap-2">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={a.onClick}
            aria-pressed={'pressed' in a ? a.pressed : undefined}
            className="h-[68px] rounded-2xl lg-card text-[#141900] flex flex-col items-center justify-center gap-2 hover:bg-[#f9f3ea] transition-colors"
          >
            {a.icon}
            <span className="text-[12px] font-semibold leading-none">{a.label}</span>
          </button>
        ))}
      </div>

      {!isGroup && (
      <section aria-label={t("Safety glyphs")} className="rounded-[20px] lg-recessed p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-semibold text-[#141900]">{t("Safety glyphs")}</h4>
          {glyphState === 'ready' && <span className="text-[12px] font-medium text-[#626554]">{t("Compare")}</span>}
        </div>
        {glyphState === 'ready' && glyphs ? (
          <div
            role="img"
            aria-label={t("Safety pattern for this chat")}
            className="grid grid-cols-12 gap-[2px] font-mono text-[14px] leading-[18px] text-center text-[#141900]"
          >
            {glyphs.slice(0, GLYPH_COUNT).map((g, i) => (
              <span key={i} style={{ opacity: 0.35 + (['·', ':', 'I', 'T', '7', 'Z'].indexOf(g) * 0.13) }}>
                {g}
              </span>
            ))}
          </div>
        ) : glyphState === 'loading' ? (
          <p className="h-[78px] flex items-center justify-center rounded-xl lg-recessed text-[12.5px] text-[#626554]" role="status">
            {t("Reading both devices")}
          </p>
        ) : (
          <p className="text-[12.5px] leading-relaxed text-[#626554]">{t("Shown once {peerName} has written in this chat from Ledger Chat.", { peerName })}</p>
        )}
        <p className="text-[12px] leading-relaxed text-[#4b4f3b]">{t("Compare it with {peerName}’s screen. It changes if a device is added to either account.", { peerName })}</p>
      </section>
      )}

      <ContactInfoSections
        variant="column"
        peerAddress={peerAddress}
        displayName={peerName}
        myAddress={myAddress}
        messages={messages}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        onBlock={onBlock}
        onGift={onGift}
        onReport={onReport}
        onClearChat={onClearChat}
        client={client}
        group={isGroup ? (group ?? { roster: null, membersLine: t("Group") }) : undefined}
      />

      <div className="flex-1 min-h-6" />
      <ChatCredit align="end" className="pt-4 border-t border-[#f2ede4]" />
    </aside>
  );
}

export default ChatDetailsPanel;
