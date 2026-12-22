'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, ChevronDown, Coins, Copy, EyeOff, FileCode2, Fuel, Handshake, Layers, RotateCw, Server, ShieldCheck, Ticket } from 'lucide-react';
import { Medallion } from '@/components/settings/Medallion';
import { STATUS_LABEL, type Metric, type MetricStatus } from '@/lib/protocol/metrics';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { useProtocolReport } from './useProtocolReport';
import { useT } from '@/lib/i18n/client';

/**
 * The private wallet's "Protocol" tab: what the wallet runs on, read live from the same endpoint as
 * /protocol (GET /api/protocol/metrics, every 30 s while visible). No figure of its own: every row
 * is a metric from that report, and a row the report does not carry says "Not read".
 *
 * Four short groups, in the order a person asks: is the network up, what am I paying in, what has
 * been checked, what stays private. The payment token is cUSDC (human.tech); HLC, a test token that
 * is no longer listed in the wallet on Alpha, stays on /protocol only.
 */
const GROUPS: { title: string; rows: { id: string; label: string }[] }[] = [
  {
    title: 'Network',
    rows: [
      { id: 'aztec-node', label: 'Aztec Alpha node' },
      { id: 'l1-pins', label: 'Ethereum mainnet (L1)' },
      { id: 'fee-payer', label: 'Network fees' },
    ],
  },
  {
    title: 'Payments',
    rows: [
      { id: 'cusdc', label: 'Payment token' },
      { id: 'cusdc-beta', label: 'Closed beta' },
      { id: 'escrows', label: 'Escrow agreements' },
    ],
  },
  {
    title: 'Assurance',
    rows: [
      { id: 'audit', label: 'External security audit' },
      { id: 'contracts', label: 'Contracts recorded on Aztec Alpha' },
    ],
  },
  {
    title: 'Privacy',
    rows: [{ id: 'shielded-volume', label: 'Total shielded volume' }],
  },
];

/** Status as a small tinted pill, like the rest of Ledger Chat (29 Nov 2026 redesign). */
const CHIP: Record<MetricStatus, string> = {
  live: 'bg-[#ecfdf3] text-[#067647] ring-[#abefc6]',
  mismatch: 'bg-[#fffaeb] text-[#b54708] ring-[#fedf89]',
  unavailable: 'bg-[#fef3f2] text-[#b42318] ring-[#fecdca]',
  'not-deployed': 'bg-[#f2f4f7] text-[#475467] ring-[#e4e7ec]',
  'not-measurable': 'bg-[#f2f4f7] text-[#344054] ring-[#e4e7ec]',
};
const DOT: Record<MetricStatus, string> = {
  live: 'bg-[#16a34a]',
  mismatch: 'bg-[#f59e0b]',
  unavailable: 'bg-[#dc2626]',
  'not-deployed': 'bg-[#98a2b3]',
  'not-measurable': 'bg-[#64748b]',
};
const ICON: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  'aztec-node': Server,
  'l1-pins': Layers,
  'fee-payer': Fuel,
  cusdc: Coins,
  'cusdc-beta': Ticket,
  escrows: Handshake,
  audit: ShieldCheck,
  contracts: FileCode2,
  'shielded-volume': EyeOff,
};

const short = (hex: string) => (hex.length > 14 ? `${hex.slice(0, 6)}…${hex.slice(-4)}` : hex);

function useSecondsSince(iso: string | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(at) ? Math.max(0, Math.round((now - at) / 1000)) : null;
}

function CopyAddress({ value }: { value: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }, () => {});
      }}
      className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#f4f5f7] font-mono text-[11.5px] text-[#4a505c] hover:text-[#15171c] transition-colors"
      aria-label={t('Copy address')}
    >
      {short(value)}
      {done ? <Check size={12} strokeWidth={2} /> : <Copy size={12} strokeWidth={1.8} />}
    </button>
  );
}

