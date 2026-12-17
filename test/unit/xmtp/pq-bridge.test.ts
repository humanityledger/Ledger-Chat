/**
 * lib/xmtp/pq-bridge.ts: two XMTP clients (simulated) in one DM, the layer turned on, sealed and
 * read back through the same functions the chat uses; and the wiring in lib/xmtp/client.ts.
 */
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const A = 'inbox-a-bridge-0001';
const B = 'inbox-b-bridge-0001';
const instA = 'aa'.repeat(32);
const instB = 'bb'.repeat(32);
const DM = 'dm00000000000000000000000000000001';

function makeClient(inbox: string, installation: string, peer: string) {
  const dm = { id: DM, peerInboxId: async () => peer };
  const roster: Record<string, string[]> = { [A]: [instA], [B]: [instB] };
  return {
    inboxId: inbox,
    installationId: installation,
    dm,
    preferences: { inboxStateFromInboxIds: async (ids: string[]) => ids.map((i) => ({ installations: (roster[i] ?? []).map((id) => ({ id })) })) },
    conversations: { getConversationById: async (id: string) => (id === DM ? dm : null) },
  };
}

let seq = 0;
const msg = (from: string, content: string) => ({ id: `m${++seq}`, conversationId: DM, senderInboxId: from, content, sentAtNs: BigInt(seq) });

async function load(flag: '1' | '0') {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_PQ_DM', flag);
  return import('@/lib/xmtp/pq-bridge');
}

afterEach(() => vi.unstubAllEnvs());

describe('pq-bridge, layer on', () => {
  it('two people turn it on, write both ways, and every message reads back', async () => {
    const br = await load('1');
    const ca = makeClient(A, instA, B);
    const cb = makeClient(B, instB, A);
    const log: ReturnType<typeof msg>[] = [];
    const deliver = async () => ({
      a: (await br.pqTransformList(ca, log)).map((m) => m.content),
      b: (await br.pqTransformList(cb, log)).map((m) => m.content),
    });

    const ctlA = (await br.pqControlFor(ca, ca.dm))!;
    const ctlB = (await br.pqControlFor(cb, cb.dm))!;
    expect(await ctlA.status()).toEqual({ state: 'off' });
    log.push(msg(A, (await ctlA.enable())!));
    log.push(msg(B, (await ctlB.enable())!));
    // Prekeys are hidden.
    expect(await deliver()).toEqual({ a: [], b: [] });

    const out = await br.pqOutgoing(ca, ca.dm, 'hola, B');
    expect(out.pre).toHaveLength(1);
    expect(out.content.startsWith('{"type":"hl.pq"')).toBe(true);
    expect(out.content).not.toContain('hola');
    for (const p of out.pre) log.push(msg(A, p));
    const sent = msg(A, out.content);
    log.push(sent);
    await br.pqAfterSend(ca, DM, sent.id, out.plain);

    const back = await br.pqOutgoing(cb, cb.dm, 'hola, A');
    // B has no session of its own yet but reads A's: it only seals once it has processed it.
    expect(back.content.startsWith('{"type":"hl.pq"')).toBe(false);
    await deliver();
    const back2 = await br.pqOutgoing(cb, cb.dm, 'hola, A');
    expect(back2.content.startsWith('{"type":"hl.pq"')).toBe(true);
    log.push(msg(B, back2.content));

    const seen = await deliver();
    expect(seen.a).toEqual(['hola, B', 'hola, A']);
    expect(seen.b).toEqual(['hola, B', 'hola, A']);
    expect((await br.pqTransformList(cb, log)).filter((m) => (m as { pq?: boolean }).pq)).toHaveLength(2);
    expect(await ctlA.status()).toMatchObject({ state: 'active' });

    // A plain message from the other side is flagged once the layer was used.
    const plain = msg(B, 'sin capa');
    expect(await br.pqTransform(ca, plain)).toMatchObject({ content: 'sin capa', pqDowngrade: true });
  });

  it('the stream path shows its own envelope even before the id is known', async () => {
    const br = await load('1');
    const ca = makeClient(A, instA, B);
    const cb = makeClient(B, instB, A);
    const log: ReturnType<typeof msg>[] = [];
    log.push(msg(A, (await (await br.pqControlFor(ca, ca.dm))!.enable())!));
    log.push(msg(B, (await (await br.pqControlFor(cb, cb.dm))!.enable())!));
    await br.pqTransformList(ca, log);
    const out = await br.pqOutgoing(ca, ca.dm, 'propio');
    for (const p of out.pre) log.push(msg(A, p));
    // Not calling pqAfterSend: the echo arrives first.
    expect(await br.pqTransform(ca, msg(A, out.content))).toMatchObject({ content: 'propio', pq: true });
  });
});

