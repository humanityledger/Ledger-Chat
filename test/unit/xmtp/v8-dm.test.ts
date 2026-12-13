/**
 * Phase M3: SDK 8 loading and direct messages (lib/xmtp/v8/load.ts, dm.ts), with a fake SDK.
 */
import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DmInputError, MAX_TEXT, openDm, peerIdentity, sendText, streamDmText, type V8Dm, type V8Message } from '@/lib/xmtp/v8/dm';
import { loadV8Sdk } from '@/lib/xmtp/v8/load';
import { V8NotEnabledError } from '@/lib/xmtp/v8/client';

const PEER = '0x00000000000000000000000000000000000000B2';
const KEY = 'send-0001-abcd';

function fakeDm(messages: V8Message[] = [], fail?: unknown): V8Dm & { sent: Array<[string, unknown]> } {
  const sent: Array<[string, unknown]> = [];
  return {
    id: 'dm1',
    sent,
    async sendText(text, options) {
      sent.push([text, options]);
      return 'm' + sent.length;
    },
    streamMessages(options) {
      options?.onConnectionStateChange?.(undefined, 'connected');
      let i = 0;
      return {
        async *[Symbol.asyncIterator]() {
          for (; i < messages.length; i++) yield messages[i];
          if (fail) throw fail;
        },
        return: vi.fn(async () => ({ done: true, value: undefined }) as IteratorResult<V8Message>),
      };
    },
  };
}

function fakeClient(existing?: V8Dm) {
  const created = fakeDm();
  const conversations = {
    getDmByIdentity: vi.fn(async () => existing),
    createDm: vi.fn(async () => created),
  };
  return { client: { conversations: () => conversations, inboxId: () => 'me' }, conversations, created };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('loading SDK 8', () => {
  it('refuses in a build without our own backend', async () => {
    vi.stubEnv('NEXT_PUBLIC_XMTP_SELF_HOSTED', 'false');
    await expect(loadV8Sdk({ kind: 'self-hosted', url: 'https://xmtp.ledgerchat.org' })).rejects.toBeInstanceOf(V8NotEnabledError);
  });
  it('refuses with the switch on but no backend URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_XMTP_SELF_HOSTED', 'true');
    await expect(loadV8Sdk({ kind: 'labs', env: 'production' })).rejects.toBeInstanceOf(V8NotEnabledError);
  });
  it('the import sits inside the build-time condition, and next.config always defines the switch', () => {
    const src = fs.readFileSync('lib/xmtp/v8/load.ts', 'utf8');
    const cond = src.indexOf("if (process.env.NEXT_PUBLIC_XMTP_SELF_HOSTED === 'true') {");
    const imp = src.indexOf("await import('@xmtp/browser-sdk-v8')");
    expect(cond).toBeGreaterThan(0);
    expect(imp).toBeGreaterThan(cond);
    expect(src.match(/import\('@xmtp\/browser-sdk-v8'\)/g)?.length).toBe(1);
    const cfg = fs.readFileSync('next.config.js', 'utf8');
    expect(cfg).toContain("NEXT_PUBLIC_XMTP_SELF_HOSTED: process.env.NEXT_PUBLIC_XMTP_SELF_HOSTED === 'true' ? 'true' : 'false',");
  });
  it('nothing outside lib/xmtp/v8/load.ts imports the SDK 8 runtime', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(`${d}/${e.name}`)) : [`${d}/${e.name}`]));
    const hits = ['app', 'components', 'lib', 'hooks']
      .flatMap(walk)
      .filter((f) => /\.(tsx?|jsx?)$/.test(f))
      .filter((f) => /\bimport\(\s*['"]@xmtp\/browser-sdk-v8['"]\s*\)|\bfrom\s+['"]@xmtp\/browser-sdk-v8['"]|\brequire\(\s*['"]@xmtp\/browser-sdk-v8['"]/.test(fs.readFileSync(f, 'utf8').replace(/import type [^;]+;/g, '')));
    expect(hits).toEqual(['lib/xmtp/v8/load.ts']);
  });
});

