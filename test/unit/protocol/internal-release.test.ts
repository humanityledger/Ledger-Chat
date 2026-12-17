/**
 * Internal release gate (PLI, ADR 007). Fail-closed shape rules, the three places it replaces the
 * wait for an audit, that it never counts as an audit, and the on-disk checks for every committed entry.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  RELEASE_SCOPES,
  entryProblems,
  hasInternalRelease,
  internalReleaseProblems,
  releaseEntry,
} from '@/lib/protocol/internal-release';
import { AUDIT_REFUSED, deployRefusal, hasAudit } from '@/lib/protocol/agreement-gate';
import { authorizedMainnetRecord, checkAgreementPolicy, type MainnetRecord } from '@/lib/aztec/agreement-policy';
import { PLANNED_TOKENS } from '@/lib/payments/assets';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';

const good = {
  decidedBy: 'operator',
  date: '2026-12-17',
  adr: 'docs/ADR/007-sin-auditoria-externa.md',
  commit: 'abcdef1',
  evidence: ['docs/audit/VERIFICATION_2026-12-17_f0.md'],
};
const rec = (ir: unknown) => ({ internalRelease: ir });

describe('entry shape (fail-closed)', () => {
  it('accepts a well-formed entry for every known scope', () => {
    for (const s of RELEASE_SCOPES) expect(entryProblems(s, good)).toEqual([]);
  });

  it.each([
    ['unknown scope', 'agreement', good],
    ['not an object', 'agreements', 'yes'],
    ['array', 'agreements', [good]],
    ['null', 'agreements', null],
    ['named person', 'agreements', { ...good, decidedBy: 'Someone' }],
    ['bad date', 'agreements', { ...good, date: '17-12-2026' }],
    ['impossible date', 'agreements', { ...good, date: '2026-13-45' }],
    ['adr outside docs/ADR', 'agreements', { ...good, adr: 'README.md' }],
    ['uppercase commit', 'agreements', { ...good, commit: 'ABCDEF1' }],
    ['short commit', 'agreements', { ...good, commit: 'abc' }],
    ['empty evidence', 'agreements', { ...good, evidence: [] }],
    ['absolute evidence path', 'agreements', { ...good, evidence: ['/etc/passwd'] }],
    ['parent traversal', 'agreements', { ...good, evidence: ['docs/../../x'] }],
    ['importers outside pq-envelope', 'agreements', { ...good, importers: ['lib/x.ts'] }],
    ['wildcard importer', 'pq-envelope', { ...good, importers: ['lib/**'] }],
  ])('refuses %s', (_label, scope, entry) => {
    expect(entryProblems(scope as string, entry).length).toBeGreaterThan(0);
    if ((RELEASE_SCOPES as readonly string[]).includes(scope as string)) {
      expect(hasInternalRelease(rec({ [scope as string]: entry }), scope as never)).toBe(false);
    }
  });

  it('a missing field, an empty object or a non-object record releases nothing', () => {
    for (const r of [undefined, null, {}, rec(undefined), rec(null), rec({}), rec('all'), rec([good])]) {
      for (const s of RELEASE_SCOPES) expect(hasInternalRelease(r, s)).toBe(false);
    }
  });

  it('one scope never releases another', () => {
    const r = rec({ agreements: good });
    expect(hasInternalRelease(r, 'agreements')).toBe(true);
    for (const s of RELEASE_SCOPES.filter((x) => x !== 'agreements')) expect(hasInternalRelease(r, s)).toBe(false);
  });

  it('inherited properties do not count', () => {
    const ir = Object.create({ agreements: good });
    expect(hasInternalRelease(rec(ir), 'agreements')).toBe(false);
  });
});

describe('never an audit', () => {
  it('hasAudit ignores internalRelease, and an audit does not create a release', () => {
    expect(hasAudit(null)).toBe(false);
    expect(hasInternalRelease({ audit: { report: 'r', date: '2027-01-01' } }, 'agreements')).toBe(false);
  });
});

describe('deployRefusal (lib/protocol/agreement-gate.ts)', () => {
  const base = { kind: 'escrow' as const, network: 'mainnet' as const, audit: null, pendingContracts: [], treasurySet: true };

  it('without a release, nothing changes: refused on Alpha', () => {
    expect(deployRefusal(base)).toBe(AUDIT_REFUSED);
    expect(deployRefusal({ ...base, internalRelease: {} })).toBe(AUDIT_REFUSED);
    expect(deployRefusal({ ...base, internalRelease: { agreements: { ...good, evidence: [] } } })).toBe(AUDIT_REFUSED);
    expect(deployRefusal({ ...base, internalRelease: { 'agreements-cusdc': good } })).toBe(AUDIT_REFUSED);
  });

  it('a release of scope agreements passes the audit step and the later checks still apply', () => {
    expect(deployRefusal({ ...base, internalRelease: { agreements: good } })).toBeNull();
    expect(deployRefusal({ ...base, internalRelease: { agreements: good }, treasurySet: false })).not.toBeNull();
  });
});

describe('checkAgreementPolicy, cUSDC rule', () => {
  const CLASS = '0x' + 'ab'.repeat(32);
  const CUSDC = PLANNED_TOKENS[0]?.address ?? '';
  const record: MainnetRecord = { audit: null, contracts: [{ classId: CLASS, tracksCurrentArtifact: true }] };
  const base = {
    network: 'mainnet' as const,
    classId: CLASS,
    token: CUSDC,
    amount: 1n,
    mainnetRecord: record,
    caps: { [CUSDC.toLowerCase()]: 100n },
    acknowledgedUnaudited: true,
    acknowledgedPublicFeePayer: true,
    peerVerified: true,
  };
  const CUSDC_REASON = 'escrows and streams in cUSDC wait for the internal release of their contracts (agreements-cusdc)';

  it('has a planned token to test with', () => expect(CUSDC).toMatch(/^0x[0-9a-f]{64}$/i));

  it('refuses cUSDC without the release, and with a release of another scope', () => {
    const r = checkAgreementPolicy(base);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons).toContain(CUSDC_REASON);
    const other = checkAgreementPolicy({ ...base, mainnetRecord: { ...record, internalRelease: { agreements: good } } });
    expect(other.ok).toBe(false);
  });

  it('allows cUSDC with the release; every other rule still holds', () => {
    const released = { ...record, internalRelease: { 'agreements-cusdc': good } };
    expect(checkAgreementPolicy({ ...base, mainnetRecord: released })).toEqual({ ok: true });
    const r = checkAgreementPolicy({ ...base, mainnetRecord: released, acknowledgedUnaudited: false, peerVerified: false, amount: 101n });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reasons).toContain('contracts are unaudited and the user has not acknowledged it');
      expect(r.reasons.some((x) => x.includes('G7'))).toBe(true);
      expect(r.reasons.some((x) => x.includes('cap'))).toBe(true);
      expect(r.reasons).not.toContain(CUSDC_REASON);
    }
  });

  it('authorizedMainnetRecord drops malformed entries', () => {
    const committed = JSON.parse(fs.readFileSync('deployments/aztec-mainnet.json', 'utf8'));
    const out = authorizedMainnetRecord(
      { ...committed, internalRelease: { 'agreements-cusdc': { ...good, commit: 'nope' }, agreements: good, bogus: good } },
      AZTEC_NETWORKS.mainnet,
    );
    expect(out?.internalRelease).toEqual({ agreements: good });
  });
});

describe('committed record (deployments/aztec-mainnet.json)', () => {
  const mainnet = JSON.parse(fs.readFileSync('deployments/aztec-mainnet.json', 'utf8'));

  it('internalRelease is present, well formed and separate from audit', () => {
    expect(mainnet.audit).toBeNull();
    expect(typeof mainnet.internalRelease).toBe('object');
    expect(internalReleaseProblems(mainnet)).toEqual([]);
  });

  it('every committed entry points at evidence that exists and a commit in this history', () => {
    let shallow = false;
    try {
      shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true';
    } catch {
      shallow = true;
    }
    for (const scope of RELEASE_SCOPES) {
      const e = releaseEntry(mainnet, scope);
      if (!e) continue;
      expect(fs.existsSync(e.adr), `${scope}: ${e.adr}`).toBe(true);
      for (const p of e.evidence) expect(fs.existsSync(p), `${scope}: ${p}`).toBe(true);
      for (const p of e.importers ?? []) expect(fs.existsSync(p), `${scope}: ${p}`).toBe(true);
      if (!shallow) {
        expect(() => execFileSync('git', ['merge-base', '--is-ancestor', e.commit, 'HEAD'], { stdio: 'ignore' }), `${scope}: ${e.commit}`).not.toThrow();
      }
    }
  });
});
