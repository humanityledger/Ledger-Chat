'use client';
/**
 * The live status board (/status). Reads /api/status/summary every 15 s while the page is visible,
 * and the 24-hour measured counts from /api/status/alpha. Nothing on it is estimated: a day without
 * measurements is grey, a component that is not configured says so.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import type { DayCount, StatusComponent, StatusSummary } from '@/lib/status/summary';
import s from './status.module.css';

const REFRESH_MS = 15_000;

const STATE_LABEL: Record<StatusComponent['state'], string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  outage: 'Outage',
  info: 'Not measured',
};

const OVERALL: Record<StatusSummary['overall'] | 'maintenance', { title: string; line: string }> = {
  operational: { title: 'All systems operational', line: 'Everything below was measured and answered as expected.' },
  degraded: { title: 'Some systems are degraded', line: 'Ledger Chat works, but at least one part is slow or failing more than usual.' },
  outage: { title: 'Part of the service is down', line: 'At least one part did not answer. Details below.' },
  maintenance: { title: 'Ledger Chat is under maintenance', line: 'The chat reopens by itself with the latest version as soon as the critical parts are green.' },
};

function dayState(d: DayCount | null): 'operational' | 'degraded' | 'outage' | 'none' {
  if (!d) return 'none';
  const total = d.operational + d.degraded + d.outage;
  if (d.outage / total > 0.02) return 'outage';
  if (d.outage + d.degraded > 0) return 'degraded';
  return 'operational';
}

function share(days: (DayCount | null)[]): number | null {
  let ok = 0, all = 0;
  for (const d of days) if (d) { ok += d.operational; all += d.operational + d.degraded + d.outage; }
  return all ? Math.floor((ok / all) * 10_000) / 100 : null;
}

function Bars({ days, t }: { days: (DayCount | null)[]; t: ReturnType<typeof useT> }) {
  return (
    <div className={s.bars} role="img" aria-label={t('Last 90 days')}>
      {days.map((d, i) => {
        const st = dayState(d);
        const label = d ? `${d.d}: ${t(st === 'none' ? 'No data' : STATE_LABEL[st])}` : t('No data');
        return <span key={i} className={`${s.bar} ${s[`bar_${st}`]}`} title={label} />;
      })}
    </div>
  );
}

function Row({ c, days, t }: { c: StatusComponent; days: (DayCount | null)[]; t: ReturnType<typeof useT> }) {
  const pct = share(days);
  return (
    <li className={s.row} data-state={c.state}>
      <div className={s.rowHead}>
        <div className={s.rowName}>
          <span className={`${s.dot} ${s[`dot_${c.state}`]}`} aria-hidden="true" />
          <div>
            <p className={s.name}>{t(c.name)}</p>
            <p className={s.desc}>{t(c.description)}</p>
          </div>
        </div>
        <div className={s.rowState}>
          <span className={`${s.pill} ${s[`pill_${c.state}`]}`}>{t(STATE_LABEL[c.state])}</span>
          <span className={s.detail}>{c.detail === '{value}' ? String(c.params?.value ?? '') : t(c.detail, c.params as any)}</span>
        </div>
      </div>
      <Bars days={days} t={t} />
      <div className={s.barsLegend}>
        <span>{t('90 days ago')}</span>
        <span>{pct === null ? t('No measurements yet') : t('{pct} % of checks operational', { pct })}</span>
        <span>{t('Today')}</span>
      </div>
    </li>
  );
}

export function StatusBoard() {
  const t = useT();
  const [data, setData] = useState<StatusSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    fetch('/api/status/summary', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: StatusSummary) => { setData(d); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    const poll = setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(tick); clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const kind = data ? (data.maintenance.on ? 'maintenance' : data.overall) : null;
  const ago = data ? Math.max(0, Math.round((now - Date.parse(data.checkedAt)) / 1000)) : null;
  const groups = useMemo(() => {
    const list = data?.components ?? [];
    return [
      { key: 'app', title: 'Ledger Chat', items: list.filter((c) => c.group === 'app') },
      { key: 'aztec', title: 'Aztec network', items: list.filter((c) => c.group === 'aztec') },
    ];
  }, [data]);

  return (
    <div className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t('Status')}</p>
        <h1 className={s.title}>{t('Ledger Chat status')}</h1>
        <p className={s.lead}>{t('Measured live from our servers and from the Aztec Alpha node. Refreshes every 15 seconds.')}</p>
      </header>

      <section className={`${s.overall} ${kind ? s[`overall_${kind}`] : ''}`} aria-live="polite">
        <span className={s.pulse} aria-hidden="true" />
        <div className={s.overallText}>
          <p className={s.overallTitle}>{kind ? t(OVERALL[kind].title) : failed ? t('The status could not be read.') : t('Checking…')}</p>
          {kind && <p className={s.overallLine}>{t(OVERALL[kind].line)}</p>}
        </div>
        {data && (
          <div className={s.meta}>
            <span>{t('Checked {seconds} s ago', { seconds: ago ?? 0 })}</span>
            {data.build.commit && <span className={s.mono}>{t('Version {commit}', { commit: data.build.commit })}</span>}
          </div>
        )}
      </section>

      {groups.map((g) => g.items.length > 0 && (
        <section key={g.key} className={s.group} aria-labelledby={`grp-${g.key}`}>
          <h2 id={`grp-${g.key}`} className={s.groupTitle}>{t(g.title)}</h2>
          <ul className={s.list}>
            {g.items.map((c) => <Row key={c.id} c={c} days={data?.history[c.id] ?? []} t={t} />)}
          </ul>
        </section>
      ))}

      <section className={s.legend} aria-label={t('Legend')}>
        <span><i className={`${s.swatch} ${s.bar_operational}`} />{t('Operational')}</span>
        <span><i className={`${s.swatch} ${s.bar_degraded}`} />{t('Degraded')}</span>
        <span><i className={`${s.swatch} ${s.bar_outage}`} />{t('Outage')}</span>
        <span><i className={`${s.swatch} ${s.bar_none}`} />{t('No data')}</span>
      </section>

      <section className={s.how}>
        <h2 className={s.groupTitle}>{t('How this is measured')}</h2>
        <p>{t('Every 20 seconds at most, each server queries the database and the cache, checks its own configuration, loads the ZKPassport verifier and reads the pinned Aztec Alpha node. Message and payment rows come from the reports that open Ledger Chat pages send. A day bar is red when more than 2 % of that day’s checks found an outage.')}</p>
        <p>{t('Ledger Chat closes for maintenance only when the database or sign in is down in two checks in a row. Problems in Aztec, XMTP or ZKPassport turn their bars red but never close the chat.')}</p>
        <p className={s.links}>
          <a href="/api/status/summary">{t('Raw data (JSON)')}</a>
          <a href="/protocol">{t('Protocol metrics')}</a>
          <a href="https://docs.aztec.network/networks" target="_blank" rel="noopener noreferrer">{t('Aztec network versions')}</a>
        </p>
      </section>
    </div>
  );
}
