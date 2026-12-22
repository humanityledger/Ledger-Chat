// Three small files in the agent's home folder that keep `run` predictable:
//  - instance.lock: one process per agent identity (two would split messages and corrupt the XMTP database);
//  - locked: the kill switch. /lock from the phone creates it; only `ledgerchat-agent unlock`, typed on the
//    computer, removes it. Someone holding your phone can stop the agent but not start it again;
//  - activity.jsonl: what was asked, what was allowed or refused, and how it ended. It stays on this computer.
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export class GuardError extends Error {}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

export function acquireInstance(home, { pid = process.pid, isAlive = alive } = {}) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const file = join(home, 'instance.lock');
  for (let i = 0; i < 2; i++) {
    try {
      writeFileSync(file, String(pid), { flag: 'wx', mode: 0o600 });
      return () => { try { if (readFileSync(file, 'utf8') === String(pid)) rmSync(file, { force: true }); } catch { /* gone */ } };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const other = Number(readFileSync(file, 'utf8'));
      if (Number.isInteger(other) && other > 0 && other !== pid && isAlive(other)) {
        throw new GuardError(`This agent is already running (process ${other}). Close it first: two at once would lose messages. If nothing is running, delete ${file}.`);
      }
      rmSync(file, { force: true }); // left behind by a crash
    }
  }
  throw new GuardError(`Could not create ${file}.`);
}

export const lockPath = (home) => join(home, 'locked');
export const isLocked = (home) => existsSync(lockPath(home));
export function lock(home) { mkdirSync(home, { recursive: true, mode: 0o700 }); writeFileSync(lockPath(home), new Date().toISOString(), { mode: 0o600 }); }
export function unlock(home) { const was = isLocked(home); rmSync(lockPath(home), { force: true }); return was; }

const MAX_LOG = 2_000_000;

export class ActivityLog {
  constructor(home, { log = () => {} } = {}) { this.file = join(home, 'activity.jsonl'); this.log = log; }

  add(type, data = {}) {
    try {
      if (existsSync(this.file) && statSync(this.file).size > MAX_LOG) renameSync(this.file, `${this.file}.1`);
      appendFileSync(this.file, `${JSON.stringify({ at: new Date().toISOString(), type, ...data })}\n`, { mode: 0o600 });
      try { chmodSync(this.file, 0o600); } catch { /* Windows */ }
    } catch (e) { this.log(`ledgerchat-agent: activity log not written (${e?.message ?? e})`); }
  }

  last(n = 20) {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8').split('\n').filter(Boolean).slice(-n)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  }
}
