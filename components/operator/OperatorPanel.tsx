"use client";
/**
 * The operator's panel (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5): reports grouped by
 * target, communities (hide, freeze, remove and back), suspensions by person, support tickets and the
 * log of every action. Shown only when GET /api/operator/me says so; every /api/operator route checks
 * again on its own. Every action asks for the reason the affected people will see; removing a community
 * and suspending a person ask for confirmation.
 *
 * Visibility (§6): one column up to 960 px, rows wrap instead of overflowing, long addresses and
 * reasons break, targets of 44 px, safe areas on every side.
 */
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LdNote, LdSegmented, LdStatus, LdWarn } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { useT } from '@/lib/i18n/client';
import { CATEGORY_LABELS, STATUS_LABELS, TICKET_STATUSES, type TicketCategory, type TicketStatus } from '@/lib/support/categories';

type Tab = 'reports' | 'communities' | 'suspensions' | 'tickets' | 'log';
type Pending = { title: string; text: string; label: string; run: () => Promise<void> } | null;

const input = 'w-full min-w-0 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[16px] text-[#15171c] outline-none focus-visible:ring-2 focus-visible:ring-[#15171c]/30';
const card = 'ld-card px-4 py-3 min-w-0';

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...init });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}

function Btn({ variant = 'secondary', className = '', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'text' }) {
  const v = variant === 'primary' ? 'ld-btn--primary' : variant === 'danger' ? 'ld-btn--secondary ld-btn--danger' : variant === 'text' ? 'ld-btn--text' : 'ld-btn--secondary';
  return <button type="button" className={`ld-btn ${v} ld-btn--compact min-h-[44px] ${className}`} {...rest} />;
}

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const mono = 'font-mono text-[13px] break-all';

export function OperatorPanel() {
  const t = useT();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('reports');
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [reason, setReason] = useState('');

  useEffect(() => { void call('/api/operator/me').then((r) => setAllowed(!!r.data?.operator)); }, []);

  /** Asks for a reason (and confirmation when `confirm`), then runs the action. */
  const act = useCallback((title: string, label: string, run: (why: string) => Promise<{ ok: boolean; data: any }>, confirm?: string) => {
    const why = reason.trim();
    if (why.length < 3) { setNote({ kind: 'error', text: t('Write the reason first, in the box at the top (at least 3 characters). The people affected will read it.') }); return; }
    const go = async () => {
      const r = await run(why);
      setNote(r.ok ? { kind: 'ok', text: t('Done. It is in the log.') } : { kind: 'error', text: t(typeof r.data?.error === 'string' ? r.data.error : 'Not saved. Try again.') });
      if (r.ok) setReason('');
    };
    if (confirm) setPending({ title, text: confirm, label, run: go });
    else void go();
  }, [reason, t]);

  if (allowed === null) return <main className="p-6"><p className="ld-meta" role="status">{t('Loading…')}</p></main>;
  if (!allowed) {
    return (
      <main className="mx-auto max-w-[640px] p-6">
        <LdNote>{t('This page is for the Ledger Chat operator.')}</LdNote>
        <Link href="/chat" className="ld-btn ld-btn--text mt-4 min-h-[44px]">{t('Back to the chats')}</Link>
      </main>
    );
  }

  return (
    <main
      className="min-h-[100dvh] bg-[#f6f7f9] text-[#15171c]"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(24px, env(safe-area-inset-bottom))', paddingLeft: 'max(16px, env(safe-area-inset-left))', paddingRight: 'max(16px, env(safe-area-inset-right))' }}
    >
      <ConfirmDialog
        open={!!pending}
        title={pending?.title ?? ''}
        text={pending?.text ?? ''}
        confirmLabel={pending?.label ?? t('Confirm')}
        onCancel={() => setPending(null)}
        onConfirm={() => { const p = pending; setPending(null); if (p) void p.run(); }}
      />
      <div className="mx-auto flex w-full max-w-[960px] min-w-0 flex-col gap-4">
        <header className="sticky top-0 z-10 -mx-4 flex flex-col gap-3 bg-[#f6f7f9]/95 px-4 pb-3 pt-1 backdrop-blur">
          <div className="flex min-h-[48px] items-center gap-3">
            <Link href="/chat" className="ld-btn ld-btn--text min-h-[44px]">{t('Back')}</Link>
            <h1 className="min-w-0 flex-1 truncate text-[22px] font-semibold">{t('Operator')}</h1>
          </div>
          <div className="overflow-x-auto">
            <LdSegmented<Tab>
              label={t('Section')}
              value={tab}
              onChange={(v) => { setTab(v); setNote(null); }}
              options={[
                { value: 'reports', label: t('Reports') },
                { value: 'communities', label: t('Communities') },
                { value: 'suspensions', label: t('Suspensions') },
                { value: 'tickets', label: t('Tickets') },
                { value: 'log', label: t('Log') },
              ]}
            />
          </div>
          {tab !== 'log' && tab !== 'tickets' && (
            <label className="flex flex-col gap-1">
              <span className="ld-label">{t('Reason for the next action (the people affected read it)')}</span>
              <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={t('For example: obscene content in a public community')} />
            </label>
          )}
          {note && <div role={note.kind === 'error' ? 'alert' : 'status'}>{note.kind === 'error' ? <LdWarn>{note.text}</LdWarn> : <LdNote icon="check">{note.text}</LdNote>}</div>}
        </header>

        {tab === 'reports' && <Reports act={act} />}
        {tab === 'communities' && <Communities act={act} />}
        {tab === 'suspensions' && <Suspensions act={act} />}
        {tab === 'tickets' && <Tickets />}
        {tab === 'log' && <Log />}
      </div>
    </main>
  );
}

