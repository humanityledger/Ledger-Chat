/**
 * lib/ops/watch.ts (server only): tells the operator that something is wrong, on their phone, within minutes.
 *
 * Every five minutes one server looks at the measured state (lib/status/summary.ts), at the counts of payments and
 * messages (GET /api/status/alpha), at the room left (room.ts), at the checks of GitHub (github.ts) and at the heartbeats of the jobs, and decides whether to speak:
 *  - a problem is told when it is seen twice in a row, so one slow answer wakes nobody up;
 *  - several at once are one message;
 *  - one that goes on is told again every six hours, and its end once.
 *
 * It cannot tell that the whole server is down: for that somebody outside has to look (docs/ops/alerts.md).
 * Channels: OPS_ALERT_WALLETS (accounts of Ledger Chat with notifications on) and OPS_ALERT_EMAIL. The message carries
 * counts and names of parts, never an account, an address or a text of anybody.
 */
import type { Job, Store } from './jobs';

/** `once`: told when it starts and when it ends, and not every six hours: it waits for a day at a desk. */
export interface Problem { key: string; detail: string; once?: boolean }
interface Known { since: number; seen: number; toldAt: number | null }
export type Memory = Record<string, Known>;
const REPEAT_MS = 6 * 3_600_000; const STATE_KEY = 'ops:alerts:state';

/** In the language of the operator. A key that is not here is told by its name. */
const WORDS: Record<string, string> = {
  payment_failures: 'Fallan pagos', delivery_failures: 'Fallan envíos de mensajes', node_stalled: 'El nodo de Aztec está parado',
  node_unreachable: 'El nodo de Aztec no responde', personhood_spike: 'Muchas verificaciones nuevas', job_late: 'Una tarea no ha corrido a su hora',
  database: 'La base de datos no responde', cache: 'Redis no responde', migrations: 'La base de datos no coincide con esta versión', signin: 'No se puede entrar',
  database_size: 'La base de datos ocupa mucho', database_connections: 'Quedan pocas conexiones a la base de datos', cache_memory: 'Redis se queda sin memoria',
};
const word = (key: string) => WORDS[key] ?? (key.startsWith('github:') ? `Comprobación de GitHub «${key.slice(7)}»` : key);

/** What to say now, and what to remember. Pure, so every case is tested. */
export function decide(before: Memory, problems: readonly Problem[], now: number): { memory: Memory; told: Problem[]; ended: string[] } {
  const memory: Memory = {}; const told: Problem[] = []; const byKey = new Map(problems.map((p) => [p.key, p]));
  for (const p of byKey.values()) {
    const was = before[p.key]; const k: Known = was ? { ...was, seen: was.seen + 1 } : { since: now, seen: 1, toldAt: null };
    if (k.seen >= 2 && (k.toldAt === null || (!p.once && (now - k.toldAt >= REPEAT_MS || now < k.toldAt)))) { told.push(p); k.toldAt = now; }
    memory[p.key] = k;
  }
  const ended = Object.keys(before).filter((key) => !byKey.has(key) && before[key].toldAt !== null);
  return { memory, told, ended };
}

export function message(told: readonly Problem[], ended: readonly string[], memory: Memory, now: number): { title: string; body: string } | null {
  if (!told.length && !ended.length) return null;
  const minutes = (key: string) => Math.max(1, Math.round((now - (memory[key]?.since ?? now)) / 60_000));
  const title = told.length ? (told.length === 1 ? word(told[0].key) : `${told.length} avisos de Ledger Chat`) : 'Resuelto en Ledger Chat';
  const lines = [...told.map((p) => `${word(p.key)}: ${p.detail}${p.once ? '' : ` (desde hace ${minutes(p.key)} min)`}`), ...ended.map((k) => `Resuelto: ${word(k)}`)];
  return { title, body: lines.join('\n').slice(0, 900) };
}

