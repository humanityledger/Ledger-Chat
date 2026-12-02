#!/usr/bin/env node
/**
 * scripts/xmtp/check-sdk.mjs — B3 (PR-1) gate: does the installed @xmtp/browser-sdk have everything
 * Ledger Chat calls, and the native history-sync functions? (2 Dec 2026, docs/xmtp/SDK_UPGRADE_PR1.md)
 *
 *   node scripts/xmtp/check-sdk.mjs                       checks node_modules/@xmtp/browser-sdk
 *   node scripts/xmtp/check-sdk.mjs --dir <package dir>   checks another copy (tests use a fixture)
 *   --json             prints the evidence JSON (docs/evidence/simultaneity/templates/b3-sdk.json)
 *   --require-native   exit 1 also when the native history functions are missing
 *
 * Static scan of the package's dist (.js and .d.ts): no network, no code from the package runs.
 * Exit 0 = every function the app calls exists; 1 = something is missing (do not merge PR-1);
 * 2 = the package is not installed.
 */
import fs from 'node:fs';
import path from 'node:path';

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

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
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

export function checkSdk(pkgDir) {
  const pkgFile = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgFile)) return { kind: 'hl-sdk-evidence', v: 1, installed: false, dir: pkgDir };
  const version = JSON.parse(fs.readFileSync(pkgFile, 'utf8')).version ?? null;
  const text = walk(path.join(pkgDir, 'dist')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const has = (name) => new RegExp(`\\b${name}\\b`).test(text);
  const required = Object.fromEntries(REQUIRED.map((n) => [n, has(n)]));
  const native = Object.fromEntries(NATIVE.map((n) => [n, has(n)]));
  const enums = Object.fromEntries(ENUMS.map((n) => [n, enumBody(text, n)]));
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  return {
    kind: 'hl-sdk-evidence',
    v: 1,
    installed: true,
    version,
    required,
    native,
    enums,
    missing,
    ok: missing.length === 0,
    nativeReady: Object.values(native).every(Boolean),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--dir');
  const dir = i > 0 ? process.argv[i + 1] : path.join(process.cwd(), 'node_modules', '@xmtp', 'browser-sdk');
  const r = checkSdk(dir);
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  if (!r.installed) {
    if (!process.argv.includes('--json')) console.error(`@xmtp/browser-sdk not found in ${dir}: run npm install first`);
    process.exit(2);
  }
  if (!process.argv.includes('--json')) {
    console.log(`@xmtp/browser-sdk ${r.version}`);
    console.log(r.ok ? 'required: all present' : `required: MISSING ${r.missing.join(', ')}`);
    console.log(`native history: ${NATIVE.map((n) => `${n}=${r.native[n] ? 'yes' : 'no'}`).join(' ')}`);
    for (const [k, v] of Object.entries(r.enums)) console.log(`enum ${k}: ${v ? v.join(' | ') : 'not found (string literals or absent)'}`);
  }
  process.exit(!r.ok || (process.argv.includes('--require-native') && !r.nativeReady) ? 1 : 0);
}
