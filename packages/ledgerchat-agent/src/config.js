// Configuration from the environment. Every value is validated; nothing secret is ever printed.
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export class ConfigError extends Error {}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** An origin the agent may talk to: https, or http on this machine only; no credentials, path or query. */
export function parseOrigin(raw, name) {
  let u;
  try { u = new URL(String(raw ?? '').trim()); } catch { throw new ConfigError(`${name} is not a URL.`); }
  const local = LOCAL_HOSTS.has(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new ConfigError(`${name} must use https (http only on localhost).`);
  if (u.username || u.password) throw new ConfigError(`${name} must not carry credentials.`);
  if ((u.pathname && u.pathname !== '/') || u.search || u.hash) throw new ConfigError(`${name} must be an origin, without path or query.`);
  return u.origin;
}

export function parseAddress(raw, name) {
  const a = String(raw ?? '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(a)) throw new ConfigError(`${name} must be an Ethereum address (0x + 40 hex characters).`);
  return a;
}

function intIn(raw, name, def, min, max) {
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new ConfigError(`${name} must be an integer between ${min} and ${max}.`);
  return n;
}

/**
 * LEDGERCHAT_OWNER          the address whose Ledger Chat account receives the agent's messages (required for serve)
 * LEDGERCHAT_NETWORK        "labs" (default: the XMTP Labs network Ledger Chat's chat uses today) or
 *                           "self-hosted" (Ledger Chat's own backend, after the chat moves there)
 * LEDGERCHAT_LABS_ENV       Labs network environment: production (default) or dev
 * LEDGERCHAT_BACKEND_URL    Ledger Chat's XMTP backend origin, for self-hosted (default https://xmtp.ledgerchat.org)
 * LEDGERCHAT_APP_URL        Ledger Chat origin that issues backend credentials (default https://ledgerchat.org)
 * LEDGERCHAT_AGENT_KEY      the agent key shown once when you link the agent in Ledger Chat (required for serve)
 * LEDGERCHAT_AGENT_NAME     how the agent signs its messages (default "Claude Code")
 * LEDGERCHAT_HOME           where the agent keeps its XMTP key, database and open questions (default ~/.ledgerchat-agent)
 * LEDGERCHAT_MAX_PER_HOUR   messages the agent may send per hour (default 20, max 1000)
 * LEDGERCHAT_WORKDIR        run: the folder tasks work in (default: the current folder)
 * LEDGERCHAT_PROFILE        run: chat | read (default) | code; what tasks may do. Set here, never from the phone
 * LEDGERCHAT_CLAUDE_BIN     run: the Claude Code command (default claude)
 * LEDGERCHAT_TASK_TIMEOUT_MIN run: minutes before a task is stopped (default 30, max 240)
 * LEDGERCHAT_LANGUAGE       language of the bridge's own notices: en (default), es, ro
 * LEDGERCHAT_AWAY_NOTICE_S  tell the owner nobody is reading after this many seconds (default 90; 0 = never)
 */
export const NETWORKS = ['labs', 'self-hosted'];
const LANGS = ['en', 'es', 'ro'];
export const PROFILE_NAMES = ['chat', 'read', 'code'];
function profile(raw) {
  const p = String(raw || 'read').trim().toLowerCase();
  if (!PROFILE_NAMES.includes(p)) throw new ConfigError(`LEDGERCHAT_PROFILE must be one of: ${PROFILE_NAMES.join(', ')}.`);
  return p;
}
function language(raw) {
  const l = String(raw || 'en').trim().toLowerCase().slice(0, 2);
  if (!LANGS.includes(l)) throw new ConfigError(`LEDGERCHAT_LANGUAGE must be one of: ${LANGS.join(', ')}.`);
  return l;
}
export const LABS_ENVS = ['production', 'dev'];

export function loadConfig(env = process.env, { requireOwner = true, urls = true } = {}) {
  const home = resolve(env.LEDGERCHAT_HOME || join(homedir(), '.ledgerchat-agent'));
  const network = String(env.LEDGERCHAT_NETWORK || 'labs').trim().toLowerCase();
  if (!NETWORKS.includes(network)) throw new ConfigError(`LEDGERCHAT_NETWORK must be one of: ${NETWORKS.join(', ')}.`);
  const labsEnv = String(env.LEDGERCHAT_LABS_ENV || 'production').trim().toLowerCase();
  if (!LABS_ENVS.includes(labsEnv)) throw new ConfigError(`LEDGERCHAT_LABS_ENV must be one of: ${LABS_ENVS.join(', ')}.`);
  const origin = (raw, def, name) => (urls ? parseOrigin(raw || def, name) : (raw || def));
  const cfg = {
    home,
    keyFile: join(home, 'agent.key'),
    stateFile: join(home, 'state.json'),
    dbDir: join(home, 'xmtp'),
    network,
    labsEnv,
    backendUrl: origin(env.LEDGERCHAT_BACKEND_URL, 'https://xmtp.ledgerchat.org', 'LEDGERCHAT_BACKEND_URL'),
    appUrl: origin(env.LEDGERCHAT_APP_URL, 'https://ledgerchat.org', 'LEDGERCHAT_APP_URL'),
    agentName: String(env.LEDGERCHAT_AGENT_NAME || 'Claude Code').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'Agent',
    maxPerHour: intIn(env.LEDGERCHAT_MAX_PER_HOUR, 'LEDGERCHAT_MAX_PER_HOUR', 20, 1, 1000),
    // `run` only: where tasks run, what they may do, which Claude Code, how long a task may take.
    workdir: resolve(env.LEDGERCHAT_WORKDIR || process.cwd()),
    profile: profile(env.LEDGERCHAT_PROFILE),
    claudeBin: String(env.LEDGERCHAT_CLAUDE_BIN || 'claude'),
    taskTimeoutMs: intIn(env.LEDGERCHAT_TASK_TIMEOUT_MIN, 'LEDGERCHAT_TASK_TIMEOUT_MIN', 30, 1, 240) * 60_000,
    language: language(env.LEDGERCHAT_LANGUAGE),
    awayAfterMs: intIn(env.LEDGERCHAT_AWAY_NOTICE_S, 'LEDGERCHAT_AWAY_NOTICE_S', 90, 0, 3600) * 1000,
    agentKey: env.LEDGERCHAT_AGENT_KEY || '',
    owner: null,
  };
  if (requireOwner) {
    cfg.owner = parseAddress(env.LEDGERCHAT_OWNER, 'LEDGERCHAT_OWNER');
    if (!/^lca_[A-Za-z0-9_-]{32,128}$/.test(cfg.agentKey)) throw new ConfigError('LEDGERCHAT_AGENT_KEY is missing or malformed. Link the agent in Ledger Chat (Settings → AI agents) to get one.');
  }
  return cfg;
}

/** For logs and status: never the key itself. */
export function redacted(cfg) {
  return { ...cfg, agentKey: cfg.agentKey ? `${cfg.agentKey.slice(0, 8)}…` : '' };
}
