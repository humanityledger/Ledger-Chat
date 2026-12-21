#!/usr/bin/env node
// ledgerchat-agent: init | whoami | doctor | serve | send-test
import { existsSync } from 'node:fs';
import { loadConfig, ConfigError, redacted } from '../src/config.js';
import { createKey, loadKey, KeystoreError } from '../src/keystore.js';
import { AgentCredentialSource } from '../src/credentials.js';
import { Bridge } from '../src/bridge.js';
import { FileStateStore } from '../src/state.js';
import { VERSION } from '../src/version.js';

const err = (...a) => process.stderr.write(`${a.join(' ')}\n`);

const HELP = `ledgerchat-agent ${VERSION}: your AI agent messages you in Ledger Chat, end-to-end encrypted.

Commands
  init        create the agent's own XMTP key (once) and print its address
  whoami      print the agent's address
  doctor      check the setup step by step and say how to fix what is wrong
              (sends nothing; --offline skips the XMTP backend)
  run         talk to this computer from Ledger Chat: each message you send becomes a
              Claude Code task in LEDGERCHAT_WORKDIR with LEDGERCHAT_PROFILE (chat, read, code)
  serve       run the MCP server on stdio (what Claude Code / Claude Desktop start)
  send-test   send one test message to the owner and exit

Environment (run, serve, send-test)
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
  const credentials = new AgentCredentialSource({ appUrl: cfg.appUrl, agentKey: cfg.agentKey });
  const { makeTransport } = await import('../src/transports.js');
  const transport = await makeTransport({ cfg, keyBytes: loadKey(cfg.keyFile), credentials, log: err });
  return new Bridge({ transport, agentName: cfg.agentName, maxPerHour: cfg.maxPerHour, language: cfg.language, awayAfterMs: cfg.awayAfterMs, store: new FileStateStore(cfg.stateFile, { log: err }), log: err });
}

async function main(argv) {
  const cmd = argv[0] || 'help';
  if (cmd === 'help' || cmd === '-h' || cmd === '--help') { console.log(HELP); return 0; }
  if (cmd === '-v' || cmd === '--version') { console.log(VERSION); return 0; }
  if (cmd === 'init') {
    const cfg = loadConfig(process.env, { requireOwner: false, urls: false });
    createKey(cfg.keyFile);
    const address = await agentAddress(cfg);
    console.log(`Agent key created at ${cfg.keyFile}\nAgent address: ${address}\n\nNext: in Ledger Chat, open Settings → AI agents → Link an agent, paste this address, and copy the agent key it shows once into LEDGERCHAT_AGENT_KEY. Then run "ledgerchat-agent doctor".`);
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
    if (!existsSync(cfg.workdir)) throw new ConfigError(`LEDGERCHAT_WORKDIR ${cfg.workdir} does not exist.`);
    err(`ledgerchat-agent ${VERSION}: listening for ${cfg.owner} on ${cfg.network === 'labs' ? `the XMTP Labs ${cfg.labsEnv} network` : cfg.backendUrl}`);
    err(`tasks run in ${cfg.workdir} with profile "${cfg.profile}" (${cfg.claudeBin}); Ctrl+C to stop`);
    const bridge = await connect(cfg);
    await bridge.start();
    const { startLocalMcp } = await import('../src/local-mcp.js');
    const { Daemon } = await import('../src/daemon.js');
    const local = await startLocalMcp(bridge, { log: err });
    const daemon = new Daemon({ bridge, local, cfg, log: err });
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
    daemon.loop().catch((e) => { err(`ledgerchat-agent: ${e?.stack ?? e}`); shutdown(); });
    return null;
  }
  err(`Unknown command "${cmd}".\n\n${HELP}`);
  return 2;
}

main(process.argv.slice(2)).then((code) => { if (code !== null) process.exitCode = code; }).catch((e) => {
  if (e instanceof ConfigError || e instanceof KeystoreError) { err(`ledgerchat-agent: ${e.message}`); process.exitCode = 2; return; }
  err(`ledgerchat-agent: ${e?.stack ?? e}`);
  process.exitCode = 1;
});
