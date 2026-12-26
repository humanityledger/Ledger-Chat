'use client';
/**
 * Member profile and member list of a community.
 * Tap any avatar or name in a community → MemberSheet: avatar, name, @username, role, joined date,
 * and Message / Pay / Add to contacts / Copy wallet / Report. Admin actions (change role, remove)
 * appear only to someone who outranks the member (lib/communities/roles.ts); the server checks again.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Copy, Flag, MessageCircle, Search, ShieldCheck, UserMinus, UserPlus, Wallet, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { ROLE_LABEL, ROLE_RANK, assignableRoles, canActOn, roleOf, type CommunityRole } from '@/lib/communities/roles';
import { saveLocalContact } from '@/lib/wallet/localAddressBook';
import { GoldTick, GoldTickFor } from '@/components/personhood/GoldTick';
import { useVerifiedName } from '@/lib/personhood/verified-names';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { ReportMessageSheet } from '@/components/chat/ReportMessageSheet';
import { memberReportBody } from '@/lib/moderation/report-reasons';

export interface MemberRow { walletAddress: string; role?: string; joinedAt?: string | number; name?: string | null; /** Ledger Chat's verified flag (User.isZkVerified), from the members API. */ isZkVerified?: boolean }
export interface CommunityPeople { communityId: string; ownerAddress?: string | null; members: MemberRow[] }

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
// Design 128: ink, white and grey only. The blue and violet role colours were left over from an older look.
const ROLE_TONE: Record<CommunityRole, string> = {
  OWNER: 'bg-[var(--ld-ink)] text-[var(--ld-surface)]', ADMIN: 'bg-[var(--ld-subtle)] text-[var(--ld-ink)]', MODERATOR: 'bg-[var(--ld-subtle)] text-[var(--ld-ink)]', MEMBER: 'bg-[var(--ld-subtle)] text-[var(--ld-text-2)]',
};

export function RoleBadge({ role }: { role: CommunityRole }) {
  const t = useT();
  return <span className={`icon-btn inline-flex items-center gap-1 h-6 px-2 rounded-full text-[12px] font-semibold ${ROLE_TONE[role]}`}>{role !== 'MEMBER' && <ShieldCheck size={12} aria-hidden="true" />}{t(ROLE_LABEL[role])}</span>;
}

/**
 * Loads the member list (members only; the server answers 404 to anyone else). `fetchImpl` is the
 * reader's own fetch, so the harness answers from fixtures (design 125); keep it stable across renders.
 */
export function useCommunityMembers(communityId: string, refreshKey = 0, fetchImpl?: typeof fetch) {
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    (fetchImpl ?? fetch)(`/api/chat/communities/${encodeURIComponent(communityId)}/members`, { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setMembers(Array.isArray(d?.members) ? d.members : []); })
      .catch(() => alive && setMembers([]));
    return () => { alive = false; };
  }, [communityId, refreshKey, fetchImpl]);
  return members;
}

