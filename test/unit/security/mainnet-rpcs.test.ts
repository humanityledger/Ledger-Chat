/** Where the browser reads Ethereum when Reown's server does not answer (config/mainnet-rpcs.ts). */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAINNET_RPCS } from '@/config/mainnet-rpcs';

describe('MAINNET_RPCS', () => {
  it('has two servers of different operators, over https, and not the one that stopped answering', () => {
    const urls = MAINNET_RPCS.map((u) => new URL(u));
    expect(urls.every((u) => u.protocol === 'https:')).toBe(true);
    expect(new Set(urls.map((u) => u.host.split('.').slice(-2).join('.'))).size).toBeGreaterThanOrEqual(2);
    expect(MAINNET_RPCS.join()).not.toMatch(/cloudflare-eth/);
  });
  it('is what the connection uses', () => {
    expect(fs.readFileSync('config/appkit.tsx', 'utf8')).toMatch(/default: \{ http: \[\.\.\.MAINNET_RPCS\] \}/);
  });
});
