// Where the bridge keeps what must survive a restart: open questions, the owner's unread messages, the
// hourly send budget, the ids of messages already handled and how far it has read. One small JSON file,
// readable only by this user, replaced atomically (write a temporary file, then rename) so a crash
// mid-write never leaves half a file. It holds no keys: the agent key stays in the environment and the
// XMTP key in agent.key.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export const STATE_VERSION = 1;

/** For tests and for running without a home folder: keeps the state in memory only. */
export class MemoryStateStore {
  constructor(initial = null) { this.data = initial ? structuredClone(initial) : null; this.saves = 0; }
  load() { return this.data ? structuredClone(this.data) : null; }
  save(data) { this.data = structuredClone(data); this.saves++; }
}

export class FileStateStore {
  constructor(file, { log = () => {} } = {}) { this.file = file; this.log = log; }

  load() {
    if (!existsSync(this.file)) return null;
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8'));
      if (data?.v !== STATE_VERSION) throw new Error(`unknown state version ${data?.v}`);
      return data;
    } catch (e) {
      // Never crash on a damaged file, and never silently lose it: keep it aside for a look.
      const aside = `${this.file}.corrupt-${Date.now()}`;
      try { renameSync(this.file, aside); } catch { /* already gone */ }
      this.log(`ledgerchat-agent: state file was unreadable (${e.message}); kept it as ${aside} and started fresh`);
      return null;
    }
  }

  save(data) {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    try { chmodSync(tmp, 0o600); } catch { /* Windows: the user folder's ACLs apply */ }
    renameSync(tmp, this.file);
  }
}
