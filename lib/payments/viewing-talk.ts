/**
 * lib/payments/viewing-talk.ts (browser): G7 v3 inside a chat (docs/aztec/G7_V3_IVSK_POSSESSION.md).
 *
 * G7 v2 shows that a contact controls an address. It does not show that they can read what arrives there. So the
 * device that is going to pay asks, hidden in the same encrypted chat, and the contact's device answers by itself while
 * its private wallet is open: nobody taps anything.
 *
 *   A → B  the challenge (ivsk-challenge.ts), with the signed announcement that B once made for A
 *   B → A  the answer, a hash that only the holder of the viewing key can make
 *
 * B answers only when the announcement in the question is its own, for that person and this network. Without that rule
 * anybody who knows an address could go from chat to chat asking "is this yours?" and learn who owns it.
 */
import { runGroupSerial } from '@/lib/xmtp/groups';
import { PEER_BINDING_EVENT } from './address-request';
import { IVSK_POP_ENABLED, IVSK_POP_SCHEME, IVSK_POP_TTL_MS, checkAnswer, makeChallenge, type IvskChallenge } from '@/lib/aztec/ivsk-challenge';
import {
  heldProof, localStoragePeerBindingStore, parseAnnouncement, rememberViewing, sdkBindingCrypto, verifyAddressProof, viewingContext, viewingShown,
  type AztecAddressAnnouncementV2, type BindingCrypto, type BindingNetworkContext, type PeerBindingStore,
} from '@/lib/aztec/peer-binding';
import { ANSWER_SIGNAL, ASK_SIGNAL } from './viewing-signals';

/** Without anybody waiting to pay, a contact is asked once a day at most. */
export const AGAIN_MS = 86_400_000;
/** The contact has just shared their address, so their wallet is open: this is the moment to ask. */
export const JUST_SHARED_MS = 3 * 60_000;
/** Each question costs this device some work: a person gets five a minute, enough for all their devices. */
export const PER_MINUTE = 5;
const MAX_ASK = 6_000;
const MAX_HELD = 20;
const ASKED = (peer: string) => `asked:${peer}`;

export interface TalkWallet {
  /** This person's address, or null while the private wallet is closed. */
  address(): string | null;
  net(): BindingNetworkContext;
  answer(ch: IvskChallenge, signerInboxId: string, recipientInboxId: string): Promise<string>;
  /** Runs `fn` each time the wallet changes; gives how to stop. */
  watch(fn: () => void): () => void;
}
export interface TalkDeps {
  store: PeerBindingStore;
  crypto(): Promise<BindingCrypto>;
  ivpk(publicKeys: string): Promise<{ x: bigint; y: bigint }>;
  wallet(): Promise<TalkWallet>;
  changed(peer: string): void;
  now(): number;
}

const browser: TalkDeps = {
  store: localStoragePeerBindingStore(),
  crypto: () => sdkBindingCrypto(),
  ivpk: async (keys) => (await import('@/lib/aztec/ivsk-sdk')).ivpkFromPublicKeys(keys),
  wallet: async () => {
    const w = (await import('@/lib/aztec/wallet/client')).getPrivateWallet();
    return {
      address: () => (w.state.phase === 'ready' && w.state.aztecAddress ? w.state.aztecAddress : null),
      net: () => w.bindingContext(),
      answer: (ch, me, them) => w.answerIvskChallenge(ch, me, them),
      watch: (fn) => w.subscribe(fn),
    };
  },
  changed: (peerInboxId) => { window.dispatchEvent(new CustomEvent(PEER_BINDING_EVENT, { detail: { peerInboxId } })); },
  now: () => Date.now(),
};

interface Asked { ch: IvskChallenge; secret: bigint; at: number }
interface Held { client: unknown; ch: IvskChallenge; ann: AztecAddressAnnouncementV2 }
export type AskResult = 'off' | 'no-proof' | 'shown' | 'waiting' | 'later' | 'no-chat' | 'asked';

const inboxOf = (client: any): string => String(client?.inboxId ?? '');
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function post(client: any, peer: string, text: string): Promise<boolean> {
  const dm = await client?.conversations?.getDmByInboxId?.(peer).catch(() => null);
  if (!dm?.id) return false;
  await runGroupSerial(String(dm.id), () => Promise.resolve(dm.send(text)));
  return true;
}

