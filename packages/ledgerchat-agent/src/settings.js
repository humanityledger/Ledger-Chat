// ~/.ledgerchat-agent/config.json: what `ledgerchat-agent setup` saves, so nothing has to be typed again.
// The environment still wins over the file. The file holds the agent key, so it is readable only by you
// (mode 600; on Windows, the user folder's own permissions).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const homeDir = (env = process.env) => resolve(env.LEDGERCHAT_HOME || join(homedir(), '.ledgerchat-agent'));
export const settingsPath = (home) => join(home, 'config.json');

/** Saved name -> environment variable. Anything else in the file is ignored. */
const KEYS = {
  owner: 'LEDGERCHAT_OWNER', agentKey: 'LEDGERCHAT_AGENT_KEY', agentName: 'LEDGERCHAT_AGENT_NAME',
  network: 'LEDGERCHAT_NETWORK', labsEnv: 'LEDGERCHAT_LABS_ENV', appUrl: 'LEDGERCHAT_APP_URL', backendUrl: 'LEDGERCHAT_BACKEND_URL',
  language: 'LEDGERCHAT_LANGUAGE', maxPerHour: 'LEDGERCHAT_MAX_PER_HOUR', awayNoticeSeconds: 'LEDGERCHAT_AWAY_NOTICE_S',
  claudeBin: 'LEDGERCHAT_CLAUDE_BIN', taskTimeoutMinutes: 'LEDGERCHAT_TASK_TIMEOUT_MIN',
};

export function readSettings(home) {
  const file = settingsPath(home);
  if (!existsSync(file)) return null;
  const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a JSON object');
  return data;
}

export function settingsToEnv(settings) {
  const env = {};
  for (const [k, name] of Object.entries(KEYS)) if (settings?.[k] !== undefined && settings[k] !== null) env[name] = String(settings[k]);
  return env;
}

export function writeSettings(home, settings) {
  const file = settingsPath(home);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
  try { chmodSync(tmp, 0o600); } catch { /* Windows */ }
  renameSync(tmp, file);
  return file;
}
