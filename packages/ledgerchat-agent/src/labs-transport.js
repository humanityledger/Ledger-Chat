// Transport for the XMTP network run by XMTP Labs, which Ledger Chat's chat uses today (browser SDK 5.2.0,
// env "production"). It uses @xmtp/node-sdk 4.5.1, aliased as @xmtp/node-sdk-labs: its core (node-bindings
// 1.6.6) is the same libxmtp release as the browser SDK's (wasm-bindings 1.6.6). XMTP Labs announced that
// network's shutdown for 1 Feb 2027; LEDGERCHAT_NETWORK=self-hosted switches to Ledger Chat's own backend
// (src/xmtp-transport.js) once the chat has moved.
//
// Same contract as src/xmtp-transport.js: { start(onMessage, { since }), send(text, key), address(), stop(),
// health(), probe() }. The differences:
//  - the Labs network needs no credential, so the agent key is checked against Ledger Chat before the
//    first connection and again before sends (the credential is cached, so in practice every ~9 minutes).
//    A revoked or unlinked agent stops: it never relies on the chat hiding its cards;
//  - sends carry no idempotency key on this SDK, so the bridge does not retry them (idempotentSends = false).
//
// The agent's address is derived from the same 32-byte key as on the self-hosted backend, so one link in
// Ledger Chat covers both networks.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { VERSION } from './version.js';

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
export const LABS_CATCH_UP_LIMIT = 200;
/** Pages read per catch-up: up to 2,000 missed messages. More than that while offline is logged. */
export const LABS_CATCH_UP_PAGES = 10;
const enc = new TextEncoder();
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** The Ethereum address of a 32-byte secp256k1 private key, lowercase. */
export function ethAddress(keyBytes) {
  const pub = secp256k1.getPublicKey(keyBytes, false);
  return `0x${hex(keccak_256(pub.slice(1)).slice(-20))}`;
}

/** EIP-191 personal_sign: 65 bytes, r || s || v with v = 27 or 28. */
export function personalSign(keyBytes, message) {
  const m = enc.encode(String(message));
  const prefix = enc.encode(`\x19Ethereum Signed Message:\n${m.length}`);
  const digest = keccak_256(new Uint8Array([...prefix, ...m]));
  const sig = secp256k1.sign(digest, keyBytes);
  const out = new Uint8Array(65);
  out.set(sig.toCompactRawBytes(), 0);
  out[64] = 27 + sig.recovery;
  return out;
}

export class LabsTransport {
  idempotentSends = false;
  #client = null;
  #dm = null;
  #ownerInbox = null;
  #stream = null;
  #loop = null;
  #stopped = false;
  #wake = null;
  #since = () => Date.now();
  #health = { state: 'stopped', since: null, lastError: null, reconnects: 0, caughtUp: 0, network: null };

