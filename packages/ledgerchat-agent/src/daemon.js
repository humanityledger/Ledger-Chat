// `ledgerchat-agent run`: talk to your computer from Ledger Chat.
//
// The daemon holds the one XMTP connection and waits for your messages without using the model. Each message
// becomes a task for Claude Code, run headless in one of the folders, and with the profile, set on this
// computer. The run can ask you questions and approvals through the same bridge (over local MCP), and its
// final answer comes back to your chat. Follow-up messages continue the same conversation (--resume)
// until you send /new.
//
// Commands from the owner: /status, /stop, /new, /projects, /project, /log, /lock, /help. Nothing from the
// phone can add a folder, widen a profile or undo /lock.
import { writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { notice } from './notices.js';
import { taskPrompt, runTask as realRunTask, PROFILES } from './runner.js';
import { COMMAND_RE, MAX_OUT } from './bridge.js';
import { isLocked, lock } from './guard.js';

const CHUNK = MAX_OUT - 100;
const MAX_CHUNKS = 4;

/** Splits an answer into phone-sized messages, at paragraph or sentence ends where it can. */
export function chunks(text, size = CHUNK, max = MAX_CHUNKS) {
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
  if (rest) out[out.length - 1] = `${out[out.length - 1].slice(0, size - 40)} … (the rest is in the terminal)`;
  return out;
}

const STILL_AFTER_MS = 10 * 60_000;

export class Daemon {
  #running = null;     // { abort, startedAt, project, toldAt }
  #sessions = {};      // project name -> Claude Code session id
  #project;
  #stopped = false;
  #wake = null;

  constructor({ bridge, local, cfg, runTask = realRunTask, log = () => {}, pollMs = 2000, activity = null, now = () => Date.now() }) {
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
        if (s && s.path === p.path && /^[\w-]{1,100}$/.test(s.id)) this.#sessions[p.name] = s.id;
      }
      this.#project = this.cfg.projects.find((p) => p.name === d.project) ?? this.#project;
    } catch { /* first run */ }
  }

  #save() {
    const sessions = Object.fromEntries(this.cfg.projects.filter((p) => this.#sessions[p.name]).map((p) => [p.name, { id: this.#sessions[p.name], path: p.path }]));
    try { writeFileSync(this.#stateFile, JSON.stringify({ project: this.#project.name, sessions }), { mode: 0o600 }); } catch (e) { this.log(`ledgerchat-agent: run.json not saved (${e?.message ?? e})`); }
  }

  async #say(key, ...args) {
    const text = notice(this.lang, key, ...args);
    await this.bridge.notify({ text }).catch((e) => this.log(`ledgerchat-agent: could not send (${e?.message ?? e})`));
  }

  #status() {
    const p = this.#running?.project ?? this.#project;
    return {
      running: Boolean(this.#running),
      minutes: this.#running ? Math.round((this.now() - this.#running.startedAt) / 60_000) : 0,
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
    this.#running = { abort, startedAt, project, toldAt: startedAt };
    this.activity?.add('task', { project: project.name, profile: project.profile, characters: text.length });
    await this.#say('working');
    const run = (resume) => this.runTask({
      bin: this.cfg.claudeBin,
      workdir: project.path,
      prompt: taskPrompt({ text, profile: project.profile, workdir: project.path, agentName: this.cfg.agentName }),
      mcpConfigPath: this.mcpConfigPath,
      profile: project.profile,
      home: this.cfg.home,
      trustTests: project.trustTests === true,
      resume,
      timeoutMs: this.cfg.taskTimeoutMs,
      signal: abort.signal,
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
    if (r.sessionId) { this.#sessions[project.name] = r.sessionId; this.#save(); }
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
    for (const p of chunks(r.text)) {
      try { await this.bridge.notify({ text: p }); } catch (e) { this.log(`ledgerchat-agent: answer not sent (${e?.message ?? e})`); break; }
    }
    return undefined;
  }

  /** Runs until stop(). Never throws: every failure is told to the owner or logged. */
  async loop() {
    this.#mcpConfigFile();
    if (isLocked(this.cfg.home)) await this.#say('locked');
    else await this.#say('ready', this.#project.name, this.#project.profile);
    let current = null;
    while (!this.#stopped) {
      if (this.#running) {
        // While a task runs, only commands are taken; other messages stay for the run to read, or for next.
        this.bridge.activity();
        for (const c of this.bridge.takeCommands()) await this.#command(c);
        if (this.#running && this.now() - this.#running.toldAt >= STILL_AFTER_MS) {
          this.#running.toldAt = this.now();
          await this.#say('still', Math.round((this.now() - this.#running.startedAt) / 60_000));
        }
        await new Promise((r) => { const t = setTimeout(r, this.pollMs); this.#wake = () => { clearTimeout(t); r(); }; });
        continue;
      }
      if (current) { await current; current = null; continue; }
      for (const c of this.bridge.takeCommands()) await this.#command(c);
      const { messages } = await this.bridge.nextMessages({ waitSeconds: 600 });
      if (this.#stopped) break;
      const tasks = [];
      for (const m of messages) {
        if (COMMAND_RE.test(m.text.trim())) await this.#command(m.text.trim());
        else tasks.push(m.text);
      }
      if (tasks.length) {
        current = this.#task(tasks.join('\n\n')).catch((e) => this.log(`ledgerchat-agent: task error (${e?.message ?? e})`)).finally(() => this.#wake?.());
      }
    }
  }

  async stop() {
    this.#stopped = true;
    this.#running?.abort.abort();
    this.#wake?.();
    if (this.mcpConfigPath) rmSync(this.mcpConfigPath, { force: true });
  }

  get session() { return this.#sessions[this.#project.name] ?? null; }
  get project() { return this.#project.name; }
  get running() { return Boolean(this.#running); }
}
