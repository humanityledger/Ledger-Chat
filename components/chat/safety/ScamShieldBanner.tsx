'use client';
/**
 * Escudo antiestafas in the conversation header (lib/safety/scam-signals.ts). Reads only the messages
 * this device has already decrypted and the scam_shield setting; sends nothing anywhere.
 *
 *  - likely  : danger card, "Possible scam", the reasons, Block. "This chat is fine" hides it for
 *              this message set only, because someone asking for a recovery phrase must never be
 *              silenced for good.
 *  - caution : warning card, "Be careful", the reasons, "This chat is fine" (kept on this device).
 */
import React, { useMemo, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { LdIcon } from '@/components/ledger-ds';
import { assessConversation, isTrusted, setTrusted, SIGNAL_TEXT, type ScamSignal } from '@/lib/safety/scam-signals';

type Msg = { id?: string; content?: unknown; senderInboxId?: string; senderAddress?: string; conversationId?: string };

/** The words a person typed: control prefixes (__REPLY__…__::, __BURN_x__::) removed, other control messages skipped. */
export function plainText(content: unknown): string | null {
  if (typeof content !== 'string' || !content) return null;
  let c = content;
  while (c.startsWith('__')) {
    const cut = c.indexOf('__::');
    if (cut < 0) return null; // payments, calls, receipts, reactions…
    c = c.slice(cut + 4);
  }
  return c.trim() || null;
}

export function ScamShieldBanner({ enabled, owner, peer, messages, myInboxId, onBlock }: {
  enabled: boolean;
  owner: string | null | undefined;
  peer: string | null | undefined;
  messages: Msg[];
  myInboxId?: string | null;
  onBlock?: () => void;
}) {
  const t = useT();
  const [, bump] = useState(0);
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);

  const verdict = useMemo(() => {
    if (!enabled || !owner || !peer) return null;
    const conv = `dm-${peer.toLowerCase()}`;
    const me = (myInboxId || '').toLowerCase();
    const incoming: string[] = [];
    let sentByMe = 0;
    let lastId = '';
    for (const m of messages) {
      if ((m.conversationId || '').toLowerCase() !== conv) continue;
      const mine = me ? (m.senderInboxId || '').toLowerCase() === me : (m.senderAddress || '').toLowerCase() === owner.toLowerCase();
      if (mine) { sentByMe++; continue; }
      const text = plainText(m.content);
      if (text) { incoming.push(text); lastId = String(m.id ?? lastId); }
    }
    return { ...assessConversation({ incoming, sentByMe }), lastId };
  }, [enabled, owner, peer, messages, myInboxId]);

  if (!verdict || verdict.level === 'none' || !owner || !peer) return null;
  if (verdict.level === 'caution' && isTrusted(owner, peer)) return null;
  if (verdict.level === 'likely' && hiddenFor === verdict.lastId) return null;

  const likely = verdict.level === 'likely';
  const reasons = verdict.signals.slice(0, 3) as ScamSignal[];
  const trust = () => {
    if (likely) setHiddenFor(verdict.lastId);
    else { setTrusted(owner, peer, true); bump((n) => n + 1); }
  };

  return (
    <div className="flex justify-center px-4 pt-2">
      <div
        role="alert"
        className="max-w-[460px] w-full rounded-[14px] px-4 py-3 border"
        style={likely ? { background: '#fef3f2', borderColor: '#f3c9c4' } : { background: '#fff7ed', borderColor: '#f1d9b5' }}
      >
        <div className="flex items-start gap-2.5">
          <span className="shrink-0 mt-[2px]" style={{ color: likely ? '#b42318' : '#9a3412' }} aria-hidden="true">
            <LdIcon name="alert" size={16} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold" style={{ color: likely ? '#b42318' : '#9a3412' }}>{likely ? t('Possible scam') : t('Be careful')}</p>
            <ul className="mt-1 space-y-1">
              {reasons.map((r) => <li key={r} className="text-[13px] leading-snug text-[#3d424b]">{t(SIGNAL_TEXT[r])}</li>)}
            </ul>
            <p className="text-[12px] text-[#5b606b] mt-1.5">{t('Checked on this device. Nothing was sent anywhere.')}</p>
          </div>
        </div>
        <div className="flex gap-2 mt-3">
          {onBlock && (
            <button type="button" onClick={onBlock} className="lg-ink flex-1 min-h-[44px] rounded-xl bg-[#15171c] text-white text-[14px] font-semibold">
              {t('Block')}
            </button>
          )}
          <button type="button" onClick={trust} className="lg-card flex-1 min-h-[44px] rounded-xl bg-white border border-[#e4e7ec] text-[#15171c] text-[14px] font-semibold">
            {t('This chat is fine')}
          </button>
        </div>
      </div>
    </div>
  );
}
