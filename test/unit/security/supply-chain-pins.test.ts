/**
 * 4 Dec 2026: supply-chain integrity that CI can enforce on itself.
 * - Every GitHub Action is pinned to a full commit SHA (a moved tag cannot change what runs with our
 *   secrets). The one exception is the SLSA generator, which must be referenced by tag: it checks
 *   its own ref to sign provenance (slsa-framework/slsa-github-generator, "referencing").
 * - The required CI job installs with --ignore-scripts: no dependency runs code at install.
 * - Every locked package comes from registry.npmjs.org with a sha512 integrity.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getIntegrityManifest } from '@/lib/security/integrity';

const WF = '.github/workflows';
const TAG_ONLY = [/^slsa-framework\/slsa-github-generator\/\.github\/workflows\/generator_[a-z_0-9]+\.yml@v\d+\.\d+\.\d+$/];

describe('supply chain', () => {
  it('every third-party action is pinned to a 40-hex commit SHA', () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync(WF).filter((n) => /\.ya?ml$/.test(n))) {
      for (const m of fs.readFileSync(path.join(WF, f), 'utf8').matchAll(/uses:\s*([^\s#]+)/g)) {
        const u = m[1];
        if (u.startsWith('./') || u.startsWith('docker://')) continue;
        if (/@[0-9a-f]{40}$/.test(u) || TAG_ONLY.some((r) => r.test(u))) continue;
        bad.push(`${f}: ${u}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the required CI job installs without running install scripts', () => {
    const ci = fs.readFileSync(path.join(WF, 'ci.yml'), 'utf8');
    for (const m of ci.matchAll(/npm ci[^\n]*/g)) expect(m[0]).toContain('--ignore-scripts');
    expect(ci).toContain('npx prisma generate');
  });

  it('every locked package is from the npm registry with a sha512 integrity', () => {
    const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { resolved?: string; integrity?: string; link?: boolean }> };
    const bad: string[] = [];
    for (const [k, v] of Object.entries(lock.packages)) {
      if (!k || v.link || !v.resolved) continue;
      if (!v.resolved.startsWith('https://registry.npmjs.org/')) bad.push(`${k}: ${v.resolved}`);
      else if (!String(v.integrity).startsWith('sha512-')) bad.push(`${k}: ${v.integrity}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('what runs can be matched with a commit and a signed release', () => {
  it('publishes the full build commit, and nothing when the platform gives none or junk', () => {
    const sha = 'a'.repeat(40);
    expect(getIntegrityManifest({ RAILWAY_GIT_COMMIT_SHA: sha }).build?.commit).toBe(sha);
    expect(getIntegrityManifest({}).build?.commit).toBeNull();
    expect(getIntegrityManifest({ RAILWAY_GIT_COMMIT_SHA: 'main; rm -rf' }).build?.commit).toBeNull();
  });
  it('the SLSA release signs real subjects, not the template placeholders', () => {
    const wf = fs.readFileSync(path.join(WF, 'generator-generic-ossf-slsa3-publish.yml'), 'utf8');
    expect(wf).not.toMatch(/artifact1|artifact2/);
    expect(wf).toContain('git archive');
    expect(wf).toContain('pin-artifacts.mjs --check');
    expect(wf).toMatch(/echo "digests=\$\(sha256sum \* \| base64 -w0\)"/);
  });
});