function unpackAsk(content: string): { ch: IvskChallenge; ann: AztecAddressAnnouncementV2 } | null {
  if (content.length > MAX_ASK) return null;
  try {
    const { ch, ann } = JSON.parse(content.slice(ASK_SIGNAL.length));
    const a = parseAnnouncement(JSON.stringify(ann)); // the same size and shape as when it came by itself
    const e = ch?.ephemeral;
    if (a?.version !== 2 || ch?.scheme !== IVSK_POP_SCHEME || typeof ch.expiresAt !== 'number') return null;
    if (![ch.context, ch.nonce, e?.x, e?.y].every((v) => typeof v === 'string')) return null;
    return { ann: a, ch: { scheme: IVSK_POP_SCHEME, context: ch.context, ephemeral: { x: e.x, y: e.y }, nonce: ch.nonce, expiresAt: ch.expiresAt } };
  } catch { return null; }
}
function unpackAnswer(content: string): { nonce: string; answer: string } | null {
  try {
    const [nonce, answer] = JSON.parse(content.slice(ANSWER_SIGNAL.length, 400));
    return typeof nonce === 'string' && typeof answer === 'string' ? { nonce, answer } : null;
  } catch { return null; }
}

/** One device's side of the conversation. The page has one (below); the tests make two and let them talk. */
export function viewingTalk(d: TalkDeps = browser) {
  const asked = new Map<string, Asked>(); // in memory: an answer to a question from before a reload is asked again
  const shared = new Map<string, number>();
  const held = new Map<string, Held>();
  const questions = new Map<string, { nonce: string; at: number }[]>(); // of the last minute, by person
  const asking = new Set<string>();
  let stopWatching: (() => void) | null = null;

  /** Asks a contact's device, if there is something to ask. `urgent`: a payment waits for it. */
  async function ask(client: unknown, peer: string, urgent = false): Promise<AskResult> {
    const me = inboxOf(client);
    if (!IVSK_POP_ENABLED()) return 'off';
    if (!me || !peer || same(me, peer)) return 'no-chat';
    if (asking.has(peer)) return 'waiting';
    asking.add(peer);
    try {
      const w = await d.wallet();
      const proof = await heldProof(d.store, peer, me, await d.crypto(), w.net());
      const context = proof.ok ? viewingContext(proof.ann) : null;
      if (!proof.ok || !context) return 'no-proof';
      if (await viewingShown(d.store, peer, proof.ann)) return 'shown';
      const before = asked.get(peer);
      const sharedAt = shared.get(peer) ?? -Infinity;
      // Shared again after the question: their device may have lost it (a page loaded again), so it is asked anew.
      if (before && before.ch.context === context && before.ch.expiresAt > d.now() && before.at >= sharedAt) return 'waiting';
      const last = Number(await d.store.get(ASKED(peer))) || 0;
      const justShared = d.now() - sharedAt < JUST_SHARED_MS;
      if (!urgent && !justShared && d.now() - last < AGAIN_MS) return 'later';
      const { challenge, secret } = makeChallenge(context, d.now());
      asked.set(peer, { ch: challenge, secret, at: d.now() }); // before it is sent: the answer can be quicker than the return of send
      const sent = await post(client, peer, ASK_SIGNAL + JSON.stringify({ ch: challenge, ann: proof.ann })).catch(() => false);
      if (!sent) { asked.delete(peer); return 'no-chat'; }
      await d.store.set(ASKED(peer), String(d.now()));
      return 'asked';
    } finally { asking.delete(peer); }
  }

  /** Answers a question about this person's own address, or keeps it until their wallet is open. */
  async function answer(client: unknown, from: string, q: { ch: IvskChallenge; ann: AztecAddressAnnouncementV2 }): Promise<'answered' | 'held' | 'ignored'> {
    const me = inboxOf(client);
    const left = q.ch.expiresAt - d.now();
    if (!me || left <= 0 || left > IVSK_POP_TTL_MS) return 'ignored';
    const w = await d.wallet();
    const mine = w.address();
    if (!mine) {
      held.delete(from);
      held.set(from, { client, ch: q.ch, ann: q.ann });
      for (const k of held.keys()) { if (held.size <= MAX_HELD) break; held.delete(k); }
      stopWatching ??= w.watch(() => { if (w.address()) void retry(); });
      return 'held';
    }
    const recent = (questions.get(from) ?? []).filter((x) => d.now() - x.at < 60_000);
    if (!same(q.ann.address, mine) || recent.length >= PER_MINUTE || recent.some((x) => x.nonce === q.ch.nonce)) return 'ignored';
    questions.set(from, [...recent, { nonce: q.ch.nonce, at: d.now() }]);
    // Only for whoever this person gave this address to, in this chat.
    const own = await verifyAddressProof(q.ann, { senderInboxId: me, selfInboxId: from, network: w.net().network, requireNetwork: true }, await d.crypto());
    if (!own.ok) return 'ignored';
    const a = await w.answer(q.ch, q.ann.proof.signerInboxId, q.ann.proof.recipientInboxId).catch(() => null);
    return a && (await post(client, from, ANSWER_SIGNAL + JSON.stringify([q.ch.nonce, a]))) ? 'answered' : 'ignored';
  }
  async function retry(): Promise<void> {
    const all = [...held];
    held.clear();
    stopWatching?.(); stopWatching = null;
    for (const [from, h] of all) await answer(h.client, from, h).catch(() => {});
  }

  /** Checks what a contact answered. Only the device that asked has what it takes. */
  async function check(client: unknown, from: string, a: { nonce: string; answer: string }): Promise<'shown' | 'refused' | 'ignored'> {
    const q = asked.get(from);
    if (!q || q.ch.nonce !== a.nonce) return 'ignored';
    const proof = await heldProof(d.store, from, inboxOf(client), await d.crypto(), (await d.wallet()).net());
    // The address may have changed since it was asked: the answer is for the other one.
    if (!proof.ok || viewingContext(proof.ann) !== q.ch.context) return 'ignored';
    const ok = await checkAnswer(q.ch, q.secret, await d.ivpk(proof.ann.proof.publicKeys), a.answer, d.now());
    if (asked.get(from) === q) asked.delete(from); // one answer for each question
    if (!ok) return 'refused';
    await rememberViewing(d.store, from, q.ch.context);
    d.changed(from);
    return 'shown';
  }

  /** A message of a contact, from the stream or from a chat that was just opened. */
  async function heard(client: unknown, from: string, content: unknown): Promise<string> {
    if (!IVSK_POP_ENABLED() || typeof content !== 'string' || !from || same(from, inboxOf(client))) return 'ignored';
    if (content.startsWith(ASK_SIGNAL)) { const q = unpackAsk(content); return q ? answer(client, from, q) : 'ignored'; }
    if (content.startsWith(ANSWER_SIGNAL)) { const a = unpackAnswer(content); return a ? check(client, from, a) : 'ignored'; }
    shared.set(from, d.now()); // an announcement: its card checks and saves it, and then says so (PEER_BINDING_EVENT)
    return 'noted';
  }

  /** A chat was opened: what was asked or answered while this was closed. */
  async function opened(client: any, peer: string): Promise<void> {
    const me = inboxOf(client);
    if (!IVSK_POP_ENABLED() || !me || same(me, peer)) return;
    const dm = await client?.conversations?.getDmByInboxId?.(peer).catch(() => null);
    const last: any[] = (await dm?.messages?.({ limit: 60n, direction: 1 }).catch(() => [])) ?? []; // 1: the newest first
    const by = (who: string, what: string) => last.filter((m) => same(String(m?.senderInboxId ?? ''), who) && typeof m?.content === 'string' && m.content.startsWith(what)).map((m) => m.content as string);
    for (const a of by(peer, ANSWER_SIGNAL)) await heard(client, peer, a);
    const done = new Set(by(me, ANSWER_SIGNAL).map((a) => unpackAnswer(a)?.nonce));
    for (const q of by(peer, ASK_SIGNAL).map(unpackAsk)) if (q && !done.has(q.ch.nonce)) await answer(client, peer, q);
  }

  return { ask, heard, opened };
}

const page = viewingTalk();
export const { ask, heard, opened } = page;
