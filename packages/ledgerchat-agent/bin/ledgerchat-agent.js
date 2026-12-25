#!/usr/bin/env node
// ledgerchat-agent: link | setup | doctor | run | serve | mcp | send-test …
import { existsSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { loadConfig, ConfigError, redacted } from '../src/config.js';
import { createKey, loadKey, KeystoreError } from '../src/keystore.js';
import { AgentCredentialSource } from '../src/credentials.js';
import { Bridge } from '../src/bridge.js';
import { FileStateStore } from '../src/state.js';
import { LinkError } from '../src/link.js';
import { acquireInstance, unlock, isLocked, ActivityLog, GuardError } from '../src/guard.js';
import { homeDir, readSettings } from '../src/settings.js';
import { StartError } from '../src/start.js';
import { VERSION } from '../src/version.js';

const err = (...a) => process.stderr.write(`${a.join(' ')}\n`);

const HELP = `ledgerchat-agent ${VERSION}: your AI agent messages you in Ledger Chat, end-to-end encrypted.

Commands
  start       start here: links it, asks for a folder, checks Claude Code, and listens (what the icon opens)
  link        only link: shows a QR and a code; approve it in Ledger Chat and it is linked
  mcp [NAME]  how to add it to an MCP client (claude-code, or any other)
  setup       link by hand, and choose folders and what may be done in each
  init        create the agent's own XMTP key (once) and print its address
  whoami      print the agent's address
  doctor      check the setup step by step and say how to fix what is wrong
              (sends nothing; --offline skips the XMTP backend)
  run         talk to this computer from Ledger Chat: each message you send becomes a
              Claude Code task in one of your folders
  log         what tasks did, and what you allowed or refused (kept on this computer)
  unlock      undo a /lock sent from the phone
  serve       run the MCP server on stdio (what Claude Code / Claude Desktop start)
  send-test   send one test message to the owner and exit

Environment (optional after setup; wins over what setup saved)
  LEDGERCHAT_OWNER        your Ledger Chat account address (0x...)
  LEDGERCHAT_AGENT_KEY    the key Ledger Chat shows once when you link this agent
  LEDGERCHAT_AGENT_NAME   name shown on its messages (default "Claude Code")
  LEDGERCHAT_NETWORK      labs (default: the XMTP Labs network Ledger Chat uses today)
                          or self-hosted (Ledger Chat's own backend, after the chat moves)
  LEDGERCHAT_BACKEND_URL  self-hosted XMTP backend (default https://xmtp.ledgerchat.org)
  LEDGERCHAT_APP_URL      Ledger Chat origin (default https://ledgerchat.org)
  LEDGERCHAT_HOME         key, database and open questions (default ~/.ledgerchat-agent)
  LEDGERCHAT_MAX_PER_HOUR send budget (default 20, max 1000)
  LEDGERCHAT_WORKDIR      run: folder the tasks work in (default: current folder)
  LEDGERCHAT_PROFILE      run: chat | read (default) | code — set here, never from the phone
  LEDGERCHAT_CLAUDE_BIN   run: Claude Code command (default claude)
  LEDGERCHAT_TASK_TIMEOUT_MIN run: minutes before a task is stopped (default 30)
  LEDGERCHAT_LANGUAGE     language of the agent's own notices: en, es, ro (default en)
  LEDGERCHAT_AWAY_NOTICE_S seconds before telling you nobody is reading (default 90; 0 = never)`;

// The same address on both networks: plain secp256k1, no native library needed to print it.
async function agentAddress(cfg) {
  const { ethAddress } = await import('../src/labs-transport.js');
  return ethAddress(loadKey(cfg.keyFile));
}

async function connect(cfg) {
  process.on('exit', acquireInstance(cfg.home));
  const credentials = new AgentCredentialSource({ appUrl: cfg.appUrl, agentKey: cfg.agentKey });
  const { makeTransport } = await import('../src/transports.js');
  const transport = await makeTransport({ cfg, keyBytes: loadKey(cfg.keyFile), credentials, log: err });
  return new Bridge({ transport, agentName: cfg.agentName, maxPerHour: cfg.maxPerHour, language: cfg.language, awayAfterMs: cfg.awayAfterMs, store: new FileStateStore(cfg.stateFile, { log: err }), log: err });
}

async function main(argv) {
  const cmd = argv[0] || 'help';
  if (cmd === 'help' || cmd === '-h' || cmd === '--help') { console.log(HELP); return 0; }
  if (cmd === '-v' || cmd === '--version') { console.log(VERSION); return 0; }
  if (cmd === 'start') {
    const { runStart } = await import('../src/start.js');
    const { terminalPrompts } = await import('../src/setup.js');
    const cfg = loadConfig(process.env, { requireOwner: false });
    if (!process.stdin.isTTY) throw new ConfigError('"start" asks questions: run it in a terminal.');
    const p = terminalPrompts();
    try { await runStart({ ask: p.ask, home: cfg.home, keyFile: cfg.keyFile, appUrl: cfg.appUrl, claudeBin: cfg.claudeBin, computer: hostname() }); } finally { p.close(); }
    return main(['run']);
  }
  if (cmd === 'check-install') {
    // The installer runs this last: do the libraries of this computer's system load?
    await import('@xmtp/node-sdk-labs');
    const { networkLabel } = await import('../src/transports.js');
    console.log(`ledgerchat-agent ${VERSION} · ${networkLabel({ network: 'labs', labsEnv: 'production' })}`);
    return 0;
  }
  if (cmd === 'link') {
    const { runLink } = await import('../src/link.js');
    const cfg = loadConfig(process.env, { requireOwner: false });
    const opt = (n) => { const i = argv.indexOf(`--${n}`); return i > 0 ? argv[i + 1] : undefined; };
    const { terminalPrompts } = await import('../src/setup.js');
    // Without a terminal there is nobody to ask: --owner 0x… says whose approval counts.
    const p = process.stdin.isTTY ? terminalPrompts() : null;
    try { await runLink({ ask: p?.ask, expectedOwner: opt('owner'), home: cfg.home, keyFile: cfg.keyFile, appUrl: cfg.appUrl, agentName: opt('name') ?? cfg.agentName, computer: opt('computer') ?? hostname(), language: opt('lang') ?? cfg.language }); } finally { p?.close(); }
    console.log('\nNext: "ledgerchat-agent doctor" checks everything. Then, from your project folder, "ledgerchat-agent run" to give it tasks from Ledger Chat (it may only look, unless "setup" says otherwise), or "ledgerchat-agent mcp claude-code" to let Claude Code write to you.');
    return 0;
  }
  if (cmd === 'mcp') {
    const { clientHelp } = await import('../src/link.js');
    console.log(clientHelp(argv[1], process.env.LEDGERCHAT_LAUNCHER));
    return 0;
  }
  if (cmd === 'setup') {
    const { runSetup, terminalPrompts } = await import('../src/setup.js');
    const { ethAddress } = await import('../src/labs-transport.js');
    const home = homeDir();
    const p = terminalPrompts();
    try {
      await runSetup({ home, keyFile: join(home, 'agent.key'), ask: p.ask, askSecret: p.askSecret, print: console.log, addressOf: ethAddress });
    } catch (e) { if (!e?.closed) throw e; err(`\n${e.message}`); return 1; } finally { p.close(); }
    return 0;
  }
  if (cmd === 'unlock') {
    console.log(unlock(homeDir()) ? 'Unlocked. The agent takes tasks again.' : 'It was not locked.');
    return 0;
  }
  if (cmd === 'log') {
    for (const e of new ActivityLog(homeDir()).last(50)) {
      const { at, type, ...rest } = e;
      console.log(`${at}  ${type.padEnd(10)} ${JSON.stringify(rest)}`);
    }
    return 0;
  }
  if (cmd === 'init') {
    const cfg = loadConfig(process.env, { requireOwner: false, urls: false });
    createKey(cfg.keyFile);
    const address = await agentAddress(cfg);
    console.log(`Agent key created at ${cfg.keyFile}\nAgent address: ${address}\n\nNext: in Ledger Chat, open Settings → Ledger Chat Agent → Link an agent, paste this address, and copy the agent key it shows once into LEDGERCHAT_AGENT_KEY. Then run "ledgerchat-agent doctor".`);
    return 0;
  }
  if (cmd === 'whoami') {
    const cfg = loadConfig(process.env, { requireOwner: false, urls: false });
    console.log(await agentAddress(cfg));
    return 0;
  }
  if (cmd === 'doctor') {
    const { runDoctor, formatDoctor } = await import('../src/doctor.js');
    const r = await runDoctor({ env: process.env, offline: argv.includes('--offline') });
    console.log(formatDoctor(r));
    console.log(r.ok ? '\nAll good. Run "ledgerchat-agent send-test" to see a message arrive.' : '\nFix the first ✘ above, then run doctor again.');
    return r.ok ? 0 : 1;
  }
  if (cmd === 'send-test') {
    const cfg = loadConfig(process.env);
    const bridge = await connect(cfg);
    await bridge.start();
    const r = await bridge.notify({ text: 'Test message: the agent bridge is connected. You can reply here to answer its questions.' });
    console.log(JSON.stringify(r));
    await bridge.stop();
    return 0;
  }
  if (cmd === 'serve') {
    const cfg = loadConfig(process.env);
    err(`ledgerchat-agent ${VERSION}: serving MCP on stdio for owner ${cfg.owner} via ${cfg.network === 'labs' ? `the XMTP Labs ${cfg.labsEnv} network` : cfg.backendUrl}`);
    err(`config: ${JSON.stringify({ ...redacted(cfg), owner: cfg.owner })}`);
    const bridge = await connect(cfg);
    const { createServer } = await import('../src/server.js');
    const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
    const server = createServer(bridge);
    await server.connect(new StdioServerTransport());
    let closing = false;
    const shutdown = async () => {
      if (closing) return;
      closing = true;
      await bridge.goodbye().catch(() => {}); // tells the owner, if connected; at most 3 s
      await bridge.stop().catch(() => {});
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    process.stdin.on('end', shutdown); // the MCP client went away: do not linger as an orphan
    return null; // keep running
  }
  if (cmd === 'run') {
    const cfg = loadConfig(process.env);
    // Started from the user folder without having chosen it: that would show the agent everything in it.
    if (!process.env.LEDGERCHAT_WORKDIR && cfg.projects.length === 1 && cfg.projects[0].path === homedir() && !readSettings(cfg.home)?.projects) throw new ConfigError('This is your whole user folder. Go to the folder the agent should work in (cd …) and run it there, or choose folders with "ledgerchat-agent setup".');
    for (const p of cfg.projects) if (!existsSync(p.path)) throw new ConfigError(`The folder of "${p.name}" does not exist: ${p.path}`);
    err(`ledgerchat-agent ${VERSION}: listening for ${cfg.owner} on ${cfg.network === 'labs' ? `the XMTP Labs ${cfg.labsEnv} network` : cfg.backendUrl}`);
    for (const p of cfg.projects) err(`  ${p.name}: ${p.path} (profile "${p.profile}")`);
    if (isLocked(cfg.home)) err('LOCKED from the phone. Run "ledgerchat-agent unlock" to take tasks again.');
    err('Ctrl+C to stop');
    const bridge = await connect(cfg);
    await bridge.start();
    const { startLocalMcp } = await import('../src/local-mcp.js');
    const { Daemon } = await import('../src/daemon.js');
    const { makePermissionPrompt } = await import('../src/permission.js');
    const activity = new ActivityLog(cfg.home, { log: err });
    const permission = makePermissionPrompt({ bridge, lang: cfg.language, activity, isLocked: () => isLocked(cfg.home) });
    const local = await startLocalMcp(bridge, { log: err, permission });
    const daemon = new Daemon({ bridge, local, cfg, log: err, activity });
    let closing = false;
    const shutdown = async () => {
      if (closing) return;
      closing = true;
      await daemon.stop().catch(() => {});
      await bridge.goodbye().catch(() => {});
      await local.close().catch(() => {});
      await bridge.stop().catch(() => {});
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    process.on('SIGHUP', shutdown); // the window was closed
    daemon.loop().catch((e) => { err(`ledgerchat-agent: ${e?.stack ?? e}`); shutdown(); });
    return null;
  }
  err(`Unknown command "${cmd}".\n\n${HELP}`);
  return 2;
}

/** The icon opens a window that closes with the program: wait for Enter, or nobody would read why it stopped. */
function hold() {
  if (process.argv[2] !== 'start' || !process.stdin.isTTY) return;
  err('\nEnter ↵');
  process.stdin.resume();
  process.stdin.once('data', () => process.exit());
}

main(process.argv.slice(2)).then((code) => { if (code !== null) process.exitCode = code; }).catch((e) => {
  const said = [ConfigError, KeystoreError, GuardError, LinkError, StartError].some((K) => e instanceof K) || e?.closed;
  err(`ledgerchat-agent: ${said ? e.message : e?.stack ?? e}`);
  process.exitCode = said ? 2 : 1;
  hold();
});
