/** The wallet library starts from its own cookie (26 Dec 2026). */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cookieStorage, cookieToInitialState, createConfig, createStorage, http } from 'wagmi';
import { mainnet } from 'wagmi/chains';
import { describe, expect, it } from 'vitest';
import { WALLET_COOKIE, walletCookie } from '@/lib/connect/wallet-cookie';

const state = '{"state":{"connections":{"__type":"Map","value":[]},"chainId":1,"current":null},"version":2}';
const mine = `${WALLET_COOKIE}=${state}`;
const others = ['a=1', 'wagmi.recentConnectorId="x"', `x${WALLET_COOKIE}=no`, `${WALLET_COOKIE}2=no`, `b=${WALLET_COOKIE}`];

describe('walletCookie', () => {
  it.each([[[mine]], [[...others, mine]], [[mine, ...others]], [[...others.slice(0, 2), mine, ...others.slice(2)]]])('finds the cookie among others %#', (all) => {
    expect(walletCookie(all.join('; '))).toBe(mine);
  });
  it.each([';', ';\t', ' ; ', ';  '])('with any separator %j', (between) => {
    expect(walletCookie([others[0], mine, others[1]].join(between))).toBe(mine);
  });
  it('and nothing when it is not the JSON that wagmi writes', () => {
    for (const odd of [`${WALLET_COOKIE}=`, `${WALLET_COOKIE}={`, `${mine}, a=1`, `${mine},a=1`]) expect(walletCookie(odd)).toBeNull();
  });
  it('and nothing when it is not there', () => {
    for (const none of [null, undefined, '', others.join('; '), WALLET_COOKIE]) expect(walletCookie(none)).toBeNull();
  });
  it('the library starts from it as from the whole header', () => {
    const config = createConfig({ chains: [mainnet], transports: { [mainnet.id]: http() }, storage: createStorage({ storage: cookieStorage }), ssr: true });
    expect(`${config.storage?.key}.store`).toBe(WALLET_COOKIE);
    const all = [...others, mine].join('; ');
    expect(cookieToInitialState(config, all)).toMatchObject({ chainId: 1 });
    expect(cookieToInitialState(config, walletCookie(all))).toEqual(cookieToInitialState(config, all));
    expect(readFileSync('config/appkit.tsx', 'utf8')).toContain('storage: createStorage({ storage: cookieStorage as any }),');
  });
});

it('the layout reads it through walletCookie', () => {
  const reads = execFileSync('git', ['grep', '-n', '-i', '-E', String.raw`get\(.cookie.\)|headers\.cookie|cookies\(\)\)?\.(getAll|toString)`, '--', 'app', 'components', 'config', 'hooks', ':!app/api'], { encoding: 'utf8' }).trim().split('\n');
  expect(reads.map((l) => l.replace(/:\d+:\s*/, ': '))).toEqual(["app/layout.tsx: const wallet = walletCookie(headersList.get('cookie'));"]);
});

it('a page is drawn for one request: only the browser that asked for it keeps it', async () => {
  const rules = (await (createRequire(import.meta.url)(`${process.cwd()}/next.config.js`) as { headers(): Promise<{ source: string; headers: { key: string; value: string }[] }[]> }).headers());
  const pages = rules.filter((r) => ['/', '/((?!_next|api|.*\\..*).*)'].includes(r.source));
  expect(pages.map((r) => r.headers.find((h) => h.key === 'Cache-Control')?.value)).toEqual(Array(2).fill('private, max-age=0, must-revalidate'));
});
