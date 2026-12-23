'use client';
/**
 * Settings, at the top under the verified identity: whether this account's closed beta is active
 * (2 Dec 2026). After a code is redeemed on /beta, this says so here, with the day, and that
 * private cUSDC payments are on. Read from /api/beta/cusdc/status, the same answer /beta uses.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { betaApplies } from '@/lib/beta/cusdc-beta-client';
import { membershipView, type GateStatus } from '@/lib/beta/gate';
import { useT } from '@/lib/i18n/client';

export function BetaMembership() {
  const t = useT();
  const [status, setStatus] = useState<GateStatus | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/beta/cusdc/status', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d) setStatus(d as GateStatus); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  const v = membershipView(status, betaApplies());
  if (!v) return null;
  const date = v.date ? new Date(v.date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const active = v.state === 'active';
  const inner = (
    <div className="flex items-center gap-3 px-4 py-3.5" data-testid="beta-membership" data-state={v.state}>
      <span
        aria-hidden
        className="w-11 h-7 shrink-0 rounded-[7px]"
        style={{ background: 'linear-gradient(160deg, #141900 0%, #141900 70%)', boxShadow: 'inset 0 0 0 1px rgba(246,227,161,0.28)' }}
      >
        <span className="block mt-[7px] ml-[6px] w-[11px] h-[9px] rounded-[2px]" style={{ background: 'linear-gradient(135deg, #f6e3a1, #c9a24b)' }} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold text-[#141900]">{t(v.title)}</span>
        <span className="block text-[12.5px] leading-snug text-[#626554] mt-0.5">{t(v.sub, { date })}</span>
      </span>
      {active ? (
        <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold bg-[#faffe6] text-[#3d6b00] border border-[#ecffa8]">{t("Active")}</span>
      ) : v.state === 'revoked' ? (
        <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold bg-[#fdecec] text-[#912018]">{t("Revoked")}</span>
      ) : (
        <ChevronRight size={16} className="shrink-0 text-[#b6b8b0]" aria-hidden />
      )}
    </div>
  );
  return (
    <div className="lg-group rounded-[20px] overflow-hidden">
      {v.state === 'join' || v.state === 'action' ? <Link href="/beta" className="block hover:bg-[#F9F3EA]">{inner}</Link> : inner}
    </div>
  );
}

export default BetaMembership;
