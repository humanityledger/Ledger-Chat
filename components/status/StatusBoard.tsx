'use client';
/**
 * The live status board (/status). Reads /api/status/summary every 15 s while the page is visible.
 * Nothing on it is estimated: every bar, figure and incident comes from a measurement
 * (lib/status/summary.ts); a day without measurements is grey, a feature that is off is yellow.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertTriangle, XCircle, Wrench, Info } from 'lucide-react';
import { useLocale, useT } from '@/lib/i18n/client';
import { HTML_LANG } from '@/lib/i18n/locales';
import { availability, dayState, incidentChecks, incidents, slowBlockMinutes, type DayCount, type Incident } from '@/lib/status/logic';
import type { StatusComponent, StatusSummary } from '@/lib/status/summary';
import { STATUS_NOTICES } from '@/lib/status/notices';
import s from './status.module.css';

const REFRESH_MS = 15_000;
type T = ReturnType<typeof useT>;
type Kind = StatusSummary['overall'] | 'maintenance';

const STATE_LABEL: Record<StatusComponent['state'], string> = {
  operational: 'Operational',
  limited: 'Limited',
  degraded: 'Degraded',
  outage: 'Outage',
  info: 'Nothing to measure',
};

const OVERALL: Record<Kind, { title: string; line: string }> = {
  operational: { title: 'All systems operational', line: 'Everything below was measured and answered as expected.' },
  limited: { title: 'Operational, with limits', line: 'Ledger Chat works. Some features are switched off or not configured yet.' },
  degraded: { title: 'Some systems are degraded', line: 'Ledger Chat works, but at least one part is slow or failing more than usual.' },
  outage: { title: 'Part of the service is down', line: 'At least one part did not answer. Details below.' },
  maintenance: { title: 'Ledger Chat is under maintenance', line: 'The chat reopens by itself with the latest version as soon as the critical parts are green.' },
};

const LEGEND: { st: 'operational' | 'limited' | 'degraded' | 'outage' | 'none'; label: string; text: string }[] = [
  { st: 'operational', label: 'Operational', text: 'Measured and answering as expected.' },
  { st: 'limited', label: 'Limited', text: 'Works, but a feature is off, not configured or behind this version.' },
  { st: 'degraded', label: 'Degraded', text: 'Slow, or failing more often than usual.' },
  { st: 'outage', label: 'Outage', text: 'Did not answer, or answered wrong.' },
  { st: 'none', label: 'No data', text: 'Nothing was measured that day.' },
];

/** In the language of the page, on the server and in the browser alike: two different texts make React draw the page again. */
const fmtDay = (d: string, lang: string) => {
  try { return new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return d; }
};

function detailText(c: StatusComponent, t: T) {
  return c.detail === '{value}' ? String(c.params?.value ?? '') : t(c.detail, c.params as Record<string, string | number> | undefined);
}

/** Design 281/283 (14 Dec 2026, NORMA §5): a state is an icon and a word, never a dot, and nothing pulses. */
const STATE_ICON: Record<string, typeof CheckCircle2> = {
  operational: CheckCircle2, limited: AlertTriangle, degraded: AlertTriangle, outage: XCircle, maintenance: Wrench, info: Info,
};
function StateIcon({ state, size = 18 }: { state: string; size?: number }) {
  const Icon = STATE_ICON[state] ?? Info;
  return <Icon size={size} aria-hidden="true" className={`${s.stateIcon} ${s[`ic_${state}`] ?? ''}`} />;
}

function Bars({ days, t }: { days: (DayCount | null)[]; t: T }) {
  const lang = HTML_LANG[useLocale()];
  return (
    <div className={s.bars} role="img" aria-label={t('Last 90 days')}>
      {days.map((d, i) => {
        const st = dayState(d);
        return <span key={i} className={`${s.bar} ${s[`bar_${st}`]}`} title={d ? `${fmtDay(d.d, lang)} · ${t(st === 'none' ? 'No data' : STATE_LABEL[st])}` : t('No data')} />;
      })}
    </div>
  );
}

