'use client';
/**
 * /chat?debug=delivery: the delivery events of this browser (lib/xmtp/diag.ts), live, with a
 * button that copies them for a report. Shows only this device's own events, with ids shortened
 * and no message content. Nothing is sent anywhere.
 */
import React, { useEffect, useState } from 'react';
import { diagEvents, diagText, onDiag, type DiagEvent } from '@/lib/xmtp/diag';
import { useT } from '@/lib/i18n/client';

export default function DeliveryDebugPanel() {
  const tr = useT();
  const [events, setEvents] = useState<DiagEvent[]>(() => diagEvents());
  const [copied, setCopied] = useState(false);
  useEffect(() => onDiag(() => setEvents(diagEvents())), []);
  const last = events.slice(-60).reverse();
  const copy = () => {
    navigator.clipboard?.writeText(diagText()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }).catch(() => undefined);
  };
  return (
    <aside
      aria-label={tr("Delivery diagnostics")}
      className="fixed z-[3000] bottom-3 right-3 w-[min(560px,calc(100vw-24px))] max-h-[45vh] flex flex-col rounded-[20px] border lg-sheet text-[12px] text-[#141900]"
    >
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#e8e8e6]">
        <b>{tr("Delivery diagnostics · {length} events", { length: events.length })}</b>
        <button type="button" onClick={copy} className="icon-btn h-8 px-3 rounded-full border border-[#e8e8e6] font-semibold">
          {copied ? tr("Copied") : tr("Copy all")}
        </button>
      </div>
      <ol className="overflow-y-auto px-4 py-2 font-mono leading-[1.5]">
        {last.map((e, i) => (
          <li key={`${e.t}-${i}`}>
            <span className="text-[#626554]">{new Date(e.t).toISOString().slice(11, 19)}</span>{' '}
            <b className={e.kind.includes('fail') || e.kind === 'drop' || e.kind.includes('error') ? 'text-[#c0362c]' : ''}>{e.kind}</b>{' '}
            {e.detail ? JSON.stringify(e.detail) : ''}
          </li>
        ))}
        {last.length === 0 && <li className="text-[#626554]">{tr("No events yet. Keep this open and send or wait for a message.")}</li>}
      </ol>
    </aside>
  );
}
