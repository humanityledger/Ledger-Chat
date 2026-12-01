/**
 * /api/zk/identity is retired (1 Dec 2026): it kept an in-memory registry with an invented
 * deriveAztecAddress (CLAUDE.md §3), and the app could not run as several replicas with it.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

describe('retired ZK identity registry', () => {
  it('answers 410 and its file is gone; nothing calls it', () => {
    expect(isRetiredApiRoute('/api/zk/identity')).toBe(true);
    expect(fs.existsSync('app/api/zk/identity/route.ts')).toBe(false);
    expect(fs.readFileSync('lib/zk/zkMoney.ts', 'utf8')).not.toMatch(/fetch\([`'"]\/api\/zk\/identity/);
    // The routes still in use are not touched.
    expect(isRetiredApiRoute('/api/zk/verify-identity')).toBe(false);
  });
});
