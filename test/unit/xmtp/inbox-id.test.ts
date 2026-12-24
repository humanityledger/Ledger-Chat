/**
 * The same person keeps the same XMTP inbox id when Ledger Chat moves to its own backend.
 *
 * Asked of the two real engines, not of a fake: SDK 5.2 (@xmtp/wasm-bindings) and SDK 8
 * (@xmtp/browser-sdk-v8/pure). SDK 8 derives a different id unless it is given the nonce of the old one.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { INBOX_NONCE } from '@/lib/xmtp/v8/client';

const at = (p: string) => path.join(process.cwd(), 'node_modules', '@xmtp', p);
const ACCOUNTS = ['0xd8da6bf26964af9d7eed9e03e53415d37aa96045', '0x' + 'a'.repeat(40), '0x000000000000000000000000000000000000dead'];

let today: (address: string) => string;
let sdk8: (address: string, nonce?: bigint) => string;

beforeAll(async () => {
  const old = await import(/* @vite-ignore */ at('wasm-bindings/dist/bindings_wasm.js'));
  old.initSync({ module: readFileSync(at('wasm-bindings/dist/bindings_wasm_bg.wasm')) });
  today = (identifier) => old.generateInboxId({ identifier, identifierKind: 'Ethereum' });
  const pure = await import(/* @vite-ignore */ at('browser-sdk-v8/pure.js'));
  await pure.initPureWasm(readFileSync(at('browser-sdk-v8/typescript-pure/xmtp_sdk.wasm')));
  sdk8 = (identifier, nonce) => (nonce === undefined ? pure.generateInboxId({ identifier, kind: 'ethereum' }) : pure.generateInboxId({ identifier, kind: 'ethereum' }, nonce));
}, 60_000);

describe('one inbox id on both networks', () => {
  it('with our nonce, SDK 8 gives the id the person has today', () => {
    for (const a of ACCOUNTS) {
      expect(today(a)).toMatch(/^[0-9a-f]{64}$/);
      expect(sdk8(a, INBOX_NONCE), a).toBe(today(a));
    }
  });
  it('without it, SDK 8 gives another one (why the nonce is set)', () => {
    for (const a of ACCOUNTS) expect(sdk8(a), a).not.toBe(today(a));
  });
  it('the agent uses the same number', () => {
    const src = readFileSync('packages/ledgerchat-agent/src/xmtp-transport.js', 'utf8');
    expect(src).toContain(`export const INBOX_NONCE = ${INBOX_NONCE}n;`);
    expect(src).toContain('registration: { nonce: INBOX_NONCE }');
  });
  it('the production build expects the name in the backend configuration', async () => {
    const { PRODUCTION_SERVER_ID } = await import('@/lib/xmtp/backend');
    expect(readFileSync('config.toml', 'utf8')).toContain(`identifier = "${PRODUCTION_SERVER_ID}"`);
  });
});
