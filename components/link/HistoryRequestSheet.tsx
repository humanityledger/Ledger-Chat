'use client';
/**
 * "Send your chat history to your other device?" (lib/sync/history-relay-runtime.ts), for a device the
 * person did not just approve here with its choice (lib/sync/history-consent.ts). 24 Dec 2026: a sheet
 * over everything; it was a notice at the top that closed like any other, and closing it was a no.
 * Nothing is sent without "Send"; closing it, or ten minutes without an answer, is a no.
 */
import React, { useEffect, useState } from 'react';
import { MessagesSquare } from 'lucide-react';
import { HISTORY_REQUEST_EVENT, type HistoryRequestDetail } from '@/lib/sync/history-relay-runtime';
import { HISTORY_APPROVAL_TIMEOUT_MS } from '@/lib/sync/history-relay';
import { TopSheet } from '@/components/link/TopSheet';
import { useT } from '@/lib/i18n/client';

export function HistoryRequestSheet() {
  const tr = useT();
  const [asks, setAsks] = useState<HistoryRequestDetail[]>([]);

  useEffect(() => {
    const onRequest = (e: Event) => {
      const d = (e as CustomEvent<HistoryRequestDetail>).detail;
      if (d && typeof d.respond === 'function') setAsks((all) => [...all, d]);
    };
    window.addEventListener(HISTORY_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(HISTORY_REQUEST_EVENT, onRequest);
  }, []);

  const ask = asks[0];
  useEffect(() => {
    if (!ask) return;
    // The relay has stopped waiting by then: a later "Send" would do nothing.
    const t = setTimeout(() => setAsks((all) => all.filter((a) => a !== ask)), HISTORY_APPROVAL_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [ask]);

  if (!ask) return null;
  const answer = (ok: boolean) => { ask.respond(ok); setAsks((all) => all.filter((a) => a !== ask)); };
  return (
    <TopSheet key={`${ask.inst}-${ask.at}`} labelledBy="history-request-title" testId="history-request">
      <span className="lg-recessed w-10 h-10 rounded-xl bg-[#f2ede4] flex items-center justify-center"><MessagesSquare size={19} aria-hidden="true" /></span>
      <h2 id="history-request-title" className="mt-3 text-[17px] font-semibold">{tr("Send your chat history to your other device?")}</h2>
      <p className="mt-2 text-[14px] leading-[1.55] text-[#4b4f3b]">{tr("One of your devices ({device}) asks for your earlier messages. Send them only if you just signed in on a new phone or computer yourself.", { device: `…${String(ask.inst).slice(-6)}` })}</p>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => answer(false)} className="flex-1 h-11 rounded-xl border border-[#e8e8e6] text-[14px] hover:bg-[#f2ede4]">{tr("Don't send")}</button>
        <button type="button" onClick={() => answer(true)} className="lg-ink flex-1 h-11 rounded-xl bg-[#141900] text-white text-[14px] font-medium">{tr("Send")}</button>
      </div>
    </TopSheet>
  );
}