type Act = (title: string, label: string, run: (why: string) => Promise<{ ok: boolean; data: any }>, confirm?: string) => void;

const REASON_LABEL: Record<string, string> = {
  spam: 'Spam or scam', harassment: 'Harassment or threats', sexual: 'Unwanted sexual content',
  child_safety: 'A child is at risk or is sexualised', other: 'Something else', not_given: 'No reason given',
};

function Reports({ act }: { act: Act }) {
  const t = useT();
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [groups, setGroups] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setGroups(null);
    const r = await call(`/api/operator/reports?status=${status}`);
    if (!r.ok) { setErr(r.data?.error ?? 'Error'); setGroups([]); return; }
    setErr(null); setGroups(r.data.groups ?? []);
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  const resolve = (key: string, resolution: 'dismissed' | 'actioned') =>
    act(t('Resolve report'), t('Resolve'), async (why) => { const r = await call('/api/operator/reports', { method: 'POST', body: JSON.stringify({ key, resolution, note: why }) }); if (r.ok) void load(); return r; });
  return (
    <section className="flex flex-col gap-3" data-testid="operator-reports">
      <LdSegmented<'open' | 'resolved'> label={t('Status')} value={status} onChange={setStatus} options={[{ value: 'open', label: t('Open') }, { value: 'resolved', label: t('Resolved') }]} />
      {err && <LdWarn>{err}</LdWarn>}
      {groups === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
      {groups?.length === 0 && <p className="ld-meta">{t('No reports here.')}</p>}
      {groups?.map((g) => (
        <article key={g.key} className={card}>
          <div className="flex flex-wrap items-center gap-2">
            {g.childSafety && <LdStatus kind="danger">{t('Child safety')}</LdStatus>}
            <LdStatus kind={g.status === 'ESCALATED' ? 'warn' : g.status === 'RESOLVED' ? 'muted' : 'ok'}>{g.status}</LdStatus>
            <span className="ld-meta">{g.kind} · {g.reporters === 1 ? t('1 person') : t('{count} people', { count: g.reporters })} · {when(g.last)}</span>
          </div>
          <p className={`${mono} mt-2`}>{g.key}</p>
          {g.reportedAddress && <p className={`${mono} mt-1`}>{t('Account')}: {g.reportedAddress}</p>}
          {g.communityId && <p className={`${mono} mt-1`}>{t('Community')}: {g.communityId}</p>}
          <p className="mt-2 text-[15px]">{Object.entries(g.reasons as Record<string, number>).map(([k, n]) => `${t(REASON_LABEL[k] ?? k)} × ${n}`).join(' · ')}</p>
          {g.evidence?.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-[15px] font-semibold min-h-[44px] flex items-center">{t('Text the reporters chose to attach ({count})', { count: g.evidence.length })}</summary>
              {g.evidence.map((e: string, i: number) => <p key={i} className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[#f6f7f9] p-3 text-[15px]">{e}</p>)}
            </details>
          )}
          {g.status !== 'RESOLVED' && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn onClick={() => resolve(g.key, 'actioned')}>{t('Mark as acted on')}</Btn>
              <Btn variant="text" onClick={() => resolve(g.key, 'dismissed')}>{t('Dismiss')}</Btn>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

const REMOVE_CONFIRM = 'Nobody can join it, it leaves Discover and non-members can no longer find it. Members see the reason and can appeal. Its data is kept. You can restore it later.';
const SUSPEND_CONFIRM = 'The person behind this wallet can no longer create or join communities or post stories, with any wallet or document of theirs. They keep access to their money and can appeal in Support.';

const ACTIONS_FOR: Record<string, { action: string; label: string; danger?: boolean; confirm?: string }[]> = {
  PENDING_REVIEW: [
    { action: 'approve', label: 'Approve for Discover' },
    { action: 'hide', label: 'Keep out of Discover' },
    { action: 'remove', label: 'Remove', danger: true, confirm: REMOVE_CONFIRM },
  ],
  ACTIVE: [
    { action: 'hide', label: 'Hide from Discover' },
    { action: 'freeze', label: 'Freeze' },
    { action: 'remove', label: 'Remove', danger: true, confirm: REMOVE_CONFIRM },
  ],
  HIDDEN: [
    { action: 'unhide', label: 'Show in Discover again' },
    { action: 'freeze', label: 'Freeze' },
    { action: 'remove', label: 'Remove', danger: true, confirm: REMOVE_CONFIRM },
  ],
  FROZEN: [
    { action: 'unfreeze', label: 'Unfreeze' },
    { action: 'remove', label: 'Remove', danger: true, confirm: REMOVE_CONFIRM },
  ],
  REMOVED: [{ action: 'restore', label: 'Restore' }],
};

type StatusFilter = 'all' | 'PENDING_REVIEW' | 'ACTIVE' | 'HIDDEN' | 'FROZEN' | 'REMOVED';

/**
 * Against a wave (lib/moderation/raid.ts): the review switch and the surge breaker, the review queue,
 * "created in the last hours", and one action on many selected communities.
 */
function Waves({ onChange }: { onChange: () => void }) {
  const t = useT();
  const [s, setS] = useState<{ reviewAll: boolean; surgeActive: boolean; surgeUntil: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await call('/api/operator/switches'); if (r.ok) setS(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  const post = async (body: object) => { setBusy(true); const r = await call('/api/operator/switches', { method: 'POST', body: JSON.stringify(body) }); setBusy(false); if (r.ok) { setS(r.data); onChange(); } };
  if (!s) return null;
  return (
    <div className={`${card} flex flex-col gap-2`} data-testid="operator-waves">
      <div className="flex flex-wrap items-center gap-2">
        <LdStatus kind={s.reviewAll || s.surgeActive ? 'warn' : 'ok'}>{s.reviewAll || s.surgeActive ? t('Review mode on') : t('Normal')}</LdStatus>
        {s.surgeActive && <span className="ld-meta">{t('A wave was detected: new public communities wait for review until {time}.', { time: when(s.surgeUntil) })}</span>}
      </div>
      <p className="text-[15px]">{t('With review mode on, every new public community, and every public community that changes its name, description or picture, waits for your approval before it appears in Discover. Members can use it meanwhile.')}</p>
      <div className="flex flex-wrap gap-2">
        <Btn variant={s.reviewAll ? 'secondary' : 'primary'} disabled={busy} onClick={() => void post({ reviewAll: !s.reviewAll, reason: s.reviewAll ? 'review mode off' : 'review mode on' })}>
          {s.reviewAll ? t('Turn review mode off') : t('Turn review mode on')}
        </Btn>
        {s.surgeActive && <Btn variant="text" disabled={busy} onClick={() => void post({ endSurge: true, reason: 'wave over' })}>{t('End the automatic review')}</Btn>}
      </div>
    </div>
  );
}

function Communities({ act }: { act: Act }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('PENDING_REVIEW');
  const [since, setSince] = useState<'0' | '1' | '24'>('0');
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const load = useCallback(async () => {
    setRows(null); setPicked(new Set());
    const r = await call(`/api/operator/communities?q=${encodeURIComponent(q)}&status=${status}&sinceHours=${since}`);
    if (!r.ok) { setErr(r.data?.error ?? 'Error'); setRows([]); return; }
    setErr(null); setRows(r.data.communities ?? []);
  }, [q, status, since]);
  useEffect(() => { void load(); }, [status, since]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const bulk = (action: 'approve' | 'remove' | 'hide', label: string, confirm?: string) => act(
    t('{action} {count} communities?', { action: t(label), count: picked.size }),
    t(label),
    async (why) => {
      const r = await call('/api/operator/communities/bulk', { method: 'POST', body: JSON.stringify({ ids: [...picked], action, reason: why }) });
      if (r.ok) void load();
      return r;
    },
    confirm,
  );
  return (
    <section className="flex flex-col gap-3" data-testid="operator-communities">
      <Waves onChange={() => void load()} />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, id or owner address')} aria-label={t('Search communities')} />
        <Btn variant="primary" type="submit">{t('Search')}</Btn>
      </form>
      <div className="overflow-x-auto">
        <LdSegmented<StatusFilter>
          label={t('Status')}
          value={status}
          onChange={setStatus}
          options={[
            { value: 'PENDING_REVIEW', label: t('To review') },
            { value: 'ACTIVE', label: t('In Discover') },
            { value: 'HIDDEN', label: t('Hidden') },
            { value: 'FROZEN', label: t('Frozen') },
            { value: 'REMOVED', label: t('Removed') },
            { value: 'all', label: t('All') },
          ]}
        />
      </div>
      <div className="overflow-x-auto">
        <LdSegmented<'0' | '1' | '24'> label={t('Created')} value={since} onChange={setSince} options={[{ value: '0', label: t('Any time') }, { value: '1', label: t('Last hour') }, { value: '24', label: t('Last 24 hours') }]} />
      </div>
      {rows && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm">
          <Btn variant="text" onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((c) => c.id)))}>
            {picked.size === rows.length ? t('Select none') : t('Select all {count}', { count: rows.length })}
          </Btn>
          {picked.size > 0 && (
            <>
              <span className="ld-meta">{t('{count} selected', { count: picked.size })}</span>
              {status === 'PENDING_REVIEW' && <Btn onClick={() => bulk('approve', 'Approve for Discover')}>{t('Approve selected')}</Btn>}
              <Btn onClick={() => bulk('hide', 'Keep out of Discover')}>{t('Keep out of Discover')}</Btn>
              <Btn variant="danger" onClick={() => bulk('remove', 'Remove', t(REMOVE_CONFIRM))}>{t('Remove selected')}</Btn>
            </>
          )}
        </div>
      )}
      {err && <LdWarn>{err}</LdWarn>}
      {rows === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
      {rows?.length === 0 && <p className="ld-meta">{status === 'PENDING_REVIEW' ? t('Nothing waiting for review.') : t('No communities found.')}</p>}
      {rows?.map((c) => (
        <article key={c.id} className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-[44px] min-w-[44px] items-center justify-center">
              <input type="checkbox" className="h-5 w-5" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={t('Select {name}', { name: c.name })} />
            </label>
            <h3 className="min-w-0 break-words text-[17px] font-semibold">{c.name}</h3>
            <LdStatus kind={c.moderationStatus === 'ACTIVE' ? 'ok' : c.moderationStatus === 'REMOVED' ? 'danger' : 'warn'}>{c.moderationStatus}</LdStatus>
            <span className="ld-meta">{c.isPrivate ? t('Private') : t('Public')} · {c.members === 1 ? t('1 member') : t('{count} members', { count: c.members })}{c.openReports ? ` · ${t('{count} open reports', { count: c.openReports })}` : ''} · {when(c.createdAt)}</span>
          </div>
          {c.description && <p className="mt-1 break-words text-[15px] text-[#3d424b]">{c.description}</p>}
          <p className={`${mono} mt-1`}>{c.id} · {t('Owner')}: {c.ownerAddress}</p>
          {c.moderationReason && <p className="mt-1 break-words text-[15px]">{t('Reason: {reason}', { reason: t(c.moderationReason) })} · {when(c.moderatedAt)}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {(ACTIONS_FOR[c.moderationStatus] ?? ACTIONS_FOR.ACTIVE).map((a) => (
              <Btn key={a.action} variant={a.danger ? 'danger' : 'secondary'} onClick={() => act(
                t('{action} {name}?', { action: t(a.label), name: c.name }),
                t(a.label),
                async (why) => { const r = await call(`/api/operator/communities/${encodeURIComponent(c.id)}`, { method: 'POST', body: JSON.stringify({ action: a.action, reason: why }) }); if (r.ok) void load(); return r; },
                a.confirm ? t(a.confirm) : undefined,
              )}>{t(a.label)}</Btn>
            ))}
            <Btn variant="text" onClick={() => act(
              t('Suspend the owner?'),
              t('Suspend'),
              async (why) => { const r = await call('/api/operator/suspensions', { method: 'POST', body: JSON.stringify({ wallet: c.ownerAddress, reason: why, communities: 'remove' }) }); if (r.ok) void load(); return r; },
              t('{text} Every community they own is removed too.', { text: t(SUSPEND_CONFIRM) }),
            )}>{t('Suspend the owner and remove their communities')}</Btn>
          </div>
        </article>
      ))}
    </section>
  );
}

function Suspensions({ act }: { act: Act }) {
  const t = useT();
  const [rows, setRows] = useState<any[] | null>(null);
  const [wallet, setWallet] = useState('');
  const [days, setDays] = useState('');
  const load = useCallback(async () => {
    const r = await call('/api/operator/suspensions');
    setRows(r.ok ? r.data.suspensions ?? [] : []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <section className="flex flex-col gap-3" data-testid="operator-suspensions">
      <div className={`${card} flex flex-col gap-2`}>
        <label className="flex flex-col gap-1"><span className="ld-label">{t('Wallet address')}</span><input className={`${input} font-mono`} value={wallet} onChange={(e) => setWallet(e.target.value.trim())} placeholder="0x…" /></label>
        <label className="flex flex-col gap-1"><span className="ld-label">{t('Days (empty: until lifted)')}</span><input className={input} value={days} onChange={(e) => setDays(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" /></label>
        <Btn variant="danger" onClick={() => act(
          t('Suspend this person?'),
          t('Suspend'),
          async (why) => { const r = await call('/api/operator/suspensions', { method: 'POST', body: JSON.stringify({ wallet, reason: why, days: days ? Number(days) : undefined, communities: 'freeze' }) }); if (r.ok) { setWallet(''); setDays(''); void load(); } return r; },
          t('{text} Every community they own is frozen.', { text: t(SUSPEND_CONFIRM) }),
        )}>{t('Suspend')}</Btn>
      </div>
      {rows === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
      {rows?.map((s) => (
        <article key={s.id} className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <LdStatus kind={s.live ? 'danger' : 'muted'}>{s.live ? t('Suspended') : t('Lifted or ended')}</LdStatus>
            <span className="ld-meta">{s.verifiedPerson ? t('Verified person: every wallet and document of theirs') : t('Wallet only: not verified with ZKPassport')}</span>
          </div>
          <p className={`${mono} mt-1`}>{s.wallet}</p>
          <p className="mt-1 break-words text-[15px]">{t('Reason: {reason}', { reason: s.reason })}</p>
          <p className="ld-meta mt-1">{when(s.createdAt)}{s.until ? ` → ${when(s.until)}` : ''}{s.liftedAt ? ` · ${t('lifted')} ${when(s.liftedAt)}` : ''}</p>
          {s.live && (
            <div className="mt-2"><Btn onClick={() => act(t('Lift this suspension?'), t('Lift'), async (why) => { const r = await call(`/api/operator/suspensions/${s.id}`, { method: 'DELETE', body: JSON.stringify({ reason: why }) }); if (r.ok) void load(); return r; })}>{t('Lift')}</Btn></div>
          )}
        </article>
      ))}
    </section>
  );
}

function Tickets() {
  const t = useT();
  const [status, setStatus] = useState<'active' | TicketStatus | 'all'>('active');
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState<any | null>(null);
  const [reply, setReply] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setRows(null);
    const r = await call(`/api/operator/tickets?status=${status}`);
    if (!r.ok) { setErr(r.data?.error ?? 'Error'); setRows([]); return; }
    setErr(null); setRows(r.data.tickets ?? []);
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  const show = async (id: string) => { const r = await call(`/api/operator/tickets/${id}`); if (r.ok) setOpen(r.data.ticket); };
  const send = async () => {
    const r = await call(`/api/operator/tickets/${open.id}`, { method: 'POST', body: JSON.stringify({ body: reply }) });
    if (!r.ok) { setErr(r.data?.error ?? 'Not sent'); return; }
    setReply(''); await show(open.id); void load();
  };
  const update = async (patch: { status?: string; priority?: string }) => {
    const r = await call(`/api/operator/tickets/${open.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    if (r.ok) { await show(open.id); void load(); }
  };

  if (open) {
    return (
      <section className="flex flex-col gap-3" data-testid="operator-ticket">
        <Btn variant="text" onClick={() => setOpen(null)} className="self-start">{t('Back to tickets')}</Btn>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[19px] font-semibold">{open.ref}</h2>
          <LdStatus kind={open.priority === 'urgent' ? 'danger' : open.priority === 'high' ? 'warn' : 'muted'}>{open.priority}</LdStatus>
          <span className="ld-meta">{t(CATEGORY_LABELS[open.category as TicketCategory] ?? open.category)} · {t(STATUS_LABELS[open.status as TicketStatus] ?? open.status)}</span>
        </div>
        <p className="break-words text-[17px] font-semibold">{open.subject}</p>
        <p className={mono}>{t('From')}: {open.wallet}{open.communityId ? ` · ${t('Community')}: ${open.communityId}` : ''}{open.reportedAddress ? ` · ${t('Account')}: ${open.reportedAddress}` : ''}</p>
        <ol className="flex flex-col gap-2">
          {(open.messages ?? []).map((m: any) => (
            <li key={m.id} className={`${card} ${m.author === 'operator' ? 'border-l-4 border-[#15171c]' : ''}`}>
              <p className="ld-small">{m.author === 'operator' ? t('Ledger Chat') : m.author === 'system' ? t('Note from the app') : t('The person')} · {when(m.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[16px]">{m.body}</p>
            </li>
          ))}
        </ol>
        <textarea className={`${input} min-h-[120px]`} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} aria-label={t('Answer as Ledger Chat')} placeholder={t('Answer as Ledger Chat')} />
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" disabled={!reply.trim()} onClick={() => void send()}>{t('Send answer')}</Btn>
          <Btn onClick={() => void update({ status: 'IN_PROGRESS' })}>{t('On it')}</Btn>
          <Btn onClick={() => void update({ status: 'RESOLVED' })}>{t('Resolved')}</Btn>
          <Btn variant="text" onClick={() => void update({ status: 'CLOSED' })}>{t('Close')}</Btn>
          <Btn variant="text" onClick={() => void update({ priority: open.priority === 'urgent' ? 'high' : 'urgent' })}>{open.priority === 'urgent' ? t('Not urgent') : t('Mark urgent')}</Btn>
        </div>
        {err && <LdWarn>{err}</LdWarn>}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3" data-testid="operator-tickets">
      <div className="overflow-x-auto">
        <LdSegmented<'active' | TicketStatus | 'all'>
          label={t('Status')}
          value={status}
          onChange={setStatus}
          options={[{ value: 'active', label: t('To answer') }, ...TICKET_STATUSES.map((s) => ({ value: s, label: t(STATUS_LABELS[s]) })), { value: 'all', label: t('All') }]}
        />
      </div>
      {err && <LdWarn>{err}</LdWarn>}
      {rows === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
      {rows?.length === 0 && <p className="ld-meta">{t('No tickets here.')}</p>}
      {rows && rows.length > 0 && (
        <ul className="ld-card divide-y divide-black/[0.06] overflow-hidden">
          {rows.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => void show(x.id)} className="flex min-h-[60px] w-full min-w-0 flex-wrap items-center gap-2 px-4 py-3 text-left">
                <LdStatus kind={x.priority === 'urgent' ? 'danger' : x.priority === 'high' ? 'warn' : 'muted'}>{x.priority}</LdStatus>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{x.subject}</span>
                  <span className="block truncate text-[13px] text-[#3d424b]">{x.ref} · {t(CATEGORY_LABELS[x.category as TicketCategory] ?? x.category)} · {t(STATUS_LABELS[x.status as TicketStatus] ?? x.status)} · {when(x.updatedAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Log() {
  const t = useT();
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { void call('/api/operator/actions').then((r) => setRows(r.ok ? r.data.actions ?? [] : [])); }, []);
  return (
    <section className="flex flex-col gap-2" data-testid="operator-log">
      {rows === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
      {rows?.length === 0 && <p className="ld-meta">{t('Nothing logged yet.')}</p>}
      {rows?.map((a) => (
        <article key={a.id} className={card}>
          <p className="text-[15px] font-semibold">{a.action} · {a.targetType}</p>
          <p className={mono}>{a.targetId}</p>
          <p className="mt-1 break-words text-[15px]">{a.reason}</p>
          <p className="ld-meta mt-1">{when(a.createdAt)} · <span className="break-all">{a.operator}</span></p>
        </article>
      ))}
    </section>
  );
}
