import { describe, expect, it } from 'vitest';
import { ERROR_CATALOG, classifyError, formatSafeDiagnostics } from '@/lib/errors/catalog';

describe('E-1005 error catalog and safe diagnostics', () => {
  it('classifies common payment failures into plain language with zero protocol jargon', () => {
    expect(classifyError(new Error('not enough Fee Juice'))?.id).toBe('E-202');
    expect(classifyError(new Error('Rollup version changed'))?.id).toBe('E-213');
    expect(classifyError(new Error('429 Too Many Requests'))?.id).toBe('E-306');
    for (const entry of ERROR_CATALOG) {
      expect(entry.message).not.toMatch(/\b(nullifier|pxe)\b/i);
      expect(entry.action).not.toMatch(/\b(nullifier|pxe)\b/i);
    }
  });

  it('filters diagnostic output to valid E-xxx IDs only', () => {
    const raw = formatSafeDiagnostics({
      version: '1.0.0',
      network: 'mainnet',
      phase: 'ready',
      recentErrorIds: ['E-202', '0x' + 'f'.repeat(64), 'secret_token', 'E-306'],
      now: 0,
    });
    const parsed = JSON.parse(raw);
    expect(parsed.recentErrorIds).toEqual(['E-202', 'E-306']);
    expect(raw).not.toContain('secret_token');
    expect(raw).not.toContain('f'.repeat(64));
  });
});