function StatusChip({ status }: { status: MetricStatus }) {
  const t = useT();
  return (
    <span className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-[11.5px] font-semibold ring-1 ring-inset ${CHIP[status]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${DOT[status]}`} aria-hidden />
      {t(STATUS_LABEL[status])}
    </span>
  );
}

function Row({ id, label, metric, loading }: { id: string; label: string; metric: Metric | undefined; loading: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const explorer = AZTEC_WALLET_CONFIG.explorer;
  const address = metric?.id === 'cusdc' && metric.raw && /^0x[0-9a-f]{64}$/i.test(metric.raw) ? metric.raw : null;
  const Icon = ICON[id] ?? Server;
  const canOpen = !!metric?.detail;
  return (
    <li>
      <div
        role={canOpen ? 'button' : undefined}
        tabIndex={canOpen ? 0 : undefined}
        aria-expanded={canOpen ? open : undefined}
        onClick={() => canOpen && setOpen((v) => !v)}
        onKeyDown={(e) => { if (canOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen((v) => !v); } }}
        className={`flex items-center gap-3.5 py-3.5 min-h-[64px] ${canOpen ? 'cursor-pointer' : ''}`}
      >
        <Medallion size={38}><Icon size={17} strokeWidth={1.8} /></Medallion>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-medium text-[#15171c] leading-snug">{t(metric?.label ?? label)}</p>
          {loading ? (
            <div className="mt-1.5 h-[22px] w-20 rounded-full bg-[#f1f3f5] animate-pulse motion-reduce:animate-none" aria-hidden />
          ) : metric ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <StatusChip status={metric.status} />
              {address && <CopyAddress value={address} />}
            </div>
          ) : (
            <p className="mt-1 text-[12.5px] text-[#b42318]">{t('Not read')}</p>
          )}
        </div>
        {loading ? (
          <div className="h-4 w-14 rounded-full bg-[#f1f3f5] animate-pulse motion-reduce:animate-none" aria-hidden />
        ) : address && explorer ? (
          <a
            href={`${explorer}/contracts/instances/${address}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 inline-flex items-center gap-1 text-[15px] font-semibold text-[#15171c] tabular-nums hover:underline underline-offset-4"
          >
            {metric?.value}
            <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden />
          </a>
        ) : (
          <span className="shrink-0 text-[15px] font-semibold text-[#15171c] tabular-nums text-right max-w-[45%]">{metric?.value ? t(metric.value) : '—'}</span>
        )}
        {canOpen ? <ChevronDown size={16} strokeWidth={1.8} className={`shrink-0 text-[#a3a9b4] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /> : null}
      </div>
      {open && metric?.detail ? (
        <div className="mb-3 -mt-1 ml-[52px] rounded-2xl bg-[#f7f8fa] px-3.5 py-3">
          <p className="text-[13px] leading-relaxed text-[#4a505c]">{t(metric.detail)}</p>
          {metric.source ? <p className="mt-1.5 text-[11.5px] text-[#8a919c]">{t('Source: {source}', { source: metric.source })}</p> : null}
        </div>
      ) : null}
    </li>
  );
}

export default function ProtocolSummary() {
  const t = useT();
  const { state, reading, reload } = useProtocolReport();
  const report = state.kind === 'ready' ? state.report : null;
  const loading = state.kind === 'loading';
  const age = useSecondsSince(report?.generatedAt);
  const node = report?.metrics.find((m) => m.id === 'aztec-node');
  const status: MetricStatus | null = node?.status ?? null;
  // 29 Nov 2026: a node that answers but differs from this build is not "unreachable".
  const headline = loading
    ? t('Reading…')
    : state.kind === 'error'
      ? t('Not read: the server did not answer')
      : status === 'live'
        ? t('Aztec Alpha is live')
        : status === 'mismatch'
          ? t('The node differs from this build')
          : t('Node unreachable');
  const tone = loading ? 'bg-[#c4c9d2]' : status === 'live' ? 'bg-[#16a34a]' : status === 'mismatch' ? 'bg-[#f59e0b]' : 'bg-[#dc2626]';

  return (
    <section className="space-y-4" aria-busy={loading || reading}>
      {/* The network, live */}
      <div className="relative overflow-hidden rounded-[28px] border border-[#eef0f3] bg-gradient-to-b from-white to-[#f7f8fa] px-5 py-5 shadow-[0_1px_2px_rgba(16,24,40,.04),0_18px_40px_-30px_rgba(16,24,40,.35)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 h-7 px-2.5 rounded-full bg-white ring-1 ring-[#eef0f3] text-[12.5px] font-medium text-[#344054]">
              <span className="relative flex w-2 h-2" aria-hidden>
                {status === 'live' && !loading ? <span className="absolute inset-0 rounded-full bg-[#16a34a] opacity-60 animate-ping motion-reduce:animate-none" /> : null}
                <span className={`relative w-2 h-2 rounded-full ${tone}`} />
              </span>
              {headline}
            </p>
            <p className="mt-3 text-[34px] font-semibold tracking-[-0.035em] leading-none text-[#15171c] tabular-nums">
              {report?.anchorBlock != null ? report.anchorBlock.toLocaleString('en-US') : '—'}
            </p>
            <p className="mt-2 text-[13px] text-[#5d6574]">
              {report?.anchorBlock != null ? t('Latest L2 block') : t('Block not read')}
              {age !== null && ` · ${t('read {s} s ago', { s: age })}`}
            </p>
          </div>
          <button
            type="button"
            onClick={reload}
            disabled={reading}
            aria-label={t('Read the figures again')}
            className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-full bg-white ring-1 ring-[#eef0f3] text-[#15171c] hover:bg-[#f2f4f7] active:scale-95 disabled:opacity-50 transition"
          >
            <RotateCw size={17} strokeWidth={1.8} className={reading ? 'animate-spin motion-reduce:animate-none' : ''} />
          </button>
        </div>
      </div>

      {GROUPS.map((g) => (
        <div key={g.title} className="lg-card rounded-[24px] border border-[#eef0f3] bg-white px-4 pt-4 pb-1">
          <h3 className="px-1 text-[11.5px] font-semibold uppercase tracking-[.08em] text-[#8a919c]">{t(g.title)}</h3>
          <ul className="divide-y divide-[#f1f3f5]">
            {g.rows.map((r) => (
              <Row key={r.id} id={r.id} label={r.label} loading={loading} metric={report?.metrics.find((m) => m.id === r.id)} />
            ))}
          </ul>
        </div>
      ))}

      {/* Where the figures come from */}
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="min-w-0 text-[12px] text-[#a3a9b4] truncate">
          {report ? t('Report digest {digest}', { digest: short(report.digest) }) : t('Read from the Aztec node. Nothing is sent.')}
        </p>
        <Link
          href="/protocol"
          className="shrink-0 inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-white ring-1 ring-[#eef0f3] text-[13px] font-medium text-[#15171c] hover:bg-[#f2f4f7] transition-colors"
        >
          {t('All metrics')}
          <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
