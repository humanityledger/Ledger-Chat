// `ledgerchat-agent doctor`: checks everything the bridge needs, in the order it needs it, and says how to
// fix the first thing that is wrong. It sends nothing and opens no conversation. It never prints a key.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { loadConfig as realLoadConfig, ConfigError } from './config.js';
import { loadKey as realLoadKey } from './keystore.js';
import { AgentCredentialSource } from './credentials.js';
import { VERSION } from './version.js';
import { networkLabel } from './transports.js';

export const MIN_NODE = [22, 12, 0];

export function nodeOk(version) {
  const v = String(version).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((v[i] || 0) > MIN_NODE[i]) return true;
    if ((v[i] || 0) < MIN_NODE[i]) return false;
  }
  return true;
}

function findClaude(bin) {
  const r = spawnSync(process.platform === 'win32' ? `"${bin.replace(/"/g, '')}" --version` : bin, process.platform === 'win32' ? [] : ['--version'], { encoding: 'utf8', timeout: 20_000, shell: process.platform === 'win32', windowsHide: true });
  return r.status === 0 ? r.stdout.trim().split('\n')[0] : null;
}

/**
 * Returns { ok, checks: [{ ok, label, detail?, fix? }] }. Every dependency can be replaced, so the
 * whole thing is tested without a network (test/v03.test.js).
 */
export async function runDoctor({
  env = process.env,
  offline = false,
  nodeVersion = process.version,
  loadConfig = realLoadConfig,
  loadKey = realLoadKey,
  fetchImpl = (u, i) => fetch(u, i),
  nowSeconds = () => Math.floor(Date.now() / 1000),
  probe = null,
  claudeVersion = findClaude,
} = {}) {
  const checks = [];
  const add = (ok, label, detail, fix) => { checks.push({ ok, label, ...(detail ? { detail } : {}), ...(fix ? { fix } : {}) }); return ok; };
  const done = () => ({ ok: checks.every((c) => c.ok), checks });

  add(true, `ledgerchat-agent ${VERSION}`);
  add(nodeOk(nodeVersion), `Node.js ${nodeVersion}`, null, nodeOk(nodeVersion) ? null : `Install Node.js ${MIN_NODE.join('.')} or newer.`);

  let cfg;
  try {
    cfg = loadConfig(env);
    add(true, 'Configuration', `owner ${cfg.owner}, app ${cfg.appUrl}, network ${networkLabel(cfg)}, name "${cfg.agentName}"`);
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    add(false, 'Configuration', e.message, 'Run "ledgerchat-agent setup", or set the variables listed by "ledgerchat-agent help".');
    return done();
  }

  let keyBytes;
  try {
    keyBytes = loadKey(cfg.keyFile);
    add(true, 'Agent identity key', cfg.keyFile);
  } catch (e) {
    add(false, 'Agent identity key', e.message, existsSync(cfg.keyFile) ? 'Fix the file as the message says.' : 'Run "ledgerchat-agent init".');
    return done();
  }

  const credentials = new AgentCredentialSource({ appUrl: cfg.appUrl, agentKey: cfg.agentKey, fetchImpl, nowSeconds });
  try {
    const c = await credentials.credential();
    const left = Number(c.expiresAtSeconds) - nowSeconds();
    if (left <= 60 || left > 3600) {
      add(false, 'Clock', `the credential Ledger Chat issued expires in ${left} s by this computer's clock`, 'Set this computer\'s clock to update automatically; a wrong clock makes every credential look expired.');
    } else {
      add(true, 'Agent key accepted by Ledger Chat', `credential valid for about ${Math.round(left / 60)} min`);
    }
  } catch (e) {
    add(false, 'Agent key accepted by Ledger Chat', e.message);
    return done();
  }

  // Needed by `run`, not by `serve` or `send-test`: a warning, not a failure.
  const cc = claudeVersion(cfg.claudeBin);
  checks.push({ ok: true, warn: !cc, label: 'Claude Code', detail: cc || `"${cfg.claudeBin}" was not found; "run" needs it (LEDGERCHAT_CLAUDE_BIN)` });

  const net = networkLabel(cfg);
  if (offline) { add(true, net, 'skipped (--offline)'); return done(); }
  if (!probe) {
    const { makeTransport } = await import('./transports.js');
    probe = async (c, k, cred) => (await makeTransport({ cfg: c, keyBytes: k, credentials: cred })).probe();
  }
  try {
    const p = await probe(cfg, keyBytes, credentials);
    add(true, net, `connected as ${p.address}`);
    add(p.ownerHasInbox, 'Owner reachable', p.ownerHasInbox ? cfg.owner : `${cfg.owner} has no inbox on the ${net}`, p.ownerHasInbox ? null : 'Open Ledger Chat once with that account on this network, then run doctor again.');
  } catch (e) {
    const fix = cfg.network === 'labs'
      ? 'Check this computer can reach grpc.production.xmtp.network (port 443).'
      : `Check that ${cfg.backendUrl} is reachable and serves native gRPC. Railway's edge does not (infra/xmtp-backend/README.md); until the backend moves, use LEDGERCHAT_NETWORK=labs.`;
    add(false, net, e?.message ?? String(e), fix);
  }
  return done();
}

export function formatDoctor({ checks }) {
  return checks.map((c) => `${c.warn ? '!' : c.ok ? '✔' : '✘'} ${c.label}${c.detail ? `: ${c.detail}` : ''}${c.fix ? `\n   → ${c.fix}` : ''}`).join('\n');
}
