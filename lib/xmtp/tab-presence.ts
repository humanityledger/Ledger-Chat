/**
 * lib/xmtp/tab-presence.ts: is Ledger Chat open in another tab of this browser?
 *
 * The XMTP browser SDK keeps its database in the origin's private file system and must not be
 * used from several tabs or windows at once (XMTP browser SDK README, "Limitations"). Two tabs
 * that both run a client compete for the same conversations, and a publish can then wait on an
 * intent that never resolves ("Sync failed to wait for intent", production log of 24 Nov 2026,
 * ending in publish_gave_up). This does not block anyone: it tells the person, once, so they
 * close the other tab, and reports `multi_tab` so the server log shows how often it happens.
 *
 * Messages carry only a random tab id. No address, inbox id or message.
 */

export interface PresenceChannel {
  postMessage(msg: unknown): void;
  addEventListener(type: 'message', fn: (ev: { data: unknown }) => void): void;
  close?(): void;
}

export const TAB_PRESENCE_CHANNEL = 'ledger-xmtp-tabs-v1';

type Msg = { t: 'hello' | 'here'; from: string };

function isMsg(v: unknown): v is Msg {
  const m = v as Msg | null;
  return !!m && typeof m === 'object' && (m.t === 'hello' || m.t === 'here') && typeof m.from === 'string';
}

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * Announce this tab and answer the others. `onOtherTab` runs once, the first time another tab
 * with a running client is seen (it announced itself, or it answered this tab's announcement).
 * Returns a function that stops listening.
 */
export function watchOtherTabs(onOtherTab: () => void, opts: { channel?: PresenceChannel | null; tabId?: string } = {}): () => void {
  const tabId = opts.tabId ?? randomId();
  let channel: PresenceChannel | null = opts.channel ?? null;
  if (channel === null && opts.channel === undefined && typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(TAB_PRESENCE_CHANNEL) as unknown as PresenceChannel;
    } catch {
      channel = null;
    }
  }
  if (!channel) return () => {};
  let seen = false;
  let stopped = false;
  const ch = channel;
  ch.addEventListener('message', (ev) => {
    if (stopped || !isMsg(ev.data) || ev.data.from === tabId) return;
    if (ev.data.t === 'hello') {
      try { ch.postMessage({ t: 'here', from: tabId } satisfies Msg); } catch { /* channel closed */ }
    }
    if (!seen) {
      seen = true;
      onOtherTab();
    }
  });
  try { ch.postMessage({ t: 'hello', from: tabId } satisfies Msg); } catch { /* channel closed */ }
  return () => {
    stopped = true;
    try { ch.close?.(); } catch { /* already closed */ }
  };
}

export const OTHER_TAB_NOTICE = {
  title: 'Ledger Chat is open in another tab',
  description: 'Messages are sent from one tab at a time in this browser. Close the other Ledger Chat tab or window so your messages are delivered.',
};

/**
 * One active tab per browser, with hand-off (1 Dec 2026), as in other messengers' web apps: the
 * tab opened or chosen last runs Ledger Chat; any other tab stops and offers "Use here".
 *
 * Each tab sends a claim with the time it started (or was chosen). A tab that hears a newer claim
 * than its own (ties broken by tab id) calls `onPaused` once. `claim()` makes this tab the active
 * one again and pauses the others. Messages carry only the random tab id and a time.
 */
type LeaseMsg = { t: 'claim'; from: string; at: number };

function isLease(v: unknown): v is LeaseMsg {
  const m = v as LeaseMsg | null;
  return !!m && typeof m === 'object' && m.t === 'claim' && typeof m.from === 'string' && typeof m.at === 'number' && Number.isFinite(m.at);
}

/** True when claim `a` beats claim `b` (newer wins; equal times: the larger id wins). */
export function claimWins(a: { at: number; from: string }, b: { at: number; from: string }): boolean {
  return a.at !== b.at ? a.at > b.at : a.from > b.from;
}

export function watchTabLease(
  onPaused: () => void,
  opts: { channel?: PresenceChannel | null; tabId?: string; now?: () => number } = {},
): { claim(): void; stop(): void } {
  const tabId = opts.tabId ?? randomId();
  const now = opts.now ?? (() => Date.now());
  let channel: PresenceChannel | null = opts.channel ?? null;
  if (channel === null && opts.channel === undefined && typeof BroadcastChannel !== 'undefined') {
    try { channel = new BroadcastChannel(`${TAB_PRESENCE_CHANNEL}-lease`) as unknown as PresenceChannel; } catch { channel = null; }
  }
  if (!channel) return { claim() {}, stop() {} };
  const ch = channel;
  let mine = { at: now(), from: tabId };
  let paused = false;
  let stopped = false;
  ch.addEventListener('message', (ev) => {
    if (stopped || !isLease(ev.data) || ev.data.from === tabId) return;
    if (claimWins(ev.data, mine)) {
      if (!paused) { paused = true; onPaused(); }
    } else if (!paused) {
      // An older tab announced itself: remind it that this tab is the active one.
      try { ch.postMessage({ t: 'claim', from: tabId, at: mine.at } satisfies LeaseMsg); } catch { /* closed */ }
    }
  });
  const send = () => { try { ch.postMessage({ t: 'claim', from: tabId, at: mine.at } satisfies LeaseMsg); } catch { /* closed */ } };
  send();
  return {
    claim() { mine = { at: Math.max(now(), mine.at + 1), from: tabId }; paused = false; send(); },
    stop() { stopped = true; try { ch.close?.(); } catch { /* already closed */ } },
  };
}

/** Where a paused tab goes: a page that runs no XMTP client and offers "Use here". */
export const PAUSED_TAB_PATH = '/open-elsewhere';