function Row({ c, days, t }: { c: StatusComponent; days: (DayCount | null)[]; t: T }) {
  const pct = availability(days);
  return (
    <li className={s.row} data-state={c.state}>
      <details className={s.rowDetails}>
        <summary className={s.rowHead}>
          <div className={s.rowName}>
            <StateIcon state={c.state} />
            <div className={s.rowTitle}>
              <p className={s.name}>
                {t(c.name)}
                {c.critical && <span className={s.critical} title={t('If this is down twice in a row, Ledger Chat closes for maintenance.')}>{t('Critical')}</span>}
              </p>
              <p className={s.desc}>{t(c.description)}</p>
            </div>
          </div>
          <div className={s.rowState}>
            <span className={`${s.pill} ${s[`pill_${c.state}`]}`}>{t(STATE_LABEL[c.state])}</span>
            <span className={s.detail}>{detailText(c, t)}</span>
          </div>
          <svg className={s.chev} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>
        <div className={s.impact}>
          <p><b>{t('What it means for you:')}</b> {t(c.impact)}</p>
          {typeof c.latencyMs === 'number' && <p className={s.mono}>{t('Response time: {ms} ms', { ms: c.latencyMs })}</p>}
        </div>
      </details>
      <Bars days={days} t={t} />
      <div className={s.barsLegend}>
        <span>{t('90 days ago')}</span>
        <span>{pct === null ? t('No measurements yet') : t('{pct} % available', { pct })}</span>
        <span>{t('Today')}</span>
      </div>
    </li>
  );
}

const CHECK_STATES = ['operational', 'limited', 'degraded', 'outage'] as const;

/**
 * Design 284 (incident detail), opened by tapping the incident (never on hover). An incident here is
 * a day whose measurements were orange or red, so the detail is what was measured that day and what
 * it means for you. The board's written updates and "Notify me when it is resolved" are left out:
 * nobody writes incidents by hand and there is no notification for them.
 */
function IncidentItem({ i, name, impact, history, t }: { i: Incident; name: string; impact?: string; history: Record<string, (DayCount | null)[]>; t: T }) {
  const lang = HTML_LANG[useLocale()];
  const checks = incidentChecks(history, i);
  return (
    <li>
      <details className={s.incDetails} data-testid="status-incident">
        <summary className={s.incHead}>
          <StateIcon state={i.state} size={16} />
          <span className={s.incDay}>{fmtDay(i.day, lang)}</span>
          <span className={s.incName}>{name}</span>
          <span className={`${s.pill} ${s[`pill_${i.state}`]}`}>{t(STATE_LABEL[i.state])}</span>
          <svg className={s.incChev} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>
        <div className={s.impact}>
          {impact ? <p><b>{t('What it means for you:')}</b> {t(impact)}</p> : null}
          {checks ? (
            <>
              <p>{t('{n} checks that day:', { n: checks.total })}</p>
              <ul className={s.incChecks}>
                {CHECK_STATES.filter((k) => checks[k] > 0).map((k) => (
                  <li key={k}><StateIcon state={k} size={14} /><span>{t(STATE_LABEL[k])}</span><span className={s.mono}>{checks[k]}</span></li>
                ))}
              </ul>
            </>
          ) : null}
          <p className={s.incNote}>{t('Drawn from that day’s measurements, not written by hand, so there are no updates to follow.')}</p>
        </div>
      </details>
    </li>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className={s.stat}>
      <p className={s.statLabel}>{label}</p>
      <p className={s.statValue}>{value}</p>
      {sub ? <p className={s.statSub}>{sub}</p> : null}
    </div>
  );
}

