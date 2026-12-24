/**
 * Phase M3 (docs/xmtp/SELF_HOSTED_MIGRATION.md): the SDK 8 pieces for our own XMTP backend, off by default.
 * The SDK is a fake here: these tests check what Ledger Chat hands to it, not XMTP itself.
 */
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { buildV8Signer, hexToBytes, SignerConfigError, signerKindFor } from '@/lib/xmtp/v8/signer';
import { CredentialUnavailableError, REFRESH_MARGIN_S, TokenCredentialSource, toCredential } from '@/lib/xmtp/v8/credentials';
import { v8Details, v8ErrorAction, v8ErrorTag } from '@/lib/xmtp/v8/errors';
import { createV8Client, INBOX_NONCE, storageLabel, v8ClientOptions, V8NotEnabledError, V8WrongServerError } from '@/lib/xmtp/v8/client';

const ADDR = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';
const LOWER = ADDR.toLowerCase();
const SIG65 = '0x' + 'ab'.repeat(65);
const JWT = 'Bearer aaa.bbb.ccc';
const wallet = (sig = SIG65) => ({ getAddress: vi.fn(async () => ADDR), signMessage: vi.fn(async () => sig) });
const SELF = { kind: 'self-hosted', url: 'https://xmtp.ledgerchat.org', serverId: 'org.ledgerchat.xmtp' } as const;

describe('the signer', () => {
  it('names the account in lower case, as an Ethereum identity', async () => {
    expect(await buildV8Signer(wallet(), { type: 'EOA' }).identity()).toEqual({ identifier: LOWER, kind: 'ethereum' });
  });
  it('an EOA signs with 65 ECDSA bytes and refuses anything else', async () => {
    const s = await buildV8Signer(wallet(), { type: 'EOA' }).sign({ text: 'hello' });
    expect(s.kind).toBe('ecdsa');
    expect((s as { value: Uint8Array }).value.length).toBe(65);
    await expect(buildV8Signer(wallet('0x' + 'ab'.repeat(64)), { type: 'EOA' }).sign({ text: 'x' })).rejects.toBeInstanceOf(SignerConfigError);
  });
  it('a smart contract wallet signs as SCW on its own chain', async () => {
    const w = wallet('0x' + 'cd'.repeat(300));
    const s = await buildV8Signer(w, { type: 'SCW', chainId: 8453 }).sign({ text: 'm' });
    expect(s).toMatchObject({ kind: 'scw', address: LOWER, chainId: 8453n });
    expect(await buildV8Signer(w, { type: 'SCW', chainId: 8453 }).kind()).toEqual({ kind: 'scw', chainId: 8453n });
    expect(signerKindFor({ type: 'EOA' })).toEqual({ kind: 'eoa' });
  });
  it('signs exactly the text XMTP asks for', async () => {
    const w = wallet();
    await buildV8Signer(w, { type: 'EOA' }).sign({ text: 'XMTP : Authenticate to inbox' });
    expect(w.signMessage).toHaveBeenCalledWith('XMTP : Authenticate to inbox');
  });
  it('hex parsing refuses what is not hex', () => {
    expect(Array.from(hexToBytes('0x00ff'))).toEqual([0, 255]);
    for (const bad of ['00ff', '0x0', '0xzz', '']) expect(() => hexToBytes(bad), bad).toThrow(SignerConfigError);
  });
});

