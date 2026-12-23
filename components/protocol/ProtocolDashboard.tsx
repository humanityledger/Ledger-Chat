'use client';

import React from 'react';
import Link from 'next/link';
import { Download, RefreshCw } from 'lucide-react';
import { HLLogo } from '@/components/shared/HLLogo';
import { STATUS_LABEL, type Metric, type MetricStatus } from '@/lib/protocol/metrics';
import { useProtocolReport } from './useProtocolReport';
import { useT } from '@/lib/i18n/client';

const GROUPS: ReadonlyArray<{ id: Metric['group']; title: string; note: string }> = [
  { id: 'network', title: 'Network', note: 'The Aztec node, the Ethereum pins and what is deployed.' },
  { id: 'value', title: 'Value through the protocol', note: 'Agreements, private volume and protocol revenue.' },
  { id: 'token', title: 'HLC (retired)', note: 'The retired test token of the first private payment, read from public storage on Aztec Alpha. Payments use cUSDC.' },
  { id: 'onboarding', title: 'Network fees', note: 'Who pays the fee of each transaction.' },
];

const DOT: Record<MetricStatus, string> = {
  live: 'bg-[#3d6b00]',
  mismatch: 'bg-[#C0362C]',
  unavailable: 'bg-[#8F5B00]',
  'not-deployed': 'bg-[#93958A]',
  'not-measurable': 'bg-[#4b4f3b]',
};

function StatusTag({ status }: { status: MetricStatus }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#4b4f3b] whitespace-nowrap">
      <span className={`w-1.5 h-1.5 rounded-full ${DOT[status]}`} aria-hidden />
      {t(STATUS_LABEL[status])}
    </span>
  );
}

