"use client";
/**
 * The operator's panel (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5; compact redesign the same
 * day). Five sections in one row of tabs with counts: Reports, Communities (with the review queue and the
 * defence against waves), Suspensions, Tickets and Log. Every action opens a sheet that says what happens
 * and asks for the reason the affected people read (AskSheet); nothing acts on one tap.
 *
 * Shown only when GET /api/operator/me says so; every /api/operator route checks again on its own.
 * Visibility (§6): one column up to 880 px, rows wrap instead of overflowing, long addresses are
 * shortened with a copy button, targets of 40–48 px, safe areas on every side (Frame).
 */
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LdNote, LdStatus, LdWarn } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { CATEGORY_LABELS, STATUS_LABELS, TICKET_STATUSES, type TicketCategory, type TicketStatus } from '@/lib/support/categories';
import { Addr, AskSheet, Chips, Frame, ago, cx, when, type Ask } from './kit';

type Tab = 'reports' | 'communities' | 'suspensions' | 'tickets' | 'log';

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...init });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}
/** A call shaped for AskSheet: ok, or the server's error. */
async function act(url: string, method: string, body: object) {
  const r = await call(url, { method, body: JSON.stringify(body) });
  return { ok: r.ok, error: typeof r.data?.error === 'string' ? r.data.error : undefined };
}

function Btn({ variant = 'secondary', className = '', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'text' }) {
  const v = variant === 'primary' ? 'ld-btn--primary' : variant === 'danger' ? 'ld-btn--secondary ld-btn--danger' : variant === 'text' ? 'ld-btn--text' : 'ld-btn--secondary';
  // !w-auto: .ld-btn--primary stretches to 100%, which squeezed the search field next to it.
  return <button type="button" className={cx('ld-btn ld-btn--compact min-h-[44px] !w-auto', v, className)} {...rest} />;
}

const row = 'ld-card min-w-0 px-4 py-3';
const input = 'h-11 w-full min-w-0 rounded-full border border-black/10 bg-white px-4 text-[16px] text-[#141900] outline-none focus-visible:ring-2 focus-visible:ring-[#141900]/30';
function Loading() { const t = useT(); return <p className="ld-meta" role="status">{t('Loading…')}</p>; }
function Empty({ text }: { text: string }) { return <p className="ld-meta py-6 text-center">{text}</p>; }

export function OperatorPanel() {
  const t = useT();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('reports');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [counts, setCounts] = useState<{ reports?: number; review?: number; tickets?: number }>({});
  const [refresh, setRefresh] = useState(0);

  useEffect(() => { void call('/api/operator/me').then((r) => setAllowed(!!r.data?.operator)); }, []);
  // Counts on the tabs: what waits for the operator.
  useEffect(() => {
    if (!allowed) return;
    void Promise.all([
      call('/api/operator/reports?status=open'),
      call('/api/operator/communities?status=PENDING_REVIEW'),
      call('/api/operator/tickets?status=active'),
    ]).then(([r, c, k]) => setCounts({ reports: r.data?.groups?.length, review: c.data?.communities?.length, tickets: k.data?.tickets?.length }));
  }, [allowed, refresh]);

  const open = (a: Ask) => setAsk({ ...a, run: async (why) => { const r = await a.run(why); if (r.ok) setRefresh((n) => n + 1); return r; } });
  const back = <Link href="/chat" className="ld-btn ld-btn--text min-h-[44px]">{t('Back')}</Link>;

  if (allowed === null) return <Frame title={t('Operator')} back={back}><Loading /></Frame>;
  if (!allowed) {
    return (
      <Frame title={t('Operator')} back={back}>
        <LdNote>{t('This page is for the Ledger Chat operator.')}</LdNote>
      </Frame>
    );
  }

  return (
    <Frame wide title={t('Operator')} back={back}>
      <AskSheet ask={ask} onClose={() => setAsk(null)} />
      <Chips<Tab>
        role="tab"
        label={t('Section')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'reports', label: t('Reports'), count: counts.reports },
          { value: 'communities', label: t('Communities'), count: counts.review },
          { value: 'suspensions', label: t('Suspensions') },
          { value: 'tickets', label: t('Tickets'), count: counts.tickets },
          { value: 'log', label: t('Log') },
        ]}
      />
      <div key={`${tab}-${refresh}`} className="flex min-w-0 flex-col gap-2">
        {tab === 'reports' && <Reports open={open} />}
        {tab === 'communities' && <Communities open={open} />}
        {tab === 'suspensions' && <Suspensions open={open} />}
        {tab === 'tickets' && <Tickets />}
        {tab === 'log' && <Log />}
      </div>
    </Frame>
  );
}