/** Everything that is wrong now. `late` are the jobs whose heartbeat did not come. */
export async function problemsNow(late: readonly string[], store: Store, now: number): Promise<Problem[]> {
  const [{ statusSummary }, { GET }] = await Promise.all([import('@/lib/status/summary'), import('@/app/api/status/alpha/route')]);
  const [{ readRoom, roomProblems }, { githubProblems }] = await Promise.all([import('./room'), import('./github')]);
  const [status, alpha, room, github] = await Promise.all([statusSummary(), GET().then((r) => r.json() as Promise<{ alerts?: Problem[] }>), readRoom(), githubProblems(store, now)]);
  const parts = status.components.filter((c) => c.group === 'app' && c.state === 'outage' && ['database', 'cache', 'migrations', 'signin'].includes(c.id)).map((c) => ({ key: c.id, detail: c.detail }));
  const jobs = late.length ? [{ key: 'job_late', detail: late.join(', ') }] : [];
  const seen = new Set(parts.map((p) => p.key).concat(jobs.map((p) => p.key)));
  return [...parts, ...jobs, ...(room ? roomProblems(room) : []), ...github, ...(alpha.alerts ?? []).filter((a) => !seen.has(a.key)).map((a) => ({ key: a.key, detail: a.detail }))];
}

/**
 * The channels that took the message, and why the others did not: from 24 to 25 Dec 2026 a notice was tried 233 times, nobody got it and
 * nothing said so. The reasons are ours or a code of the service, never an account or an address.
 */
export async function tellOperator(msg: { title: string; body: string }): Promise<{ used: string[]; failed: string[] }> {
  const used: string[] = []; const failed: string[] = [];
  const wallets = (process.env.OPS_ALERT_WALLETS ?? '').split(/[\s,;]+/).filter((w) => /^0x[0-9a-f]{40}$/i.test(w));
  if (wallets.length) {
    const { notifyOwnDevices } = await import('@/lib/push/notifyOwnDevices');
    const sent = await Promise.all(wallets.map((w) => notifyOwnDevices(w, { ...msg, url: '/status' })));
    if (sent.some(Boolean)) used.push('push');
    else {
      const { pushConfigured } = await import('@/lib/push/devices');
      failed.push(pushConfigured() ? 'push: no device of the accounts in OPS_ALERT_WALLETS took it; turn notifications on in one of them' : 'push: the VAPID keys are missing');
    }
  }
  const email = (process.env.OPS_ALERT_EMAIL ?? '').trim();
  if (/^[^\s@]+@[^\s@]+$/.test(email) && process.env.RESEND_API_KEY) {
    const { sendOperatorAlert } = await import('@/lib/email');
    await sendOperatorAlert(email, msg).then(() => { used.push('email'); }, (e: unknown) => { failed.push(`email: ${e instanceof Error ? e.message : 'not sent'}`); });
  } else if (email) failed.push(process.env.RESEND_API_KEY ? 'email: OPS_ALERT_EMAIL is not an address' : 'email: RESEND_API_KEY is missing');
  if (!used.length && !failed.length) failed.push('no channel: OPS_ALERT_WALLETS and OPS_ALERT_EMAIL are empty');
  return { used, failed };
}
export const hasChannel = (): boolean =>
  /0x[0-9a-f]{40}/i.test(process.env.OPS_ALERT_WALLETS ?? '') || (!!process.env.OPS_ALERT_EMAIL && !!process.env.RESEND_API_KEY);

export function watchJob(store: Store, lateJobs: () => Promise<string[]>): Job {
  return {
    name: 'watch', everyMs: 5 * 60_000, maxMs: 60_000,
    async run({ now }) {
      const problems = await problemsNow(await lateJobs(), store, now);
      let before: Memory = {}; try { before = JSON.parse((await store.get(STATE_KEY)) ?? '{}') as Memory; } catch { /* unreadable: starts again */ }
      const { memory, told, ended } = decide(before, problems, now);
      const msg = message(told, ended, { ...before, ...memory }, now);
      let note = `${problems.length} problems`;
      if (msg) {
        const { logger } = await import('@/lib/logger');
        const { used, failed } = await tellOperator(msg);
        logger.warn('ops alert', { title: msg.title, lines: msg.body.split('\n'), told: used, ...(failed.length ? { notDelivered: failed } : {}) });
        note += used.length ? `, told by ${used.join(' and ')}` : ', told nobody';
        // Nobody got it although there is where to send it: it is not remembered as told, so it is tried again in five minutes.
        if (!used.length && hasChannel()) for (const p of told) memory[p.key].toldAt = before[p.key]?.toldAt ?? null;
      }
      await store.set(STATE_KEY, JSON.stringify(memory), 'EX', 7 * 86_400);
      return { done: told.length + ended.length, left: problems.length, note };
    },
  };
}
