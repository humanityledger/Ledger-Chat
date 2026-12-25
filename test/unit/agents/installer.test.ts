/**
 * Ledger Chat Agent on the computer: the files of scripts/agent-installer.mjs, the line the app shows, and that a computer that is not
 * signed in can open and download them. The installers run whole, on Windows, macOS and Linux, in .github/workflows/ledgerchat-agent.yml.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgentInstall } from '@/components/agents/AgentInstall';
import { AGENT_COMPUTER_PATH, AGENT_INSTALL_ORIGIN, computerOf, installLine } from '@/lib/agents/install';
import { AGENT_CHAT_PATH } from '@/lib/assistant/config';
import { isPublicPath, middleware } from '@/middleware';
// @ts-expect-error a build script, in plain JavaScript
import { agentFiles, installerFiles } from '../../../scripts/agent-installer.mjs';

const files = installerFiles() as Record<string, string | Buffer>;
const sh = String(files['install.sh']);
const ps = String(files['install.ps1']);
const tar = files['ledgerchat-agent.tar'] as Buffer;

describe('the files the site serves', () => {
  it('both installers carry the checksum of this archive, and the archive is the same every time', () => {
    const sha = createHash('sha256').update(tar).digest('hex');
    for (const s of [sh, ps]) { expect(s).toContain(sha); expect(s).not.toContain('@@'); }
    expect((installerFiles()['ledgerchat-agent.tar'] as Buffer).equals(tar)).toBe(true);
  });
  it('the archive has the lock file, and nothing from tests or node_modules', () => {
    const { files: names } = agentFiles() as { files: string[] };
    for (const f of ['package.json', 'package-lock.json', 'bin/ledgerchat-agent.js', 'src/start.js', 'installer/prune.mjs', 'installer/icon.ico', 'LICENSE-MIT']) expect(names).toContain(f);
    expect(names.filter((f) => /node_modules|^test|\.env|\.key$/.test(f))).toEqual([]);
  });
  it('every library comes from the npm registry with a sha512', () => {
    const lock = JSON.parse(readFileSync('packages/ledgerchat-agent/package-lock.json', 'utf8')) as { packages: Record<string, { resolved?: string; integrity?: string; inBundle?: boolean }> };
    const bad = Object.entries(lock.packages).filter(([k, v]) => k && !v.inBundle && !(v.resolved?.startsWith('https://registry.npmjs.org/') && v.integrity?.startsWith('sha512-'))).map(([k]) => k);
    expect(bad).toEqual([]);
    for (const s of [sh, ps]) expect(s).toMatch(/--ignore-scripts/);
  });
  it('nothing runs if the download is cut: the only call is the last line', () => {
    expect(sh.trimEnd().split('\n').at(-1)).toBe('main');
    expect(ps.trimEnd().split('\n').at(-1)).toBe('Install-LedgerAgent');
  });
  it('the PowerShell one is plain ASCII, which 5.1 reads the same from any server', () => {
    expect(/^[\x00-\x7f]*$/.test(ps)).toBe(true);
  });
  it('an origin that is not one never gets into a script', () => {
    for (const bad of ["https://a.b'; rm", 'https://a.b/x', 'ftp://a.b', '']) expect(() => installerFiles(bad), bad).toThrow();
  });
});

describe('the way in', () => {
  it('the line in the app downloads from the origin the installers use', () => {
    expect(installLine('windows')).toBe('irm https://ledgerchat.org/agent/install.ps1 | iex');
    expect(installLine('mac')).toBe('curl -fsSL https://ledgerchat.org/agent/install.sh | sh');
    for (const s of [sh, ps]) expect(s).toContain(`'${AGENT_INSTALL_ORIGIN}'`);
  });
  it('a computer that is not signed in gets the page and the files; the page that approves still asks for a session', async () => {
    for (const p of [AGENT_COMPUTER_PATH, ...Object.keys(files).map((f) => `/agent/${f}`)]) {
      expect(isPublicPath(p), p).toBe(true);
      expect((await middleware(new NextRequest(`https://ledgerchat.org${p}`))).status, p).toBe(200);
    }
    expect(isPublicPath('/agent')).toBe(false);
    expect(isPublicPath(`${AGENT_CHAT_PATH}/x`)).toBe(false);
  });
  it('knows a computer from a phone, and an iPad from a Mac', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15';
    expect(computerOf({ userAgent: mac, maxTouchPoints: 0 })).toBe('mac');
    expect(computerOf({ userAgent: mac, maxTouchPoints: 5 })).toBeNull();
    expect(computerOf({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10 })).toBe('windows');
    expect(computerOf({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('linux');
    expect(computerOf({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile' })).toBeNull();
    expect(computerOf({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' })).toBeNull();
  });
  it('the app says what it costs to have and never sends anyone to npm', () => {
    const html = renderToStaticMarkup(React.createElement(AgentInstall));
    expect(html).toContain('250 MB');
    expect(html).toContain('Never paste in a terminal');
    for (const f of ['AgentInstall', 'AgentsSettingsPanel', 'AgentLinkByCode']) expect(readFileSync(`components/agents/${f}.tsx`, 'utf8')).not.toMatch(/npx |npm i/);
  });
  it('the build writes the files before the app is built', () => {
    const d = readFileSync('Dockerfile', 'utf8');
    expect(d.indexOf('RUN node scripts/agent-installer.mjs')).toBeGreaterThan(0);
    expect(d.indexOf('RUN node scripts/agent-installer.mjs')).toBeLessThan(d.indexOf('RUN npx next build'));
  });
});
