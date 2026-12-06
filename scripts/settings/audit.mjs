#!/usr/bin/env node
/**
 * scripts/settings/audit.mjs — what every setting really does (6 Dec 2026).
 *
 * For each key of DEFAULT_PXE_SETTINGS (lib/settings/schema.ts, the list that is synced between a
 * person's devices and stored on the server) it finds:
 *   surfaces  the settings screens that show or write it, and whether that screen can be opened
 *   effects   the files outside the settings plumbing and screens that read it (the real effect)
 *   registry  what lib/settings/effects.ts says about it (effect file, device-only, or retired)
 * and gives it one status:
 *   works          something outside the settings screens reads it
 *   inert-shown    a reachable screen shows it and nothing reads it (a promise the code does not keep)
 *   dead-surface   only an unreachable screen mentions it
 *   dead-schema    nothing but the schema mentions it
 *
 *   node scripts/settings/audit.mjs          write settings/inventory.json and settings/INVENTORY.md
 *   node scripts/settings/audit.mjs --check  fail if a count went up against settings/inventory-allow.json
 *
 * Pure Node, no dependencies: it runs in CI and on Windows alike.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOTS = ['app', 'components', 'lib', 'hooks'];
const SCHEMA = 'lib/settings/schema.ts';

/** Moves a value around without giving it meaning: schema, sanitising, storage, sync, the engine. */
export const PLUMBING = new Set([
  'lib/settings/schema.ts',
  'lib/settings/sanitize.ts',
  'lib/settings/store.ts',
  'lib/settings/effects.ts',
  'lib/wallet/SettingsEnginePXE.ts',
  'lib/hooks/useLedgerSettings.ts',
  'lib/sync/lww.ts',
]);

/** Settings screens. `opener` is a pattern that must exist somewhere for the screen to be reachable. */
export const SURFACES = {
  'components/chat/LedgerSettingsFull.tsx': { name: 'Settings (chat)', opener: /setShowFullSettings\(true\)/ },
  'components/terminal/LedgerChatSettings.tsx': { name: 'Old chat settings', opener: /setShowSettings\(true\)/ },
  'components/terminal/TerminalSettingsPanel.tsx': { name: '/settings and the global modal', opener: /<TerminalSettingsPanel\b/ },
  'components/zk/ZkSettingsPanel.tsx': { name: 'Private wallet settings', opener: /<ZkSettingsPanel\b/ },
  'components/studio/StudioSettings.tsx': { name: 'Studio settings', opener: /<StudioSettings\b/ },
  'components/studio/code/CodeSettings.tsx': { name: 'Studio code settings', opener: /<CodeSettings\b/ },
};

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name).split(path.sep).join('/');
    if (d.isDirectory()) {
      if (d.name === 'node_modules' || p.includes('/i18n/')) continue;
      walk(p, out);
    } else if (/\.(tsx?|css|mjs)$/.test(d.name) && !d.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** Keys and default values of DEFAULT_PXE_SETTINGS, in order. */
export function schemaKeys(src = fs.readFileSync(SCHEMA, 'utf8')) {
  const start = src.indexOf('export const DEFAULT_PXE_SETTINGS');
  const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n};', start));
  const keys = [];
  for (const m of body.matchAll(/^\s{2}(\w+):\s*(.+?),?\s*(?:\/\/.*)?$/gm)) keys.push({ key: m[1], default: m[2].replace(/,$/, '') });
  return keys;
}

/** lib/settings/effects.ts, read as text so the audit needs no TypeScript. */
export function registry() {
  const p = 'lib/settings/effects.ts';
  if (!fs.existsSync(p)) return {};
  const src = fs.readFileSync(p, 'utf8');
  const out = {};
  for (const m of src.matchAll(/^\s{2}(\w+):\s*\{\s*(effect|device|retired):\s*'([^']*)'/gm)) out[m[1]] = { kind: m[2], value: m[3] };
  return out;
}

export function audit() {
  const files = ROOTS.flatMap((r) => walk(r));
  const text = new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8')]));
  const everything = [...text.values()].join('\n');
  const reachable = Object.fromEntries(Object.entries(SURFACES).map(([f, s]) => [f, text.has(f) && s.opener.test(everything.replace(text.get(f) ?? '', ''))]));
  const reg = registry();
  const rows = schemaKeys().map(({ key, default: def }) => {
    const re = new RegExp(`\\b${key}\\b`);
    const surfaces = [];
    const effects = [];
    for (const [f, src] of text) {
      if (!re.test(src)) continue;
      if (f in SURFACES) surfaces.push(f);
      else if (!PLUMBING.has(f)) effects.push(f);
    }
    const shownLive = surfaces.some((f) => reachable[f]);
    // A registry entry counts as an effect only if the file it names exists and names the key.
    const r = reg[key];
    const registered = r?.kind === 'effect' && text.has(r.value) && re.test(text.get(r.value));
    const status = effects.length || registered ? 'works' : shownLive ? 'inert-shown' : surfaces.length ? 'dead-surface' : 'dead-schema';
    return { key, default: def, status, surfaces: surfaces.map((f) => ({ file: f, reachable: reachable[f] })), effects, registry: reg[key] ?? null };
  });
  const counts = rows.reduce((c, r) => ((c[r.status] = (c[r.status] || 0) + 1), c), {});
  return { generated: new Date().toISOString().slice(0, 10), total: rows.length, counts, surfaces: Object.entries(SURFACES).map(([file, s]) => ({ file, name: s.name, reachable: reachable[file] })), rows };
}

function markdown(r) {
  const lines = [
    '# Settings inventory',
    '',
    `Generated by \`node scripts/settings/audit.mjs\` on ${r.generated}. ${r.total} keys in \`DEFAULT_PXE_SETTINGS\`.`,
    '',
    '| Status | Keys |',
    '|---|---|',
    ...Object.entries(r.counts).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## Settings screens',
    '',
    '| Screen | File | Can be opened |',
    '|---|---|---|',
    ...r.surfaces.map((s) => `| ${s.name} | \`${s.file}\` | ${s.reachable ? 'yes' : '**no**'} |`),
    '',
    '## Every key',
    '',
    '| Key | Default | Status | Registry | Read by |',
    '|---|---|---|---|---|',
    ...r.rows.map((x) => `| \`${x.key}\` | \`${x.default.replace(/\|/g, '\\|')}\` | ${x.status} | ${x.registry ? `${x.registry.kind}: ${x.registry.value}` : '—'} | ${x.effects.slice(0, 3).map((f) => `\`${f}\``).join(', ')}${x.effects.length > 3 ? ` +${x.effects.length - 3}` : ''} |`),
    '',
  ];
  return lines.join('\n');
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const r = audit();
  if (process.argv.includes('--check')) {
    const allow = JSON.parse(fs.readFileSync('settings/inventory-allow.json', 'utf8'));
    const bad = Object.entries(allow.max).filter(([k, max]) => (r.counts[k] || 0) > max);
    for (const [k, max] of bad) console.error(`settings audit: ${k} is ${r.counts[k]}, allowed ${max}`);
    console.log(`settings audit: ${JSON.stringify(r.counts)}`);
    process.exit(bad.length ? 1 : 0);
  }
  fs.mkdirSync('settings', { recursive: true });
  fs.writeFileSync('settings/inventory.json', JSON.stringify(r, null, 2) + '\n');
  fs.writeFileSync('settings/INVENTORY.md', markdown(r));
  console.log(`settings audit: ${r.total} keys ${JSON.stringify(r.counts)}`);
  for (const s of r.surfaces) console.log(`  ${s.reachable ? 'open ' : 'NEVER'} ${s.file}`);
}
