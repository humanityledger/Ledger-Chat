#!/usr/bin/env node
/**
 * What the app uses of the XMTP browser SDK 5.2, read from the code (24 Dec 2026, phase F0 of
 * docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md). It is the list the adapter for SDK 8 has to cover.
 *
 * Much of the code reaches the SDK through `any`, so the compiler cannot make this list. This reads the
 * member names of the SDK's classes from its types, then every property name in the files that work with
 * the SDK. Names that are also ordinary words (`name`, `send`, `close`) are listed apart: a use of one
 * may belong to something else.
 *
 *   node scripts/xmtp/sdk-surface.mjs            the list, with the files
 *   node scripts/xmtp/sdk-surface.mjs --check    exit 1 when a used member has no row in sdk-map.json
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const XMTP = path.join(ROOT, 'node_modules', '@xmtp');
/** Where the SDK's own objects are described: the browser SDK and the records its engine returns. */
const TYPES = [
  [path.join(XMTP, 'browser-sdk', 'dist', 'index.d.ts'), /^(Client|Conversations|Conversation|Dm|Group|Preferences|DecodedMessage|DebugInformation|Opfs)$/],
  [path.join(XMTP, 'wasm-bindings', 'dist', 'bindings_wasm.d.ts'), /^(GroupMember|InboxState|Installation|DecodedMessage|KeyPackageStatus)$/],
];
/** Ordinary words: counted only as "maybe", never as proof that the SDK is used. */
export const ORDINARY = new Set(['name', 'id', 'kind', 'type', 'content', 'send', 'close', 'sync', 'list', 'stream', 'members', 'messages', 'options', 'metadata', 'permissions', 'description', 'imageUrl', 'reactions', 'bytes', 'topic', 'create', 'init', 'delete', 'register', 'signer', 'env', 'isReady', 'lastMessage', 'appVersion', 'constructor', 'lifetime', 'free', 'conversations', 'preferences', 'fallback', 'contentType', 'clear', 'isActive', 'encodeContent']);

function sdkMembers() {
  const out = new Map();
  for (const [file, classes] of TYPES) {
    const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    src.forEachChild((n) => {
      if (!ts.isClassDeclaration(n) || !n.name || !classes.test(n.name.text)) return;
      for (const m of n.members) {
        const name = m.name && (ts.isIdentifier(m.name) || ts.isStringLiteral(m.name)) ? m.name.text : null;
        if (!name || name.startsWith('_')) continue;
        if (!out.has(name)) out.set(name, new Set());
        out.get(name).add(n.name.text);
      }
    });
  }
  return out;
}

function walk(dir, files = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, files);
    else if (/\.(ts|tsx)$/.test(f) && !/\.d\.ts$/.test(f)) files.push(p);
  }
  return files;
}

/** Files that hold an SDK object: they import the SDK, one of our modules over it, or take a client. */
const WORKS_WITH_SDK = /@xmtp\/browser-sdk['"]|xmtp\/(client|groups|own-installations|dm-health|pq-bridge|held-receipts)['"]|\bxmtpClient\b|\bconversations\??\.(sync|list|get|new|stream)/;

export function surface() {
  const members = sdkMembers();
  const used = new Map();
  for (const file of ['lib', 'components', 'hooks', 'app'].flatMap((d) => walk(path.join(ROOT, d)))) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (rel.startsWith('lib/xmtp/v8/') || rel.includes('/i18n/')) continue;
    const text = readFileSync(file, 'utf8');
    if (!WORKS_WITH_SDK.test(text)) continue;
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n) => {
      if (ts.isPropertyAccessExpression(n) && members.has(n.name.text)) {
        if (!used.has(n.name.text)) used.set(n.name.text, { count: 0, files: new Set() });
        const u = used.get(n.name.text);
        u.count++; u.files.add(rel);
      }
      n.forEachChild(visit);
    };
    visit(src);
  }
  return [...used].map(([member, u]) => ({ member, on: [...members.get(member)].sort(), count: u.count, files: [...u.files].sort(), ordinary: ORDINARY.has(member) }))
    .sort((a, b) => a.member.localeCompare(b.member));
}

export const readMap = () => JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'xmtp', 'sdk-map.json'), 'utf8')).members;

/** Members the code uses that nobody has said how to replace. */
export const unmapped = (list = surface(), map = readMap()) => list.filter((u) => !u.ordinary && !(u.member in map)).map((u) => u.member);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = surface(), missing = unmapped(list);
  if (process.argv.includes('--check')) {
    if (missing.length) { console.error(`Without a row in scripts/xmtp/sdk-map.json: ${missing.join(', ')}`); process.exit(1); }
    console.log(`Every SDK 5.2 member in use has its SDK 8 counterpart written down (${list.filter((u) => !u.ordinary).length}).`);
  } else {
    const map = readMap();
    for (const u of list.filter((x) => !x.ordinary)) console.log(`${u.member}  [${u.on.join(', ')}]  ${u.count} in ${u.files.length}\n    SDK 8: ${map[u.member] ?? '??'}\n    ${u.files.join('\n    ')}`);
    console.log(`\nOrdinary words, maybe the SDK: ${list.filter((x) => x.ordinary).map((u) => `${u.member} (${u.count})`).join(', ')}`);
  }
}
