/**
 * lib/calls/call-notification.ts: design 291, the system alert of an incoming call (wave 84, ficha
 * docs/plan/fichas/290-solo-el-nombre.md).
 *
 * While the page is hidden, a ringing call shows an operating-system alert. Its words follow the
 * same three choices as message alerts (lib/privacy/defaults.ts callNotification). Through the
 * service worker it carries one button, «Decline», which declines the call exactly as the call
 * screen's button does; tapping the alert brings Ledger Chat to the front with the call ringing.
 * Answering from the alert is not offered: the microphone and the camera are asked for within the
 * tap on «Answer» in the app (answerCall, the Android fix).
 *
 * The worker (public/sw.js) passes «Decline» back to the open pages as a CALL_ACTION message; the
 * chat decides here which call, if any, it declines. Nothing leaves the device: the alert is drawn by
 * this browser, not sent through a server.
 */

/** One alert for a call at a time: the next replaces it. */
export const CALL_NOTE_TAG = 'ledger-call';

/** The message the service worker posts to the pages when «Decline» is tapped on the alert. */
export const CALL_ACTION_MESSAGE = 'CALL_ACTION';

export interface CallNoteData {
  kind: 'call';
  /** The caller's address, lower case, or '' when the page did not know it. */
  peer: string;
}

const lc = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** The options of the alert drawn through the service worker. */
export function callNoteOptions(body: string, peer: string | null | undefined, declineLabel: string) {
  const data: CallNoteData = { kind: 'call', peer: lc(peer) };
  return {
    body,
    tag: CALL_NOTE_TAG,
    requireInteraction: true,
    icon: '/icon-192.png',
    badge: '/favicon-32x32.png',
    data,
    actions: [{ action: 'decline', title: declineLabel }],
  };
}

/** A CALL_ACTION message from the worker, or null for anything else. */
export function parseCallAction(data: unknown): { action: 'decline'; peer: string } | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.type !== CALL_ACTION_MESSAGE || d.action !== 'decline') return null;
  return { action: 'decline', peer: lc(d.peer) };
}

/**
 * Which call «Decline» on the alert declines: the call waiting during a live call (design 175) when
 * it is that person's, else the call ringing when it is that person's, else none (the call stopped
 * ringing, or the alert was another person's). An alert without an address matches only a ringing
 * call whose caller is not known either.
 */
export function callActionTarget(
  peer: string,
  now: { waitingPeer?: string | null; ringingPeer?: string | null; ringing: boolean },
): 'waiting' | 'ringing' | null {
  const p = lc(peer);
  const waiting = lc(now.waitingPeer);
  const ringing = lc(now.ringingPeer);
  if (waiting && p === waiting) return 'waiting';
  if (now.ringing && p === ringing) return 'ringing';
  return null;
}

/**
 * What closes the alert; it works even before the alert has been shown. `detach` forgets it without
 * closing it, for an alert that the next one replaces (the same tag): closing it could close the new one.
 */
export interface CallNoteHandle { close(): void; detach(): void }

interface NoteEnv {
  getRegistration?: () => Promise<{ showNotification(title: string, o: object): Promise<void>; getNotifications?(f: { tag: string }): Promise<{ close(): void }[]> } | undefined | null>;
  /** The page's own Notification, used when there is no worker or it cannot show the alert. */
  pageNotification?: (title: string, o: { body: string; tag: string; requireInteraction: boolean; icon: string }) => { close(): void; onclick: unknown };
  focus?: () => void;
}

/**
 * Shows the call alert through the service worker (with «Decline») or, failing that, as the page's
 * own alert (without buttons, as before). Returns at once; closing before it is shown closes it as
 * soon as it appears.
 */
export function openCallNotification(title: string, body: string, peer: string | null | undefined, declineLabel: string, env: NoteEnv): CallNoteHandle {
  let closed = false;
  let detached = false;
  let close: () => void = () => {};
  const handle: CallNoteHandle = { close: () => { closed = true; close(); }, detach: () => { closed = true; detached = true; close = () => {}; } };
  const fallback = () => {
    if (closed || !env.pageNotification) return;
    try {
      const n = env.pageNotification(title, { body, tag: CALL_NOTE_TAG, requireInteraction: true, icon: '/favicon.ico' });
      n.onclick = () => { try { env.focus?.(); } catch { /* the alert still closes */ } n.close(); };
      close = () => n.close();
    } catch { /* a browser without notifications still rings in the page */ }
  };
  const viaWorker = async () => {
    const reg = env.getRegistration ? await env.getRegistration() : null;
    if (!reg || typeof reg.showNotification !== 'function') return false;
    if (closed) return true;
    await reg.showNotification(title, callNoteOptions(body, peer, declineLabel));
    const shut = () => {
      void Promise.resolve(reg.getNotifications?.({ tag: CALL_NOTE_TAG }))
        .then((ns) => { for (const n of ns ?? []) { try { n.close(); } catch { /* already gone */ } } })
        .catch(() => {});
    };
    if (closed) { if (!detached) shut(); return true; }
    close = shut;
    return true;
  };
  void viaWorker().then((shown) => { if (!shown) fallback(); }, () => fallback());
  return handle;
}
