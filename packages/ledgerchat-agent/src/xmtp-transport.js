// The real transport: XMTP SDK 8 (Node) against Ledger Chat's own XMTP backend.
// Loaded lazily so the tests and `--help` never load the native library.
//
// What it does: one client for the agent's own identity; one DM with the owner (looked up before it is created);
// a stream of that DM only, reopened with backoff when it closes or fails. A message counts as the owner's only
// when its sender inbox is the inbox the backend names for the owner's address. Everything else is reported as
// not-from-owner and dropped by the bridge.
//
// Nothing is lost while the agent is off or the stream is down: every time the stream (re)opens, the DM is
// synced and the messages sent since the bridge's catch-up point are delivered first. The bridge handles
// each message id once, so the overlap between the fetched page and the live stream is harmless.
import { mkdirSync } from 'node:fs';
import { VERSION } from './version.js';

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/** Missed messages fetched per (re)connect. More than this while offline: the oldest are skipped, and logged. */
export const CATCH_UP_LIMIT = 200;
/** Pages read per catch-up: up to 2,000 missed messages. */
export const CATCH_UP_PAGES = 10;

export function sentAtMs(m) {
  try {
    const ns = m?.sentAt?.ns;
    if (typeof ns === 'bigint') return Number(ns / 1_000_000n);
    const d = m?.sentAt?.date ?? m?.sentAt;
    const t = d instanceof Date ? d.getTime() : Number(d);
    return Number.isFinite(t) ? t : undefined;
  } catch { return undefined; }
}

/** A message's sent time in nanoseconds, as a bigint, or null. */
export function sentAtNs(m) {
  try {
    const ns = m?.sentAt?.ns;
    if (typeof ns === 'bigint') return ns;
    const ms = sentAtMs(m);
    return Number.isFinite(ms) ? BigInt(Math.floor(ms)) * 1_000_000n : null;
  } catch { return null; }
}

/**
 * The SDK makes the label a folder name, so it must be one path segment ("storage label must name one
 * directory"). 0.2.0 used "ledgerchat-agent:<address>", which the SDK refuses: no client could start.
 */
export function storageLabel(address) {
  return `ledgerchat-agent-${String(address).toLowerCase().replace(/[^0-9a-z]/g, '')}`;
}

/**
 * The number an inbox id is derived with. The XMTP Labs SDK uses 1 and SDK 8 uses 0 unless told
 * otherwise: without this the agent would have a different inbox on each network. Never change it.
 */
export const INBOX_NONCE = 1n;

export class XmtpTransport {
  #client = null;
  #dm = null;
  #ownerInbox = null;
  #abort = null;
  #address = null;
  #stream = null;
  #loop = null;
  #health = { state: 'stopped', since: null, lastError: null, reconnects: 0, caughtUp: 0 };