describe('the credential', () => {
  const ok = (exp: number) => new Response(JSON.stringify({ headerValue: JWT, expiresAt: exp }), { status: 200 });
  it('maps the token route to the SDK 8 shape, with the full Bearer value', () => {
    expect(toCredential({ headerValue: JWT, expiresAt: 1000 })).toEqual({ value: JWT, expiresAtSeconds: 1000n });
    for (const bad of [null, {}, { headerValue: 'aaa.bbb.ccc', expiresAt: 1 }, { headerValue: JWT, expiresAt: '1' }]) {
      expect(() => toCredential(bad)).toThrow(CredentialUnavailableError);
    }
  });
  it('reuses a credential until a minute before it expires, then fetches a new one', async () => {
    let now = 1000;
    const f = vi.fn(async () => ok(now + 600));
    const src = new TokenCredentialSource(f, () => now);
    await src.credential();
    now += 600 - REFRESH_MARGIN_S - 1;
    await src.credential();
    expect(f).toHaveBeenCalledTimes(1);
    now += 2;
    await src.credential();
    expect(f).toHaveBeenCalledTimes(2);
    expect(f).toHaveBeenCalledWith('/api/xmtp/token', expect.objectContaining({ method: 'POST', credentials: 'include' }));
  });
  it('two callers at once share one request', async () => {
    const f = vi.fn(async () => ok(10_000));
    const src = new TokenCredentialSource(f, () => 0);
    await Promise.all([src.credential(), src.credential(), src.credential()]);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('says why when the server has no backend configured, and retries after reset', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: 'NOT_CONFIGURED' }), { status: 503 }));
    const src = new TokenCredentialSource(f, () => 0);
    await expect(src.credential()).rejects.toMatchObject({ status: 503, code: 'NOT_CONFIGURED' });
    src.reset();
    await expect(src.credential()).rejects.toBeInstanceOf(CredentialUnavailableError);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('errors by code and category, never by text', () => {
  const e = (code: string, category: string, retryable = false) => Object.assign(new Error('any text'), { details: { code, category, retryable, message: 'to 0xabc…' } });
  it('maps each category to one action', () => {
    expect(v8ErrorAction(e('Network.Timeout', 'network', true))).toBe('retry');
    expect(v8ErrorAction(e('Stream.Closed', 'stream', true))).toBe('reconnect');
    expect(v8ErrorAction(e('Input.Invalid', 'input'))).toBe('user');
    expect(v8ErrorAction(e('Storage.Locked', 'storage', true))).toBe('fatal');
    expect(v8ErrorAction(e('Config.Bad', 'configuration'))).toBe('fatal');
  });
  it('anything about the credential asks for a new one', () => {
    for (const code of ['Credential.Expired', 'Backend.Unauthenticated', 'auth_failed', 'Token.Rejected']) expect(v8ErrorAction(e(code, 'network', true)), code).toBe('reauth');
    expect(v8ErrorAction(e('Network.Authority', 'network', true))).toBe('retry');
  });
  it('a plain error is not guessed at from its text', () => {
    expect(v8Details(new Error('Credential expired'))).toBeNull();
    expect(v8ErrorAction(new Error('network timeout'))).toBe('fatal');
    expect(v8ErrorAction(e('X', 'made-up'))).toBe('fatal');
  });
  it('the diagnostic tag never carries the message', () => {
    expect(v8ErrorTag(e('Network.Timeout', 'network'))).toBe('network:Network.Timeout');
    expect(v8ErrorTag('boom')).toBe('non-xmtp');
  });
});

describe('the client', () => {
  it('is off unless the build points at our own backend', () => {
    expect(() => v8ClientOptions({ kind: 'labs', env: 'production' }, ADDR, new TokenCredentialSource(), 'v')).toThrow(V8NotEnabledError);
  });
  it('talks to our backend with our credential and one store per account and backend', () => {
    const cred = new TokenCredentialSource();
    const o = v8ClientOptions(SELF, ADDR, cred, 'ledgerchat-web');
    expect(o.backend).toEqual({ url: SELF.url, appVersion: 'ledgerchat-web', credentials: cred });
    expect(o.storage).toEqual({ location: 'default', label: `hl-xmtp8-org-ledgerchat-xmtp-${LOWER}` });
    expect(o.registration).toEqual({ nonce: INBOX_NONCE });
    expect(() => storageLabel('nobody', SELF.serverId)).toThrow(V8NotEnabledError);
  });
  it('moving the backend to another address keeps the same database', () => {
    const label = (url: string) => v8ClientOptions({ ...SELF, url }, ADDR, new TokenCredentialSource(), 'v').storage.label;
    expect(label('https://ledgerchat-xmtp.fly.dev')).toBe(label('https://xmtp.ledgerchat.org'));
    expect(storageLabel(ADDR, 'org.ledgerchat.xmtp.staging')).not.toBe(storageLabel(ADDR, SELF.serverId));
    expect(storageLabel(ADDR, SELF.serverId)).toMatch(/^[0-9a-z-]+$/); // one folder name for the SDK
  });
  it('hands the signer and the options to Client.create and nothing else', async () => {
    const real = { inboxId: 'i', serverConfiguration: { identifier: SELF.serverId } };
    const create = vi.fn(async () => real as never);
    const signer = buildV8Signer(wallet(), { type: 'EOA' });
    const { client } = await createV8Client({ sdk: { Client: { create } }, signer, address: ADDR, network: SELF });
    expect(client).toBe(real);
    expect(create).toHaveBeenCalledWith(signer, expect.objectContaining({ backend: expect.objectContaining({ url: SELF.url }) }));
  });
  it('stops, and closes the client, when another server answers', async () => {
    for (const serverConfiguration of [{ identifier: 'org.ledgerchat.xmtp.staging' }, undefined]) {
      const end = vi.fn(async () => {});
      const create = vi.fn(async () => ({ serverConfiguration, end }) as never);
      await expect(createV8Client({ sdk: { Client: { create } }, signer: buildV8Signer(wallet(), { type: 'EOA' }), address: ADDR, network: SELF })).rejects.toBeInstanceOf(V8WrongServerError);
      expect(end).toHaveBeenCalledTimes(1);
    }
  });
  it('keeps the SDK out of the bundle: only type imports from @xmtp/browser-sdk-v8', () => {
    for (const f of ['signer', 'credentials', 'errors', 'client']) {
      const src = fs.readFileSync(`lib/xmtp/v8/${f}.ts`, 'utf8');
      for (const line of src.split('\n').filter((l) => l.includes("'@xmtp/browser-sdk-v8'"))) expect(line, f).toMatch(/^import type /);
    }
  });
  it('the 5.2.0 client is untouched and does not import SDK 8', () => {
    expect(fs.readFileSync('lib/xmtp/client.ts', 'utf8')).not.toContain('browser-sdk-v8');
  });
});
