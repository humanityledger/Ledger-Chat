// `ledgerchat-agent start`: what the Ledger Chat Agent icon on the computer opens. The first time it asks for the
// three things it cannot guess (your approval on the phone, a folder, Claude Code) and saves them; after that
// it asks nothing and starts listening. bin/ledgerchat-agent.js runs `run` right after it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AgentCredentialSource } from './credentials.js';
import { runLink } from './link.js';
import { readSettings, writeSettings } from './settings.js';
import { askProjects } from './setup.js';
import { VERSION } from './version.js';

/** Anthropic's own installer (code.claude.com/docs/en/setup). Never run without a yes. */
export const CLAUDE_INSTALL = {
  win32: { shown: 'irm https://claude.ai/install.ps1 | iex', run: ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://claude.ai/install.ps1 | iex']] },
  other: { shown: 'curl -fsSL https://claude.ai/install.sh | bash', run: ['bash', ['-c', 'set -o pipefail; curl -fsSL https://claude.ai/install.sh | bash']] },
};
export const updateCommand = (appUrl, platform = process.platform) => (platform === 'win32' ? `irm ${appUrl}/agent/install.ps1 | iex` : `curl -fsSL ${appUrl}/agent/install.sh | sh`);

export class StartError extends Error {}

const T = {
  en: {
    hello: 'Ledger Chat Agent on this computer', folderName: 'Ledger Chat Agent',
    folder: (d) => `\nWhich folder may it work in? Type or drop one here.\nEnter for a new, empty one (${d}): `,
    missing: (c) => `\nThe tasks are done by Claude Code, by Anthropic, and it is not on this computer.\nIt needs a paid Claude plan or a Console account.\nInstall it now with Anthropic's own installer?\n  ${c}\n[y/N]: `,
    noClaude: 'Claude Code is needed. Install it from https://code.claude.com/docs and open Ledger Chat Agent again.',
    login: '\nSign in to Claude Code: your browser opens. Ledger Chat does not see that account.',
    noLogin: 'Claude Code is not signed in. Open Ledger Chat Agent again to try once more.',
    ready: '\nReady. Write to it from Ledger Chat. Leave this window open: closing it stops the agent.\n',
    newer: (v, c) => `\nThere is a newer version (${v}). To update, close this window and run:\n  ${c}\n`,
  },
  es: {
    hello: 'Ledger Chat Agent en este ordenador', folderName: 'Ledger Chat Agent',
    folder: (d) => `\n¿En qué carpeta puede trabajar? Escríbela o arrástrala aquí.\nEnter para una nueva y vacía (${d}): `,
    missing: (c) => `\nLas tareas las hace Claude Code, de Anthropic, y no está en este ordenador.\nNecesita un plan de pago de Claude o una cuenta de la Consola.\n¿Lo instalo ahora con el instalador de Anthropic?\n  ${c}\n[s/N]: `,
    noClaude: 'Hace falta Claude Code. Instálalo desde https://code.claude.com/docs y vuelve a abrir Ledger Chat Agent.',
    login: '\nEntra en Claude Code: se abre el navegador. Ledger Chat no ve esa cuenta.',
    noLogin: 'No has entrado en Claude Code. Vuelve a abrir Ledger Chat Agent para intentarlo otra vez.',
    ready: '\nListo. Escríbele desde Ledger Chat. Deja esta ventana abierta: si la cierras, el agente se para.\n',
    newer: (v, c) => `\nHay una versión más nueva (${v}). Para actualizar, cierra esta ventana y ejecuta:\n  ${c}\n`,
  },
  ro: {
    hello: 'Ledger Chat Agent pe acest calculator', folderName: 'Ledger Chat Agent',
    folder: (d) => `\nÎn ce dosar poate lucra? Scrie-l sau trage-l aici.\nEnter pentru unul nou și gol (${d}): `,
    missing: (c) => `\nSarcinile sunt făcute de Claude Code, de la Anthropic, și nu este pe acest calculator.\nAre nevoie de un plan Claude plătit sau de un cont Console.\nÎl instalez acum cu programul de instalare al Anthropic?\n  ${c}\n[d/N]: `,
    noClaude: 'Este nevoie de Claude Code. Instalează-l de la https://code.claude.com/docs și deschide din nou Ledger Chat Agent.',
    login: '\nIntră în Claude Code: se deschide browserul. Ledger Chat nu vede acel cont.',
    noLogin: 'Nu ai intrat în Claude Code. Deschide din nou Ledger Chat Agent ca să mai încerci.',
    ready: '\nGata. Scrie-i din Ledger Chat. Lasă fereastra deschisă: dacă o închizi, agentul se oprește.\n',
    newer: (v, c) => `\nExistă o versiune mai nouă (${v}). Pentru actualizare, închide fereastra și rulează:\n  ${c}\n`,
  },
};

const yes = (v) => /^(y|s|d)/i.test(String(v).trim());

/** The computer's language when the bridge speaks it, English otherwise. */
export function pickLanguage(saved, locale = Intl.DateTimeFormat().resolvedOptions().locale) {
  const l = String(saved || locale || '').toLowerCase().slice(0, 2);
  return T[l] ? l : 'en';
}

const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null));
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

