/**
 * lib/push/devices.ts (server only): the browsers where an account has notifications on, and how one is sent to all of them.
 *
 * Until 24 Dec 2026 the last browser was the only one: turning notifications on in the computer turned them off in the phone and
 * nobody was told. A browser belongs to one account, the last that asked, so on a shared computer nobody gets another person's.
 *
 * The address of a browser comes from the browser, so it is only ever contacted if it is a public one, and never for long.
 */
import { createHash } from 'node:crypto';
import { Agent, request } from 'node:https';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { assertFetchableUrl, publicOnlyLookup } from '@/lib/security/publicFetch';
import { loadWebPush } from './web-push';

export const MAX_DEVICES = 10;
/** For the whole answer, not for each silence in it. */
const LIMIT_MS = 10_000;
/** What a push service answers with is its status. A few words may follow; more than this and the line is cut. */
const MAX_ANSWER_BYTES = 16_384;
export interface Browser { endpoint: string; p256dh: string; auth: string }

export const endpointHash = (endpoint: string): string => createHash('sha256').update(endpoint, 'utf8').digest('hex');
export function isPushAddress(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || !/^https:\/\/[^\s]{8,1000}$/.test(endpoint)) return false;
  try { assertFetchableUrl(endpoint); return true; } catch { return false; }
}

/** Saves a browser, or gives it to the account that asks now. Past MAX_DEVICES the one heard from longest ago goes. */
export async function saveDevice(wallet: string, b: Browser): Promise<void> {
  const row = { walletAddress: wallet, endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth };
  const hash = endpointHash(b.endpoint);
  const before = await prisma.pushDevice.findUnique({ where: { endpointHash: hash }, select: { walletAddress: true } });
  if (before && before.walletAddress !== wallet) await prisma.pushSubscription.deleteMany({ where: { walletAddress: before.walletAddress, endpoint: b.endpoint } });
  await prisma.pushDevice.upsert({ where: { endpointHash: hash }, create: { ...row, endpointHash: hash }, update: row });
  const extra = await prisma.pushDevice.findMany({ where: { walletAddress: wallet }, orderBy: { updatedAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
  if (extra.length) await prisma.pushDevice.deleteMany({ where: { id: { in: extra.map((d) => d.id) } } });
  // The table of the version before this one, so that going back to it does not leave anybody without notifications.
  await prisma.pushSubscription.upsert({ where: { walletAddress: wallet }, create: row, update: { endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth } });
}

export async function forgetDevice(wallet: string, endpoint: string): Promise<void> {
  await prisma.pushDevice.deleteMany({ where: { endpointHash: endpointHash(endpoint), walletAddress: wallet } });
  await prisma.pushSubscription.deleteMany({ where: { walletAddress: wallet, endpoint } });
}

export const pushConfigured = (): boolean => !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;

/** One notification on its way: resolves with the status as soon as there is one, and nothing of the answer is kept. */
export function deliver(details: { endpoint: string; method: string; headers: Record<string, string | number>; body?: Buffer | string | null }, via: Agent, limitMs = LIMIT_MS): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(details.endpoint, { method: details.method, headers: details.headers, agent: via }, (res) => {
      let bytes = 0;
      res.on('data', (chunk: Buffer) => { bytes += chunk.length; if (bytes > MAX_ANSWER_BYTES) req.destroy(); });
      res.on('close', () => clearTimeout(timer));
      res.on('error', () => undefined); // cut on purpose, or by the other side: the status is already known
      resolve(res.statusCode ?? 0);
    });
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('The push service took too long'), { code: 'ETIMEDOUT' })), limitMs);
    timer.unref?.();
    req.on('error', (e) => { clearTimeout(timer); reject(e); });
    // A line that ends without an answer and without an error (a 101, for one). After an answer this changes nothing.
    req.on('close', () => { clearTimeout(timer); reject(Object.assign(new Error('The push service closed the line'), { code: 'ECONNRESET' })); });
    req.end(details.body ?? undefined);
  });
}

let agent: Agent | undefined;
/** Sends to every browser of the account, at once. One that no longer exists is forgotten; one that fails does not stop the rest. */
export async function sendToDevices(wallet: string, payload: Record<string, unknown>, options: { TTL?: number; urgency?: 'normal' | 'high' } = {}): Promise<{ devices: number; sent: number; gone: number }> {
  const none = { devices: 0, sent: 0, gone: 0 };
  if (!pushConfigured()) return none;
  const devices = await prisma.pushDevice.findMany({ where: { walletAddress: wallet }, orderBy: { updatedAt: 'desc' }, take: MAX_DEVICES, select: { endpoint: true, p256dh: true, auth: true } });
  if (!devices.length) return none;
  const push = await loadWebPush();
  push.setVapidDetails(process.env.VAPID_EMAIL || 'mailto:help@ledgerchat.org', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  agent ??= new Agent({ keepAlive: true, maxSockets: 50, lookup: publicOnlyLookup });
  const text = JSON.stringify(payload);
  const done = await Promise.all(devices.map(async (d): Promise<'sent' | 'gone' | 'failed'> => {
    if (!isPushAddress(d.endpoint)) return 'failed';
    try {
      const status = await deliver(push.generateRequestDetails({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, text, options), agent!);
      if (status >= 200 && status < 300) return 'sent';
      if (status === 404 || status === 410) { await forgetDevice(wallet, d.endpoint).catch(() => undefined); return 'gone'; }
      logger.warn('push failed', { status, reason: null, service: new URL(d.endpoint).hostname });
    } catch (e) {
      logger.warn('push failed', { status: null, reason: (e as { code?: string }).code ?? null, service: new URL(d.endpoint).hostname });
    }
    return 'failed';
  }));
  return { devices: devices.length, sent: done.filter((x) => x === 'sent').length, gone: done.filter((x) => x === 'gone').length };
}