  constructor({ cfg, keyBytes, credentials, appVersion = `ledgerchat-agent/${VERSION}`, sdk = null, log = () => {}, backoff = BACKOFF_MS, sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); }) }) {
    this.cfg = cfg;
    this.keyBytes = keyBytes;
    this.credentials = credentials;
    this.appVersion = appVersion;
    this.sdkOverride = sdk;
    this.log = log;
    this.backoff = backoff;
    this.sleep = sleep;
  }

  address() { return this.#address; }

  /** For status: is the stream live, since when, and the last thing that went wrong. */
  health() { return { ...this.#health }; }

  #setHealth(patch) { this.#health = { ...this.#health, ...patch }; }

  /** A failure inside the XMTP library can hide why Ledger Chat refused the credential; say why. */
  #explain(e) {
    const c = this.credentials?.lastError;
    return c ? c : e;
  }

  async #connect(sdk) {
    const { signer, identity } = await this.identity();
    this.#address = String(identity.identifier).toLowerCase();
    mkdirSync(this.cfg.dbDir, { recursive: true, mode: 0o700 });
    try {
      return await sdk.Client.create(signer, {
        backend: { url: this.cfg.backendUrl, appVersion: this.appVersion, credentials: this.credentials },
        storage: { location: { directory: this.cfg.dbDir }, label: storageLabel(this.#address) },
        deviceSync: false,
        registration: { nonce: INBOX_NONCE },
      });
    } catch (e) {
      throw this.#explain(e);
    }
  }

  /** For doctor: connect, look the owner up, disconnect. Opens no conversation and sends nothing. */
  async probe() {
    const sdk = await this.#sdk();
    const client = await this.#connect(sdk);
    try {
      const ownerInbox = await client.inboxIdFor({ identifier: this.cfg.owner, kind: 'ethereum' });
      return { address: this.#address, ownerHasInbox: Boolean(ownerInbox) };
    } catch (e) {
      throw this.#explain(e);
    } finally {
      await client.end?.().catch?.(() => {});
    }
  }

  async #sdk() { return this.sdkOverride ?? import('@xmtp/node-sdk'); }

  async identity() {
    const sdk = await this.#sdk();
    const signer = await sdk.localSignerFromPrivateKey(this.keyBytes);
    const id = await signer.identity();
    return { signer, identity: id };
  }

  async start(onMessage, { since = null } = {}) {
    const sdk = await this.#sdk();
    this.#setHealth({ state: 'connecting', lastError: null });
    let client;
    try {
      client = await this.#connect(sdk);
    } catch (e) {
      this.#setHealth({ state: 'stopped', lastError: e?.message ?? String(e) });
      throw e;
    }
    try {
      const owner = { identifier: this.cfg.owner, kind: 'ethereum' };
      const ownerInbox = await client.inboxIdFor(owner);
      if (!ownerInbox) throw new Error(`The owner ${this.cfg.owner} has no inbox on ${this.cfg.backendUrl} yet. Open Ledger Chat once with that account on this backend.`);
      const dm = (await client.conversations.getDmByIdentity(owner)) ?? (await client.conversations.createDm(owner));
      this.#client = client;
      this.#ownerInbox = ownerInbox;
      this.#dm = dm;
    } catch (e) {
      await client.end?.().catch(() => {});
      const err = this.#explain(e);
      this.#setHealth({ state: 'stopped', lastError: err?.message ?? String(err) });
      throw err;
    }
    this.#sdkRef = sdk;
    this.#since = typeof since === 'function' ? since : () => (Number.isFinite(since) ? since : Date.now());
    this.#abort = new AbortController();
    this.#loop = this.#run(onMessage, this.#abort.signal);
  }

  #sdkRef = null;
  #since = () => Date.now();

  #deliver(m, onMessage) {
    if (m.senderInboxId === this.#client?.inboxId) return false;
    const kind = m.content?.kind;
    if (kind !== 'text' && kind !== 'markdown') return false;
    onMessage({ id: m.id, fromOwner: m.senderInboxId === this.#ownerInbox, text: m.content.value, sentAt: sentAtMs(m) });
    return true;
  }

  /** Messages sent while the agent was off or the stream was down, oldest first. */
  async #catchUp(onMessage) {
    const fromMs = Math.max(0, Math.floor(this.#since()));
    await this.#dm.sync?.();
    if (typeof this.#dm.messages !== 'function') return 0;
    const Ts = this.#sdkRef?.Timestamp;
    let ns = BigInt(fromMs) * 1_000_000n;
    let n = 0;
    for (let page = 0; page < CATCH_UP_PAGES; page++) {
      const list = await this.#dm.messages({ sentAfter: Ts ? new Ts(ns) : { ns }, direction: 'ascending', limit: CATCH_UP_LIMIT });
      for (const m of list) if (this.#deliver(m, onMessage)) n++;
      if (list.length < CATCH_UP_LIMIT) return n;
      // The next page starts at the last message read (the bridge handles each id once), and must move on.
      const last = sentAtNs(list.at(-1));
      if (last === null || last - 1n <= ns) break;
      ns = last - 1n;
    }
    this.log(`xmtp catch-up: more than ${CATCH_UP_LIMIT * CATCH_UP_PAGES} messages since ${new Date(fromMs).toISOString()}; the newest ones after that were not read`);
    return n;
  }

  async #run(onMessage, signal) {
    let failures = 0;
    let first = true;
    while (!signal.aborted) {
      let delivered = false;
      try {
        // Open the stream before fetching, so nothing sent in between falls into a gap.
        this.#stream = this.#dm.streamMessages({
          signal,
          onConnectionStateChange: (_prev, cur) => this.log(`xmtp stream: ${JSON.stringify(cur)}`),
        });
        try {
          const n = await this.#catchUp(onMessage);
          if (n) this.log(`xmtp catch-up: ${n} message(s) delivered`);
          this.#setHealth({ caughtUp: this.#health.caughtUp + n });
        } catch (e) {
          if (signal.aborted) break;
          this.log(`xmtp catch-up failed: ${e?.message ?? e}; live messages still arrive`);
        }
        this.#setHealth({ state: 'live', since: new Date().toISOString(), ...(first ? {} : { reconnects: this.#health.reconnects + 1 }) });
        first = false;
        for await (const m of this.#stream) {
          delivered = true;
          failures = 0;
          this.#deliver(m, onMessage);
        }
        if (!signal.aborted) this.log('xmtp stream ended; reopening');
      } catch (e) {
        if (signal.aborted) break;
        this.#setHealth({ lastError: e?.message ?? String(e) });
        this.log(`xmtp stream error: ${e?.message ?? e}; reopening`);
      } finally {
        await this.#stream?.end?.().catch?.(() => {});
        this.#stream = null;
      }
      if (signal.aborted) break;
      if (!delivered) failures++;
      this.#setHealth({ state: 'reconnecting' });
      await this.sleep(this.backoff[Math.min(failures, this.backoff.length - 1)], signal);
    }
  }

  async send(text, idempotencyKey) {
    if (!this.#dm) throw new Error('Not connected.');
    return this.#dm.sendText(text, { idempotencyKey, shouldPush: true });
  }

  async stop() {
    this.#abort?.abort();
    await this.#stream?.end?.().catch?.(() => {});
    // The SDK ends the stream on abort; never let a stuck stream keep the process from exiting.
    await Promise.race([this.#loop?.catch(() => {}), new Promise((r) => { const t = setTimeout(r, 2000); t.unref?.(); })]);
    await this.#client?.end?.();
    this.#client = null;
    this.#dm = null;
    this.#loop = null;
    this.#setHealth({ state: 'stopped' });
  }
}