export function StatusBoard({ initial = null }: { initial?: StatusSummary | null }) {
  const lang = HTML_LANG[useLocale()];
  const t = useT();
  const [data, setData] = useState<StatusSummary | null>(initial);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    fetch('/api/status/summary', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: StatusSummary) => { setData(d); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!initial) load();
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    const poll = setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(tick); clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [load, initial]);

  const kind: Kind | null = data ? (data.maintenance.on ? 'maintenance' : data.overall) : null;

  // The tab title says the state too, so a pinned tab shows a problem without opening it.
  useEffect(() => {
    if (!kind) return;
    const mark = kind === 'operational' ? '' : kind === 'limited' ? '◐ ' : '● ';
    document.title = `${mark}${t('Status')} · Ledger Chat`;
  }, [kind, t]);

  const ago = data ? Math.max(0, Math.round((now - Date.parse(data.checkedAt)) / 1000)) : null;
  const list = data?.components ?? [];
  const groups = useMemo(() => [
    { key: 'app', title: 'Ledger Chat', items: list.filter((c) => c.group === 'app') },
    { key: 'aztec', title: 'Aztec network', items: list.filter((c) => c.group === 'aztec') },
  ], [list]);
  const measured = list.filter((c) => c.state !== 'info');
  const green = measured.filter((c) => c.state === 'operational').length;
  const overallPct = useMemo(() => {
    if (!data) return null;
    const all: (DayCount | null)[] = Object.values(data.history).flat();
    return availability(all);
  }, [data]);
  const recent = useMemo(() => (data ? incidents(data.history) : []), [data]);
  const nameOf = (id: string) => t(list.find((c) => c.id === id)?.name ?? id);
  const az = data?.aztec;
  const slowMin = slowBlockMinutes(az?.block, az?.secondsSinceNewBlock);
  const blocks = list.find((c) => c.id === 'aztec-blocks');

  return (
    <div className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t('Status')}</p>
        <h1 className={s.title}>{t('Ledger Chat status')}</h1>
        <p className={s.lead}>{t('Measured live from our servers and from the Aztec Alpha node. Refreshes every 15 seconds.')}</p>
      </header>

      <section className={`${s.overall} ${kind ? s[`overall_${kind}`] : ''}`} aria-live="polite" data-testid="status-overall" data-kind={kind ?? 'loading'}>
        <StateIcon state={kind ?? 'info'} size={24} />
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

      {/* Design 296 (Aztec network slow): only from the measured block age. The board's "[MINUTES] to
          confirm" is not measured, so the card says how long since the last block instead. */}
      {slowMin !== null && blocks && (blocks.state === 'degraded' || blocks.state === 'outage') && (
        <section className={`${s.panel} ${s.slow}`} aria-labelledby="aztec-slow-title" data-testid="status-aztec-slow">
          <StateIcon state={blocks.state} size={20} />
          <div className={s.slowText}>
            <h2 id="aztec-slow-title" className={s.slowTitle}>{t('Aztec network slow')}</h2>
            <p className={s.slowLine}>{t('Payments take longer than usual')}</p>
            <p>{t('No new Aztec block for {minutes} min. Private payments wait until blocks are produced again. Messages are not affected.', { minutes: slowMin })}</p>
            <p className={s.slowFoot}>
              <span className={`${s.pill} ${s[`pill_${blocks.state}`]}`}>{t(STATE_LABEL[blocks.state])}</span>
              <a href="#grp-aztec">{t('See the Aztec network status')}</a>
            </p>
          </div>
        </section>
      )}

      {STATUS_NOTICES.length > 0 && (
        <section className={s.group} aria-labelledby="grp-notices" data-testid="status-notices">
          <div className={s.groupHead}><h2 id="grp-notices" className={s.groupTitle}>{t('Notices')}</h2></div>
          <ul className={`${s.panel} ${s.notices}`}>
            {STATUS_NOTICES.map((n) => (
              <li key={n.id} className={s.notice}>
                <span className={s.incDay}>{fmtDay(n.date, lang)}</span>
                <p className={s.noticeTitle}>{t(n.title)}</p>
                <p className={s.noticeText}>{t(n.text)} <Link href={n.href}>{t(n.linkLabel)}</Link></p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        <section className={s.stats} aria-label={t('Summary')}>
          <Stat label={t('Components operational')} value={<>{green}<span className={s.statOf}> / {measured.length}</span></>} sub={list.length === measured.length ? t('All of them measured now') : t('{n} with nothing to measure', { n: list.length - measured.length })} />
          <Stat label={t('Availability, 90 days')} value={overallPct === null ? '—' : `${overallPct} %`} sub={t('Share of checks that answered')} />
          <Stat label={t('Latest Aztec block')} value={az?.block != null ? az.block.toLocaleString() : '—'} sub={az?.secondsSinceNewBlock != null ? t('Changed {s} s ago', { s: az.secondsSinceNewBlock }) : t('Not read')} />
          <Stat label={t('Server running for')} value={t('{minutes} min', { minutes: data.build.uptimeMinutes })} sub={t('Since the last deploy or restart')} />
        </section>
      )}

      {groups.map((g) => g.items.length > 0 && (
        <section key={g.key} className={s.group} aria-labelledby={`grp-${g.key}`}>
          <div className={s.groupHead}>
            <h2 id={`grp-${g.key}`} className={s.groupTitle}>{t(g.title)}</h2>
            <span className={s.groupCount}>{t('{ok} of {all} operational', { ok: g.items.filter((c) => c.state === 'operational').length, all: g.items.filter((c) => c.state !== 'info').length })}</span>
          </div>
          {g.key === 'aztec' && az && (
            <dl className={s.facts}>
              <div><dt>{t('Network')}</dt><dd>{az.network}</dd></div>
              <div><dt>{t('Settles on')}</dt><dd>{t('Ethereum chain {chain}', { chain: az.l1ChainId })}</dd></div>
              <div><dt>{t('Rollup version')}</dt><dd className={s.mono}>{az.rollupVersion ?? '—'}{az.rollupVersion != null && az.rollupVersion !== az.pinnedRollupVersion ? <span className={s.warn}> ≠ {az.pinnedRollupVersion}</span> : null}</dd></div>
              <div><dt>{t('Node software')}</dt><dd className={s.mono}>{az.nodeVersion ?? '—'}<span className={s.factSub}> · {t('built for {v}', { v: az.pinnedNodeVersion })}</span></dd></div>
            </dl>
          )}
          <ul className={s.list}>
            {g.items.map((c) => <Row key={c.id} c={c} days={data?.history[c.id] ?? []} t={t} />)}
          </ul>
        </section>
      ))}

      {data && (
        <section className={s.group} aria-labelledby="grp-incidents">
          <div className={s.groupHead}><h2 id="grp-incidents" className={s.groupTitle}>{t('Recent incidents')}</h2></div>
          <div className={s.panel}>
            {recent.length === 0 ? (
              <p className={s.empty}>{t('No orange or red day in the measured period.')}</p>
            ) : (
              <ul className={s.incidents}>
                {recent.map((i) => (
                  <IncidentItem key={`${i.day}-${i.id}`} i={i} name={nameOf(i.id)} impact={list.find((c) => c.id === i.id)?.impact} history={data.history} t={t} />
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <section className={s.group} aria-labelledby="grp-legend">
        <div className={s.groupHead}><h2 id="grp-legend" className={s.groupTitle}>{t('What the colours mean')}</h2></div>
        <ul className={s.legend}>
          {LEGEND.map((l) => (
            <li key={l.st}><i className={`${s.swatch} ${s[`bar_${l.st}`]}`} /><b>{t(l.label)}</b><span>{t(l.text)}</span></li>
          ))}
        </ul>
      </section>

      <section className={s.how}>
        <h2 className={s.groupTitle}>{t('How this is measured')}</h2>
        <p>{t('Every 20 seconds at most, each server queries the database and the cache, checks its own configuration, loads the ZKPassport verifier and reads the pinned Aztec Alpha node. Message and payment rows come from the reports that open Ledger Chat pages send. A day bar is red when more than 2 % of that day’s checks found an outage.')}</p>
        <p>{t('Ledger Chat closes for maintenance only when the database or sign in is down in two checks in a row. Problems in Aztec, XMTP or ZKPassport turn their bars red but never close the chat.')}</p>
        <p>{t('Messages delivered through XMTP are end-to-end encrypted and your private balance lives on Aztec: an outage of our servers cannot read or move them.')}</p>
        <p className={s.links}>
          <a href="/api/status/summary">{t('Raw data (JSON)')}</a>
          <Link href="/protocol">{t('Protocol metrics')}</Link>
          <Link href="/docs/audits">{t('Audits and open findings')}</Link>
          <a href="https://docs.aztec.network/networks" target="_blank" rel="noopener noreferrer">{t('Aztec network versions')}</a>
        </p>
      </section>
    </div>
  );
}
