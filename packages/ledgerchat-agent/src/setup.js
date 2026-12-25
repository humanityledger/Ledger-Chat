// `ledgerchat-agent setup`: asks for everything once and saves it, so `run` needs no variables.
import { existsSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseAddress, parseProjects, PROFILE_NAMES } from './config.js';
import { createKey, loadKey } from './keystore.js';
import { readSettings, writeSettings } from './settings.js';

const T = {
  en: {
    owner: 'Your Ledger Chat address (0x…): ', name: 'Agent name [Claude Code]: ',
    link: (a) => `\nAgent address: ${a}\n\nIn Ledger Chat: Settings → Ledger Chat Agent → paste that address → Link agent → Copy the key.\n`,
    key: 'Paste the key here (it is not shown): ', keyKeep: 'Paste a new key, or press Enter to keep the saved one (it is not shown): ', badKey: 'That is not an agent key (it starts with lca_). Copy it again.',
    folder: 'Folder the agent works in: ', more: 'Another folder (Enter to finish): ', noFolder: 'That folder does not exist.',
    profile: 'What may it do there? chat = talk, read = look only, code = edit and ask you for the rest [read]: ',
    trust: 'Run tests and commit there without asking you? It can then run any code it writes [y/N]: ',
    done: (f) => `\nSaved in ${f}\nNext: "ledgerchat-agent doctor", then "ledgerchat-agent run".`,
  },
  es: {
    owner: 'Tu dirección de Ledger Chat (0x…): ', name: 'Nombre del agente [Claude Code]: ',
    link: (a) => `\nDirección del agente: ${a}\n\nEn Ledger Chat: Ajustes → Ledger Chat Agent → pega esa dirección → Link agent → Copy en la clave.\n`,
    key: 'Pega aquí la clave (no se muestra): ', keyKeep: 'Pega una clave nueva, o pulsa Enter para conservar la guardada (no se muestra): ', badKey: 'Eso no es una clave de agente (empieza por lca_). Cópiala otra vez.',
    folder: 'Carpeta en la que trabaja el agente: ', more: 'Otra carpeta (Enter para terminar): ', noFolder: 'Esa carpeta no existe.',
    profile: '¿Qué puede hacer ahí? chat = hablar, read = solo mirar, code = editar y pedirte permiso para lo demás [read]: ',
    trust: '¿Ejecutar tests y hacer commits ahí sin preguntarte? Entonces puede ejecutar cualquier código que escriba [s/N]: ',
    done: (f) => `\nGuardado en ${f}\nSiguiente: "ledgerchat-agent doctor" y después "ledgerchat-agent run".`,
  },
  ro: {
    owner: 'Adresa ta Ledger Chat (0x…): ', name: 'Numele agentului [Claude Code]: ',
    link: (a) => `\nAdresa agentului: ${a}\n\nÎn Ledger Chat: Setări → Ledger Chat Agent → lipește adresa → Link agent → Copy la cheie.\n`,
    key: 'Lipește cheia aici (nu se afișează): ', keyKeep: 'Lipește o cheie nouă sau apasă Enter ca să o păstrezi pe cea salvată (nu se afișează): ', badKey: 'Nu este o cheie de agent (începe cu lca_). Copiaz-o din nou.',
    folder: 'Dosarul în care lucrează agentul: ', more: 'Alt dosar (Enter pentru a termina): ', noFolder: 'Dosarul nu există.',
    profile: 'Ce poate face acolo? chat = vorbește, read = doar citește, code = editează și îți cere voie pentru rest [read]: ',
    trust: 'Rulează teste și commit-uri acolo fără să te întrebe? Atunci poate rula orice cod pe care îl scrie [d/N]: ',
    done: (f) => `\nSalvat în ${f}\nUrmează: "ledgerchat-agent doctor", apoi "ledgerchat-agent run".`,
  },
};

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, '$2');
/** A folder dropped on a macOS or Linux terminal arrives with its spaces escaped. */
const dropped = (v) => (process.platform !== 'win32' && !isDir(resolve(v)) ? v.replace(/\\(.)/g, '$1') : v);

const untilValid = async (print, ask, prompt, parse) => { for (;;) { try { return parse(unquote(await ask(prompt))); } catch (e) { if (e?.closed) throw e; print(`  ${e.message}`); } } };

