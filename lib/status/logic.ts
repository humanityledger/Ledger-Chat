/**
 * lib/status/logic.ts — pure rules of the status page (no I/O), shared by the server
 * (lib/status/summary.ts), the board (components/status/StatusBoard.tsx) and the tests.
 *
 * States, from best to worst:
 *   operational  green   measured and answering as expected
 *   limited      yellow  works, but a feature is switched off, not configured or behind this version
 *   degraded     orange  slow, or failing more often than usual
 *   outage       red     did not answer, or answers wrong (for Aztec: a network other than the pinned one)
 *   info         grey    nothing to measure right now (no reports, nothing deployed): not a fault
 */
export type State = 'operational' | 'limited' | 'degraded' | 'outage' | 'info';
export type DayState = Exclude<State, 'info'> | 'none';

export interface DayCount { d: string; operational: number; limited: number; degraded: number; outage: number }

export const RANK: Record<State, number> = { info: 0, operational: 1, limited: 2, degraded: 3, outage: 4 };

/** A day is red when more than 2 % of its checks found an outage; otherwise its worst state. */
export function dayState(d: DayCount | null | undefined): DayState {
  if (!d) return 'none';
  const total = d.operational + d.limited + d.degraded + d.outage;
  if (!total) return 'none';
  if (d.outage / total > 0.02) return 'outage';
  if (d.outage > 0 || d.degraded > 0) return 'degraded';
  if (d.limited > 0) return 'limited';
  return 'operational';
}

/** Share of measured checks that were operational or limited (the service answered), 2 decimals. */
export function availability(days: (DayCount | null)[]): number | null {
  let up = 0, all = 0;
  for (const d of days) if (d) { up += d.operational + d.limited; all += d.operational + d.limited + d.degraded + d.outage; }
  return all ? Math.floor((up / all) * 10_000) / 100 : null;
}

export type Overall = 'operational' | 'limited' | 'degraded' | 'outage';

/** The worst measured state; grey components do not count. */
export function overallOf(states: State[]): Overall {
  let worst: State = 'operational';
  for (const s of states) if (s !== 'info' && RANK[s] > RANK[worst]) worst = s;
  return worst as Overall;
}

/**
 * Maintenance: MAINTENANCE_MODE=on forces it, =off forbids it. Otherwise only a critical component
 * down in this check and in the previous one (so one slow query never closes the chat).
 */
export function maintenanceDecision(mode: string | undefined, criticalNow: boolean, criticalBefore: boolean): { on: boolean; reason: 'manual' | 'critical' | null } {
  const m = String(mode ?? '').trim().toLowerCase();
  if (m === 'on') return { on: true, reason: 'manual' };
  if (m === 'off') return { on: false, reason: null };
  return criticalNow && criticalBefore ? { on: true, reason: 'critical' } : { on: false, reason: null };
}

export interface Incident { day: string; id: string; state: 'degraded' | 'outage' }

/** Days with an orange or red bar, newest first, at most `max`. Derived from the measured history only. */
export function incidents(history: Record<string, (DayCount | null)[]>, max = 12): Incident[] {
  const out: Incident[] = [];
  for (const [id, days] of Object.entries(history)) {
    for (const d of days) {
      const st = dayState(d);
      if (d && (st === 'degraded' || st === 'outage')) out.push({ day: d.d, id, state: st });
    }
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : RANK[b.state] - RANK[a.state])).slice(0, max);
}

/**
 * Design 284 (incident detail): the checks behind one incident, read from the same measured history.
 * Nobody writes an incident by hand, so there is nothing else to show: no timeline, no updates.
 * null when that day is not in the history (or was not measured).
 */
export function incidentChecks(history: Record<string, (DayCount | null)[]>, inc: Pick<Incident, 'day' | 'id'>): (Omit<DayCount, 'd'> & { total: number }) | null {
  const d = (history[inc.id] ?? []).find((x) => x?.d === inc.day);
  if (!d) return null;
  const total = d.operational + d.limited + d.degraded + d.outage;
  return total ? { total, operational: d.operational, limited: d.limited, degraded: d.degraded, outage: d.outage } : null;
}

/** Aztec block production: orange after 10 minutes without a new block, red after 30 (lib/status/summary.ts). */
export const BLOCKS_SLOW_AFTER_S = 600;
export const BLOCKS_DOWN_AFTER_S = 1_800;

export function blockState(block: number | null, secondsSinceNewBlock: number | null): State {
  if (block === null) return 'outage';
  if (secondsSinceNewBlock === null) return 'operational';
  return secondsSinceNewBlock > BLOCKS_DOWN_AFTER_S ? 'outage' : secondsSinceNewBlock > BLOCKS_SLOW_AFTER_S ? 'degraded' : 'operational';
}

/**
 * Design 296 (Aztec network slow): whole minutes since the last new block when blocks are slow or
 * stopped, otherwise null. Only a measured, answering node counts: no answer is a different problem.
 */
export function slowBlockMinutes(block: number | null | undefined, secondsSinceNewBlock: number | null | undefined): number | null {
  if (block == null || typeof secondsSinceNewBlock !== 'number' || !Number.isFinite(secondsSinceNewBlock)) return null;
  return secondsSinceNewBlock > BLOCKS_SLOW_AFTER_S ? Math.floor(secondsSinceNewBlock / 60) : null;
}
