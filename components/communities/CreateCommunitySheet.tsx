'use client';
/**
 * Create a community in two steps and a result (designs 119 and 131, 16 Dec 2026):
 *   Step 1 of 2: name, description and who can join (private by invite, or public in Discover);
 *   Step 2 of 2: the first channel (#general, the one the server creates with every community)
 *                and an optional welcome message;
 *   then the invite link and its QR code.
 * Only what the code does is shown: no community image, no "join with approval" choice at creation
 * (it is a setting, Manage › Moderation and slow mode) and no extra starting channels.
 * The creator's device makes the community's encrypted XMTP group first (our server stores only its
 * id and never the posts), then the server stores name, description and membership. If encrypted
 * messaging is still starting on this device, the sheet waits for it (up to 30 s) with a visible
 * status instead of failing. An optional welcome message is posted as the first encrypted post.
 * A public community is open (22 Dec 2026, lib/communities/open.ts): no encrypted group, so nothing to
 * wait for; its posts are on our server and both steps say it.
 * The last step shows the invite link and its QR code, ready to copy or share.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Check, Copy, Globe, Lock, Share2, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { WalletGlyph } from '@/components/chat/WalletGlyph';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { communityInviteUrl } from '@/lib/ui/format';
import { OPEN_VISIBILITY_SENTENCE } from '@/lib/communities/open';
import { LdIcon, LdNote, LdRadioGroup } from '@/components/ledger-ds';

const MAX_NAME = 60;
const MAX_DESC = 280;
const MAX_WELCOME = 500;

/** A stable 10 × 10 mosaic for a community before it has an id: derived from its name. */
export function glyphSeedForName(name: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (const ch of name.trim().toLowerCase()) { const c = ch.codePointAt(0)!; h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0; }
  return '0x' + (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(3).slice(0, 40);
}

/** Waits for a live XMTP client: present now, or within `timeoutMs`. */
export async function waitForClient(get: () => any, timeoutMs = 30_000, stepMs = 400): Promise<any | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const c = get();
    if (c?.conversations) return c;
    if (Date.now() >= end) return null;
    await new Promise((r) => setTimeout(r, stepMs));
  }
}

type Step = 'basics' | 'channels' | 'creating' | 'done';

/** The two steps before the result; "creating" is still step 2. */
export const CREATE_STEPS = 2;
export function createStepNumber(step: Step): 1 | 2 | null {
  if (step === 'basics') return 1;
  if (step === 'channels' || step === 'creating') return 2;
  return null;
}

/** The channel every new community starts with (app/api/chat/communities/route.ts creates it). */
export const FIRST_CHANNEL = 'general';

