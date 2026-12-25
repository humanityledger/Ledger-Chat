'use client';
/**
 * Identity verification (Settings → Privacy). Shows what was checked and what is kept: the document
 * through its chip, the face match, one account per person, and what others see (29 Nov 2026: this
 * replaced the G8 Level 0-2 ladder; with the ZKPassport gate every account in the app is verified).
 * An invite does not replace the check: the invited person still verifies with ZKPassport to join.
 * Plus the privacy shield, the Requests list and the invite generator.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Fingerprint, Link2, Lock, Shield, Ticket, UserCheck, UserX, Users } from 'lucide-react';
import { toast } from 'sonner';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { useT } from '@/lib/i18n/client';
import { isPasskeySession } from '@/lib/g8/passkeyAccount';
import { acceptRequest, dismissRequest, listQuarantined, QUARANTINE_EVENT } from '@/lib/g8/quarantine';
import { createInviteLink } from '@/lib/g8/inviteClient';
import { G8Level } from '@/lib/g8/constants';
import { usePersonhoodIdentity } from '@/components/personhood/useIdentity';
import { GoldSeal } from '@/components/personhood/IdentityCard';
import { GoldTick } from '@/components/personhood/GoldTick';
import { Medallion, SettingsGlyph } from '@/components/settings/Medallion';
import { UserAvatar } from '@/components/chat/UserAvatar';

/** What this account proves today. Verified with ZKPassport is Level 2, whatever the device. */
export function currentLevel(address: string | null | undefined, zkVerified = false): G8Level {
  if (zkVerified) return G8Level.UniqueHuman;
  return isPasskeySession(address) ? G8Level.Hardware : G8Level.Invite;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function G8LevelBadge({ level, compact = false }: { level: G8Level; compact?: boolean }) {
  const t = useT();
  const label = [t('Not verified'), t('Not verified'), t('Verified identity')][level];
  const tone = ['bg-[#f2ede4] text-[#4b4f3b]', 'bg-[#f2ede4] text-[#141900]', 'bg-gradient-to-b from-[#fdf5e6] to-[#f6e7bf] text-[#6e470c] ring-1 ring-[#e2c67f]'][level];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${compact ? 'px-1.5 py-0.5 text-[12px]' : 'px-2.5 py-1 text-[12px]'} ${tone}`} title={label}>
      {level === G8Level.UniqueHuman ? <GoldTick size={compact ? 12 : 14} /> : level === G8Level.Hardware ? <Fingerprint size={compact ? 11 : 13} aria-hidden="true" /> : <Ticket size={compact ? 11 : 13} aria-hidden="true" />}
      {label}
    </span>
  );
}

function Check2({ done, icon, title, body, limit }: { done: boolean; icon: React.ReactNode; title: string; body: string; limit: string }) {
  return (
    <li className="flex gap-3.5 py-3 first:pt-0 last:pb-0 border-b border-[#f2ede4] last:border-0">
      <span className={`shrink-0 ${done ? '' : 'opacity-55'}`}>
        <Medallion tone={done ? 'gold' : 'ink'} size={40}>{done ? <Check size={18} strokeWidth={2.2} /> : icon}</Medallion>
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[15px] font-semibold text-[#141900]">{title}</p>
        <p className="text-[13px] text-[#4b4f3b] mt-1 leading-snug">{body}</p>
        <p className="text-[12px] text-[#626554] mt-1 leading-snug">{limit}</p>
      </div>
    </li>
  );
}

export function HumanVerificationCenter({ address, shieldOn, onShield }: { address: string | null; shieldOn: boolean; onShield: (on: boolean) => void }) {
  const t = useT();
  const ph = usePersonhoodIdentity(address);
  const level = currentLevel(address, ph.verified);
  const [requests, setRequests] = useState<string[]>([]);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => setRequests(address ? listQuarantined(address) : []), [address]);
  useEffect(() => {
    refresh();
    window.addEventListener(QUARANTINE_EVENT, refresh);
    return () => window.removeEventListener(QUARANTINE_EVENT, refresh);
  }, [refresh]);

  const makeInvite = async () => {
    if (!address || busy) return;
    setBusy(true);
    try {
      const l = await createInviteLink(address, window.location.origin);
      setLink(l);
      if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Ledger Chat', text: t('Join me on Ledger Chat. This link works once.'), url: l }).catch(() => {});
      } else {
        await navigator.clipboard?.writeText(l).catch(() => {});
        toast.success(t('Invite link copied. It works once, for 7 days.'));
      }
    } catch (e) {
      toast.error((e as Error)?.message || t('The invite could not be signed.'));
    } finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="g8-title" className="mb-6">
      {/* Design 019 (wave 33): the board's structure on ld-* pieces. Verified: "You are a verified person",
          your name with the gold tick and the word, and what is not kept. While the server answers, it says so
          instead of "not verified". The gold stays: it is the mark of human verification (NORMA §3). */}
      <div className="ld-card ld-card--pad mb-4" data-testid="verification-status" aria-busy={ph.loading || undefined}>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="ld-label" style={{ color: 'var(--ld-text-3)' }}>{t('Identity verification')}</p>
            <h2 id="g8-title" className="ld-title !mt-1">
              {ph.loading ? t('Checking your verification') : ph.verified ? t('You are a verified person') : t('Identity not verified')}
            </h2>
            {ph.loading ? null : (
              <p className="ld-meta !mt-2 max-w-[460px]" style={{ color: 'var(--ld-text-2)' }}>
                {ph.verified
                  ? t('The mark appears next to your name.')
                  : chatWithoutDocument() ? t('Optional for chatting. The chip of your passport or ID card and a face match, checked on your phone with ZKPassport, add the gold tick to your name and stop a second account.') : t('Every Ledger Chat account belongs to one verified person: the chip of a passport or ID card and a face match, checked on the phone with ZKPassport.')}
              </p>
            )}
          </div>
          {ph.verified ? <GoldSeal size={56} className="shrink-0" /> : null}
        </div>
        {ph.verified ? (
          <>
            <div className="mt-4 flex items-center gap-3" data-testid="verification-person">
              {/* The one avatar of a person in Ledger Chat (photo, else the mosaic), not the board's initials. */}
              <UserAvatar address={address} size={44} isMe />
              <span className="min-w-0">
                {ph.name ? <span className="ld-body block truncate" style={{ fontWeight: 600 }}>{ph.name}</span> : null}
                <span className="ld-meta inline-flex items-center gap-1.5" style={{ color: 'var(--ld-ink)' }}>
                  <GoldTick size={14} />{t('Verified person')}
                </span>
              </span>
            </div>
            <div className="ld-note mt-4">
              <Shield size={16} aria-hidden="true" className="shrink-0 mt-0.5" />
              <span>{t('The document and its number are not kept. One person, one account: the server refuses a second account for the same person.')}</span>
            </div>
          </>
        ) : !ph.loading ? (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <G8LevelBadge level={level} />
            <a href="/connect?verify=1" className="ld-btn ld-btn--primary ld-btn--compact">{t('Verify with ZKPassport')}</a>
          </div>
        ) : null}
      </div>

      <div className="lg-card bg-white rounded-2xl border border-[#e8e8e6] p-5 mb-4">
        {/* 29 Nov 2026: what was checked and what is kept, instead of the Level 0-2 ladder. Since the
            ZKPassport gate (PERSONHOOD_REQUIRED) every account in the app has passed the check, so
            "Invited" and "Verified device" were never a place anyone could be. */}
        <ul className="list-none m-0 p-0">
          <Check2 done={ph.verified} icon={<SettingsGlyph name="identity" size={20} />} title={t('Identity document')} body={t('The passport or ID card is checked through its chip, including the signature of the state that issued it.')} limit={t('The document and its number are not stored.')} />
          <Check2 done={ph.verified} icon={<Fingerprint size={18} />} title={t('Face match')} body={t('Your face is compared with the photo stored in the chip. The check runs on your phone.')} limit={t('No photo of you is sent to Ledger Chat.')} />
          <Check2 done={ph.verified} icon={<UserCheck size={18} />} title={t('One account per person')} body={t('The server keeps two keyed fingerprints, of the document and of the person, and refuses a second account that matches either.')} limit={t('Your date of birth and nationality are not stored.')} />
          <Check2 done={ph.verified} icon={<Users size={18} />} title={t('Shown to others')} body={t('Your given name and the initial of your surname, with a gold tick. It comes from the document and cannot be edited.')} limit={t('Nothing is written to a blockchain.')} />
        </ul>
      </div>

      <div className="lg-card bg-white rounded-2xl border border-[#e8e8e6] px-4 mb-2">
        <div role="button" tabIndex={0} onClick={() => onShield(!shieldOn)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onShield(!shieldOn); } }} className="flex items-center gap-3 py-3 cursor-pointer select-none">
          <Medallion size={36}><Lock size={17} /></Medallion>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-medium text-[#141900] leading-tight">{t('Privacy shield')}</p>
            <p className="text-[13px] text-[#626554] mt-0.5 leading-snug">{t('People you have never talked to wait in Requests: their calls do not ring and their messages do not alert you until you accept.')}</p>
          </div>
          <span role="switch" aria-checked={shieldOn} aria-label={t('Privacy shield')} className={`relative w-[46px] h-[28px] rounded-full transition-colors shrink-0 ${shieldOn ? 'bg-[#141900]' : 'bg-[#d3d4ce]'}`}>
            <span className={`absolute top-[3px] left-[3px] w-[22px] h-[22px] bg-white rounded-full shadow-sm transition-transform ${shieldOn ? 'translate-x-[18px]' : ''}`} />
          </span>
        </div>
      </div>
      <p className="text-[12.5px] text-[#626554] px-1 mb-4 leading-relaxed">{t('Your contacts and people who used your invite always reach you. Blocking stays separate and stronger.')}</p>

      <div className="lg-card bg-white rounded-2xl border border-[#e8e8e6] p-4 mb-4">
        <div className="flex items-center gap-2 mb-2">
          <Users size={16} aria-hidden="true" />
          <p className="text-[13px] font-semibold text-[#141900]">{t('Requests')}</p>
          {requests.length > 0 && <span className="lg-ink ml-auto bg-[#141900] text-white text-[12px] font-semibold rounded-full px-2 py-0.5">{requests.length}</span>}
        </div>
        {requests.length === 0 ? (
          <p className="text-[13px] text-[#626554]">{shieldOn ? t('No one is waiting.') : t('Turn on the privacy shield to hold first messages from strangers here.')}</p>
        ) : (
          <ul className="list-none m-0 p-0">
            {requests.map(p => (
              <li key={p} className="flex items-center gap-2 py-2 border-b border-[#f2ede4] last:border-0">
                <span className="font-mono text-[13px] text-[#141900] flex-1 truncate">{short(p)}</span>
                <button type="button" onClick={() => { acceptRequest(address!, p); toast.success(t('Accepted. Their calls and messages now reach you normally.')); }} className="lg-ink min-h-[36px] px-3 rounded-lg bg-[#141900] text-white text-[13px] font-semibold inline-flex items-center gap-1"><UserCheck size={14} />{t('Accept')}</button>
                <button type="button" onClick={() => dismissRequest(address!, p)} className="lg-recessed min-h-[36px] px-3 rounded-lg bg-[#f2ede4] text-[#141900] text-[13px] font-semibold inline-flex items-center gap-1"><UserX size={14} />{t('Dismiss')}</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="lg-card bg-white rounded-2xl border border-[#e8e8e6] p-4">
        <div className="flex items-center gap-2 mb-1">
          <Link2 size={16} aria-hidden="true" />
          <p className="text-[13px] font-semibold text-[#141900]">{t('Invite someone')}</p>
        </div>
        <p className="text-[13px] text-[#626554] mb-3 leading-snug">{chatWithoutDocument()
          ? t('A signed link that works once, for 7 days. The person opens an account to join, then reaches you even with the shield on.')
          : t('A signed link that works once, for 7 days. The person still verifies with ZKPassport to join, then reaches you even with the shield on.')}</p>
        <button type="button" onClick={makeInvite} disabled={!address || busy} className="lg-ink w-full min-h-[44px] rounded-xl bg-[#141900] text-white text-[14px] font-semibold disabled:opacity-50">
          {busy ? t('Waiting for your signature…') : t('Create a one-time invite')}
        </button>
        {link && (
          <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success(t('Copied')), () => {})} className="mt-2 w-full flex items-center gap-2 rounded-xl border border-[#e8e8e6] px-3 py-2 text-left">
            <span className="font-mono text-[12px] text-[#4b4f3b] truncate flex-1">{link}</span>
            <Copy size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
