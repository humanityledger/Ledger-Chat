// The real transport: XMTP SDK 8 (Node) against Ledger Chat's own XMTP backend.
// Loaded lazily so the tests and `--help` never load the native library.
//
// What it does: one client for the agent's own identity; one DM with the owner (looked up before it is created);
// a stream of that DM only, reopened with backoff when it closes or fails. A message counts as the owner's only
// when its sender inbox is the inbox the backend names for the owner's address. Everything else is reported as
// not-from-owner and dropped by the bridge.
import { mkdirSync } from 'node:fs';

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

export function sentAtMs(m) {
  try {
    const ns = m?.sentAt?.ns;
    if (typeof ns === 'bigint') return Number(ns / 1_000_000n);
    const d = m?.sentAt?.date ?? m?.sentAt;
    const t = d instanceof Date ? d.getTime() : Number(d);
    return Number.isFinite(t) ? t : undefined;
  } catch { return undefined; }
}

export class XmtpTransport {
  #client = null;
  #dm = null;
  #ownerInbox = null;
  #abort = null;
  #address = null;
  #stream = null;
  #loop = null;

  constructor({ cfg, keyBytes, credentials, appVersion = 'ledgerchat-agent/0.2.0', sdk = null, log = () => {}, backoff = BACKOFF_MS, sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); }) }) {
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

  async #sdk() { return this.sdkOverride ?? import('@xmtp/node-sdk'); }

  async identity() {
    const sdk = await this.#sdk();
    const signer = await sdk.localSignerFromPrivateKey(this.keyBytes);
    const id = await signer.identity();
    return { signer, identity: id };
  }

  async start(onMessage) {
    const sdk = await this.#sdk();
    const { signer, identity } = await this.identity();
    this.#address = String(identity.identifier).toLowerCase();
    mkdirSync(this.cfg.dbDir, { recursive: true, mode: 0o700 });
    const client = await sdk.Client.create(signer, {
      backend: { url: this.cfg.backendUrl, appVersion: this.appVersion, credentials: this.credentials },
      storage: { location: { directory: this.cfg.dbDir }, label: `ledgerchat-agent:${this.#address}` },
      deviceSync: false,
    });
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
      throw e;
    }
    this.#abort = new AbortController();
    this.#loop = this.#run(onMessage, this.#abort.signal);
  }

  async #run(onMessage, signal) {
    const self = this.#client.inboxId;
    let failures = 0;
    while (!signal.aborted) {
      let delivered = false;
      try {
        this.#stream = this.#dm.streamMessages({
          signal,
          onConnectionStateChange: (_prev, cur) => this.log(`xmtp stream: ${JSON.stringify(cur)}`),
        });
        for await (const m of this.#stream) {
          delivered = true;
          failures = 0;
          if (m.senderInboxId === self) continue;
          const kind = m.content?.kind;
          if (kind !== 'text' && kind !== 'markdown') continue;
          onMessage({ id: m.id, fromOwner: m.senderInboxId === this.#ownerInbox, text: m.content.value, sentAt: sentAtMs(m) });
        }
        if (!signal.aborted) this.log('xmtp stream ended; reopening');
      } catch (e) {
        if (signal.aborted) break;
        this.log(`xmtp stream error: ${e?.message ?? e}; reopening`);
      } finally {
        await this.#stream?.end?.().catch?.(() => {});
        this.#stream = null;
      }
      if (signal.aborted) break;
      if (!delivered) failures++;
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
  }
}
