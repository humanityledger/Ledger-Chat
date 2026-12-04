#!/usr/bin/env node
/**
 * scripts/xmtp/check-sdk.mjs — B3 (PR-1) gate: does the installed @xmtp/browser-sdk have everything
 * Ledger Chat calls, the native history-sync functions, and the enum values the app compares
 * against? (2 Dec 2026, docs/xmtp/SDK_UPGRADE_PR1.md)
 *
 *   node scripts/xmtp/check-sdk.mjs                       checks node_modules/@xmtp/browser-sdk
 *   --dir <package dir>   checks another copy (tests use a fixture)
 *   --root <project dir>  where package.json and package-lock.json are read (default: cwd)
 *   --json                prints the evidence JSON (docs/evidence/simultaneity/templates/b3-sdk.json)
 *   --out <file>          writes the evidence JSON to <file> (only when the package is installed)
 *   --require-native      exit 1 also when the native history functions are missing
 *   --release             the PR-1 go/no-go: required + native + enums + lockfile pinned exactly
 *                         to the installed version, which must be ≥ 7.0.0
 *
 * Static scan of the package's dist (.js and .d.ts): no network, no code from the package runs.
 * The output is deterministic: the same installed package gives byte-identical evidence (files are
 * read in sorted order, no timestamps, no paths, no machine data).
 * Exit 0 = gate passes; 1 = gate fails (do not merge PR-1); 2 = the package is not installed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PKG = '@xmtp/browser-sdk';
export const MIN_RELEASE = '7.0.0';

/** Functions the app calls today (lib/xmtp, lib/sync), found with git grep on 2 Dec 2026. */
export const REQUIRED = [
  'create', 'canMessage', 'revokeInstallations', 'inboxStateFromInboxIds',
  'findInboxIdByIdentifier', 'getKeyPackageStatusesForInstallationIds',
  'newDm', 'newGroup', 'getDmByInboxId', 'getConversationById', 'syncAll', 'streamAllMessages',
  'addMembers', 'inboxState',
];
/** Native history sync (lib/sync/device-sync-service.ts). */
export const NATIVE = ['sendSyncRequest', 'syncAllDeviceSyncGroups', 'processSyncArchive'];
/** Enums whose values the app compares against (deliveryStatus, message kind). */
export const ENUMS = ['DeliveryStatus', 'GroupMessageKind'];
/**
 * The numbers the app hard-codes (lib/xmtp/groups.ts, lib/xmtp/client.ts, lib/xmtp/message-kind.ts,
 * lib/communities/mls.ts, LedgerChatV2.tsx). If a new SDK renumbers these, comparisons silently go
 * wrong, so a different value fails the gate. An enum that is absent (string literals) is reported,
 * not failed: the app compares against the strings too.
 */
export const EXPECTED_ENUM_VALUES = {
  DeliveryStatus: { Published: 1, Failed: 2 },
  GroupMessageKind: { MembershipChange: 1 },
};

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(m?js|cjs|d\.ts)$/.test(e.name) && fs.statSync(p).size < 30 * 1024 * 1024) out.push(p);
  }
  return out;
}