export function CreateCommunitySheet({ getClient, defaultPublic = false, onClose, onCreated, onOpen, initialStep = 'basics', initialName = '' }: {
  /** The signed-in XMTP client, read each time (it may still be starting). */
  getClient: () => any;
  defaultPublic?: boolean;
  onClose: () => void;
  /** After the server stored it (refresh lists). */
  onCreated?: (id: string, isPrivate: boolean) => void;
  onOpen: (id: string) => void;
  /** Test harness only (components/chat/e2e/CommunitiesHarness.tsx): open on step 2 with a name. */
  initialStep?: 'basics' | 'channels';
  initialName?: string;
}) {
  const t = useT();
  const [step, setStep] = useState<Step>(initialStep);
  const [name, setName] = useState(initialName);
  const [desc, setDesc] = useState('');
  const [isPrivate, setIsPrivate] = useState(!defaultPublic);
  const [welcome, setWelcome] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ id: string; joinCode?: string } | null>(null);
  const seed = useMemo(() => glyphSeedForName(name || 'community'), [name]);
  const link = created?.joinCode ? communityInviteUrl(created.joinCode) : null;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && step !== 'creating') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [step, onClose]);

  const finish = (c: { id: string; joinCode?: string; moderationStatus?: string }) => {
    setCreated({ id: c.id, joinCode: c.joinCode });
    // A public community waiting for review (lib/moderation/raid.ts) works for its members already;
    // it reaches Discover once Ledger Chat approves it. Say so, so the wait is not a surprise.
    if (c.moderationStatus === 'PENDING_REVIEW') toast(t('Your community is ready. It will appear in Discover after Ledger Chat reviews it; people you invite can join now.'));
    onCreated?.(c.id, isPrivate);
    setStep('done');
  };

  const create = async () => {
    setStep('creating'); setError('');
    try {
      if (!isPrivate) {
        setStatus(t('Saving the community…'));
        const r = await fetch('/api/chat/communities', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: name.trim(), description: desc.trim(), isPrivate: false, open: true }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d?.community?.id) throw new Error(serverWords(d?.error, t('Could not create the community'), t));
        if (welcome.trim()) {
          await fetch(`/api/chat/communities/${encodeURIComponent(d.community.id)}/posts`, {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: welcome.trim(), clientId: 'welcome' }),
          }).catch(() => {});
        }
        finish(d.community);
        return;
      }
      setStatus(t('Starting end-to-end encryption on this device…'));
      const client = await waitForClient(getClient);
      if (!client) throw new Error(t('Encrypted messaging did not start on this device. Check your connection and try again.'));
      setStatus(t('Creating the encrypted group…'));
      const { createCommunityGroup, postToGroup, invalidateCommunityMlsCache } = await import('@/lib/communities/mls');
      const groupId = await createCommunityGroup(client, name.trim());
      setStatus(t('Saving the community…'));
      const r = await fetch('/api/chat/communities', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: desc.trim(), isPrivate, mls: true, xmtpGroupId: groupId }),
      });
      const d = await r.json().catch(() => ({}));
      // The server refuses a community that is not end-to-end encrypted: say so, never fall back to plain text.
      if (r.status === 409 || d?.code === 'MLS_REQUIRED') throw new Error(t('MLS is required for new communities. Encrypted messaging must be running on this device; try again in a moment.'));
      if (!r.ok || !d?.community?.id) throw new Error(serverWords(d?.error, t('Could not create the community'), t));
      if (welcome.trim()) await postToGroup(client, groupId, welcome.trim()).catch(() => {});
      invalidateCommunityMlsCache();
      finish(d.community);
    } catch (e) {
      setError(e instanceof Error && e.message && !e.message.startsWith('[') ? t(e.message) : t('Could not create the community'));
      setStep('channels');
    }
  };

  const share = async () => {
    if (!link) return;
    if (typeof navigator.share === 'function') { await navigator.share({ title: name, text: t('Join {name} on Ledger Chat', { name }), url: link }).catch(() => {}); return; }
    await navigator.clipboard?.writeText(link).then(() => toast.success(t('Invite link copied')), () => {});
  };

  const field = 'w-full px-4 py-3 rounded-2xl lg-recessed border border-transparent text-[16px] text-[#141900] placeholder:text-[#626554] outline-none focus:bg-white focus:border-[#141900] transition-colors';
  const primary = 'lg-ink w-full min-h-[52px] rounded-2xl bg-[#141900] text-white text-[16px] font-semibold disabled:opacity-40';
  const stepNo = createStepNumber(step);

  return (
    <BodyPortal>
    <div className="lg-scrim fixed inset-0 z-[260000] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={t('New community')} onClick={() => step !== 'creating' && onClose()}>
      <div className="w-full sm:max-w-[460px] max-h-[94dvh] overflow-y-auto lg-sheet rounded-t-[28px] sm:rounded-[28px] pb-[max(18px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="lg-bar sticky top-0 flex items-center gap-1 px-2 h-14 z-10">
          {step === 'channels' ? <button type="button" onClick={() => setStep('basics')} className="w-11 h-11 grid place-items-center rounded-full" aria-label={t('Back')}><ArrowLeft size={20} /></button> : <span className="w-11" />}
          <div className="flex-1 min-w-0 text-center">
            <h2 className="ld-title truncate">{t('New community')}</h2>
            {stepNo && <p className="ld-small" data-testid="create-community-step">{t('Step {n} of {total}', { n: stepNo, total: CREATE_STEPS })}</p>}
          </div>
          {step !== 'creating' ? <button type="button" onClick={onClose} className="w-11 h-11 grid place-items-center rounded-full" aria-label={t('Close')}><X size={20} /></button> : <span className="w-11" />}
        </div>

        {step === 'basics' && (
          <div className="px-6 pb-2" data-testid="create-community-basics">
            <div className="flex flex-col items-center pt-2 pb-5">
              <span className="block w-[72px] h-[72px]"><WalletGlyph address={seed} size={72} /></span>
              <p className="ld-meta text-center !mt-3 max-w-[320px]" data-testid="create-community-privacy">{isPrivate ? t('Posts are end-to-end encrypted. Only members can read them; our server never stores them.') : t(OPEN_VISIBILITY_SENTENCE)}</p>
            </div>
            <label className="block ld-meta font-semibold !mb-1.5" style={{ color: 'var(--ld-ink)' }} htmlFor="cc-name">{t('Name')}</label>
            <input id="cc-name" autoFocus value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Madrid builders')} className={field} />
            <p className="text-right ld-small !mt-1 tabular-nums">{name.length}/{MAX_NAME}</p>
            <label className="block ld-meta font-semibold !mb-1.5" style={{ color: 'var(--ld-ink)' }} htmlFor="cc-desc">{t('Description')} <span className="font-normal">({t('optional')})</span></label>
            <textarea id="cc-desc" value={desc} maxLength={MAX_DESC} rows={3} onChange={(e) => setDesc(e.target.value)} placeholder={t('What is this community about?')} className={`${field} resize-none`} />
            <p className="ld-label !mt-5 !mb-2">{t('Who can join?')}</p>
            <LdRadioGroup<'private' | 'public'>
              label={t('Who can join?')}
              value={isPrivate ? 'private' : 'public'}
              onChange={(v) => setIsPrivate(v === 'private')}
              options={[
                { value: 'private', label: t('Private'), hint: t('End-to-end encrypted. Not listed; only people with your invite link can join.') },
                { value: 'public', label: t('Public'), hint: t('Not encrypted. Listed in Discover; anyone on Ledger Chat can read it and join at once. It cannot be made private later.') },
              ]}
            />
            <div className="mt-3"><LdNote>{t('To approve each person before they join, turn it on after creating it in Manage › Moderation and slow mode.')}</LdNote></div>
            <button type="button" disabled={!name.trim()} onClick={() => setStep('channels')} className="ld-btn ld-btn--primary mt-5">{t('Continue')}</button>
            <p className="ld-small text-center !mt-2">{t('Step 2: the first channel and a welcome message.')}</p>
          </div>
        )}

        {(step === 'channels' || step === 'creating') && (
          <div className="px-6 pb-2" data-testid="create-community-channels">
            <p className="ld-body pt-2 !mb-3" style={{ color: 'var(--ld-text-2)' }}>{t('Start with few channels. You can add more when you need them, in Manage › Channels.')}</p>
            <div className="ld-card">
              <div className="ld-row">
                <span className="ld-row__icon" aria-hidden="true"><span className="ld-title">#</span></span>
                <span className="ld-row__text">
                  <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>#{FIRST_CHANNEL}</span>
                  <span className="ld-small" style={{ display: 'block' }}>{t('Main channel. It carries the community’s posts.')}</span>
                </span>
                {isPrivate ? <Lock size={17} strokeWidth={2} aria-label={t('End-to-end encrypted')} /> : <Globe size={17} strokeWidth={2} aria-label={t('Public')} />}
              </div>
            </div>
            <label className="block ld-meta font-semibold !mt-5 !mb-1.5" style={{ color: 'var(--ld-ink)' }} htmlFor="cc-welcome">{t('Welcome message')} <span className="font-normal">({t('optional')})</span></label>
            <textarea id="cc-welcome" value={welcome} maxLength={MAX_WELCOME} rows={2} disabled={step === 'creating'} onChange={(e) => setWelcome(e.target.value)} placeholder={t('The first post new members will see')} className={`${field} resize-none`} />
            {error && <p className="!mt-3 ld-meta flex items-start gap-2" style={{ color: 'var(--ld-danger)' }} role="alert"><LdIcon name="alert" size={16} strokeWidth={2} />{error}</p>}
            {step === 'creating'
              ? <div className="mt-5" role="status" aria-live="polite"><LdNote icon="clock">{status}</LdNote></div>
              : <button type="button" onClick={() => void create()} className="ld-btn ld-btn--primary mt-5">{t('Create «{name}»', { name: name.trim() })}</button>}
          </div>
        )}

        {step === 'done' && created && (
          <div className="px-6 pb-2 flex flex-col items-center text-center">
            <span className="w-14 h-14 rounded-full bg-[#faffe6] text-[#3d6b00] grid place-items-center mb-3"><Check size={28} strokeWidth={2.4} /></span>
            <h2 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{t('{name} is ready', { name })}</h2>
            <p className="text-[14px] text-[#626554] mt-1 mb-4">{t('Invite people with this link or QR code. You are the owner.')}</p>
            {link && (
              <>
                <div className="p-3 rounded-3xl lg-sheet border"><BrandedQr value={link} title={t('Invite QR code')} style={{ width: 188, height: 188 }} /></div>
                <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success(t('Invite link copied')), () => {})} className="mt-3 w-full flex items-center gap-2 rounded-2xl lg-recessed px-4 min-h-[48px] text-left">
                  <span className="flex-1 min-w-0 truncate font-mono text-[13px] text-[#4b4f3b]">{link}</span><Copy size={16} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => void share()} className="mt-2 w-full min-h-[48px] rounded-2xl border border-[#d3d4ce] text-[15px] font-semibold text-[#141900] inline-flex items-center justify-center gap-2"><Share2 size={17} />{t('Share invite')}</button>
              </>
            )}
            <button type="button" onClick={() => { onOpen(created.id); onClose(); }} className={`${primary} mt-3`}>{t('Open community')}</button>
          </div>
        )}
      </div>
    </div>
    </BodyPortal>
  );
}
