"use client";
/**
 * Support (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §5): my tickets, a new ticket, and the
 * conversation with Ledger Chat. Talks to /api/support/tickets. Tickets are read by the operator, so the
 * form says they are not end-to-end encrypted, and the server refuses recovery phrases and keys.
 *
 * Visibility (§6): one column up to 640 px, safe areas on every side, long text wraps, targets of 44 px.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LdNote, LdRadioGroup, LdSection, LdStatus, LdWarn } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { CATEGORY_LABELS, STATUS_LABELS, TICKET_CATEGORIES, type TicketCategory, type TicketStatus } from '@/lib/support/categories';

type Ticket = {
  id: string; ref: string; category: TicketCategory; subject: string; status: TicketStatus; priority: string;
  communityId?: string | null; createdAt: string; updatedAt: string; unseen?: boolean;
  messages?: { id: string; author: 'user' | 'operator' | 'system'; body: string; createdAt: string }[];
};

/** A design-system button that can submit a form (LdButton is always type="button"). */
function Btn({ variant = 'primary', className = '', type = 'button', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'text' }) {
  const v = variant === 'primary' ? 'ld-btn--primary' : variant === 'secondary' ? 'ld-btn--secondary' : 'ld-btn--text';
  return <button type={type} className={`ld-btn ${v} ${className}`} {...rest} />;
}

const input = 'w-full min-w-0 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[17px] leading-snug text-[#15171c] outline-none focus-visible:ring-2 focus-visible:ring-[#15171c]/30';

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
  const [view, setView] = useState<'list' | 'new' | 'ticket'>(startCategory ? 'new' : 'list');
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

  const submit = async () => {
    setBusy(true); setError(null);
    const r = await call('/api/support/tickets', { method: 'POST', body: JSON.stringify({ category, subject, body, communityId: startCommunity || undefined }) });
    setBusy(false);
    if (!r.ok) { setError(t(typeof r.data?.error === 'string' ? r.data.error : 'The ticket was not sent. Try again in a minute.')); return; }
    setSubject(''); setBody('');
    await load();
    await openTicket(r.data.ticket.id);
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
  const date = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <main
      className="min-h-[100dvh] bg-[#f6f7f9] text-[#15171c]"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(24px, env(safe-area-inset-bottom))', paddingLeft: 'max(16px, env(safe-area-inset-left))', paddingRight: 'max(16px, env(safe-area-inset-right))' }}
    >
      <div className="mx-auto flex w-full max-w-[640px] min-w-0 flex-col gap-4">
        <header className="sticky top-0 z-10 -mx-4 flex min-h-[56px] items-center gap-3 bg-[#f6f7f9]/95 px-4 backdrop-blur">
          {view === 'list'
            ? <Link href="/chat?settings=1" className="ld-btn ld-btn--text min-h-[44px]">{t('Back')}</Link>
            : <button type="button" className="ld-btn ld-btn--text min-h-[44px]" onClick={() => { setView('list'); setOpen(null); setError(null); }}>{t('Back')}</button>}
          <h1 className="min-w-0 flex-1 truncate text-[22px] font-semibold">{view === 'new' ? t('New ticket') : view === 'ticket' && open ? open.ref : t('Support and reports')}</h1>
        </header>

        {error && <div role="alert"><LdWarn>{error}</LdWarn></div>}

        {view === 'list' && (
          <>
            <Btn onClick={() => { setView('new'); setError(null); }} className="w-full min-h-[48px]">{t('Open a ticket')}</Btn>
            <LdNote>{t('Write to us about abuse, a child at risk, your account, payments, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.')}</LdNote>
            <LdSection>{unseen > 0 ? t('My tickets · {count} new answers', { count: unseen }) : t('My tickets')}</LdSection>
            {tickets === null && <p className="ld-meta" role="status">{t('Loading…')}</p>}
            {tickets && tickets.length === 0 && <p className="ld-meta">{t('You have no tickets.')}</p>}
            {tickets && tickets.length > 0 && (
              <ul className="ld-card divide-y divide-black/[0.06] overflow-hidden" data-testid="support-tickets">
                {tickets.map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => void openTicket(x.id)} className="flex min-h-[64px] w-full min-w-0 items-center gap-3 px-4 py-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px] font-semibold">{x.subject}</span>
                        <span className="block truncate text-[14px] text-[#3d424b]">{x.ref} · {t(CATEGORY_LABELS[x.category] ?? x.category)} · {date(x.updatedAt)}</span>
                      </span>
                      {x.unseen && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#15171c]" aria-label={t('New answer')} />}
                      <span className="shrink-0"><LdStatus kind={statusKind(x.status)}>{t(STATUS_LABELS[x.status] ?? x.status)}</LdStatus></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {view === 'new' && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <LdRadioGroup<TicketCategory>
              label={t('What is it about?')}
              value={category}
              onChange={setCategory}
              options={TICKET_CATEGORIES.map((c) => ({ value: c, label: t(CATEGORY_LABELS[c]) }))}
            />
            {category === 'child_safety' && <LdWarn>{t('If a child is in danger now, call your local emergency number first.')}</LdWarn>}
            <label className="flex flex-col gap-1.5">
              <span className="ld-label">{t('Subject')}</span>
              <input className={input} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} required minLength={3} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="ld-label">{t('What happened')}</span>
              <textarea className={`${input} min-h-[160px] resize-y`} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required minLength={10} />
            </label>
            <LdNote>{t('Ledger Chat reads tickets to help you: they are not end-to-end encrypted. Never write a recovery phrase, a private key, a password or data from your document. Nobody from Ledger Chat will ever ask for them.')}</LdNote>
            <Btn type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 10} className="w-full min-h-[48px]">{busy ? t('Sending…') : t('Send ticket')}</Btn>
          </form>
        )}

        {view === 'ticket' && open && (
          <section className="flex flex-col gap-3" data-testid="support-thread">
            <div className="flex flex-wrap items-center gap-2">
              <LdStatus kind={statusKind(open.status)}>{t(STATUS_LABELS[open.status] ?? open.status)}</LdStatus>
              <span className="ld-meta">{t(CATEGORY_LABELS[open.category] ?? open.category)}</span>
            </div>
            <h2 className="break-words text-[19px] font-semibold">{open.subject}</h2>
            <ol className="flex flex-col gap-2">
              {(open.messages ?? []).map((m) => (
                <li key={m.id} className={`ld-card px-4 py-3 ${m.author === 'operator' ? 'border-l-4 border-[#15171c]' : ''}`}>
                  <p className="ld-small">{m.author === 'operator' ? t('Ledger Chat') : m.author === 'system' ? t('Note from the app') : t('You')} · {date(m.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[16px] leading-relaxed">{m.body}</p>
                </li>
              ))}
            </ol>
            {open.status !== 'CLOSED' ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                <label className="flex flex-col gap-1.5">
                  <span className="ld-label">{t('Your answer')}</span>
                  <textarea className={`${input} min-h-[120px] resize-y`} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} />
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Btn type="submit" disabled={busy || !reply.trim()} className="min-h-[48px]">{t('Send')}</Btn>
                  <Btn type="button" variant="secondary" disabled={busy} onClick={() => void setTicketStatus('CLOSED')} className="min-h-[48px]">{t('Close ticket')}</Btn>
                </div>
              </form>
            ) : (
              <LdNote>{t('This ticket is closed. Open a new one if you need anything else.')}</LdNote>
            )}
            {open.status === 'RESOLVED' && (
              <Btn type="button" variant="text" onClick={() => void setTicketStatus('OPEN')}>{t('It is not solved: reopen')}</Btn>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