  constructor({ cfg, keyBytes, credentials = null, appVersion = `ledgerchat-agent/${VERSION}`, sdk = null, log = () => {}, backoff = BACKOFF_MS, sleep = null }) {
    this.cfg = cfg;
    this.keyBytes = keyBytes;
    this.credentials = credentials;
    this.appVersion = appVersion;
    this.sdkOverride = sdk;
    this.log = log;
    this.backoff = backoff;
    this.sleep = sleep || ((ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); this.#wake = () => { clearTimeout(t); r(); }; }));
    this.env = cfg?.labsEnv || 'production';
    this.#address = keyBytes ? ethAddress(keyBytes) : null;
    this.#health.network = `labs:${this.env}`;
  }

  #address;

  address() { return this.#address; }
  health() { return { ...this.#health }; }
  #setHealth(p) { this.#health = { ...this.#health, ...p }; }

  async #sdk() { return this.sdkOverride ?? import('@xmtp/node-sdk-labs'); }

  /** Same shape as the self-hosted transport's identity(), for `init` and `whoami`. */
  async identity() { return { identity: { identifier: this.#address, kind: 'ethereum' } }; }

  /** Ledger Chat must still list this agent as linked to its owner; throws the explained refusal otherwise. */
  async #checkLink() {
    if (!this.credentials) return;
    await this.credentials.credential();
  }

  async #connect(sdk) {
    const signer = {
      type: 'EOA',
      getIdentifier: () => ({ identifier: this.#address, identifierKind: sdk.IdentifierKind.Ethereum }),
      signMessage: (message) => personalSign(this.keyBytes, message),
    };
    mkdirSync(this.cfg.dbDir, { recursive: true, mode: 0o700 });
    // The local database is encrypted with a key derived from the agent's own key.
    const dbEncryptionKey = new Uint8Array(createHmac('sha256', Buffer.from(this.keyBytes)).update('ledgerchat-agent:labs-db:v1').digest());
    return sdk.Client.create(signer, {
      env: this.env,
      dbPath: join(this.cfg.dbDir, `labs-${this.env}-${this.#address}.db3`),
      dbEncryptionKey,
      appVersion: this.appVersion,
      disableDeviceSync: true,
    });
  }

  async #ownerInboxOf(client, sdk) {
    const inbox = await client.getInboxIdByIdentifier({ identifier: this.cfg.owner, identifierKind: sdk.IdentifierKind.Ethereum });
    if (!inbox) throw new Error(`The owner ${this.cfg.owner} has no XMTP inbox on the Labs ${this.env} network. Open Ledger Chat once with that account.`);
    return inbox;
  }

  async probe() {
    await this.#checkLink();
    const sdk = await this.#sdk();
    const client = await this.#connect(sdk);
    try {
      const inbox = await client.getInboxIdByIdentifier({ identifier: this.cfg.owner, identifierKind: sdk.IdentifierKind.Ethereum });
      return { address: this.#address, ownerHasInbox: Boolean(inbox), network: `labs:${this.env}` };
    } finally {
      await client.close?.().catch?.(() => {});
    }
  }

  async start(onMessage, { since = null } = {}) {
    this.#setHealth({ state: 'connecting', lastError: null });
    try {
      await this.#checkLink();
      const sdk = await this.#sdk();
      this.sdk = sdk;
      const client = await this.#connect(sdk);
      const ownerInbox = await this.#ownerInboxOf(client, sdk);
      // Sync first so an existing DM is found instead of a second one being created.
      await client.conversations.sync();
      const dm = client.conversations.getDmByInboxId(ownerInbox) ?? (await client.conversations.newDm(ownerInbox));
      this.#client = client;
      this.#ownerInbox = ownerInbox;
      this.#dm = dm;
    } catch (e) {
      this.#setHealth({ state: 'stopped', lastError: e?.message ?? String(e) });
      throw e;
    }
    this.#since = typeof since === 'function' ? since : () => (Number.isFinite(since) ? since : Date.now());
    this.#stopped = false;
    this.#loop = this.#run(onMessage);
  }

  #deliver(m, onMessage) {
    if (m.senderInboxId === this.#client?.inboxId) return false;
    const type = m.contentType?.typeId;
    if ((type !== 'text' && type !== 'markdown') || typeof m.content !== 'string') return false;
    const sentAt = m.sentAt instanceof Date ? m.sentAt.getTime() : Number.isFinite(m.sentAtNs) ? Math.floor(Number(m.sentAtNs) / 1e6) : undefined;
    onMessage({ id: m.id, fromOwner: m.senderInboxId === this.#ownerInbox, text: m.content, sentAt });
    return true;
  }

  async #catchUp(onMessage) {
    const fromMs = Math.max(0, Math.floor(this.#since()));
    await this.#dm.sync();
    let after = fromMs * 1e6;
    let n = 0;
    for (let page = 0; page < LABS_CATCH_UP_PAGES; page++) {
      const list = await this.#dm.messages({ sentAfterNs: after, direction: this.sdk.SortDirection.Ascending, limit: LABS_CATCH_UP_LIMIT });
      for (const m of list) if (this.#deliver(m, onMessage)) n++;
      if (list.length < LABS_CATCH_UP_LIMIT) return n;
      // The next page starts at the last message read (the bridge handles each id once), and must move on.
      // sentAtNs is a plain number here (about 1.8e18), so "- 1" may round away: the page then starts just
      // after the last one, which only skips a message sent within ~128 ns of it.
      const last = Number(list.at(-1)?.sentAtNs);
      if (!Number.isFinite(last) || last - 1 <= after) break;
      after = last - 1;
    }
    this.log(`xmtp catch-up: more than ${LABS_CATCH_UP_LIMIT * LABS_CATCH_UP_PAGES} messages since ${new Date(fromMs).toISOString()}; the newest ones after that were not read`);
    return n;
  }

  async #run(onMessage) {
    let failures = 0;
    let first = true;
    while (!this.#stopped) {
      let delivered = false;
      try {
        this.#stream = await this.#dm.stream({ onError: (e) => this.log(`xmtp stream: ${e?.message ?? e}`) });
        try {
          const n = await this.#catchUp(onMessage);
          if (n) this.log(`xmtp catch-up: ${n} message(s) delivered`);
          this.#setHealth({ caughtUp: this.#health.caughtUp + n });
        } catch (e) {
          if (this.#stopped) break;
          this.log(`xmtp catch-up failed: ${e?.message ?? e}; live messages still arrive`);
        }
        this.#setHealth({ state: 'live', since: new Date().toISOString(), ...(first ? {} : { reconnects: this.#health.reconnects + 1 }) });
        first = false;
        for await (const m of this.#stream) {
          if (this.#stopped) break;
          if (!m) continue;
          delivered = true;
          failures = 0;
          this.#deliver(m, onMessage);
        }
        if (!this.#stopped) this.log('xmtp stream ended; reopening');
      } catch (e) {
        if (this.#stopped) break;
        this.#setHealth({ lastError: e?.message ?? String(e) });
        this.log(`xmtp stream error: ${e?.message ?? e}; reopening`);
      } finally {
        await this.#stream?.return?.().catch?.(() => {});
        this.#stream = null;
      }
      if (this.#stopped) break;
      if (!delivered) failures++;
      this.#setHealth({ state: 'reconnecting' });
      await this.sleep(this.backoff[Math.min(failures, this.backoff.length - 1)]);
    }
  }

  async send(text) {
    if (!this.#dm) throw new Error('Not connected.');
    await this.#checkLink();
    return this.#dm.send(text);
  }

  async stop() {
    this.#stopped = true;
    this.#wake?.();
    await this.#stream?.return?.().catch?.(() => {});
    await Promise.race([this.#loop?.catch(() => {}), new Promise((r) => { const t = setTimeout(r, 2000); t.unref?.(); })]);
    await this.#client?.close?.().catch?.(() => {});
    this.#client = null;
    this.#dm = null;
    this.#loop = null;
    this.#setHealth({ state: 'stopped' });
  }
}