function enumBody(text, name) {
  const m = text.match(new RegExp(`(?:declare\\s+)?(?:const\\s+)?enum\\s+${name}\\s*\\{([^}]*)\\}`));
  if (!m) return null;
  return m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

/** "Published = 1" → { Published: 1 }; members without an explicit number count up from the last. */
export function enumValues(body) {
  if (!body) return null;
  const out = {};
  let next = 0;
  for (const member of body) {
    const m = member.match(/^["']?([A-Za-z_$][\w$]*)["']?\s*(?:=\s*(-?\d+))?$/);
    if (!m) continue;
    const v = m[2] !== undefined ? Number(m[2]) : next;
    out[m[1]] = v;
    next = v + 1;
  }
  return out;
}

/** Numeric x.y.z comparison; pre-release tags count as lower than the release. */
export function semverGte(a, b) {
  const parse = (s) => {
    const m = String(s ?? '').match(/^(\d+)\.(\d+)\.(\d+)(-.+)?$/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? 0 : 1] : null;
  };
  const x = parse(a), y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return true;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** What package.json and package-lock.json say about the SDK. No hashes, paths or machine data. */
export function lockInfo(rootDir, installedVersion) {
  const pkg = readJson(path.join(rootDir, 'package.json'));
  const lock = readJson(path.join(rootDir, 'package-lock.json'));
  const declared = pkg?.dependencies?.[PKG] ?? pkg?.devDependencies?.[PKG] ?? null;
  const entry = lock?.packages?.[`node_modules/${PKG}`] ?? null;
  const locked = entry?.version ?? null;
  const wasmBindings = lock?.packages?.['node_modules/@xmtp/wasm-bindings']?.version ?? entry?.dependencies?.['@xmtp/wasm-bindings'] ?? null;
  const exact = typeof declared === 'string' && /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(declared);
  return {
    declared,
    exact,
    locked,
    wasmBindings,
    matches: Boolean(installedVersion) && declared === installedVersion && locked === installedVersion,
  };
}

export function checkSdk(pkgDir, opts = {}) {
  const pkgFile = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgFile)) return { kind: 'hl-sdk-evidence', v: 2, installed: false };
  const version = readJson(pkgFile)?.version ?? null;
  const files = walk(path.join(pkgDir, 'dist'));
  const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const types = files.filter((f) => f.endsWith('.d.ts')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const has = (name) => new RegExp(`\\b${name}\\b`).test(text);
  // Declared as a method or property in the type definitions: "name(", "name<", "name:" or "name?(".
  const typed = (name) => new RegExp(`\\b${name}\\??\\s*[(<:]`).test(types);
  const required = Object.fromEntries(REQUIRED.map((n) => [n, has(n)]));
  const native = Object.fromEntries(NATIVE.map((n) => [n, has(n)]));
  const enums = Object.fromEntries(ENUMS.map((n) => [n, enumBody(text, n)]));
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  const untyped = types ? [...REQUIRED, ...NATIVE].filter((n) => has(n) && !typed(n)) : [];
  const enumMismatch = [];
  const enumsAbsent = [];
  for (const [name, expected] of Object.entries(EXPECTED_ENUM_VALUES)) {
    const actual = enumValues(enums[name]);
    if (!actual) { enumsAbsent.push(name); continue; }
    for (const [member, value] of Object.entries(expected)) {
      if (actual[member] !== value) enumMismatch.push(`${name}.${member}: expected ${value}, found ${actual[member] ?? 'none'}`);
    }
  }
  const lock = lockInfo(opts.root ?? process.cwd(), version);
  const ok = missing.length === 0 && enumMismatch.length === 0;
  const nativeReady = Object.values(native).every(Boolean);
  return {
    kind: 'hl-sdk-evidence',
    v: 2,
    installed: true,
    version,
    // Only the count: the names of absent functions are in `missing`. Function names such as
    // findInboxIdByIdentifier would otherwise trip the "no ids in evidence" scanners.
    requiredChecked: REQUIRED.length,
    native,
    enums,
    enumMismatch,
    enumsAbsent,
    untyped,
    missing,
    lock,
    ok,
    nativeReady,
    releaseReady: ok && nativeReady && lock.matches && lock.exact && semverGte(version, MIN_RELEASE),
  };
}

/** Why --release says no, in the order a person should fix them. */
export function releaseBlockers(r) {
  if (!r.installed) return [`${PKG} is not installed: run npm install first`];
  const out = [];
  if (r.missing.length) out.push(`missing functions the app calls: ${r.missing.join(', ')}`);
  if (r.enumMismatch.length) out.push(`enum values changed: ${r.enumMismatch.join('; ')}`);
  if (!r.nativeReady) out.push(`native history missing: ${NATIVE.filter((n) => !r.native[n]).join(', ')}`);
  if (!semverGte(r.version, MIN_RELEASE)) out.push(`version ${r.version} is below ${MIN_RELEASE}`);
  if (!r.lock.exact) out.push(`package.json must pin an exact version (npm install ${PKG}@<x.y.z> --save-exact), found ${r.lock.declared ?? 'nothing'}`);
  if (!r.lock.matches) out.push(`installed ${r.version}, package.json ${r.lock.declared ?? '-'}, package-lock ${r.lock.locked ?? '-'}: they must be equal (run npm install again)`);
  return out;
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

// Works on Windows too: there argv[1] is "D:\\…" and import.meta.url is "file:///D:/…".
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const dir = arg('--dir') ?? path.join(process.cwd(), 'node_modules', '@xmtp', 'browser-sdk');
  const root = arg('--root') ?? process.cwd();
  const out = arg('--out');
  const json = process.argv.includes('--json');
  const release = process.argv.includes('--release');
  const requireNative = release || process.argv.includes('--require-native');
  const r = checkSdk(dir, { root });
  const evidence = `${JSON.stringify(r, null, 2)}\n`;
  if (json) process.stdout.write(evidence);
  if (!r.installed) {
    if (!json) console.error(`${PKG} not found in ${dir}: run npm install first`);
    process.exit(2);
  }
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const tmp = `${out}.tmp`;
    fs.writeFileSync(tmp, evidence);
    fs.renameSync(tmp, out);
  }
  const blockers = release ? releaseBlockers(r) : [];
  const pass = r.ok && (!requireNative || r.nativeReady) && blockers.length === 0;
  if (!json) {
    console.log(`${PKG} ${r.version} (package.json ${r.lock.declared ?? '-'}, lock ${r.lock.locked ?? '-'}, wasm-bindings ${r.lock.wasmBindings ?? '-'})`);
    console.log(r.missing.length ? `required: MISSING ${r.missing.join(', ')}` : 'required: all present');
    console.log(`native history: ${NATIVE.map((n) => `${n}=${r.native[n] ? 'yes' : 'no'}`).join(' ')}`);
    for (const [k, v] of Object.entries(r.enums)) console.log(`enum ${k}: ${v ? v.join(' | ') : 'not found (string literals or absent)'}`);
    if (r.enumMismatch.length) console.log(`enum values: CHANGED ${r.enumMismatch.join('; ')}`);
    if (r.untyped.length) console.log(`warning: found in JS but not declared in .d.ts: ${r.untyped.join(', ')}`);
    if (out) console.log(`evidence written to ${out}`);
    if (release) {
      if (blockers.length) for (const b of blockers) console.log(`NO-GO: ${b}`);
      else console.log('GO: the SDK passes the PR-1 gate');
    }
  }
  process.exit(pass ? 0 : 1);
}
