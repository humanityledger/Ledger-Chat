/** Integrity pass, 4 Dec 2026: live handlers with no caller in this repository answer 410 at the edge. */
import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

const RETIRED = ['/api/aztec/airdrop/calendar', '/api/aztec/purchase-qd', '/api/aztec/transfer', '/api/chat/community-posts', '/api/chat/pending', '/api/chat/queue/consume', '/api/golden-ticket/stats', '/api/qds/balance', '/api/session-logs/sse', '/api/user/portfolio', '/api/user/usage', '/api/user/wallet', '/api/zk/compile', '/api/zk/history', '/api/zk/pxe-sync', '/api/zk/shield', '/api/zk/transfer', '/api/zk/unshield', '/api/zk/verify', '/api/zk/verify-identity', '/api/zk/witness'];

describe('retired 4 Dec 2026', () => {
  it('each answers 410 at the edge', () => {
    for (const p of RETIRED) expect(isRetiredApiRoute(p), p).toBe(true);
  });
  it('nothing in the product calls any of them', () => {
    for (const p of RETIRED) {
      const seg = p.slice('/api/'.length);
      const out = execSync(`git grep -l -F "${seg}" -- app components lib hooks public scripts middleware.ts || true`, { encoding: 'utf8' })
        .split('\n').filter((f) => f && !f.startsWith('app/api/') && f !== 'lib/security/retiredRoutes.ts' && !f.startsWith('scripts/route-inventory'));
      expect(out, p).toEqual([]);
    }
  });
  it('the routes the chat and outside callers use stay open', () => {
    for (const p of ['/api/chat/queue', '/api/chat/communities', '/api/aztec/value-mode', '/api/aztec/passkeys', '/api/golden-ticket/claim', '/api/network/ledger/watch', '/api/ledger/alerts/check', '/api/scanner/status', '/api/wallet/history', '/api/zk/balance', '/api/zk/sequencer']) {
      expect(isRetiredApiRoute(p), p).toBe(false);
    }
  });
});