/** Asks for folders and what may be done in each. fallback(): the folder used when the first answer is empty (`start`). */
export async function askProjects({ ask, print, language, folderPrompt, fallback }) {
  const t = T[language];
  const until = (prompt, parse) => untilValid(print, ask, prompt, parse);
  const projects = [];
  for (;;) {
    const path = await until(projects.length ? t.more : folderPrompt ?? t.folder, (v) => {
      if (!v && projects.length) return null;
      if (!v && fallback) return fallback();
      const dir = v && resolve(dropped(v));
      if (!dir || !isDir(dir)) throw new Error(t.noFolder);
      return dir;
    });
    if (!path) break;
    const profile = await until(t.profile, (v) => { const p = v.toLowerCase() || 'read'; if (!PROFILE_NAMES.includes(p)) throw new Error(PROFILE_NAMES.join(', ')); return p; });
    const trustTests = profile === 'code' && /^(y|s|d)/i.test(await until(t.trust, (v) => v));
    const base = basename(path).replace(/[^\w.-]/g, '-').slice(0, 36) || 'project';
    let name = base;
    for (let i = 2; projects.some((p) => p.name.toLowerCase() === name.toLowerCase()); i++) name = `${base}-${i}`;
    projects.push({ name, path, profile, trustTests });
  }
  parseProjects(projects);
  return projects;
}

/** ask(prompt) and askSecret(prompt) resolve what was typed; tests replace them. */
export async function runSetup({ home, keyFile, ask, askSecret, print, addressOf }) {
  let old = {};
  try { old = readSettings(home) ?? {}; } catch { print('The saved configuration was damaged; starting again.'); }
  const until = (prompt, parse, fn = ask) => untilValid(print, fn, prompt, parse);

  const lang = await until('Language / Idioma / Limba (en, es, ro) [en]: ', (v) => { const l = v.toLowerCase().slice(0, 2) || 'en'; if (!T[l]) throw new Error('en, es, ro'); return l; });
  const t = T[lang];
  const owner = await until(t.owner, (v) => parseAddress(v || old.owner, '0x…'));
  const agentName = (await until(t.name, (v) => v)) || old.agentName || 'Claude Code';
  if (!existsSync(keyFile)) createKey(keyFile);
  print(t.link(addressOf(loadKey(keyFile))));
  const agentKey = await until(old.agentKey ? t.keyKeep : t.key, (v) => {
    const k = v || old.agentKey || '';
    if (!/^lca_[A-Za-z0-9_-]{32,128}$/.test(k)) throw new Error(t.badKey);
    return k;
  }, askSecret);

  const projects = await askProjects({ ask, print, language: lang });
  const file = writeSettings(home, { maxPerHour: 200, ...old, language: lang, owner, agentName, agentKey, projects });
  print(t.done(file));
  return file;
}

/** Real terminal prompts. A secret is read without echoing it. */
export function terminalPrompts({ input = process.stdin, output = process.stdout } = {}) {
  const rl = createInterface({ input, output, terminal: Boolean(input.isTTY) });
  let muted = false;
  const write = rl._writeToOutput?.bind(rl);
  // While a secret is typed, a redraw writes the question and what was typed together: write only the question.
  if (write) rl._writeToOutput = (s) => { if (!muted) write(s); else if (String(s).startsWith(rl.getPrompt())) write(rl.getPrompt()); };
  // The question has to be readline's own prompt: in a terminal it redraws the line, erasing anything else.
  // A line break must not be part of it, or the redraw repeats it.
  const show = (q) => { rl.setPrompt(q); if (input.isTTY) rl.prompt(); else output.write(q); };
  const lines = [];
  const waiting = [];
  let closed = false;
  rl.on('line', (l) => (waiting.length ? waiting.shift().ok(l) : lines.push(l)));
  rl.on('close', () => { closed = true; for (const w of waiting.splice(0)) w.no(Object.assign(new Error('Setup was cancelled; nothing was saved.'), { closed: true })); });
  const next = () => new Promise((ok, no) => {
    if (lines.length) ok(lines.shift());
    else if (closed) no(Object.assign(new Error('Setup was cancelled; nothing was saved.'), { closed: true }));
    else waiting.push({ ok, no });
  });
  return {
    ask: (q) => { show(q); return next(); },
    askSecret: async (q) => { show(q); muted = true; try { return await next(); } finally { muted = false; output.write('\n'); } },
    close: () => rl.close(),
  };
}