type Open = (a: Ask) => void;

const REASON_LABEL: Record<string, string> = {
  spam: 'Spam or scam', harassment: 'Harassment or threats', sexual: 'Unwanted sexual content',
  child_safety: 'A child is at risk or is sexualised', other: 'Something else', not_given: 'No reason given',
  investment_scam: 'Scam or fake investment', impersonation: 'Pretends to be someone else',
};

function Reports({ open }: { open: Open }) {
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
  const resolve = (key: string, resolution: 'dismissed' | 'actioned') => open({
    title: resolution === 'actioned' ? t('Mark as acted on') : t('Dismiss'),
    confirm: resolution === 'actioned' ? t('Mark as acted on') : t('Dismiss'),
    needReason: true,
    run: (why) => act('/api/operator/reports', 'POST', { key, resolution, note: why }),
  });
  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="operator-reports">
      <Chips label={t('Status')} value={status} onChange={setStatus} options={[{ value: 'open', label: t('Open') }, { value: 'resolved', label: t('Resolved') }]} />
      {err && <LdWarn>{err}</LdWarn>}
      {groups === null && <Loading />}
      {groups?.length === 0 && <Empty text={t('No reports here.')} />}
      {groups?.map((g) => (
        <article key={g.key} className={cx(row, g.childSafety && 'border-l-4 border-[#c0362c]')}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {g.childSafety && <LdStatus kind="danger">{t('Child safety')}</LdStatus>}
            <span className="text-[15.5px] font-semibold">{g.kind}</span>
            <span className="ld-meta">{g.reporters === 1 ? t('1 person') : t('{count} people', { count: g.reporters })} · {ago(g.last)}</span>
            {g.status === 'ESCALATED' && <LdStatus kind="warn">{t('Escalated')}</LdStatus>}
          </div>
          <p className="mt-1 break-words text-[14.5px]">{Object.entries(g.reasons as Record<string, number>).map(([k, n]) => `${t(REASON_LABEL[k] ?? k)}${n > 1 ? ` × ${n}` : ''}`).join(' · ')}</p>
          <div className="mt-1 flex min-w-0 flex-wrap gap-x-3">
            {g.reportedAddress && <Addr label={t('Account')} value={g.reportedAddress} />}
            {g.communityId && <Addr label={t('Community')} value={g.communityId} />}
            {!g.reportedAddress && !g.communityId && <Addr value={g.key} />}
          </div>
          {g.evidence?.length > 0 && (
            <details className="mt-1">
              <summary className="flex min-h-[40px] cursor-pointer items-center text-[14.5px] font-semibold">{t('Text the reporters chose to attach ({count})', { count: g.evidence.length })}</summary>
              {g.evidence.map((e: string, i: number) => <p key={i} className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[#f9f3ea] p-3 text-[14.5px]">{e}</p>)}
            </details>
          )}
          {g.status !== 'RESOLVED' && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn onClick={() => resolve(g.key, 'actioned')}>{t('Mark as acted on')}</Btn>
              <Btn variant="text" onClick={() => resolve(g.key, 'dismissed')}>{t('Dismiss')}</Btn>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

const REMOVE_TEXT = 'Nobody can join it, it leaves Discover and non-members can no longer find it. Members see the reason and can appeal. Its data is kept. You can restore it later.';
const SUSPEND_TEXT = 'The person behind this wallet can no longer create or join communities or post stories, with any wallet or document of theirs. They keep access to their money and can appeal in Support.';

/** The two most useful actions for each status first; the rest under More. */
const ACTIONS_FOR: Record<string, { action: string; label: string; danger?: boolean; text?: string }[]> = {
  PENDING_REVIEW: [{ action: 'approve', label: 'Approve for Discover' }, { action: 'remove', label: 'Remove', danger: true, text: REMOVE_TEXT }, { action: 'hide', label: 'Keep out of Discover' }],
  ACTIVE: [{ action: 'hide', label: 'Hide from Discover' }, { action: 'remove', label: 'Remove', danger: true, text: REMOVE_TEXT }, { action: 'freeze', label: 'Freeze' }],
  HIDDEN: [{ action: 'unhide', label: 'Show in Discover again' }, { action: 'remove', label: 'Remove', danger: true, text: REMOVE_TEXT }, { action: 'freeze', label: 'Freeze' }],
  FROZEN: [{ action: 'unfreeze', label: 'Unfreeze' }, { action: 'remove', label: 'Remove', danger: true, text: REMOVE_TEXT }],
  REMOVED: [{ action: 'restore', label: 'Restore' }],
};

type StatusFilter = 'all' | 'PENDING_REVIEW' | 'ACTIVE' | 'HIDDEN' | 'FROZEN' | 'REMOVED';

/** Review mode and the surge breaker, in one line (lib/moderation/raid.ts). */
function Waves({ open }: { open: Open }) {
  const t = useT();
  const [s, setS] = useState<{ reviewAll: boolean; surgeActive: boolean; surgeUntil: string | null } | null>(null);
  useEffect(() => { void call('/api/operator/switches').then((r) => { if (r.ok) setS(r.data); }); }, []);
  if (!s) return null;
  const on = s.reviewAll || s.surgeActive;
  return (
    // Text on its own line, buttons below: side by side, the text was squeezed into one word per line at 390 px.
    <div className={cx(row, 'flex flex-col gap-2')} data-testid="operator-waves">
      <span className="flex min-w-0 flex-col">
        <span className="text-[15.5px] font-semibold">{t('Review mode')} · <span className={on ? 'text-[#8f5b00]' : 'text-[#3d6b00]'}>{on ? t('On') : t('Off')}</span></span>
        <span className="ld-meta break-words">
          {s.surgeActive ? t('A wave was detected: new public communities wait for review until {time}.', { time: when(s.surgeUntil) }) : t('New and renamed public communities wait for your approval before Discover.')}
        </span>
      </span>
      <div className="flex flex-wrap items-center gap-2">
      <Btn variant={s.reviewAll ? 'secondary' : 'primary'} onClick={() => open({
        title: s.reviewAll ? t('Turn review mode off') : t('Turn review mode on'),
        text: t('With review mode on, every new public community, and every public community that changes its name, description or picture, waits for your approval before it appears in Discover. Members can use it meanwhile.'),
        confirm: s.reviewAll ? t('Turn review mode off') : t('Turn review mode on'),
        run: (why) => act('/api/operator/switches', 'POST', { reviewAll: !s.reviewAll, reason: why || (s.reviewAll ? 'review mode off' : 'review mode on') }),
      })}>{s.reviewAll ? t('Turn off') : t('Turn on')}</Btn>
      {s.surgeActive && <Btn variant="text" onClick={() => open({ title: t('End the automatic review'), confirm: t('End the automatic review'), run: (why) => act('/api/operator/switches', 'POST', { endSurge: true, reason: why || 'wave over' }) })}>{t('End the automatic review')}</Btn>}
      </div>
    </div>
  );
}

function Communities({ open }: { open: Open }) {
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
  const bulk = (action: 'approve' | 'remove' | 'hide', label: string, danger = false) => open({
    title: t('{action} {count} communities?', { action: t(label), count: picked.size }),
    text: action === 'remove' ? t(REMOVE_TEXT) : undefined,
    confirm: t(label),
    danger,
    needReason: true,
    run: (why) => act('/api/operator/communities/bulk', 'POST', { ids: [...picked], action, reason: why }),
  });
  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="operator-communities">
      <Waves open={open} />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input className={cx(input, 'flex-1')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, id or owner address')} aria-label={t('Search communities')} type="search" />
        <Btn variant="primary" type="submit" className="shrink-0">{t('Search')}</Btn>
      </form>
      <Chips<StatusFilter> label={t('Status')} value={status} onChange={setStatus} options={[
        { value: 'PENDING_REVIEW', label: t('To review') },
        { value: 'ACTIVE', label: t('In Discover') },
        { value: 'HIDDEN', label: t('Hidden') },
        { value: 'FROZEN', label: t('Frozen') },
        { value: 'REMOVED', label: t('Removed') },
        { value: 'all', label: t('All') },
      ]} />
      <Chips<'0' | '1' | '24'> label={t('Created')} value={since} onChange={setSince} options={[{ value: '0', label: t('Any time') }, { value: '1', label: t('Last hour') }, { value: '24', label: t('Last 24 hours') }]} />
      {rows && rows.length > 0 && (
        <div className="sticky top-[56px] z-[5] -mx-4 flex flex-wrap items-center gap-2 bg-[#f9f3ea]/95 px-4 py-1.5 backdrop-blur">
          <Btn variant="text" onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((c) => c.id)))}>
            {picked.size === rows.length ? t('Select none') : t('Select all {count}', { count: rows.length })}
          </Btn>
          {picked.size > 0 && (
            <>
              <span className="ld-meta">{t('{count} selected', { count: picked.size })}</span>
              {status === 'PENDING_REVIEW' && <Btn variant="primary" onClick={() => bulk('approve', 'Approve for Discover')}>{t('Approve selected')}</Btn>}
              <Btn onClick={() => bulk('hide', 'Keep out of Discover')}>{t('Keep out of Discover')}</Btn>
              <Btn variant="danger" onClick={() => bulk('remove', 'Remove', true)}>{t('Remove selected')}</Btn>
            </>
          )}
        </div>
      )}
      {err && <LdWarn>{err}</LdWarn>}
      {rows === null && <Loading />}
      {rows?.length === 0 && <Empty text={status === 'PENDING_REVIEW' ? t('Nothing waiting for review.') : t('No communities found.')} />}
      {rows?.map((c) => {
        const [first, second, ...more] = ACTIONS_FOR[c.moderationStatus] ?? ACTIONS_FOR.ACTIVE;
        const doIt = (a: { action: string; label: string; danger?: boolean; text?: string }) => open({
          title: t('{action} {name}?', { action: t(a.label), name: c.name }),
          text: a.text ? t(a.text) : undefined,
          confirm: t(a.label),
          danger: a.danger,
          needReason: true,
          run: (why) => act(`/api/operator/communities/${encodeURIComponent(c.id)}`, 'POST', { action: a.action, reason: why }),
        });
        return (
          <article key={c.id} className={cx(row, 'flex gap-2')}>
            <label className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center">
              <input type="checkbox" className="h-5 w-5 accent-[#141900]" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={t('Select {name}', { name: c.name })} />
            </label>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="min-w-0 break-words text-[16px] font-semibold">{c.name}</h3>
                <LdStatus kind={c.moderationStatus === 'ACTIVE' ? 'ok' : c.moderationStatus === 'REMOVED' ? 'danger' : 'warn'}>{c.moderationStatus}</LdStatus>
              </div>
              <p className="ld-meta break-words">
                {c.isPrivate ? t('Private') : t('Public')} · {c.members === 1 ? t('1 member') : t('{count} members', { count: c.members })}{c.openReports ? ` · ${t('{count} open reports', { count: c.openReports })}` : ''} · {ago(c.createdAt)}
              </p>
              {c.description && <p className="mt-0.5 line-clamp-2 break-words text-[14.5px] text-[#4b4f3b]">{c.description}</p>}
              {c.moderationReason && <p className="mt-0.5 break-words text-[14px] text-[#4b4f3b]">{t('Reason: {reason}', { reason: t(c.moderationReason) })}</p>}
              <div className="mt-0.5 min-w-0"><Addr label={t('Owner')} value={c.ownerAddress} /></div>
              <div className="mt-2 flex flex-wrap items-start gap-2">
                {first && <Btn variant={first.danger ? 'danger' : 'primary'} onClick={() => doIt(first)}>{t(first.label)}</Btn>}
                {second && <Btn variant={second.danger ? 'danger' : 'secondary'} onClick={() => doIt(second)}>{t(second.label)}</Btn>}
                {/* Full width: the open menu starts at the left edge and never runs past the screen (412 px check). */}
                <details className="w-full min-w-0">
                  <summary className="ld-btn ld-btn--text ld-btn--compact min-h-[44px] cursor-pointer list-none">{t('More')}</summary>
                  <div className="mt-1 flex flex-col items-start gap-1">
                    {more.map((a) => <Btn key={a.action} variant="text" className="!h-auto whitespace-normal py-2 text-left" onClick={() => doIt(a)}>{t(a.label)}</Btn>)}
                    <Btn variant="text" className="!h-auto whitespace-normal py-2 text-left" onClick={() => open({
                      title: t('Suspend the owner?'),
                      text: t('{text} Every community they own is removed too.', { text: t(SUSPEND_TEXT) }),
                      confirm: t('Suspend'),
                      danger: true,
                      needReason: true,
                      run: (why) => act('/api/operator/suspensions', 'POST', { wallet: c.ownerAddress, reason: why, communities: 'remove' }),
                    })}>{t('Suspend the owner and remove their communities')}</Btn>
                  </div>
                </details>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function Suspensions({ open }: { open: Open }) {
  const t = useT();
  const [rows, setRows] = useState<any[] | null>(null);
  const [wallet, setWallet] = useState('');
  const [days, setDays] = useState('');
  useEffect(() => { void call('/api/operator/suspensions').then((r) => setRows(r.ok ? r.data.suspensions ?? [] : [])); }, []);
  const valid = /^0x[0-9a-fA-F]{40,64}$/.test(wallet);
  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="operator-suspensions">
      <form className={cx(row, 'flex flex-col gap-2 sm:flex-row sm:items-end')} onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        open({
          title: t('Suspend this person?'),
          text: t('{text} Every community they own is frozen.', { text: t(SUSPEND_TEXT) }),
          confirm: t('Suspend'),
          danger: true,
          needReason: true,
          run: async (why) => { const r = await act('/api/operator/suspensions', 'POST', { wallet, reason: why, days: days ? Number(days) : undefined, communities: 'freeze' }); if (r.ok) { setWallet(''); setDays(''); } return r; },
        });
      }}>
        <label className="flex min-w-0 flex-1 flex-col gap-1"><span className="ld-label">{t('Wallet address')}</span><input className={cx(input, 'font-mono')} value={wallet} onChange={(e) => setWallet(e.target.value.trim())} placeholder="0x…" /></label>
        <label className="flex flex-col gap-1 sm:w-40"><span className="ld-label">{t('Days (empty: until lifted)')}</span><input className={input} value={days} onChange={(e) => setDays(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" /></label>
        <Btn variant="danger" type="submit" disabled={!valid} className="shrink-0">{t('Suspend')}</Btn>
      </form>
      {rows === null && <Loading />}
      {rows?.length === 0 && <Empty text={t('Nobody is suspended.')} />}
      {rows?.map((s) => (
        <article key={s.id} className={row}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <LdStatus kind={s.live ? 'danger' : 'muted'}>{s.live ? t('Suspended') : t('Lifted or ended')}</LdStatus>
            <Addr value={s.wallet} />
          </div>
          <p className="mt-1 break-words text-[14.5px]">{t('Reason: {reason}', { reason: s.reason })}</p>
          <p className="ld-meta break-words">{s.verifiedPerson ? t('Verified person: every wallet and document of theirs') : t('Wallet only: not verified with ZKPassport')} · {when(s.createdAt)}{s.until ? ` → ${when(s.until)}` : ''}</p>
          {s.live && <div className="mt-2"><Btn onClick={() => open({ title: t('Lift this suspension?'), confirm: t('Lift'), needReason: true, run: (why) => act(`/api/operator/suspensions/${s.id}`, 'DELETE', { reason: why }) })}>{t('Lift')}</Btn></div>}
        </article>
      ))}
    </section>
  );
}

function Tickets() {
  const t = useT();
  const [status, setStatus] = useState<'active' | TicketStatus | 'all'>('active');
  const [rows, setRows] = useState<any[] | null>(null);
  const [openT, setOpenT] = useState<any | null>(null);
  const [reply, setReply] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setRows(null);
    const r = await call(`/api/operator/tickets?status=${status}`);
    if (!r.ok) { setErr(r.data?.error ?? 'Error'); setRows([]); return; }
    setErr(null); setRows(r.data.tickets ?? []);
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  const show = async (id: string) => { const r = await call(`/api/operator/tickets/${id}`); if (r.ok) setOpenT(r.data.ticket); };
  const send = async () => {
    setBusy(true);
    const r = await call(`/api/operator/tickets/${openT.id}`, { method: 'POST', body: JSON.stringify({ body: reply }) });
    setBusy(false);
    if (!r.ok) { setErr(r.data?.error ?? 'Not sent'); return; }
    setReply(''); await show(openT.id); void load();
  };
  const update = async (patch: { status?: string; priority?: string }) => {
    const r = await call(`/api/operator/tickets/${openT.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    if (r.ok) { await show(openT.id); void load(); }
  };
  const prio = (p: string) => <LdStatus kind={p === 'urgent' ? 'danger' : p === 'high' ? 'warn' : 'muted'}>{p}</LdStatus>;

  if (openT) {
    return (
      <section className="flex min-w-0 flex-col gap-2" data-testid="operator-ticket">
        <Btn variant="text" onClick={() => setOpenT(null)} className="self-start">{t('Back to tickets')}</Btn>
        <div className={row}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[14px]">{openT.ref}</span>
            {prio(openT.priority)}
            <span className="ld-meta">{t(CATEGORY_LABELS[openT.category as TicketCategory] ?? openT.category)} · {t(STATUS_LABELS[openT.status as TicketStatus] ?? openT.status)}</span>
          </div>
          <h2 className="mt-1 break-words text-[17px] font-semibold">{openT.subject}</h2>
          <div className="mt-1 flex min-w-0 flex-wrap gap-x-3"><Addr label={t('From')} value={openT.wallet} />{openT.communityId && <Addr label={t('Community')} value={openT.communityId} />}{openT.reportedAddress && <Addr label={t('Account')} value={openT.reportedAddress} />}</div>
        </div>
        <ol className="flex flex-col gap-2">
          {(openT.messages ?? []).map((m: any) => (
            <li key={m.id} className={cx('max-w-[92%] rounded-2xl px-4 py-2.5', m.author === 'operator' ? 'self-end bg-[#141900] text-white' : 'self-start bg-white')}>
              <p className={cx('text-[12.5px]', m.author === 'operator' ? 'text-white/70' : 'text-[#4b4f3b]')}>{m.author === 'operator' ? t('Ledger Chat') : m.author === 'system' ? t('Note from the app') : t('The person')} · {when(m.createdAt)}</p>
              <p className="whitespace-pre-wrap break-words text-[15.5px] leading-relaxed">{m.body}</p>
            </li>
          ))}
        </ol>
        <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 bg-[#f9f3ea]/95 px-4 py-2 backdrop-blur" style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}>
          <textarea className="min-h-[88px] w-full min-w-0 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-[#141900]/30" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} aria-label={t('Answer as Ledger Chat')} placeholder={t('Answer as Ledger Chat')} />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" disabled={busy || !reply.trim()} onClick={() => void send()}>{t('Send answer')}</Btn>
            <Btn onClick={() => void update({ status: 'IN_PROGRESS' })}>{t('On it')}</Btn>
            <Btn onClick={() => void update({ status: 'RESOLVED' })}>{t('Resolved')}</Btn>
            <Btn variant="text" onClick={() => void update({ status: 'CLOSED' })}>{t('Close')}</Btn>
            <Btn variant="text" onClick={() => void update({ priority: openT.priority === 'urgent' ? 'high' : 'urgent' })}>{openT.priority === 'urgent' ? t('Not urgent') : t('Mark urgent')}</Btn>
          </div>
          {err && <LdWarn>{err}</LdWarn>}
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="operator-tickets">
      <Chips<'active' | TicketStatus | 'all'> label={t('Status')} value={status} onChange={setStatus} options={[{ value: 'active', label: t('To answer') }, ...TICKET_STATUSES.map((s) => ({ value: s, label: t(STATUS_LABELS[s]) })), { value: 'all', label: t('All') }]} />
      {err && <LdWarn>{err}</LdWarn>}
      {rows === null && <Loading />}
      {rows?.length === 0 && <Empty text={t('No tickets here.')} />}
      {rows && rows.length > 0 && (
        <ul className="ld-card divide-y divide-black/[0.06] overflow-hidden">
          {rows.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => void show(x.id)} className="flex min-h-[60px] w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left hover:bg-black/[0.02]">
                <span className="shrink-0">{prio(x.priority)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-semibold">{x.subject}</span>
                  <span className="block truncate text-[13px] text-[#4b4f3b]">{x.ref} · {t(CATEGORY_LABELS[x.category as TicketCategory] ?? x.category)} · {t(STATUS_LABELS[x.status as TicketStatus] ?? x.status)}</span>
                </span>
                <span className="ld-meta shrink-0">{ago(x.updatedAt)}</span>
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
    <section className="flex min-w-0 flex-col gap-2" data-testid="operator-log">
      {rows === null && <Loading />}
      {rows?.length === 0 && <Empty text={t('Nothing logged yet.')} />}
      {rows && rows.length > 0 && (
        <ul className="ld-card divide-y divide-black/[0.06] overflow-hidden">
          {rows.map((a) => (
            <li key={a.id} className="min-w-0 px-4 py-2.5">
              <p className="flex flex-wrap items-center gap-x-2 text-[14.5px]"><span className="font-semibold">{a.action}</span><span className="ld-meta">{a.targetType} · {when(a.createdAt)}</span></p>
              <p className="break-words text-[14px] text-[#4b4f3b]">{a.reason}</p>
              <div className="flex min-w-0 flex-wrap gap-x-3"><Addr value={a.targetId} /><Addr label={t('By')} value={a.operator} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