export function MemberSheet({ people, address, me, nameFor, communityName, onClose, onMessage, onPay, onChanged }: {
  people: CommunityPeople;
  /** Design 128: the community's name, under "Member profile". */
  communityName?: string;
  address: string;
  me: string;
  nameFor?: (a: string) => string | undefined;
  onClose: () => void;
  onMessage?: (a: string) => void;
  onPay?: (a: string) => void;
  onChanged?: () => void;
}) {
  const t = useT();
  const money = useMoneyInApp();
  const a = address.toLowerCase();
  const row = people.members.find((m) => m.walletAddress?.toLowerCase() === a);
  const role = roleOf(a, people);
  const myRole = roleOf(me, people);
  const verifiedPerson = useVerifiedName(a);
  const name = verifiedPerson.name || nameFor?.(a)?.trim() || row?.name?.trim() || short(a);
  const isMe = a === me.toLowerCase();
  const [busy, setBusy] = useState(false);
  // Removing someone asks first, in the app's own dialog (design 136; before, a native browser prompt).
  const [askRemove, setAskRemove] = useState(false);
  // Reporting asks why (25 Dec 2026): before, every member report said the same, and a child at risk could not be marked.
  const [reporting, setReporting] = useState(false);
  const joined = row?.joinedAt ? new Date(row.joinedAt) : null;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !reporting) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, reporting]);

  const call = async (method: 'PATCH' | 'DELETE', body: object, ok: string) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/chat/communities/${encodeURIComponent(people.communityId)}/members`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(serverWords(d?.error, t('That did not work. Try again.'), t)); return; }
      toast.success(ok); onChanged?.(); if (method === 'DELETE') onClose();
    } catch { toast.error(t('Could not reach the server. Try again.')); } finally { setBusy(false); }
  };

  const report = async (reason: string, details: string) => {
    setReporting(false);
    try {
      const r = await fetch('/api/moderation/report', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(memberReportBody(people.communityId, a, reason, details, Date.now())) });
      if (r.ok || r.status === 409) toast.success(t('Report sent. Thank you.')); else toast.error(t('Could not send the report.'));
    } catch { toast.error(t('Could not reach the server. Try again.')); }
  };

  const btn = 'flex flex-col items-center justify-center gap-1 min-h-[64px] rounded-2xl bg-[var(--ld-subtle)] text-[var(--ld-ink)] text-[13px] font-medium disabled:opacity-40';
  const joinedText = joined && !Number.isNaN(joined.getTime()) ? t('Joined {date}', { date: joined.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) }) : '';
  return (
    <BodyPortal>
    <ConfirmDialog
      open={askRemove}
      title={t('Remove {name}?', { name })}
      text={t('They leave the community and no longer see new posts. What they already read stays with them.')}
      confirmLabel={t('Remove')}
      onCancel={() => setAskRemove(false)}
      onConfirm={() => { setAskRemove(false); void call('DELETE', { walletAddress: a }, t('Member removed')); }}
    />
    <div className="lg-scrim fixed inset-0 z-[260000] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={name} onClick={onClose}>
      <div className="w-full sm:max-w-[420px] max-h-[92dvh] overflow-y-auto lg-sheet rounded-t-[28px] sm:rounded-[28px] pb-[max(16px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center px-3 pt-3">
          <span className="w-10 h-1 rounded-full bg-[#d3d4ce] mx-auto sm:hidden" aria-hidden="true" />
          <button type="button" onClick={onClose} className="icon-btn absolute right-3 top-3 w-10 h-10 grid place-items-center rounded-full hover:bg-[#f2ede4]" aria-label={t('Close')}><X size={20} /></button>
        </div>
        {/* Design 128: what this sheet is and where, then the person, then one thing to do. */}
        <p className="ld-meta text-center px-12 truncate" data-testid="member-profile-title">{communityName ? `${t('Member profile')} · ${communityName}` : t('Member profile')}</p>
        <div className="flex flex-col items-center px-6 pt-3 pb-4 text-center">
          <UserAvatar address={a} size={96} />
          <h2 className="mt-3 text-[21px] font-semibold text-[var(--ld-ink)] leading-tight break-words max-w-full inline-flex items-center justify-center gap-1.5 flex-wrap">{name}{isMe ? ` (${t('You')})` : ''}<GoldTickFor address={a} size={20} /></h2>
          <p className="ld-meta !mt-0.5"><span className="font-mono">{short(a)}</span>{joinedText ? ` · ${joinedText}` : ''}</p>
          {/* 29 Nov 2026: identity verified with ZKPassport (the gold tick), replacing the older green badge. */}
          {verifiedPerson.verified && (
            <span className="icon-btn mt-2.5 inline-flex items-center gap-1 h-6 px-2 rounded-full text-[12px] font-semibold text-[#6e470c] bg-[#fbf1d6] ring-1 ring-[#e2c67f]">
              <GoldTick size={12} />{t('Identity verified with ZKPassport')}
            </span>
          )}
        </div>
        {role && (
          <div className="ld-card mx-5" data-testid="member-role-row">
            <div className="ld-row">
              <span className="ld-row__text"><span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{t('Role')}</span></span>
              <RoleBadge role={role} />
            </div>
          </div>
        )}
        {!isMe && (
          <div className="px-5 mt-4 flex flex-col gap-2">
            <button type="button" className="ld-btn ld-btn--primary w-full gap-2" onClick={() => { onMessage?.(a); onClose(); }} disabled={!onMessage} data-testid="member-message"><MessageCircle size={19} aria-hidden="true" />{t('Send a private message')}</button>
            <div className={`grid ${money ? 'grid-cols-3' : 'grid-cols-2'} gap-2 mt-1`}>
              {money && <button type="button" className={btn} onClick={() => { (onPay ?? onMessage)?.(a); onClose(); }} disabled={!onPay && !onMessage}><Wallet size={19} aria-hidden="true" />{t('Pay')}</button>}
              <button type="button" className={btn} onClick={() => { saveLocalContact(me.toLowerCase(), { peerAddress: a, name }); toast.success(t('Saved to your contacts')); }}><UserPlus size={19} aria-hidden="true" />{t('Add')}</button>
              <button type="button" className={btn} onClick={() => { navigator.clipboard?.writeText(a).then(() => toast.success(t('Wallet copied')), () => {}); }}><Copy size={19} aria-hidden="true" />{t('Copy')}</button>
            </div>
          </div>
        )}
        {!isMe && (canActOn(myRole, role, 'promote') || canActOn(myRole, role, 'removeMember')) && (
          <div className="ld-card ld-card--pad mx-5 mt-4 flex flex-col gap-2" data-testid="member-admin-actions">
            <p className="ld-label">{t('Admin actions')}</p>
            {canActOn(myRole, role, 'promote') && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Role')}>
                {assignableRoles(myRole).map((r) => (
                  <button key={r} type="button" aria-pressed={r === role} disabled={busy || r === role} onClick={() => void call('PATCH', { walletAddress: a, role: r }, t('Role changed to {role}', { role: t(ROLE_LABEL[r]) }))}
                    className={`icon-btn min-h-[36px] px-3 rounded-full text-[13px] font-medium border ${r === role ? 'bg-[var(--ld-ink)] lg-ink text-[var(--ld-surface)] border-[var(--ld-ink)]' : 'border-[var(--ld-line)] text-[var(--ld-ink)]'} disabled:opacity-60`}>{t(ROLE_LABEL[r])}</button>
                ))}
              </div>
            )}
            {canActOn(myRole, role, 'removeMember') && (
              <button type="button" disabled={busy} onClick={() => setAskRemove(true)}
                className="ld-btn ld-btn--secondary ld-btn--danger w-full gap-2"><UserMinus size={17} aria-hidden="true" />{t('Remove from community')}</button>
            )}
          </div>
        )}
        {!isMe && (
          <button type="button" onClick={() => setReporting(true)} className="ld-btn ld-btn--text mx-5 mt-2 w-[calc(100%-40px)] gap-2"><Flag size={16} aria-hidden="true" />{t('Report')}</button>
        )}
      </div>
    </div>
    <ReportMessageSheet open={reporting} target="member" preview={communityName ? `${name} · ${communityName}` : name} onReport={(reason, _block, _text, details) => void report(reason, details)} onClose={() => setReporting(false)} />
    </BodyPortal>
  );
}

export function MembersPanel({ people, me, nameFor, onOpen, onClose }: {
  people: CommunityPeople;
  me: string;
  nameFor?: (a: string) => string | undefined;
  onOpen: (address: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'ALL' | CommunityRole>('ALL');
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return people.members
      .map((m) => ({ ...m, a: m.walletAddress.toLowerCase(), r: roleOf(m.walletAddress, people) ?? 'MEMBER' as CommunityRole }))
      .map((m) => ({ ...m, n: nameFor?.(m.a)?.trim() || m.name?.trim() || short(m.a) }))
      .filter((m) => (filter === 'ALL' || m.r === filter) && (!s || m.n.toLowerCase().includes(s) || m.a.includes(s)))
      .sort((x, y) => ROLE_RANK[y.r] - ROLE_RANK[x.r] || x.n.localeCompare(y.n));
  }, [people, q, filter, nameFor]);
  // Only roles someone holds get a chip, each with its count; the chips wrap, so none is ever cut.
  const counts = useMemo(() => {
    const c: Record<CommunityRole, number> = { OWNER: 0, ADMIN: 0, MODERATOR: 0, MEMBER: 0 };
    for (const m of people.members) c[roleOf(m.walletAddress, people) ?? 'MEMBER'] += 1;
    return c;
  }, [people]);
  const chips = (['ALL', 'OWNER', 'ADMIN', 'MODERATOR', 'MEMBER'] as const).filter((r) => r === 'ALL' || counts[r] > 0 || filter === r);
  const onKey = useCallback((e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }, [onClose]);
  useEffect(() => { window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onKey]);
  return (
    <BodyPortal>
    <div className="lg-scrim fixed inset-0 z-[260000] flex justify-end" role="dialog" aria-modal="true" aria-label={t('Members')} onClick={onClose}>
      <div className="lg-drawer w-full sm:max-w-[440px] h-[100dvh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <header className="border-b border-[#e8e8e6] pt-[max(8px,env(safe-area-inset-top))]">
          <div className="flex items-center gap-1 px-2 h-14">
            <button type="button" onClick={onClose} className="w-11 h-11 grid place-items-center rounded-full hover:bg-[#f2ede4]" aria-label={t('Back')}><ArrowLeft size={20} /></button>
            <p className="text-[16px] font-semibold text-[#141900]">{t('Members')} <span className="text-[#626554] font-normal tabular-nums">{people.members.length}</span></p>
          </div>
          <label className="lg-recessed flex items-center gap-2 mx-3 mb-2 h-10 px-3 rounded-xl bg-[#f2ede4] text-[#626554]">
            <Search size={16} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search members')} className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-[#141900] placeholder:text-[#626554]" />
          </label>
          {chips.length > 2 && (
            <div className="flex flex-wrap gap-1.5 px-3 pb-2.5" role="group" aria-label={t('Filter by role')} data-testid="member-role-chips">
              {chips.map((r) => {
                const on = filter === r; const n = r === 'ALL' ? people.members.length : counts[r];
                return (
                  <button key={r} type="button" aria-pressed={on} onClick={() => setFilter(r)} className={`icon-btn shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-medium ${on ? 'bg-[#141900] lg-ink text-white' : 'bg-[#f2ede4] text-[#4b4f3b] hover:bg-[#e8e8e6]'}`}>
                    {r === 'ALL' ? t('All') : t(ROLE_LABEL[r])}<span className={`tabular-nums ${on ? 'text-white/70' : 'text-[#626554]'}`}>{n}</span>
                  </button>
                );
              })}
            </div>
          )}
        </header>
        <ul className="flex-1 min-h-0 overflow-y-auto overscroll-contain list-none m-0 p-0 pb-[env(safe-area-inset-bottom)]">
          {rows.map((m) => (
            <li key={m.a}>
              <button type="button" onClick={() => onOpen(m.a)} className="w-full flex items-center gap-3 px-4 py-2.5 min-h-[60px] text-left hover:bg-black/[0.04]">
                <UserAvatar address={m.a} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[15px] font-medium text-[#141900] min-w-0"><span className="truncate">{m.n}{m.a === me.toLowerCase() ? ` (${t('You')})` : ''}</span><GoldTickFor address={m.a} size={15} /></span>
                  <span className="block text-[12.5px] text-[#626554] font-mono">{short(m.a)}</span>
                </span>
                {m.r !== 'MEMBER' && <RoleBadge role={m.r} />}
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="px-6 py-12 text-center text-[14px] text-[#626554]">{t('No members match.')}</li>}
        </ul>
      </div>
    </div>
    </BodyPortal>
  );
}
