// @vitest-environment jsdom
/**
 * C1-013: in a group too, a message is sent when the network has it (lib/xmtp/groups.ts with settle.ts). With the real SDK:
 * node scripts/xmtp/every-message.mjs 250 9 group
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@xmtp/browser-sdk', () => ({ Client: { canMessage: async () => new Map() } }));
const GROUP = 'ab'.repeat(16), ME = 'inbox-me';

/** A group whose engine gives up on a message when the connection goes as it leaves. */
function engine() {
  let n = 0;
  const net = { well: true, out: [] as string[] };
  const messages = new Map<string, any>();
  const online = () => { if (!net.well) throw new Error('API error: no network'); };
  const group: any = {
    id: GROUP, sync: async () => online(), isActive: async () => true, addMembers: async () => {},
    messages: async () => [...messages.values()],
    sendOptimistic: vi.fn(async (content: string) => { const id = (++n).toString(16).padStart(32, '0'); messages.set(id, { id, conversationId: GROUP, content, senderInboxId: ME, sentAtNs: BigInt(n) * 1_000_000_000n, deliveryStatus: 'unpublished' }); return id; }),
    publishMessages: vi.fn(async () => {
      let dead = false;
      for (const m of messages.values()) if (m.deliveryStatus === 'unpublished') {
        if (!net.well) m.dead = true;
        if (m.dead) { dead = true; continue; }
        m.deliveryStatus = 'published'; net.out.push(m.content);
      }
      if (dead) throw new Error('Sync failed to wait for intent');
    }),
  };
  const client: any = { inboxId: ME, conversations: { sync: async () => online(), syncAll: async () => online(), getConversationById: async () => group, listGroups: async () => [group], getMessageById: async (id: string) => messages.get(id) } };
  return { net, messages, group, client };
}
const load = async () => { vi.resetModules(); return { ...(await import('@/lib/xmtp/groups')), ...(await import('@/lib/xmtp/settle')), waits: (await import('@/lib/xmtp/client')).waitsToPublish }; };
const words = (out: string[]) => out.filter((c) => !c.startsWith('__'));
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); return () => { vi.useRealTimers(); }; });

describe('a message to a group', () => {
  it('that the engine gave up on goes out when the network is back, once, and until then it waits', async () => {
    const { sendGroupMessage, getGroupMessages, waits } = await load(), e = engine();
    e.net.well = false;
    const sent = sendGroupMessage(e.client, GROUP, 'hola a todos');
    await vi.advanceTimersByTimeAsync(60_000);
    await sent;
    expect(waits(e.client, GROUP)).toBe(true);
    e.net.well = true;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(words(e.net.out)).toEqual(['hola a todos']);
    expect(waits(e.client, GROUP)).toBe(false);
    // The one that was left behind is not shown next to it.
    vi.useRealTimers();
    expect((await getGroupMessages(e.client, GROUP)).map((m: any) => m.content)).toEqual(['hola a todos']);
  });

  it('that is out is not held back because of another one', async () => {
    const { sendGroupMessage, waits } = await load(), e = engine();
    e.messages.get(await e.group.sendOptimistic('perdido')).dead = true;
    const sent = sendGroupMessage(e.client, GROUP, 'hola');
    await vi.advanceTimersByTimeAsync(5_000);
    await sent;
    expect(words(e.net.out)).toEqual(['hola']);
    expect(waits(e.client, GROUP)).toBe(false);
  });

  it('a member cannot make the message of another one go away with a note', async () => {
    const { getGroupMessages, MOVED_PREFIX } = await load(), e = engine();
    vi.useRealTimers();
    const mine = await e.group.sendOptimistic('pago el viernes');
    for (const [id, content] of [['c'.repeat(32), 'pago el viernes'], ['d'.repeat(32), `${MOVED_PREFIX}${mine}>${'c'.repeat(32)}`]]) e.messages.set(id, { id, conversationId: GROUP, content, senderInboxId: 'inbox-bad', sentAtNs: 10n ** 12n, deliveryStatus: 'published' });
    expect((await getGroupMessages(e.client, GROUP)).map((m: any) => [m.senderInboxId, m.content])).toEqual([[ME, 'pago el viernes'], ['inbox-bad', 'pago el viernes']]);
  });

  it('one that comes in while the ones before go out is not forgotten', async () => {
    const { sendGroupMessage, waits } = await load(), e = engine();
    e.net.well = false;
    const a = sendGroupMessage(e.client, GROUP, 'uno'); await vi.advanceTimersByTimeAsync(60_000); await a;
    // The network is back, slowly; "dos" is given up on while "uno" is being asked for.
    let open!: () => void; const gate = new Promise<void>((r) => { open = r; });
    const sync = e.client.conversations.sync; e.client.conversations.sync = async () => { await gate; return sync(); };
    e.net.well = true;
    await vi.advanceTimersByTimeAsync(35_000); // the retry of "uno" is waiting for the network to answer
    e.net.well = false;
    const b = sendGroupMessage(e.client, GROUP, 'dos'); await vi.advanceTimersByTimeAsync(60_000); await b;
    e.net.well = true; open();
    await vi.advanceTimersByTimeAsync(240_000);
    expect(words(e.net.out).sort()).toEqual(['dos', 'uno']);
    expect(waits(e.client, GROUP)).toBe(false);
  });

  it('that ran out of retries goes out when the network comes back, or with Retry', async () => {
    const { sendGroupMessage, waits, retryGroupsGaveUp } = await load(), e = engine();
    e.net.well = false;
    const sent = sendGroupMessage(e.client, GROUP, 'hola a todos'); await vi.advanceTimersByTimeAsync(60_000); await sent;
    await vi.advanceTimersByTimeAsync(4 * 3600_000); // every retry has run out
    expect(waits(e.client, GROUP)).toBe(true);
    e.net.well = true;
    expect(retryGroupsGaveUp()).toBe(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(words(e.net.out)).toEqual(['hola a todos']);
    expect(waits(e.client, GROUP)).toBe(false);
  });
});
