#!/usr/bin/env node
/**
 * scripts/agent-installer.mjs: the installer of Ledger Chat Agent for the computer, served by this site, so that nobody
 * needs npm or Node.js and nothing has to be published on npm (docs/design/AGENT_BRIDGE.md §6).
 *
 * From packages/ledgerchat-agent it writes public/agent/:
 *   ledgerchat-agent.tar        the agent and its lock file: the same bytes every time from the same files
 *   install.sh, install.ps1     with the SHA-256 of that .tar and of Node.js inside
 *   version.json                what `ledgerchat-agent start` compares itself with
 * Run in the build (Dockerfile, and `prebuild`). The output is in .gitignore: it never goes stale in git.
 *
 *   node scripts/agent-installer.mjs [--origin https://ledgerchat.org] [--out public/agent]
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = path.join(ROOT, 'packages/ledgerchat-agent');
const BINARY = /\.(ico|png)$/;

/** One file of a ustar archive. No date, no owner: only the name and the content count. */
function entry(name, data) {
  if (Buffer.byteLength(name) > 100) throw new Error(`name too long for the archive: ${name}`);
  const h = Buffer.alloc(512);
  const put = (s, at) => h.write(s, at, 'latin1');
  h.write(name, 0, 'utf8');
  put('0000644\0', 100); put('0000000\0', 108); put('0000000\0', 116);
  put(`${data.length.toString(8).padStart(11, '0')}\0`, 124); put('00000000000\0', 136);
  put('        ', 148); put('0', 156); put('ustar\0', 257); put('00', 263);
  put(`${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
  return [h, data, Buffer.alloc((512 - (data.length % 512)) % 512)];
}

export function agentFiles() {
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
  const out = [];
  const add = (rel) => {
    const full = path.join(PKG, rel);
    if (fs.statSync(full).isDirectory()) for (const f of fs.readdirSync(full)) add(`${rel}/${f}`);
    else out.push(rel);
  };
  for (const f of [...pkg.files, 'package.json', 'package-lock.json']) add(f);
  return { version: pkg.version, files: out.sort() };
}

export function agentTar() {
  const { version, files } = agentFiles();
  const parts = files.flatMap((rel) => {
    const raw = fs.readFileSync(path.join(PKG, rel));
    // A checkout on Windows may have CRLF: the archive is the same from any computer.
    return entry(rel, BINARY.test(rel) ? raw : Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n')));
  });
  return { version, files, tar: Buffer.concat([...parts, Buffer.alloc(1024)]) };
}

export function installerFiles(origin = 'https://ledgerchat.org') {
  // It goes inside quotes in two shells.
  if (!/^https?:\/\/[a-z0-9.:-]+$/.test(origin)) throw new Error(`not an origin: ${origin}`);
  const node = JSON.parse(fs.readFileSync(path.join(PKG, 'installer/node.json'), 'utf8'));
  const { version, tar } = agentTar();
  const values = {
    ORIGIN: origin, VERSION: version, NODE: node.version, NODE_WIN_SHA: node.sha256['win-x64.zip'],
    TAR_SHA: createHash('sha256').update(tar).digest('hex'),
    NODE_CASES: Object.entries(node.sha256).filter(([k]) => k.endsWith('.tar.gz')).map(([k, v]) => `    ${k.replace('.tar.gz', '')}) node_sha=${v} ;;`).join('\n'),
  };
  const fill = (f) => fs.readFileSync(path.join(PKG, 'installer', f), 'utf8').replace(/\r\n/g, '\n').replace(/@@([A-Z_]+)@@/g, (_, k) => { if (!values[k]) throw new Error(`${f}: no value for ${k}`); return values[k]; });
  return { 'ledgerchat-agent.tar': tar, 'install.sh': fill('install.sh'), 'install.ps1': fill('install.ps1'), 'version.json': `${JSON.stringify({ version })}\n` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
  const out = path.resolve(opt('out', path.join(ROOT, 'public/agent')));
  fs.mkdirSync(out, { recursive: true });
  for (const [f, data] of Object.entries(installerFiles(opt('origin')))) { fs.writeFileSync(path.join(out, f), data); console.log(`${path.join(out, f)}  ${data.length}`); }
}