/** claude(bin, args, { show }) -> exit code, or null when it is not there. `show` gives it this terminal. */
function realClaude(bin, args, { show = false } = {}) {
  const win = process.platform === 'win32';
  const r = spawnSync(win ? `"${bin.replace(/"/g, '')}" ${args.join(' ')}` : bin, win ? [] : args, { shell: win, stdio: show ? 'inherit' : 'ignore', ...(show ? {} : { timeout: 30_000, windowsHide: true }) });
  return r.error ? null : r.status;
}
const realInstall = ([cmd, args]) => spawnSync(cmd, args, { stdio: 'inherit' }).status === 0;

const refused = (source) => source.credential().then(() => false, (e) => e?.code === 'UNAUTHORIZED' || e?.code === 'AGENT_REVOKED');

/** Everything `run` needs, asked once. Every dependency can be replaced (test/start.test.js). */
export async function runStart({
  home, keyFile, appUrl, claudeBin = 'claude', computer, ask, print = console.log, platform = process.platform, userHome = homedir(), locale,
  link = runLink, claude = realClaude, install = realInstall, fetchImpl = (u, i) => fetch(u, i),
}) {
  const read = () => { try { return readSettings(home) ?? {}; } catch { return {}; } };
  const language = pickLanguage(read().language, locale);
  const t = T[language];
  print(`${t.hello} · ${VERSION}`);

  try {
    const r = await fetchImpl(`${appUrl}/agent/version.json`, { redirect: 'error', signal: AbortSignal.timeout(5_000) });
    const latest = r.ok ? String((await r.json())?.version ?? '') : '';
    if (newer(latest, VERSION)) print(t.newer(latest, updateCommand(appUrl, platform)));
  } catch { /* no answer: it starts as it is */ }

  let s = read();
  // Revoked in Ledger Chat since the last time: the icon is the only door many people have, so it links again.
  if (!s.owner || !s.agentKey || (await refused(new AgentCredentialSource({ appUrl, agentKey: s.agentKey, fetchImpl })))) {
    await link({ ask, home, keyFile, appUrl, agentName: s.agentName ?? 'Claude Code', computer, language, print });
    s = read();
  }
  if (!s.projects?.some((p) => existsSync(String(p?.path)))) {
    // Only looks, unless the person chooses otherwise: the same default as `setup`.
    const fresh = join(userHome, t.folderName);
    const projects = await askProjects({ ask, print, language, folderPrompt: t.folder(fresh), fallback: () => { mkdirSync(fresh, { recursive: true }); return fresh; } });
    writeSettings(home, { ...read(), language, projects });
  }

  // Where Anthropic's installer leaves it: a window opened before that does not have it on its PATH yet.
  const native = join(userHome, '.local', 'bin', platform === 'win32' ? 'claude.exe' : 'claude');
  const find = () => [claudeBin, native].find((b) => (b !== native || existsSync(native)) && claude(b, ['--version']) === 0) ?? null;
  let bin = find();
  if (!bin) {
    const c = CLAUDE_INSTALL[platform] ?? CLAUDE_INSTALL.other;
    if (yes(await ask(t.missing(c.shown))) && install(c.run)) bin = find();
    if (!bin) throw new StartError(t.noClaude);
  }
  if (bin !== claudeBin) writeSettings(home, { ...read(), claudeBin: bin });
  if (claude(bin, ['auth', 'status']) !== 0) {
    print(t.login);
    claude(bin, ['auth', 'login'], { show: true });
    if (claude(bin, ['auth', 'status']) !== 0) throw new StartError(t.noLogin);
  }
  print(t.ready);
}
