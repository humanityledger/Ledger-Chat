/**
 * lib/communities/queued-posts.ts: posts written while this device waits for a channel's encrypted
 * access. They used to live only in the tab, so a reload or a closed app lost them. They are now kept
 * on this device the same way as the channel's history (mls-history-backfill.ts): IndexedDB, AES-GCM,
 * a non-extractable key made here. Nothing is sent anywhere until the device joins the channel.
 */
import { getHistoryStore, historyKey, type HistoryStore } from './mls-history-backfill';

export interface QueuedPost { id: string; content: string; createdAt: number }
export const MAX_QUEUED = 50;

const keyOf = (wallet: string, communityId: string, groupId: string) => `${historyKey(wallet, communityId, groupId)}|queued`;
const chains = new Map<string, Promise<void>>();

/** Writes run one after another per channel, so an older list never lands on top of a newer one. */
export function saveQueuedPosts(wallet: string, communityId: string, groupId: string, posts: readonly QueuedPost[], store: HistoryStore = getHistoryStore()): Promise<void> {
  const key = keyOf(wallet, communityId, groupId);
  const list = posts.slice(-MAX_QUEUED).map((p) => ({ id: p.id, senderInboxId: '', content: p.content, createdAt: p.createdAt }));
  const next = (chains.get(key) ?? Promise.resolve()).then(() => store.save(key, list)).catch(() => {});
  chains.set(key, next);
  void next.then(() => { if (chains.get(key) === next) chains.delete(key); });
  return next;
}

export async function loadQueuedPosts(wallet: string, communityId: string, groupId: string, store: HistoryStore = getHistoryStore()): Promise<QueuedPost[]> {
  const list = await store.load(keyOf(wallet, communityId, groupId)).catch(() => []);
  return list
    .filter((m) => typeof m?.id === 'string' && typeof m?.content === 'string' && m.content.trim() !== '')
    .map((m) => ({ id: m.id, content: m.content, createdAt: Number(m.createdAt) || Date.now() }));
}

/**
 * Ids of kept posts that are already in the channel: a post of mine with the same text, not older than
 * when it was written here. Each sent post accounts for one kept post only, so writing the same thing
 * twice still sends it twice.
 */
export function alreadySent(queued: readonly QueuedLike[], mine: readonly { content: string; createdAt: number }[]): Set<string> {
  const free = [...mine];
  const out = new Set<string>();
  for (const q of queued) {
    const at = q.createdAt === undefined ? 0 : typeof q.createdAt === 'number' ? q.createdAt : Date.parse(String(q.createdAt)) || 0;
    // A minute of tolerance: the network's time and this device's clock differ a little.
    const i = free.findIndex((m) => m.content === (q.content ?? '') && m.createdAt >= at - 60_000);
    if (i >= 0) { free.splice(i, 1); out.add(q.id); }
  }
  return out;
}
type QueuedLike = { id: string; content?: string | null; createdAt?: unknown };
