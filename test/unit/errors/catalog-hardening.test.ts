/**
 * E-1005 hardening before the catalog is wired into humanError: cause chains, input cap, ordering of broad patterns,
 * bounded regexes, and allowlisted diagnostics.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ERROR_CATALOG,
  MAX_CLASSIFY_INPUT,
  classifyError,
  formatSafeDiagnostics,
  recentErrorIds,
  recordErrorId,
  __resetErrorRing,
} from '@/lib/errors/catalog';

describe('classifyError', () => {
  it('walks the cause chain and AggregateError.errors, up to depth 5', () => {
    const inner = new Error('429 Too Many Requests');
    expect(classifyError(new Error('send failed', { cause: inner }))?.id).toBe('E-306');
    expect(classifyError(new AggregateError([new Error('noise'), new Error('out of memory')], 'several failed'))?.id).toBe('E-302');
    let deep: Error = new Error('429');
    for (let i = 0; i < 4; i++) deep = new Error(`wrap ${i}`, { cause: deep });
    expect(classifyError(deep)?.id).toBe('E-306'); // depth 5
    deep = new Error('wrap 5', { cause: deep });
    expect(classifyError(deep)).toBeNull(); // beyond depth 5
    const loop: any = new Error('loop');
    loop.cause = loop;
    expect(classifyError(loop)).toBeNull();
  });

  it('specific matches win over broad ones', () => {
    // "fee juice" alone is broad; a cancelled signature that mentions it is a cancellation.
    expect(classifyError(new Error('User rejected the request to pay the fee juice'))?.id).toBe('E-301');
    // "timeout" alone is broad; a refused connection is the specific network failure.
    expect(classifyError(new Error('ECONNREFUSED after timeout'))?.id).toBe('E-307');
    expect(classifyError(new Error('request timeout'))?.id).toBe('E-307');
    expect(classifyError(new Error('Operation was cancelled'))?.id).toBe('E-301');
    expect(classifyError(new Error('insufficient balance to pay fee juice'))?.id).toBe('E-205');
  });

  it('no false hits on ordinary words', () => {
    expect(classifyError(new Error('room is full'))).toBeNull();
    expect(classifyError(new Error('zoom level'))).toBeNull();
  });

  it('caps the input at 2 KB before any regex runs', () => {
    expect(MAX_CLASSIFY_INPUT).toBe(2048);
    expect(classifyError(new Error('x'.repeat(4000) + ' 429'))).toBeNull();
  });

  it('every regex runs in bounded time on adversarial 2 KB input', () => {
    const inputs = ['a'.repeat(2048), 'balance '.repeat(256), 'rollup '.repeat(290), 'wasm '.repeat(400), 'opfs'.repeat(512), 'prf '.repeat(512)];
    for (const e of ERROR_CATALOG) {
      for (const p of [e.match, e.broad].filter(Boolean) as RegExp[]) {
        expect(p.source, e.id).not.toMatch(/\.\*|\.\+/);
        for (const s of inputs) {
          const t = performance.now();
          p.test(s);
          expect(performance.now() - t, `${e.id} ${p}`).toBeLessThan(50);
        }
      }
    }
  });
});

describe('formatSafeDiagnostics', () => {
  beforeEach(() => __resetErrorRing());
  const SECRETS = ['0x' + 'ab'.repeat(32), '0x' + 'cd'.repeat(20), 'abandon ability able about above absent absorb abstract absurd abuse access accident', 'someone@example.com', '123.45'];

  it('keeps only allowlisted values; anything else is "redacted"', () => {
    for (const s of SECRETS) {
      const raw = formatSafeDiagnostics({ version: s, network: s, phase: s, recentErrorIds: [s, 'E-202'], now: 0 });
      const p = JSON.parse(raw);
      expect([p.version, p.network, p.phase]).toEqual(['redacted', 'redacted', 'redacted']);
      expect(p.recentErrorIds).toEqual(['E-202']);
      expect(raw).not.toContain(s);
    }
    const ok = JSON.parse(formatSafeDiagnostics({ version: '1.4.0+abc', network: 'mainnet', phase: 'ready', recentErrorIds: [], now: 0 }));
    expect([ok.version, ok.network, ok.phase]).toEqual(['1.4.0+abc', 'mainnet', 'ready']);
  });

  it('recent error ids come from an in-memory ring of 20, ids only', () => {
    for (let i = 0; i < 25; i++) recordErrorId(i % 2 ? 'E-306' : 'E-202');
    recordErrorId('0x' + 'ab'.repeat(32));
    expect(recentErrorIds()).toHaveLength(20);
    const raw = formatSafeDiagnostics({ version: '1', network: 'testnet', phase: 'idle', now: 0 });
    expect(JSON.parse(raw).recentErrorIds).toHaveLength(20);
    expect(raw).not.toContain('abab');
  });
});