describe('opening a DM', () => {
  it('reuses the existing DM and never creates a second one', async () => {
    const existing = fakeDm();
    const { client, conversations } = fakeClient(existing);
    expect(await openDm(client, PEER)).toBe(existing);
    expect(conversations.createDm).not.toHaveBeenCalled();
    expect(conversations.getDmByIdentity).toHaveBeenCalledWith({ identifier: PEER.toLowerCase(), kind: 'ethereum' });
  });
  it('creates it when there is none, but not while only reading', async () => {
    const { client, conversations, created } = fakeClient(undefined);
    expect(await openDm(client, PEER, { create: false })).toBeNull();
    expect(conversations.createDm).not.toHaveBeenCalled();
    expect(await openDm(client, PEER)).toBe(created);
    expect(conversations.createDm).toHaveBeenCalledTimes(1);
  });
  it('refuses what is not an Ethereum address', () => {
    for (const bad of ['', 'alice', '0x123', 'alice.eth']) expect(() => peerIdentity(bad), bad).toThrow(DmInputError);
  });
});

describe('sending', () => {
  it('sends the text as typed, with its idempotency key and a push', async () => {
    const dm = fakeDm();
    expect(await sendText(dm, ' hola ', KEY)).toBe('m1');
    expect(dm.sent).toEqual([[' hola ', { idempotencyKey: KEY, shouldPush: true }]]);
  });
  it('refuses empty, too long, or a missing key, instead of cutting or guessing', async () => {
    const dm = fakeDm();
    await expect(sendText(dm, '   ', KEY)).rejects.toBeInstanceOf(DmInputError);
    await expect(sendText(dm, 'x'.repeat(MAX_TEXT + 1), KEY)).rejects.toBeInstanceOf(DmInputError);
    await expect(sendText(dm, 'x', 'short')).rejects.toBeInstanceOf(DmInputError);
    expect(dm.sent).toEqual([]);
  });
});

describe('streaming', () => {
  const msg = (id: string, from: string, kind: string, value?: string): V8Message => ({ id, senderInboxId: from, content: value === undefined ? { kind } : { kind, value } });
  it('delivers text and markdown from the peer, skips our own and other kinds, reports the state', async () => {
    const dm = fakeDm([msg('1', 'peer', 'text', 'hi'), msg('2', 'me', 'text', 'mine'), msg('3', 'peer', 'reaction'), msg('4', 'peer', 'markdown', '**b**')]);
    const got: string[] = [];
    const states: string[] = [];
    await streamDmText(dm, 'me', { onText: (m) => got.push(`${m.id}:${m.text}`), onState: (s) => states.push(s) }, new AbortController().signal);
    expect(got).toEqual(['1:hi', '4:**b**']);
    expect(states).toEqual(['connected']);
  });
  it('a failing stream is reported, not swallowed, and the stream is closed', async () => {
    const boom = Object.assign(new Error('x'), { details: { code: 'Stream.Closed', category: 'stream', retryable: true } });
    const dm = fakeDm([], boom);
    const failed = vi.fn();
    await streamDmText(dm, 'me', { onText: () => {}, onFailed: failed }, new AbortController().signal);
    expect(failed).toHaveBeenCalledWith(boom);
  });
  it('stops quietly once aborted', async () => {
    const ac = new AbortController();
    ac.abort();
    const failed = vi.fn();
    const got: string[] = [];
    await streamDmText(fakeDm([{ id: '1', senderInboxId: 'p', content: { kind: 'text', value: 'late' } }], new Error('after abort')), 'me', { onText: (m) => got.push(m.text), onFailed: failed }, ac.signal);
    expect(got).toEqual([]);
    expect(failed).not.toHaveBeenCalled();
  });
});