function MetricRow({ m }: { m: Metric }) {
  const t = useT();
  return (
    <li className="px-5 py-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-[14px] font-medium text-[#141900]">{m.label}</h3>
          <StatusTag status={m.status} />
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-[#4b4f3b] max-w-prose break-words">{m.detail}</p>
        <p className="mt-1 text-[12px] text-[#626554] break-words">{t("Source: {source}", { source: m.source })}</p>
      </div>
      <div className="sm:text-right sm:pt-0.5">
        <span className="text-[20px] font-semibold text-[#141900] tabular-nums tracking-tight">{m.value ?? '—'}</span>
      </div>
    </li>
  );
}

function Skeleton() {
  const t = useT();
  return (
    <div className="space-y-4" aria-busy="true" aria-label={t("Reading the network")}>
      {GROUPS.map((g) => (
        <div key={g.id} className="bg-white rounded-2xl border border-[#E8E8E6]">
          <div className="px-5 py-4 border-b border-[#E8E8E6]">
            <div className="h-4 w-40 bg-[#F2EDE4] rounded" />
          </div>
          {[0, 1].map((i) => (
            <div key={i} className="px-5 py-4 flex justify-between gap-6">
              <div className="space-y-2 flex-1">
                <div className="h-3.5 w-48 bg-[#F2EDE4] rounded" />
                <div className="h-3 w-full max-w-md bg-[#F2EDE4] rounded" />
              </div>
              <div className="h-6 w-24 bg-[#F2EDE4] rounded" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC`;
}

export function ProtocolDashboard() {
  const t = useT();
  const { state, reading, reload: load } = useProtocolReport();
  const report = state.kind === 'ready' ? state.report : null;

  return (
    <div className="min-h-screen bg-[#F9F3EA] text-[#141900]">
      <nav className="bg-white border-b border-[#E8E8E6]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <HLLogo size={24} theme="dark" />
            <span className="hidden sm:inline font-semibold text-[15px] tracking-tight whitespace-nowrap">{t("Ledger Chat")}</span>
            <span className="hidden sm:inline text-[15px] text-[#626554]">/</span>
            <span className="hidden sm:inline text-[15px] text-[#4b4f3b]">{t("Protocol")}</span>
          </Link>
          <Link
            href="/chat"
            className="h-11 px-4 shrink-0 whitespace-nowrap inline-flex items-center bg-[#141900] hover:bg-[#292E17] text-white rounded-xl text-[13px] font-medium transition-colors duration-150 ease-out"
          >
            {t("Open Ledger Chat")}
          </Link>
        </div>
      </nav>

      <header className="bg-white border-b border-[#E8E8E6]">
        <div className="max-w-5xl mx-auto px-6 py-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h1 className="text-[34px] md:text-[44px] font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("Protocol metrics")}</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#4b4f3b]">
              {t("Aggregate figures for Ledger Chat on Aztec Alpha, the Aztec network that settles on Ethereum mainnet. Each figure is read from its source when this page loads, or marked as not read, not deployed, or not measurable because the data is private by design. Nothing is estimated.")}
            </p>
            <p className="mt-3 text-[12px] text-[#626554] tabular-nums">
              {report
                ? t("{name} · L1 chain {l1ChainId} · {value} · {formatTime}", { name: report.network.name, l1ChainId: report.network.l1ChainId, value: 
                    report.anchorBlock !== null ? `L2 block ${report.anchorBlock.toLocaleString('en-US')}` : 'node not read', formatTime: formatTime(report.generatedAt) })
                : t("Reading…")}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void load()}
              disabled={reading}
              className="h-11 px-4 inline-flex items-center gap-1.5 bg-white border border-[#E8E8E6] rounded-xl text-[13px] font-medium hover:bg-[#F2EDE4] disabled:text-[#626554] transition-colors duration-150 ease-out"
            >
              <RefreshCw size={14} strokeWidth={1.5} />
              {reading ? t("Reading…") : t("Read again")}
            </button>
            <a
              href="/api/protocol/metrics?download=1"
              aria-disabled={!report}
              className={`h-11 px-4 inline-flex items-center gap-1.5 rounded-xl text-[13px] font-medium transition-colors duration-150 ease-out ${
                report ? 'bg-[#141900] hover:bg-[#292E17] text-white' : 'bg-[#F2EDE4] text-[#626554] pointer-events-none'
              }`}
            >
              <Download size={14} strokeWidth={1.5} />
              {t("Verification report")}
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-4">
        {state.kind === 'loading' ? (
          <Skeleton />
        ) : state.kind === 'error' ? (
          <section role="alert" className="rounded-2xl border border-[#F1C7C3] bg-[#FFF4F4] p-5">
            <h2 className="text-[14px] font-semibold text-[#C0362C]">{t("Metrics could not be read")}</h2>
            <p className="mt-1 text-[13px] text-[#C0362C]">
              {t("The server did not answer within 10 seconds. Every figure shows as — rather than a value that may be stale. It is read again every 30 seconds.")}
            </p>
          </section>
        ) : (
          <>
            {GROUPS.map((g) => {
              const items = state.report.metrics.filter((m) => m.group === g.id);
              if (!items.length) return null;
              return (
                <section key={g.id} className="bg-white rounded-2xl border border-[#E8E8E6]">
                  <header className="px-5 py-4 border-b border-[#E8E8E6]">
                    <h2 className="text-[14px] font-semibold">{t(g.title)}</h2>
                    <p className="text-[13px] text-[#626554] mt-0.5">{t(g.note)}</p>
                  </header>
                  <ul className="divide-y divide-[#E8E8E6]">
                    {items.map((m) => (
                      <MetricRow key={m.id} m={m} />
                    ))}
                  </ul>
                </section>
              );
            })}

            <section className="rounded-2xl border border-[#E8E8E6] bg-white px-5 py-4">
              <h2 className="text-[14px] font-semibold">{t("Why some figures cannot be shown")}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[#4b4f3b] max-w-prose">
                {t("Private transfers on Aztec hide amounts and recipients from everyone, including Humanity Ledger; on Alpha the account paying the network fee is public. A total of private volume can only exist if it is published as an aggregate; the protocol publishes none today, so this page shows none.")}
              </p>
              <p className="mt-3 text-[12px] text-[#626554] break-all">{t("Report digest (SHA-256): {0}", { 0: <span className="font-mono">{state.report.digest}</span> })}
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
