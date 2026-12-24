/**
 * Design 224 (23 Dec 2026): Open source licences inside the app, Settings › About › Open source
 * licences (ficha docs/plan/fichas/224-licencias.md). The packages of package-lock.json that are not
 * only for development, with the licence each declares, written in the build; a search; Ledger
 * Chat's own licence below.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { licensesDocument, licensesFromLock, nameFromKey } from '../../../scripts/oss-licenses.mjs';
import { filterLicenses, loadLicenses, OSS_FIRST_PAGE, OSS_LICENSES_MAX, OSS_LICENSES_PATH, parseLicenses, type OssPackage } from '@/lib/about/oss-licenses';
import { LicensesView, OWN_LICENSE_URL } from '@/components/chat/settings/LicensesPanel';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const panel = read('components/chat/settings/LicensesPanel.tsx');
const about = read('components/chat/settings/AboutPanel.tsx');
const docker = read('Dockerfile');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

type Row = [string, string, string | null];

describe('Licences (224): the list from package-lock.json', () => {
  const lock = {
    lockfileVersion: 3,
    packages: {
      '': { name: 'app', version: '1.0.0', license: 'MIT' },
      'node_modules/react': { version: '19.2.7', license: 'MIT' },
      'node_modules/@xmtp/browser-sdk': { version: '8.0.0', license: 'MIT' },
      'node_modules/a/node_modules/react': { version: '18.3.1', license: 'MIT' },
      'node_modules/b/node_modules/react': { version: '18.3.1' },
      'node_modules/vitest': { version: '5.0.5', license: 'MIT', dev: true },
      'node_modules/fsevents': { version: '2.3.3', license: 'MIT', devOptional: true },
      'node_modules/local': { resolved: 'packages/local', link: true },
      'node_modules/no-licence': { version: '1.0.0' },
      'node_modules/Zeta': { version: '1.0.0', license: '  ISC ' },
      'node_modules/alias': { name: '@real/name', version: '2.0.0', license: 'Apache-2.0' },
      'node_modules/broken': null,
      'node_modules/nover': { license: 'MIT' },
    },
  };

  it('names a package by the part after the last node_modules/', () => {
    expect(nameFromKey('node_modules/react')).toBe('react');
    expect(nameFromKey('node_modules/a/node_modules/@scope/pkg')).toBe('@scope/pkg');
    expect(nameFromKey('packages/local')).toBe('');
  });

  it('leaves out the root, development packages, links and broken entries; sorts; joins duplicates', () => {
    const rows = licensesFromLock(lock) as Row[];
    expect(rows).toEqual([
      ['@real/name', '2.0.0', 'Apache-2.0'],
      ['@xmtp/browser-sdk', '8.0.0', 'MIT'],
      ['no-licence', '1.0.0', null],
      ['react', '18.3.1', 'MIT'],
      ['react', '19.2.7', 'MIT'],
      ['Zeta', '1.0.0', 'ISC'],
    ]);
  });

  it('reads nothing from something that is not a lockfile', () => {
    expect(licensesFromLock(null)).toEqual([]);
    expect(licensesFromLock({})).toEqual([]);
    expect(licensesFromLock({ packages: 'x' })).toEqual([]);
  });

  it('with the real package-lock.json: what the app uses, never the development tools', () => {
    const doc = licensesDocument(JSON.parse(read('package-lock.json'))) as { source: string; count: number; packages: Row[] };
    expect(doc.source).toBe('package-lock.json');
    expect(doc.count).toBe(doc.packages.length);
    expect(doc.count).toBeGreaterThan(100);
    expect(doc.count).toBeLessThanOrEqual(OSS_LICENSES_MAX);
    const names = new Set(doc.packages.map((p) => p[0]));
    for (const n of ['next', 'react', '@xmtp/browser-sdk']) expect(names.has(n), n).toBe(true);
    expect(doc.packages.find((p) => p[0] === 'next')?.[2]).toBe('MIT');
    expect(names.has('vitest')).toBe(false);
    // What the build writes is what the screen accepts.
    expect(parseLicenses(doc)).toHaveLength(doc.count);
  });
});

describe('Licences (224): what the screen accepts', () => {
  const ok = { source: 'package-lock.json', count: 2, packages: [['next', '15.5.29', 'MIT'], ['x', '1.0.0', null]] };

  it('takes the shape the build writes', () => {
    expect(parseLicenses(ok)).toEqual([{ name: 'next', version: '15.5.29', license: 'MIT' }, { name: 'x', version: '1.0.0', license: null }]);
    expect(parseLicenses({ packages: [] })).toEqual([]);
  });

  it('drops anything else, whole', () => {
    expect(parseLicenses(null)).toBeNull();
    expect(parseLicenses('x')).toBeNull();
    expect(parseLicenses({})).toBeNull();
    expect(parseLicenses({ packages: {} })).toBeNull();
    expect(parseLicenses({ packages: [['a', '1']] })).toBeNull();
    expect(parseLicenses({ packages: [['a', '1', 5]] })).toBeNull();
    expect(parseLicenses({ packages: [['', '1', 'MIT']] })).toBeNull();
    expect(parseLicenses({ packages: [['a', '1', '']] })).toBeNull();
    expect(parseLicenses({ packages: [['a'.repeat(215), '1', 'MIT']] })).toBeNull();
    expect(parseLicenses({ packages: [['next', '1', 'MIT'], 'x'] })).toBeNull();
    expect(parseLicenses({ packages: Array.from({ length: OSS_LICENSES_MAX + 1 }, () => ['a', '1', 'MIT']) })).toBeNull();
  });

  it('fetches the static file of this site without the session, and fails to null', async () => {
    let asked: [unknown, RequestInit | undefined] | null = null;
    const good = (async (u: unknown, init?: RequestInit) => { asked = [u, init]; return new Response(JSON.stringify(ok)); }) as typeof fetch;
    expect(await loadLicenses(good)).toHaveLength(2);
    expect(asked).toEqual([OSS_LICENSES_PATH, { credentials: 'omit' }]);
    expect(OSS_LICENSES_PATH).toBe('/oss-licenses.json');
    expect(await loadLicenses((async () => new Response('nope', { status: 404 })) as typeof fetch)).toBeNull();
    expect(await loadLicenses((async () => { throw new TypeError('offline'); }) as typeof fetch)).toBeNull();
    expect(await loadLicenses((async () => new Response('{not json')) as typeof fetch)).toBeNull();
  });
});

describe('Licences (224): the search', () => {
  const list: OssPackage[] = [
    { name: 'react', version: '19.2.7', license: 'MIT' },
    { name: 'react-dom', version: '19.2.7', license: 'MIT' },
    { name: '@aztec-labs/aztec.js', version: '6.0.0', license: null },
    { name: 'lucide-react', version: '0.563.0', license: 'ISC' },
    { name: 'tslib', version: '2.8.1', license: '0BSD' },
  ];
  it('an empty query keeps them all', () => {
    expect(filterLicenses(list, '')).toBe(list);
    expect(filterLicenses(list, '   ')).toBe(list);
  });
  it('by name or by licence, any case, spaces trimmed', () => {
    expect(filterLicenses(list, 'React').map((p) => p.name)).toEqual(['react', 'react-dom', 'lucide-react']);
    expect(filterLicenses(list, ' isc ').map((p) => p.name)).toEqual(['lucide-react']);
    expect(filterLicenses(list, 'aztec').map((p) => p.name)).toEqual(['@aztec-labs/aztec.js']);
    expect(filterLicenses(list, 'gpl')).toEqual([]);
  });
});

describe('Licences (224): the screen', () => {
  const many: OssPackage[] = Array.from({ length: OSS_FIRST_PAGE + 5 }, (_, i) => ({ name: `pkg-${String(i).padStart(3, '0')}`, version: '1.0.0', license: i === 0 ? null : 'MIT' }));
  const html = (state: Parameters<typeof LicensesView>[0]['state'], q = '') => renderToStaticMarkup(React.createElement(LicensesView, { state, onBack: () => {}, initialQuery: q }));

  it('ready: how many, the search, the first page, «Not stated» and «Show more»', () => {
    const out = html({ status: 'ready', packages: many });
    expect(out).toContain('Open source we use: 105 packages, each with the licence it declares.');
    expect(out).toContain('type="search"');
    expect((out.match(/<li /g) || []).length).toBe(OSS_FIRST_PAGE);
    expect(out).toContain('Not stated');
    expect(out).toContain('Show more (5 left)');
    expect(out).toContain(`href="${OWN_LICENSE_URL}"`);
    expect(out).toContain('MIT or Apache-2.0, at your option');
  });
  it('a search with no match says so; with a match the rest goes', () => {
    expect(html({ status: 'ready', packages: many }, 'nothing-like-this')).toContain('No package matches «nothing-like-this».');
    const one = html({ status: 'ready', packages: many }, 'pkg-104');
    expect((one.match(/<li /g) || []).length).toBe(1);
    expect(one).not.toContain('Show more');
  });
  it('loading is still grey blocks; error says why and keeps Ledger Chat\'s licence', () => {
    const loading = html({ status: 'loading' });
    expect(loading).toContain('role="status"');
    expect(loading).not.toContain('<li ');
    const error = html({ status: 'error' });
    expect(error).toContain('The list could not be loaded. It is made when the app is built.');
    expect(error).toContain(`href="${OWN_LICENSE_URL}"`);
  });
  it('one title, every text through t(), nothing on hover, nothing that moves, only tokens', () => {
    expect(panel).toContain("<h2 className=\"ld-title\">{t('Open source licences')}</h2>");
    for (const s of ["t('Back to About Ledger Chat')", "t('Search packages')", "t('Not stated')", "t('Show more ({n} left)'", "t(\"Ledger Chat's licence\")", "<Skeleton label={t('Loading…')} />"]) expect(panel).toContain(s);
    expect(panel).not.toMatch(/animate-|animation|onMouseEnter|group-hover|hover:|#[0-9a-fA-F]{3,6}\b/);
    expect(panel).toMatch(/className="ld-icon-btn"/);
    expect(panel).toMatch(/minHeight: 44/);
    expect(OWN_LICENSE_URL).toBe('https://github.com/humanityledger/Ledger-Chat/blob/main/NOTICE');
  });
  it('is a row of About that opens in the same panel', () => {
    expect(about).toContain("title={t('Open source licences')} subtitle={t('Open source we use, and our own licence')} onClick={() => setLicenses(true)}");
    expect(about).toContain('<LicensesPanel onBack={() => setLicenses(false)} />');
  });
});

describe('Licences (224): made in the build, never kept in git', () => {
  it('the Dockerfile writes the list before next build; npm run build too', () => {
    const gen = docker.indexOf('RUN node scripts/oss-licenses.mjs');
    expect(gen).toBeGreaterThan(-1);
    expect(gen).toBeLessThan(docker.indexOf('RUN npx next build'));
    expect(pkg.scripts.prebuild).toContain('node scripts/oss-licenses.mjs');
  });
  it('the written file is ignored by git', () => {
    expect(read('.gitignore')).toMatch(/^public\/oss-licenses\.json$/m);
  });
});
