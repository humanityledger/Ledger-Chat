// `ledgerchat-agent run`: talk to your computer from Ledger Chat.
//
// The daemon holds the one XMTP connection and waits for your messages without using the model. Each message
// becomes a task for Claude Code, run headless in the working folder with the profile chosen on this
// computer. The run can ask you questions and approvals through the same bridge (over local MCP), and its
// final answer comes back to your chat. Follow-up messages continue the same conversation (--resume)
// until you send /new.
//
// Commands from the owner: /status, /stop, /new, /help. Nothing from the phone can widen the profile.
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { notice } from './notices.js';
import { taskPrompt, runTask as realRunTask, PROFILES } from './runner.js';
import { MAX_OUT } from './bridge.js';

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

export class Daemon {
  #running = null;     // { abort, startedAt }
  #session = null;
  #stopped = false;
  #wake = null;

  constructor({ bridge, local, cfg, runTask = realRunTask, log = () => {}, pollMs = 2000 }) {
    this.bridge = bridge;
    this.local = local;          // from startLocalMcp
    this.cfg = cfg;              // { workdir, profile, language, agentName, home, claudeBin, taskTimeoutMs }
    this.runTask = runTask;
    this.log = log;
    this.pollMs = pollMs;
    this.lang = cfg.language;
    this.folder = basename(cfg.workdir) || cfg.workdir;
    if (!PROFILES[cfg.profile]) throw new Error(`Unknown profile ${cfg.profile}.`);
  }

  async #say(key, ...args) {
    const text = notice(this.lang, key, ...args);
    await this.bridge.notify({ text }).catch((e) => this.log(`ledgerchat-agent: could not send (${e?.message ?? e})`));
  }

  #status() {
    return {
      running: Boolean(this.#running),
      minutes: this.#running ? Math.round((Date.now() - this.#running.startedAt) / 60_000) : 0,
      folder: this.folder,
      profile: this.cfg.profile,
      queued: this.bridge.status().unreadMessages,
      session: Boolean(this.#session),
    };
  }

  async #command(cmd) {
    const name = cmd.slice(1).split(/\s/)[0].toLowerCase();
    if (name === 'stop') {
      if (this.#running) { this.#running.abort.abort(); return; } // the run's end reports it
      return this.#say('stopped');
    }
    if (name === 'status') return this.bridge.notify({ text: notice(this.lang, 'status', this.#status()) }).catch(() => {});
    if (name === 'new') { this.#session = null; return this.#say('newSession'); }
    return this.#say('help');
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
    const abort = new AbortController();
    this.#running = { abort, startedAt: Date.now() };
    await this.#say('working');
    const r = await this.runTask({
      bin: this.cfg.claudeBin,
      workdir: this.cfg.workdir,
      prompt: taskPrompt({ text, profile: this.cfg.profile, workdir: this.cfg.workdir, agentName: this.cfg.agentName }),
      mcpConfigPath: this.mcpConfigPath,
      profile: this.cfg.profile,
      resume: this.#session,
      timeoutMs: this.cfg.taskTimeoutMs,
      signal: abort.signal,
    });
    this.#running = null;
    if (r.sessionId) this.#session = r.sessionId;
    if (r.stopped) return this.#say('stopped');
    if (r.timedOut) return this.#say('timeout', Math.round(this.cfg.taskTimeoutMs / 60_000));
    if (r.limit) return this.#say('claudeLimit', r.text.slice(0, 300));
    if (!r.ok) return this.#say('failed', r.text.slice(0, 600));
    if (!r.text) return this.#say('nothing');
    const parts = chunks(r.text);
    if (r.text.length > CHUNK * MAX_CHUNKS) this.log(`ledgerchat-agent: full answer:\n${r.text}`);
    for (const p of parts) {
      try { await this.bridge.notify({ text: p }); } catch (e) { this.log(`ledgerchat-agent: answer not sent (${e?.message ?? e})`); break; }
    }
  }

  /** Runs until stop(). Never throws: every failure is told to the owner or logged. */
  async loop() {
    this.#mcpConfigFile();
    await this.#say('ready', this.folder, this.cfg.profile);
    let current = null;
    while (!this.#stopped) {
      if (this.#running) {
        // While a task runs, only commands are taken; other messages stay for the run to read, or for next.
        this.bridge.activity();
        for (const c of this.bridge.takeCommands()) await this.#command(c);
        await new Promise((r) => { const t = setTimeout(r, this.pollMs); this.#wake = () => { clearTimeout(t); r(); }; });
        continue;
      }
      if (current) { await current; current = null; continue; }
      for (const c of this.bridge.takeCommands()) await this.#command(c);
      const { messages } = await this.bridge.nextMessages({ waitSeconds: 600 });
      if (this.#stopped) break;
      const tasks = [];
      for (const m of messages) {
        if (/^\/[a-z]+\b/i.test(m.text.trim())) await this.#command(m.text.trim());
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

  get session() { return this.#session; }
  get running() { return Boolean(this.#running); }
}
