/** What was measured with a million rows on 24 Dec 2026 does not come back (lib/communities/member-counts.ts, lib/security/address-spellings.ts). */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { countByCommunity } from '@/lib/communities/member-counts';
import { addressSpellings } from '@/lib/security/address-spellings';

describe('lists that grow', () => {
  it('counts the members of the communities of the list, once each, and asks nothing for an empty one', async () => {
    const groupBy = vi.fn(async (q: { where: { communityId: { in: string[] } } }) => q.where.communityId.in.map((communityId) => ({ communityId, _count: { _all: 7 } })));
    expect([...(await countByCommunity({ groupBy }, ['a', 'b', 'a']))]).toEqual([['a', 7], ['b', 7]]); expect(groupBy.mock.calls[0][0].where.communityId.in).toEqual(['a', 'b']);
    await countByCommunity({ groupBy }, []); expect(groupBy).toHaveBeenCalledTimes(1);
  });
  it('an address is asked for by value, in the two ways it was ever saved', () => {
    expect(addressSpellings('0xd8da6bf26964af9d7eed9e03e53415d37aa96045')).toEqual(['0xd8da6bf26964af9d7eed9e03e53415d37aa96045', '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045']);
    expect(addressSpellings('Not one')).toEqual(['not one', 'Not one']);
  });
  it('no list of communities counts with _count, and no new query looks for an address whatever its letters', () => {
    const files = execFileSync('git', ['ls-files', 'app/api/**/*.ts', 'lib/**/*.ts'], { encoding: 'utf8' }).trim().split('\n');
    const loose = files.filter((f) => /(walletAddress|ownerAddress|authorAddress|owner|userId|recipient|sender)\s*:\s*\{[^}]*mode:\s*['"]insensitive/i.test(readFileSync(f, 'utf8')));
    // The payment webhook and the old subscription check: a few rows a day.
    expect(loose.sort()).toEqual(['app/api/payments/webhook/route.ts', 'lib/security/premium-security.ts']);
    for (const f of ['chat/communities', 'communities', 'operator/communities']) expect(readFileSync(`app/api/${f}/route.ts`, 'utf8')).not.toMatch(/findMany\([\s\S]{0,900}?_count:\s*\{\s*select/);
  });
});
