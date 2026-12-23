// `ledgerchat-agent run`: talk to your computer from Ledger Chat.
//
// The daemon holds the one XMTP connection and waits for your messages without using the model. Each message
// becomes a task for Claude Code, run headless in one of the folders, and with the profile, set on this
// computer. The run can ask you questions and approvals through the same bridge (over local MCP), and its
// final answer comes back to your chat. Follow-up messages continue the same conversation (--resume)
// until you send /new.
//
// Commands from the owner: /status, /stop, /new, /projects, /project, /log, /more, /lock, /help. Nothing
// from the phone can add a folder, widen a profile or undo /lock.
//
// It never polls: it sleeps until the owner writes (the bridge tells it at once), the task ends, or it is
// time to say it is still working. So /stop takes effect the moment it arrives.
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { notice, withAction, ACTION_ID_RE } from './notices.js';
import { taskPrompt, runTask as realRunTask, PROFILES } from './runner.js';
import { COMMAND_RE, MAX_OUT } from './bridge.js';
import { isLocked, lock } from './guard.js';

const CHUNK = MAX_OUT - 100;
const MAX_CHUNKS = 4;

/**
 * Splits an answer into phone-sized messages, at paragraph or sentence ends where it can. Nothing is lost:
 * the daemon sends MAX_CHUNKS of them and keeps the rest for /more.
 */
