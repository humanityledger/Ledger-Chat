'use client';
/**
 * components/beta/BetaPlaceRequest.tsx: one tap to ask for a place in the closed cUSDC beta with the
 * signed-in account, on /beta, for someone without an invitation code.
 *
 * The server side existed (POST /api/beta/cusdc/request, lib/beta/cusdc-beta-request.ts: "sent from
 * /beta by a signed-in wallet that has no invitation code") but no screen called it, so the only way
 * in without a code was the e-mail questionnaire. The request stores the wallet address and the date
 * only. When the operator approves it, GET /api/beta/cusdc/status reports `reserved: true` and
 * BetaGateView already lets that wallet join without typing a code. The e-mail form stays below.
 */
import React, { useState } from 'react';
import { useT } from '@/lib/i18n/client';

type View = { kind: 'idle' } | { kind: 'busy' } | { kind: 'state'; state: string } | { kind: 'error'; text: string };

/** The words for each answer of POST /api/beta/cusdc/request (pure, tested). */
export function placeRequestText(status: number | null, body: unknown): { ok: boolean; text: string } {
  const b = (body ?? {}) as { request?: unknown; error?: unknown };
  if (status === 200) {
    if (b.request === 'approved') return { ok: true, text: 'A place is reserved for this account. Reload this page to join without a code.' };
    if (b.request === 'declined') return { ok: false, text: 'This request was not approved. You can still ask by e-mail below.' };
    return { ok: true, text: 'Request sent. If a place is approved for this account, open ledgerchat.org/beta with it again: you will join without a code.' };
  }
  if (status === 401) return { ok: false, text: 'Sign in first, then ask again.' };
  if (status === 429) return { ok: false, text: 'Too many attempts. Try again in an hour.' };
  if (typeof b.error === 'string' && b.error) return { ok: false, text: b.error };
  return { ok: false, text: 'The request could not be sent. Check your connection and try again.' };
}

export function BetaPlaceRequest({ primaryClass }: { primaryClass: string }) {
  const t = useT();
  const [view, setView] = useState<View>({ kind: 'idle' });

  const ask = async () => {
    setView({ kind: 'busy' });
    let status: number | null = null;
    let body: unknown = null;
    try {
      const r = await fetch('/api/beta/cusdc/request', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      status = r.status;
      body = await r.json().catch(() => null);
    } catch {
      status = null;
    }
    const answer = placeRequestText(status, body);
    setView(answer.ok ? { kind: 'state', state: answer.text } : { kind: 'error', text: answer.text });
  };

  return (
    <section className="lg-card mb-6 rounded-[16px] border border-[#e8e8e6] bg-white p-5" aria-label={t('Ask with this account')} data-testid="beta-place-request">
      <p className="text-[15px] font-semibold text-[#141900]">{t('Ask with this account')}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-[#4b4f3b]">
        {t('One tap, no form: only this account and the date are sent. If a place is approved, you join without a code.')}
      </p>
      {view.kind === 'state' ? (
        <p className="mt-3 text-[14px] text-[#3d6b00]" role="status">{t(view.state)}</p>
      ) : (
        <>
          {view.kind === 'error' && <p className="mt-3 text-[14px] text-[#C0362C]" role="alert">{t(view.text)}</p>}
          <button type="button" className={`${primaryClass} mt-4 w-full`} onClick={ask} disabled={view.kind === 'busy'}>
            {view.kind === 'busy' ? t('Sending…') : t('Ask for a place')}
          </button>
        </>
      )}
    </section>
  );
}
