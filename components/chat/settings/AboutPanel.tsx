'use client';
/**
 * Settings › About Ledger Chat (design 223, 14 Dec 2026).
 *
 * The version is the build that is running, not a number someone typed: the day it was built
 * (NEXT_PUBLIC_BUILD_EPOCH, set once per `next build`) and the commit the server reports
 * (/api/health → version.commit, from RAILWAY_GIT_COMMIT_SHA). The audit row says what is true
 * today (deployments/aztec-mainnet.json keeps "audit": null until a signed report exists).
 */
import React, { useEffect, useState } from 'react';
import { ChevronRight, Code2, FileText, Info, Scale, Shield } from 'lucide-react';
import { LdCard } from '@/components/ledger-ds';
import { CLIENT_BUILD_EPOCH } from '@/lib/aztec/value-mode';
import { useT } from '@/lib/i18n/client';

export const SOURCE_URL = 'https://github.com/humanityledger/Ledger-Chat';
export const LICENSES_URL = `${SOURCE_URL}/blob/main/NOTICE`;

/** "14 Dec 2026" for a build epoch in seconds or milliseconds, or null when unknown. */
export function buildDay(epoch: number, locale?: string): string | null {
  if (!Number.isFinite(epoch)) return null;
  const ms = epoch < 1e12 ? epoch * 1000 : epoch;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

function Row({ icon, title, subtitle, href }: { icon: React.ReactNode; title: string; subtitle?: string; href?: string }) {
  const body = (
    <>
      <span className="ld-row__icon" aria-hidden="true">{icon}</span>
      <span className="ld-row__text">
        <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{title}</span>
        {subtitle ? <span className="ld-small" style={{ display: 'block' }}>{subtitle}</span> : null}
      </span>
      {href ? <ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)', flex: 'none' }} aria-hidden="true" /> : null}
    </>
  );
  if (!href) return <div className="ld-row">{body}</div>;
  const external = /^https?:/.test(href);
  return <a className="ld-row" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{body}</a>;
}

export function AboutPanel() {
  const t = useT();
  const [commit, setCommit] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const c = j?.version?.commit; if (alive && typeof c === 'string' && /^[0-9a-f]{7,40}$/i.test(c)) setCommit(c.slice(0, 7)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const day = buildDay(CLIENT_BUILD_EPOCH);
  const version = [day ? t('Build of {day}', { day }) : null, commit].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-col gap-4" data-testid="settings-about">
      <div className="flex flex-col items-center text-center gap-1 pt-2">
        <img src="/icon-192.png" alt="" width={64} height={64} className="rounded-[16px]" />
        <p className="ld-title mt-2">Ledger Chat</p>
        <p className="ld-small tabular-nums">{version ? `${version} · ` : ''}{t('by Humanity Ledger')}</p>
      </div>
      <LdCard>
        <Row icon={<FileText size={18} />} title={t('Terms')} href="/terms" />
        <Row icon={<Shield size={18} />} title={t('Privacy')} href="/privacy" />
        <Row icon={<Code2 size={18} />} title={t('Source code')} subtitle="github.com/humanityledger" href={SOURCE_URL} />
        <Row icon={<Scale size={18} />} title={t('Open source licences')} subtitle={t('MIT or Apache-2.0, at your option')} href={LICENSES_URL} />
        <Row icon={<Info size={18} />} title={t('External audit')} subtitle={t('None yet')} />
      </LdCard>
    </div>
  );
}
