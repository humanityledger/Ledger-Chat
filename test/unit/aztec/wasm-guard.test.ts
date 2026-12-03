/**
 * Account creation on iPhone stopped with "Response has not returned OK status" (3 Dec 2026): a
 * .wasm file of the wallet came back with an error status, and nothing fetched it again.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { installWasmGuard, refetchWasm, WasmDownloadError } from '@/lib/aztec/wasm-guard';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const resp = (ok: boolean, status: number, url = 'https://ledgerchat.org/_next/static/media/acvm_js_bg.90332dd7.wasm') =>
  ({ ok, status, url, clone() { return this; }, arrayBuffer: async () => new ArrayBuffer(8) }) as unknown as Response;
const noWait = async () => {};

describe('a .wasm answer that is not OK is fetched again', () => {
  it('past every cache, until it is good', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    let n = 0;
    const r = await refetchWasm('https://ledgerchat.org/_next/static/media/a.wasm', 503, async (url, init) => { seen.push({ url, init }); return resp(++n === 2, n === 2 ? 200 : 503); }, noWait);
    expect(r.ok).toBe(true);
    expect(seen).toHaveLength(2);
    expect(seen[0].init.cache).toBe('reload');
    expect(seen[0].url).toMatch(/a\.wasm\?r=\d+/);
  });
  it('then fails, naming the file and the status', async () => {
    const bad = await refetchWasm('https://ledgerchat.org/_next/static/media/acvm_js_bg.90332dd7.wasm', 404, async () => resp(false, 404), noWait).catch((x) => x);
    expect(String(bad.message)).toMatch(/could not be downloaded \(404: acvm_js_bg\.90332dd7\.wasm\)/);
    const e = await refetchWasm('https://x.test/b.wasm', 404, async () => { throw new Error('offline'); }, noWait).catch((x) => x);
    expect(e instanceof WasmDownloadError).toBe(true);
    expect(e.status).toBe(0);
  });
  it('instantiateStreaming is wrapped once, and a good response goes straight through', async () => {
    const calls: string[] = [];
    const W: any = {
      instantiateStreaming: async (r: any) => { calls.push('stream:' + r.status); if (!r.ok) throw new TypeError('Response has not returned OK status'); return { instance: 'i' }; },
      compileStreaming: async (r: any) => { calls.push('compile:' + r.status); return 'm'; },
      instantiate: async () => ({ instance: 'bytes' }),
      compile: async () => 'mb',
    };
    installWasmGuard(W);
    const wrapped = W.instantiateStreaming;
    installWasmGuard(W);
    expect(W.instantiateStreaming).toBe(wrapped);
    expect(await W.instantiateStreaming(Promise.resolve(resp(true, 200)))).toEqual({ instance: 'i' });
    expect(calls).toEqual(['stream:200']);
  });
  it('the wallet installs it before the SDK loads, says what to do, and the service worker stops masking errors', () => {
    const c = read('lib/aztec/wallet/client.ts');
    expect(c.indexOf("(await import('@/lib/aztec/wasm-guard')).installWasmGuard();")).toBeLessThan(c.indexOf("import('@aztec-labs/aztec.js/fields')"));
    expect(c).toMatch(/Response has not returned OK status\|HTTP status code is not ok/);
    const sw = read('public/sw.js');
    expect(sw).toMatch(/if \(!res\.ok \|\| !pathname\.endsWith\('\.wasm'\)/);
    expect(sw).toMatch(/if \(hit && hit\.ok\) return asWasm/);
    expect(sw).toMatch(/res = await fetch\(req\.url, \{ cache: 'reload', credentials: 'same-origin' \}\)/);
    expect(sw).not.toMatch(/hl-2026-11-26-hyperion/);
  });
  it('/fees opens signed out in the page gate too, as in middleware.ts', () => {
    expect(read('components/layout/TitaniumGate.tsx')).toMatch(/'\/fees',/);
  });
});