describe('pq-bridge, layer off', () => {
  it('sends exactly what it is given and passes plain messages through untouched', async () => {
    const br = await load('0');
    const ca = makeClient(A, instA, B);
    expect(await br.pqOutgoing(ca, ca.dm, 'hola')).toEqual({ pre: [], content: 'hola' });
    expect(await br.pqControlFor(ca, ca.dm)).toBeNull();
    const plain = msg(B, 'hola');
    expect(await br.pqTransform(ca, plain)).toBe(plain);
    const list = [msg(B, 'a'), msg(A, 'b')];
    expect(await br.pqTransformList(ca, list)).toBe(list);
  });

  it('still never shows the layer’s JSON', async () => {
    const br = await load('0');
    const ca = makeClient(A, instA, B);
    const prekey = '{"type":"hl.pq_prekey","version":1}';
    expect(await br.pqTransform(ca, msg(B, prekey))).toBeNull();
    const env = '{"type":"hl.pq","version":1,"from":"x","epoch":1,"i":0,"ct":"AAAA"}';
    const shown = await br.pqTransform(ca, msg(B, env));
    expect(shown?.content).not.toContain('hl.pq');
  });
});

describe('wiring in lib/xmtp/client.ts', () => {
  const src = fs.readFileSync('lib/xmtp/client.ts', 'utf8');
  it('seals only DMs and never signals, and remembers the plaintext under the real id', () => {
    expect(src).toMatch(/const pq = ephemeral \? \{ pre: \[\] as string\[\], content, plain: undefined \} : await pqOutgoing\(client, dm, content\);/);
    expect(src).toMatch(/sentId = await withTimeout<string>\(dm\.sendOptimistic\(pq\.content\)/);
    expect(src).toMatch(/await pqAfterSend\(client, String\(dm\?\.id \?\? ''\), sentId, pq\.plain\);/);
    // The group branch returns before the DM path, so groups are never sealed.
    expect(src.indexOf('return sendGroupMessage(client')).toBeLessThan(src.indexOf('await pqOutgoing(client, dm, content)'));
  });
  it('every read path goes through the layer', () => {
    expect(src).toMatch(/return pqTransformList\(client, await getMessagesRaw\(client, peerAddress\)\);/);
    expect(src).toMatch(/return client \? pqTransformList\(client, raw\) : raw;/);
    expect(src).toMatch(/const shown = await pqTransform\(client, message as any\);\s+if \(shown\) yield shown;/);
  });
});

describe('notices', () => {
  it('are given in every language of the app, never as the envelope', async () => {
    const br = await load('0');
    for (const l of ['en', 'es', 'de', 'ru', 'zh']) {
      for (const r of ['no-session', 'wrong-sender', 'auth']) {
        const t = br.pqNotice(r, l);
        expect(t.length).toBeGreaterThan(10);
        expect(t).not.toContain('{');
      }
    }
    expect(br.pqNotice('no-session', 'es')).toBe('Mensaje post-cuántico no disponible en este dispositivo.');
    expect(br.pqNotice('auth', 'fr')).toBe(br.pqNotice('auth', 'en'));
  });
});
