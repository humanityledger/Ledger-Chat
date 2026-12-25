"use client";
/**
 * Support (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5; compact redesign the same day): my
 * tickets, a new ticket, and the conversation with Ledger Chat as a chat. Talks to /api/support/tickets.
 * Tickets are read by the operator, so the form says they are not end-to-end encrypted, and the server
 * refuses recovery phrases and keys.
 *
 * Report a problem (designs 282 and 289, 23 Dec 2026): a «Something does not work» ticket with, only if the
 * person turns it on, the technical data they see first (components/support/ProblemReport.tsx). /support?category=bug
 * opens it.
 *
 * Report an answer of Ledger Chat Agent (24 Dec 2026): /support?category=abuse&from=agent opens the form with the
 * answer already in it (lib/assistant/report.ts). The person sees it before anything is sent.
 *
 * Visibility (§6): one column up to 640 px (Frame: safe areas, sticky top bar), long text wraps, the
 * answer box stays above the keyboard and the gesture bar, targets of 44–48 px.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LdNote, LdStatus, LdWarn } from '@/components/ledger-ds';
import { takeForReport } from '@/lib/assistant/report';
import { useT } from '@/lib/i18n/client';
import { CATEGORY_LABELS, STATUS_LABELS, TICKET_CATEGORIES, type TicketCategory, type TicketStatus } from '@/lib/support/categories';
import { Frame, ago, cx, when } from '@/components/operator/kit';
import { ProblemReportForm, ProblemSent, problemSubject, type ProblemSubmit } from '@/components/support/ProblemReport';
import { collectDiagnostics, type Diagnostics } from '@/lib/support/diagnostics';

type Ticket = {
  id: string; ref: string; category: TicketCategory; subject: string; status: TicketStatus; priority: string;
  communityId?: string | null; createdAt: string; updatedAt: string; unseen?: boolean;
  messages?: { id: string; author: 'user' | 'operator' | 'system'; body: string; createdAt: string }[];
};

const field = 'w-full min-w-0 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[16px] leading-snug text-[#141900] outline-none focus-visible:ring-2 focus-visible:ring-[#141900]/30';

function Btn({ variant = 'primary', className = '', type = 'button', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'text' }) {
  const v = variant === 'primary' ? 'ld-btn--primary' : variant === 'secondary' ? 'ld-btn--secondary' : 'ld-btn--text';
  return <button type={type} className={cx('ld-btn min-h-[48px]', v, className)} {...rest} />;
}

function statusKind(s: TicketStatus): 'ok' | 'warn' | 'muted' {
  return s === 'WAITING_USER' ? 'warn' : s === 'RESOLVED' || s === 'CLOSED' ? 'muted' : 'ok';
}

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...init });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function SupportCenter() {
  const t = useT();
  const params = useSearchParams();
  const startCategory = params?.get('category');
  const startCommunity = params?.get('community');
  const [view, setView] = useState<'list' | 'new' | 'ticket' | 'problem' | 'sent'>(startCategory === 'bug' ? 'problem' : startCategory ? 'new' : 'list');
  const [sent, setSent] = useState<{ id: string; ref: string; withData: boolean } | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [open, setOpen] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [category, setCategory] = useState<TicketCategory>(TICKET_CATEGORIES.includes(startCategory as TicketCategory) ? (startCategory as TicketCategory) : 'abuse');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [reply, setReply] = useState('');

  const load = useCallback(async () => {
    const r = await call('/api/support/tickets');
    if (r.status === 401) { setError(t('You are signed out. Sign in again to see your tickets.')); setTickets([]); return; }
    if (!r.ok) { setError(t(typeof r.data?.error === 'string' ? r.data.error : 'Support is unavailable right now. Try again in a minute.')); setTickets([]); return; }
    setTickets(r.data.tickets ?? []);
  }, [t]);

  const openTicket = useCallback(async (id: string) => {
    setError(null);
    const r = await call(`/api/support/tickets/${id}`);
    if (!r.ok) { setError(t('This ticket could not be opened. Try again.')); return; }
    setOpen(r.data.ticket);
    setView('ticket');
  }, [t]);

  useEffect(() => { void load(); }, [load]);
  const fromAgent = params?.get('from') === 'agent';
  const taken = useRef(false);
  useEffect(() => {
    if (!fromAgent || taken.current) return;
    taken.current = true;
    const answer = takeForReport();
    setSubject(t('An answer from Ledger Chat Agent'));
    if (answer) setBody(`${t('What is wrong with it:')} \n\n${t('What Ledger Chat Agent answered:')}\n${answer}`);
  }, [fromAgent, t]);
  // Read on this device each time the form opens: nothing is sent until the person turns it on and sends.
  useEffect(() => { if (view === 'problem') setDiagnostics(collectDiagnostics({ buildEpoch: process.env.NEXT_PUBLIC_BUILD_EPOCH })); }, [view]);

  const submit = async () => {
    setBusy(true); setError(null);
    const r = await call('/api/support/tickets', { method: 'POST', body: JSON.stringify({ category, subject, body, communityId: startCommunity || undefined }) });
    setBusy(false);
    if (!r.ok) { setError(t(typeof r.data?.error === 'string' ? r.data.error : 'The ticket was not sent. Try again in a minute.')); return; }
    setSubject(''); setBody('');
    await load();
    await openTicket(r.data.ticket.id);
  };

  const submitProblem = async (p: ProblemSubmit) => {
    setBusy(true); setError(null);
    const payload = { category: 'bug', subject: problemSubject(p.area, t), body: p.body, ...(p.diagnostics ? { diagnostics: p.diagnostics } : {}) };
    const r = await call('/api/support/tickets', { method: 'POST', body: JSON.stringify(payload) });
    setBusy(false);
    if (!r.ok || !r.data?.ticket?.id) { setError(t(typeof r.data?.error === 'string' ? r.data.error : 'The ticket was not sent. Try again in a minute.')); return; }
    setSent({ id: r.data.ticket.id, ref: String(r.data.ticket.ref ?? ''), withData: Boolean(p.diagnostics) });
    setView('sent');
    void load();
  };

  const send = async () => {
    if (!open) return;
    setBusy(true); setError(null);
    const r = await call(`/api/support/tickets/${open.id}`, { method: 'POST', body: JSON.stringify({ body: reply }) });
    setBusy(false);
    if (!r.ok) { setError(t(typeof r.data?.error === 'string' ? r.data.error : 'The message was not sent. Try again in a minute.')); return; }
    setReply('');
    await openTicket(open.id);
    void load();
  };

  const setTicketStatus = async (status: 'CLOSED' | 'OPEN') => {
    if (!open) return;
    setBusy(true);
    const r = await call(`/api/support/tickets/${open.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setBusy(false);
    if (!r.ok) { setError(t('That change is not possible on this ticket.')); return; }
    await openTicket(open.id);
    void load();
  };

  const unseen = useMemo(() => (tickets ?? []).filter((x) => x.unseen).length, [tickets]);
  const back = view === 'list'
    ? <Link href="/chat?settings=1" className="ld-btn ld-btn--text min-h-[44px]">{t('Back')}</Link>
    : <button type="button" className="ld-btn ld-btn--text min-h-[44px]" onClick={() => { setView('list'); setOpen(null); setError(null); setSent(null); }}>{t('Back')}</button>;
  const title = view === 'new' ? t('New ticket') : view === 'problem' || view === 'sent' ? t('Report a problem') : view === 'ticket' && open ? open.ref : t('Support and reports');

  return (
    <Frame title={title} back={back} right={view === 'list' ? <Btn className="ld-btn--compact min-h-[44px] shrink-0 !w-auto" onClick={() => { setView('new'); setError(null); }}>{t('New')}</Btn> : undefined}>
      {error && <div role="alert"><LdWarn>{error}</LdWarn></div>}

      {view === 'list' && (
        <>
          <LdNote>{t('Write to us about abuse, a child at risk, your account, payments, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.')}</LdNote>
          <Btn variant="secondary" className="w-full" data-testid="open-problem-report" onClick={() => { setView('problem'); setError(null); }}>{t('Report a problem')}</Btn>
          <h2 className="ld-label !mt-1">{unseen > 0 ? t('My tickets · {count} new answers', { count: unseen }) : t('My tickets')}</h2>
          {tickets === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
          {tickets && tickets.length === 0 && (
            <div className="ld-card flex flex-col items-center gap-3 px-4 py-8 text-center">
              <p className="ld-meta">{t('You have no tickets.')}</p>
              <Btn onClick={() => setView('new')}>{t('Open a ticket')}</Btn>
            </div>
          )}
          {tickets && tickets.length > 0 && (
            <ul className="ld-card divide-y divide-black/[0.06] overflow-hidden" data-testid="support-tickets">
              {tickets.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => void openTicket(x.id)} className="flex min-h-[64px] w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left hover:bg-black/[0.02]">
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        {x.unseen && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#141900]" aria-label={t('New answer')} />}
                        <span className="truncate text-[16px] font-semibold">{x.subject}</span>
                      </span>
                      <span className="block truncate text-[13.5px] text-[#4b4f3b]">{t(STATUS_LABELS[x.status] ?? x.status)} · {t(CATEGORY_LABELS[x.category] ?? x.category)} · {x.ref}</span>
                    </span>
                    <span className="ld-meta shrink-0">{ago(x.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {view === 'new' && (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="ld-label !mb-1.5">{t('What is it about?')}</legend>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label={t('What is it about?')}>
              {TICKET_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={category === c}
                  onClick={() => setCategory(c)}
                  className={cx('flex min-h-[48px] items-center rounded-2xl border px-4 py-2 text-left text-[15px] leading-snug', category === c ? 'border-[#141900] bg-[#141900] text-white' : 'border-black/10 bg-white text-[#141900]')}
                >
                  {t(CATEGORY_LABELS[c])}
                </button>
              ))}
            </div>
          </fieldset>
          {category === 'child_safety' && <LdWarn>{t('If a child is in danger now, call your local emergency number first.')}</LdWarn>}
          <label className="flex flex-col gap-1.5">
            <span className="ld-label">{t('Subject')}</span>
            <input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} required minLength={3} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="ld-label">{t('What happened')}</span>
            <textarea className={cx(field, 'min-h-[140px] resize-y')} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required minLength={10} />
          </label>
          <LdNote>{t('Ledger Chat reads tickets to help you: they are not end-to-end encrypted. Never write a recovery phrase, a private key, a password or data from your document. Nobody from Ledger Chat will ever ask for them.')}</LdNote>
          <Btn type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 10} className="w-full">{busy ? t('Sending…') : t('Send ticket')}</Btn>
        </form>
      )}

      {view === 'problem' && diagnostics && (
        <ProblemReportForm diagnostics={diagnostics} busy={busy} onSubmit={(p) => void submitProblem(p)} />
      )}

      {view === 'sent' && sent && (
        <ProblemSent ticketRef={sent.ref} withData={sent.withData} onOpen={() => void openTicket(sent.id)} onDone={() => { setView('list'); setSent(null); }} />
      )}

      {view === 'ticket' && open && (
        <section className="flex min-w-0 flex-col gap-2" data-testid="support-thread">
          <div className="ld-card min-w-0 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <LdStatus kind={statusKind(open.status)}>{t(STATUS_LABELS[open.status] ?? open.status)}</LdStatus>
              <span className="ld-meta">{t(CATEGORY_LABELS[open.category] ?? open.category)}</span>
            </div>
            <h2 className="mt-1 break-words text-[17px] font-semibold">{open.subject}</h2>
          </div>
          <ol className="flex flex-col gap-2">
            {(open.messages ?? []).map((m) => (
              <li key={m.id} className={cx('max-w-[88%] rounded-2xl px-4 py-2.5', m.author === 'user' ? 'self-end bg-[#141900] text-white' : m.author === 'system' ? 'self-center bg-black/[0.05] text-[#4b4f3b]' : 'self-start bg-white')}>
                <p className={cx('text-[12.5px]', m.author === 'user' ? 'text-white/70' : 'text-[#4b4f3b]')}>{m.author === 'operator' ? t('Ledger Chat') : m.author === 'system' ? t('Note from the app') : t('You')} · {when(m.createdAt)}</p>
                <p className="whitespace-pre-wrap break-words text-[15.5px] leading-relaxed">{m.body}</p>
              </li>
            ))}
          </ol>
          {open.status !== 'CLOSED' ? (
            <form className="sticky bottom-0 -mx-4 flex flex-col gap-2 bg-[#f9f3ea]/95 px-4 py-2 backdrop-blur" style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }} onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <label className="sr-only" htmlFor="support-reply">{t('Your answer')}</label>
              <textarea id="support-reply" className={cx(field, 'min-h-[80px] resize-y')} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} placeholder={t('Your answer')} />
              <div className="grid grid-cols-2 gap-2">
                <Btn type="submit" disabled={busy || !reply.trim()}>{t('Send')}</Btn>
                <Btn variant="secondary" disabled={busy} onClick={() => void setTicketStatus('CLOSED')}>{t('Close ticket')}</Btn>
              </div>
              {open.status === 'RESOLVED' && <Btn variant="text" onClick={() => void setTicketStatus('OPEN')}>{t('It is not solved: reopen')}</Btn>}
            </form>
          ) : (
            <LdNote>{t('This ticket is closed. Open a new one if you need anything else.')}</LdNote>
          )}
        </section>
      )}
    </Frame>
  );
}