export function chunks(text, size = CHUNK, max = Infinity) {
  const out = [];
  let rest = String(text).trim();
  while (rest && out.length < max) {
    if (rest.length <= size) { out.push(rest); rest = ''; break; }
    let cut = rest.lastIndexOf('\n\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf('. ', size) + 1;
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return out;
}

export const STILL_AFTER_MS = 10 * 60_000;
/** Parts of an answer kept for /more, also across a restart. */
const MAX_KEPT_PARTS = 50;
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from({ length: 4 }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join('');
/** Longest sleep while a task runs, in case the clock jumps (a laptop waking up). */
const HEARTBEAT_MS = 30_000;

export class Daemon {
  #running = null;     // { id, abort, startedAt, project, toldAt, step, steps, heard, acked }
  #sessions = {};      // project name -> Claude Code session id
  #interrupted = {};   // project name -> 'stopped' | 'timeout': how its last task ended, when it did not finish
  #epoch = {};         // project name -> times /new was sent: a run that ends after /new keeps nothing
  #project;
  #stopped = false;
  #wake = null;
  #poked = false;      // something happened while the loop was not asleep: do not sleep through it
  #more = { id: null, parts: [] }; // the parts of the last answer not sent yet, for /more

  constructor({ bridge, local, cfg, runTask = realRunTask, log = () => {}, pollMs = HEARTBEAT_MS, activity = null, now = () => Date.now(), makeId = newId }) {
    this.makeId = makeId;
    this.bridge = bridge;
    this.local = local;          // from startLocalMcp
    this.cfg = cfg;              // { projects, language, agentName, home, claudeBin, taskTimeoutMs }
    this.runTask = runTask;
    this.log = log;
    this.pollMs = pollMs;
    this.lang = cfg.language;
    this.activity = activity;
    this.now = now;
    for (const p of cfg.projects) if (!PROFILES[p.profile]) throw new Error(`Unknown profile ${p.profile}.`);
    this.#project = cfg.projects[0];
    this.#restore();
  }

  // ---------- what survives a restart: the conversation of each project, and which one is open ----------

  get #stateFile() { return join(this.cfg.home, 'run.json'); }

  #restore() {
    try {
      const d = JSON.parse(readFileSync(this.#stateFile, 'utf8'));
      for (const p of this.cfg.projects) {
        const s = d.sessions?.[p.name];
        // Same name on another folder is another project: Claude Code keeps sessions per folder.
        if (s && s.path === p.path && /^[\w-]{1,100}$/.test(s.id)) {
          this.#sessions[p.name] = s.id;
          if (s.interrupted === 'stopped' || s.interrupted === 'timeout') this.#interrupted[p.name] = s.interrupted;
        }
      }
      this.#project = this.cfg.projects.find((p) => p.name === d.project) ?? this.#project;
      const m = d.more;
      if (m && ACTION_ID_RE.test(m.id) && Array.isArray(m.parts)) {
        this.#more = { id: m.id, parts: m.parts.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= CHUNK).slice(0, MAX_KEPT_PARTS) };
      }
    } catch { /* first run */ }
  }

  #save() {
    const sessions = Object.fromEntries(this.cfg.projects.filter((p) => this.#sessions[p.name]).map((p) => [p.name, { id: this.#sessions[p.name], path: p.path, ...(this.#interrupted[p.name] ? { interrupted: this.#interrupted[p.name] } : {}) }]));
    const more = this.#more.parts.length ? { id: this.#more.id, parts: this.#more.parts.slice(0, MAX_KEPT_PARTS) } : null;
    try { writeFileSync(this.#stateFile, JSON.stringify({ project: this.#project.name, sessions, more }), { mode: 0o600 }); } catch (e) { this.log(`ledgerchat-agent: run.json not saved (${e?.message ?? e})`); }
  }

  async #say(key, ...args) {
    return this.#sayText(notice(this.lang, key, ...args));
  }

  async #sayText(text) {
    await this.bridge.notify({ text }).catch((e) => this.log(`ledgerchat-agent: could not send (${e?.message ?? e})`));
  }

  /** What the running task is doing, in the owner's language ("editing src/app.ts"), or ''. */
  #doing() {
    const s = this.#running?.step;
    return s ? notice(this.lang, 'step', s.kind, s.target) : '';
  }

  #status() {
    const p = this.#running?.project ?? this.#project;
    return {
      running: Boolean(this.#running),
      minutes: this.#running ? Math.round((this.now() - this.#running.startedAt) / 60_000) : 0,
      doing: this.#doing(),
      waiting: this.bridge.status().openQuestions,
      folder: p.name,
      profile: p.profile,
      queued: this.bridge.status().unreadMessages,
      session: Boolean(this.#sessions[p.name]),
    };
  }

  #logRows() {
    return (this.activity?.last(8) ?? []).map((e) => {
      const what = e.type === 'permission' ? `${e.decision}: ${String(e.shown ?? e.tool).split('\n')[0].slice(0, 60)}` : `${e.project}: ${e.outcome ?? e.type}`;
      return `${e.at.slice(11, 16)} UTC  ${what}`;
    });
  }

  async #command(cmd) {
    const [, name, arg] = cmd.match(/^\/(\S+)\s*(\S*)/).map((x) => x ?? '');
    switch (name.toLowerCase()) {
      case 'stop':
        // "/stop K7Q2" comes from a card's button: it stops that task only, never a newer one.
        if (arg && (!this.#running || this.#running.id !== arg.toUpperCase())) return this.#say('staleStop');
        if (this.#running) { this.#running.abort.abort(); return undefined; } // the run's end reports it
        return this.#say('stopped');
      case 'lock':
        lock(this.cfg.home);
        this.activity?.add('locked', { project: this.#project.name });
        this.#running?.abort.abort();
        return this.#say('locked');
      case 'status': return this.#say('status', this.#status());
      case 'new':
        delete this.#sessions[this.#project.name];
        delete this.#interrupted[this.#project.name];
        this.#epoch[this.#project.name] = (this.#epoch[this.#project.name] ?? 0) + 1; // a run still ending keeps nothing
        this.#save();
        return this.#say('newSession');
      case 'projects': return this.#say('projects', this.cfg.projects, this.#project.name);
      case 'project': {
        if (!arg) return this.#say('projects', this.cfg.projects, this.#project.name);
        const p = this.cfg.projects.find((x) => x.name.toLowerCase() === arg.toLowerCase());
        if (!p) return this.#say('noProject', arg);
        this.#project = p;
        this.#save();
        return this.#say('project', p);
      }
      case 'log': return this.#say('log', this.#logRows());
      case 'more':
        if (arg && arg.toUpperCase() !== this.#more.id) return this.#say('staleMore');
        return this.#sendParts();
      default: return this.#say('help');
    }
  }

  /** Writes the MCP config for runs: readable only by this user, removed when the daemon stops. */
  #mcpConfigFile() {
    const dir = join(this.cfg.home, 'run');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, 'mcp.json');
    writeFileSync(file, JSON.stringify(this.local.mcpConfig()), { mode: 0o600 });
    this.mcpConfigPath = file;
    return file;
  }

  async #task(text) {
    if (isLocked(this.cfg.home)) return this.#say('locked');
    const abort = new AbortController();
    const project = this.#project;
    const startedAt = this.now();
    const id = this.makeId();
    const running = { id, abort, startedAt, project, toldAt: startedAt, step: null, steps: 0, heard: 0, acked: false };
    this.#running = running;
    const epoch = this.#epoch[project.name] ?? 0;
    const previous = this.#interrupted[project.name] ?? null;
    this.activity?.add('task', { project: project.name, profile: project.profile, characters: text.length });
    // A /stop or /lock that arrives while this is being sent aborts before the run starts (runTask checks).
    await this.#sayText(withAction(notice(this.lang, 'working'), '/stop', id));
    const run = (resume) => this.runTask({
      bin: this.cfg.claudeBin,
      workdir: project.path,
      prompt: taskPrompt({ text, profile: project.profile, workdir: project.path, agentName: this.cfg.agentName, previous: resume ? previous : null }),
      mcpConfigPath: this.mcpConfigPath,
      profile: project.profile,
      home: this.cfg.home,
      trustTests: project.trustTests === true,
      resume,
      timeoutMs: this.cfg.taskTimeoutMs,
      signal: abort.signal,
      onProgress: ({ step, steps }) => { running.step = step; running.steps = steps; },
    });
    let r;
    try {
      const resume = this.#sessions[project.name] ?? null;
      r = await run(resume);
      // Claude Code forgets old conversations; a task must not fail for that.
      if (!r.ok && resume && /No conversation found/i.test(r.text)) { delete this.#sessions[project.name]; r = await run(null); }
    } finally {
      this.#running = null;
    }
    // After /new, this run's conversation is not kept, whatever it was. Otherwise a stopped or timed-out run
    // keeps its conversation too, and the next task is told it was interrupted.
    if (r.sessionId && (this.#epoch[project.name] ?? 0) === epoch) {
      this.#sessions[project.name] = r.sessionId;
      if (r.stopped) this.#interrupted[project.name] = 'stopped';
      else if (r.timedOut) this.#interrupted[project.name] = 'timeout';
      else delete this.#interrupted[project.name];
      this.#save();
    }
    const outcome = r.stopped ? 'stopped' : r.timedOut ? 'timeout' : r.limit ? 'limit' : r.ok ? 'done' : 'failed';
    this.activity?.add('end', { project: project.name, outcome, minutes: Math.round((this.now() - startedAt) / 60_000) });
    // Nobody is waiting for these answers any more: their cards must not look open.
    for (const code of this.bridge.status().openQuestions) await this.bridge.withdraw({ questionId: code }).catch(() => {});
    if (r.stopped) return isLocked(this.cfg.home) ? undefined : this.#say('stopped');
    if (r.timedOut) return this.#say('timeout', Math.round(this.cfg.taskTimeoutMs / 60_000));
    if (r.limit) return this.#say('claudeLimit', r.text.slice(0, 300));
    if (!r.ok) return this.#say('failed', r.text.slice(0, 600));
    if (!r.text) return this.#say('nothing');
    if (r.text.length > CHUNK * MAX_CHUNKS) this.log(`ledgerchat-agent: full answer:\n${r.text}`);
    this.#more = { id, parts: chunks(r.text) };
    return this.#sendParts();
  }

  /**
   * Sends the next MAX_CHUNKS parts of the last answer. When more are left, the last part says how many and
   * ends with "→ /more", which Ledger Chat shows as a button.
   */
  async #sendParts() {
    const m = this.#more;
    if (!m.parts.length) return this.#say('noMore');
    const now = m.parts.splice(0, MAX_CHUNKS);
    for (let i = 0; i < now.length; i++) {
      const last = i === now.length - 1;
      const text = last && m.parts.length ? withAction(`${now[i]}\n\n${notice(this.lang, 'more', m.parts.length)}`, '/more', m.id) : now[i];
      try { await this.bridge.notify({ text }); } catch (e) {
        this.log(`ledgerchat-agent: answer not sent (${e?.message ?? e}); /more sends it again`);
        m.parts.unshift(...now.slice(i)); // not lost: /more sends it again
        break;
      }
    }
    this.#save(); // what is left survives a restart
    return undefined;
  }

  /** Wakes the loop now, or, if it is busy, keeps it from going to sleep. */
  #poke() {
    if (this.#wake) this.#wake();
    else this.#poked = true;
  }

  /** Sleeps until the owner writes, the task ends, or it is time for the next "still working". */
  #sleep(ms) {
    if (this.#poked || this.#stopped) { this.#poked = false; return Promise.resolve(); }
    return new Promise((resolve) => {
      const done = () => { clearTimeout(t); if (this.#wake === done) this.#wake = null; resolve(); };
      const t = setTimeout(done, Math.max(1, ms));
      this.#wake = done;
    });
  }

  /** Runs until stop(). Never throws: every failure is told to the owner or logged. */
  async loop() {
    this.#mcpConfigFile();
    // Told the moment the owner writes: a command or a message during a task wakes the loop at once.
    const off = this.bridge.onInbox?.((m) => {
      if (this.#running && !m.command) this.#running.heard++;
      this.#poke();
    });
    try { await this.#serve(); } finally { off?.(); }
  }

  async #serve() {
    if (isLocked(this.cfg.home)) await this.#say('locked');
    else await this.#say('ready', this.#project.name, this.#project.profile);
    let current = null;
    while (!this.#stopped) {
      if (this.#running) {
        // While a task runs, only commands are taken; other messages stay for the run to read, or for next.
        this.bridge.activity();
        for (const c of this.bridge.takeCommands()) await this.#command(c);
        const run = this.#running;
        // The owner wrote while it works: say once that it was heard, so the silence is never a mystery.
        if (run && run.heard > 0 && !run.acked) {
          run.acked = true;
          await this.#say('queued');
        }
        if (run && this.now() - run.toldAt >= STILL_AFTER_MS) {
          run.toldAt = this.now();
          await this.#sayText(withAction(notice(this.lang, 'still', Math.round((this.now() - run.startedAt) / 60_000), this.#doing(), run.steps), '/stop', run.id));
        }
        if (!this.#running) continue;
        await this.#sleep(Math.min(this.pollMs, STILL_AFTER_MS - (this.now() - this.#running.toldAt)));
        continue;
      }
      if (current) { await current; current = null; continue; }
      for (const c of this.bridge.takeCommands()) await this.#command(c);
      const { messages } = await this.bridge.nextMessages({ waitSeconds: 600, includeCommands: true });
      if (this.#stopped) break;
      const tasks = [];
      for (const m of messages) {
        if (COMMAND_RE.test(m.text.trim())) await this.#command(m.text.trim());
        else tasks.push(m.text);
      }
      if (tasks.length) {
        current = this.#task(tasks.join('\n\n')).catch((e) => this.log(`ledgerchat-agent: task error (${e?.message ?? e})`)).finally(() => this.#poke());
      }
    }
  }

  async stop() {
    this.#stopped = true;
    this.#running?.abort.abort();
    this.#poke();
    if (this.mcpConfigPath) rmSync(this.mcpConfigPath, { force: true });
  }

  get session() { return this.#sessions[this.#project.name] ?? null; }
  get project() { return this.#project.name; }
  get running() { return Boolean(this.#running); }
}
