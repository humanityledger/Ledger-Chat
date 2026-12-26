/**
 * lib/calls/seal/session.ts: one call, from the offer to the end: who is on the other side, the keys, and
 * when each stream starts being sealed. 26 Dec 2026. No React; the chat calls it at a few points
 * (components/terminal/LedgerChatV2.tsx) and shows what it says.
 *
 *   caller                                               callee
 *   startCaller(), offer in the chat  ---------------->  startCallee() when it is answered
 *   wire(connection)                  <-- connection -->  wire(connection)
 *                                     <------- seal ---   opened(): its message is ready, it goes first
 *   keys in the worker, starts sealing, seal-ok ------>   starts sealing
 *
 * Until then the microphone and the camera are held back, for `HOLD_MS` at most from the moment the
 * connection is up. What happens when the agreement does not come is written in one place, `giveUp`:
 * the call goes on as calls always did (DTLS-SRTP) and nothing on the screen says otherwise. The call is
 * ended for one reason only: proof that the device on the other side is not the one of that person.
 *
 * Nor is a call left without sound because a browser says it seals and does not (`goBack`): whoever sees that what
 * arrives does not open, or does not go through the worker, says so, and both go on without this. That word travels on
 * the connection whose certificate was checked, so only the two of them can say it.
 */
import { FLAG_MEDIA, calleeAgree, callerAgree, callerStart, encodeAnswerSeal, encodeOfferSeal, newCallId, readSealMessage, writeSealMessage, type CallKeys, type OfferSeal, type SealMessage } from './agreement';
import type { FrameSealer } from './frames';
import type { SendMode } from './frames.worker';
import { certificateInUse, remoteFingerprint, sameBytes, sdpFingerprint, type CallIdentity } from './identity';
import type { HybridKeyPair } from '@/lib/crypto/hybrid-seal';

/** The longest the voice waits for the agreement. It takes about one round trip. */
export const HOLD_MS = 1_500;
/** How long the caller waits for a proof before it compares the certificate with the one in the signed answer. */
export const ANSWER_CHECK_MS = 4_000;
/** An older app speaks first about its microphone. A new one may seem to: the two messages can change places on the way. */
export const OLD_APP_MS = 250;
/** On a call that is already running, how long the worker has to be seen working before the other side is told to seal. */
export const WORKS_MS = 2_500;
/** How long sound can arrive at the page before the worker has seen any of it. */
export const UNSEEN_MS = 2_500;

export type SealStatus =
  /** Nothing agreed: an older app on the other side, or not yet. */
  | 'open'
  /** The device on the other side is the one of that person. */
  | 'confirmed'
  /** And every sound and picture between the two is sealed as well. */
  | 'sealed';

export interface SealEvents {
  status: (s: SealStatus) => void;
  /** Proof that somebody else is on the other side. The call must end. */
  refused: (why: string) => void;
}
type Sealer = Pick<FrameSealer, 'attach' | 'keys' | 'mode' | 'strict' | 'saw' | 'give' | 'letGo' | 'close' | 'onSealed' | 'onShut' | 'onTrouble'>;

/** Packets of sound and picture that have reached the page on `conn`. Null: it cannot be known. */
async function arrived(conn: any): Promise<number | null> {
  try {
    let n = 0; const all = await conn.peerConnection.getStats();
    all.forEach((r: any) => { if (r.type === 'inbound-rtp') n += r.packetsReceived ?? 0; });
    return n;
  } catch { return null; }
}

export class CallSeal {
  status: SealStatus = 'open';
  private mode: SendMode = 'wait';
  private wired = new Set<any>();
  private screens = new WeakSet<object>();
  private over = false;
  private keys: CallKeys | null = null;
  /** Certificate of the other side: signed in its offer or its answer, or proved by the agreement. */
  private pinned: Uint8Array | null = null;
  private announced: Uint8Array[] = [];
  /** Their devices that answered and named no certificate: an older app, or one that will still name it. */
  private plain = new Set<string>();
  /** The connection the call runs on. What is agreed, and what the screen says, is about this one. */
  private mainConn: any = null;
  /** Agreements that came on another connection, in case the call moves to it. */
  private early = new WeakMap<object, Extract<SealMessage, { t: 'seal' }>>();
  private message: SealMessage | null = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private holding = false;
  private agreeing: Promise<void> | null = null;
  /** This browser refused to have a stream sealed: nothing is agreed, and the call goes on without it. */
  private unable = false;

  private constructor(
    readonly role: 'caller' | 'callee',
    readonly callId: string,
    private me: CallIdentity,
    private sealer: Sealer | null,
    private offer: OfferSeal,
    private pair: HybridKeyPair | null,
    private on: SealEvents,
  ) {
    if (sealer) { sealer.onSealed = () => this.confirmedByMedia(); sealer.onShut = (kind) => this.goBack(`${kind} that does not open`); sealer.onTrouble = (what) => console.warn('[Call] seal:', what); }
  }

  // ── Starting ───────────────────────────────────────────────────────────────
  static async startCaller(me: CallIdentity, sealer: Sealer | null, on: SealEvents): Promise<CallSeal> {
    try {
      const { offer, pair } = await callerStart(me.fingerprint, sealer ? FLAG_MEDIA : 0);
      return new CallSeal('caller', newCallId(), me, sealer, offer, pair, on);
    } catch (e) { sealer?.close(); throw e; }
  }
  static async startCallee(callId: string, offer: OfferSeal, me: CallIdentity, sealer: Sealer | null, on: SealEvents): Promise<CallSeal> {
    const media = !!sealer && (offer.flags & FLAG_MEDIA) !== 0;
    if (sealer && !media) sealer.close();
    const s = new CallSeal('callee', callId, me, media ? sealer : null, offer, null, on);
    try {
      s.pinned = offer.fingerprint;
      const { message, keys } = await calleeAgree(callId, offer, me.fingerprint, sealer ? FLAG_MEDIA : 0);
      // The keys are in the worker before the other side can know them: a sealed frame never comes too early.
      if (media) await sealer!.keys(keys.fromCallee, keys.fromCaller);
      s.keys = keys; s.message = message;
      return s;
    } catch (e) { sealer?.letGo(); s.end(); throw e; }
  }

  /** The last field of the offer, and of the answer, in the chat. */
  offerField(): string { return encodeOfferSeal(this.offer); }
  answerField(): string { return encodeAnswerSeal({ flags: this.sealer ? FLAG_MEDIA : 0, fingerprint: this.me.fingerprint }); }
  /** Whether the pictures of this call may be sealed: VP9 and AV1 then stay out of its offers and answers. */
  get media(): boolean { return this.sealer !== null; }

  // ── Connections ────────────────────────────────────────────────────────────
  /** False: the certificate in this connection is not the one of the person in the call. It must not be answered. */
  allows(conn: any): boolean {
    if (!this.pinned) return true;
    const shown = sdpFingerprint(conn?.options?._payload?.sdp?.sdp);
    return shown === null ? conn?.options?._payload?.sdp?.sdp === undefined : sameBytes(shown, this.pinned);
  }

  /** The call runs on `conn` from now on. */
  main(conn: any): void {
    if (this.over || this.mainConn === conn) return;
    this.mainConn = conn;
    if (this.pinned && remoteFingerprint(conn) !== undefined && !this.checked(conn)) return;
    const m = this.early.get(conn);
    if (m && this.role === 'caller') this.agree(conn, m);
  }

  /**
   * Every connection of the call: the first, the ones that replace it, and shared screens. `running`: people are
   * already talking on it, and nobody is cut off while the keys are agreed.
   */
  wire(conn: any, o: { screen?: boolean; running?: boolean } = {}): void {
    if (this.over || !conn?.peerConnection || this.wired.has(conn)) return;
    if (o.running && this.mode === 'wait') this.setMode('clear');
    this.wired.add(conn);
    if (o.screen) this.screens.add(conn);
    conn.on?.('close', () => this.wired.delete(conn));
    if (this.sealer && !this.unable && !this.sealer.attach(conn.peerConnection, !!o.screen)) {
      if (this.status === 'sealed') { try { conn.close?.(); } catch { /* already closed */ } return; } // the other side takes nothing that is not sealed
      this.unable = true; this.giveUp();
    }
    const pc: RTCPeerConnection = conn.peerConnection;
    const up = () => {
      if (pc.connectionState !== 'connected' && pc.iceConnectionState !== 'connected' && pc.iceConnectionState !== 'completed') return;
      pc.removeEventListener?.('connectionstatechange', up); pc.removeEventListener?.('iceconnectionstatechange', up);
      if (!this.checked(conn)) return;
      void this.verified(conn);
      this.fromTheSame(conn);
      this.watch(conn);
      if (this.announced.length) this.later(ANSWER_CHECK_MS, () => this.compareWithAnswer());
      if (this.mode === 'wait' && !this.holding) { this.holding = true; this.later(HOLD_MS, () => this.giveUp()); }
    };
    pc.addEventListener?.('connectionstatechange', up); pc.addEventListener?.('iceconnectionstatechange', up);
    up();
  }

  /** The channel of `conn` can be written to. This goes before anything else is said on it. */
  opened(conn: any): void {
    if (this.over || !this.checked(conn)) return;
    if (this.role !== 'callee' || !this.message || this.status !== 'open' || this.unable) return;
    // The seal was put on a call that was already running: is it really in the way of the sound?
    if (this.sealer && this.mode === 'clear' && !this.sealer.saw(conn.peerConnection, 'send')) { this.whenItWorks(conn); return; }
    this.say(conn, this.message);
  }
  private whenItWorks(conn: any, waited = 0): void {
    if (this.status !== 'open' || this.unable || !this.wired.has(conn)) return;
    if (this.sealer!.saw(conn.peerConnection, 'send')) { this.opened(conn); return; }
    if (waited >= WORKS_MS) { this.goBack('nothing goes through the worker'); return; }
    this.later(100, () => this.whenItWorks(conn, waited + 100));
  }

  /** A text that arrived on the channel. True when it was for us. */
  heard(conn: any, text: unknown): boolean {
    const m = readSealMessage(text);
    if (m === false) {
      // The other app talks and did not begin with the agreement: it does not know it. No reason to wait.
      if (this.role === 'caller' && this.mode === 'wait') this.later(OLD_APP_MS, () => { if (!this.agreeing) this.giveUp(); });
      return false;
    }
    if (this.over) return true;
    if (m === null || m.call !== this.callId) return true; // broken, or of another call: it proves nothing
    if (m.t === 'seal-off') { if (this.wired.has(conn)) this.goBack('the other side cannot', false); return true; }
    if (this.unable) return true;
    if (m.t === 'seal' && this.role === 'caller') {
      // Two devices of that person can answer. The proof of one says nothing of the connection of the other.
      if (this.mainConn && this.mainConn !== conn) this.early.set(conn, m); else this.agree(conn, m);
    } else if (m.t === 'seal-ok' && this.role === 'callee' && this.keys) {
      if (sameBytes(m.mac, this.keys.proofOfCaller)) this.agreed(this.sealer !== null);
      else this.refuse('the proof of the caller is wrong');
    }
    return true;
  }

  /**
   * The caller, with the last field of an answer from the chat (null: an older app, which names nothing) and the
   * device it came from. The
   * message is signed, so it says which certificate that device uses; a server that answers for them, and passes
   * for an older app, is found out here.
   */
  noteAnswer(field: { flags: number; fingerprint: Uint8Array } | null, from = ''): void {
    if (this.over || this.role !== 'caller') return;
    if (!field) { this.plain.add(from); return; }
    this.plain.delete(from);
    this.announced.push(field.fingerprint);
    // They have several devices, and two may answer: the one on the line has to be one of them.
    this.later(ANSWER_CHECK_MS, () => this.compareWithAnswer());
  }

  end(): void {
    if (this.over) return;
    this.over = true;
    for (const t of this.timers) clearTimeout(t);
    this.sealer?.close();
    this.offer.secret.fill(0); this.pair?.seed.fill(0);
    for (const k of Object.values(this.keys ?? {})) (k as Uint8Array).fill(0);
    this.pair = null; this.keys = null; this.message = null; this.wired.clear();
  }

  // ── Inside ─────────────────────────────────────────────────────────────────
  private agree(conn: any, m: Extract<SealMessage, { t: 'seal' }>): void {
    if (this.keys) { // said again after a change of network: the same answer
      if (sameBytes(m.mac, this.keys.proofOfCallee) && this.checked(conn)) this.say(conn, { t: 'seal-ok', call: this.callId, mac: this.keys.proofOfCaller });
      return;
    }
    const before = this.agreeing;
    this.agreeing = (async () => {
      await before;
      if (this.keys || this.over || !this.pair) return;
      const shown = remoteFingerprint(conn); const real = await certificateInUse(conn);
      const seen = shown && (!real || sameBytes(real, shown)) ? shown : null;
      const keys = seen && this.pair && (await callerAgree(this.callId, this.offer, this.pair, seen, m));
      if (this.over || this.keys) return;
      if (!keys) { this.refuse('the proof of the person called is wrong'); return; }
      // The call moved to another connection while this was being worked out: what was proved is not about that one.
      if (this.mainConn && this.mainConn !== conn && !sameBytes(remoteFingerprint(this.mainConn), seen)) { this.early.set(conn, m); return; }
      this.keys = keys; this.pinned = seen;
      // Another of their devices that also answered, or somebody: what we say from now on is not for them.
      for (const other of [...this.wired]) if (other !== conn && remoteFingerprint(other) !== undefined && !sameBytes(remoteFingerprint(other), seen)) this.drop(other);
      const media = !!this.sealer && (m.flags & FLAG_MEDIA) !== 0;
      if (media) await this.sealer!.keys(keys.fromCaller, keys.fromCallee);
      if (this.over) return;
      this.say(conn, { t: 'seal-ok', call: this.callId, mac: keys.proofOfCaller });
      this.agreed(media);
    })();
  }

  private agreed(media: boolean): void {
    if (media) this.sealer?.strict();
    this.setMode(media ? 'seal' : 'clear');
    this.become(media ? 'sealed' : 'confirmed');
    if (media) for (const c of this.wired) this.watch(c);
  }

  /**
   * On a sealed call: sound that arrives at the page and never at the worker is noise to whoever listens. The worker can
   * take most of a second to be given its first frame (Chrome 143, which keeps them for it), so it is not judged before `UNSEEN_MS`.
   */
  private watch(conn: any, waited = 0, before?: number): void {
    if (this.status !== 'sealed' || !this.sealer || !this.wired.has(conn) || this.sealer.saw(conn.peerConnection, 'recv')) return;
    void arrived(conn).then((n) => {
      if (this.over || n === null || this.sealer?.saw(conn.peerConnection, 'recv')) return;
      const flowing = before !== undefined && n > before;
      if (flowing && waited >= UNSEEN_MS && n - before! >= 20) { this.goBack('what arrives does not go through the worker'); return; }
      this.later(flowing || before === undefined ? 500 : 2_000, () => this.watch(conn, flowing ? waited + 500 : 0, flowing ? before : n));
    });
  }

  /** The seal does not work in one of the two browsers: the call goes on as calls did before, and the screen says no more than that. */
  private goBack(why: string, tell = true): void {
    if (this.over || !this.sealer || this.unable) return;
    this.unable = true;
    console.warn('[Call] the call goes on without the seal:', why);
    if (tell) for (const c of this.wired) this.say(c, { t: 'seal-off', call: this.callId });
    this.setMode('clear'); this.sealer.give();
    if (this.pinned) { this.status = 'confirmed'; this.on.status('confirmed'); } // the certificate is theirs, with or without the seal
  }

  /** A sealed frame from the caller opened: they have the keys, whether or not their last message arrived. */
  private confirmedByMedia(): void {
    if (!this.over && this.role === 'callee' && this.keys && this.status === 'open') this.agreed(true);
  }

  private giveUp(): void {
    if (this.over || this.mode !== 'wait' || this.status !== 'open') return;
    this.setMode('clear'); // a late agreement still changes it to 'seal'
  }

  /**
   * Compares the certificate of a connection that is up with the one of the person, once it is known. One that
   * cannot be read is not theirs: browsers always write theirs in the form read here.
   */
  private checked(conn: any): boolean {
    if (!conn?.peerConnection) return false; // closed meanwhile
    if (!this.pinned || sameBytes(remoteFingerprint(conn), this.pinned)) return true;
    this.foreign(conn);
    return false;
  }

  /** The connection of the call is up, and a proof came before on another one with the same certificate (their new network): it is theirs too. */
  private fromTheSame(conn: any): void {
    if (this.role !== 'caller' || this.keys || this.mainConn !== conn) return;
    const shown = remoteFingerprint(conn);
    for (const c of this.wired) { const m = this.early.get(c); if (m && sameBytes(remoteFingerprint(c), shown)) { this.agree(c, m); return; } }
  }

  /**
   * The same with the certificate itself, where the browser gives it: nothing written by the server takes part.
   * There is a path before there is a certificate, so it is asked for again for a moment.
   */
  private async verified(conn: any, times = 6): Promise<void> {
    const real = await certificateInUse(conn);
    if (this.over || !this.wired.has(conn)) return;
    if (!real) { if (times > 1) this.later(500, () => void this.verified(conn, times - 1)); return; }
    if (this.pinned ? !sameBytes(real, this.pinned) : !sameBytes(real, remoteFingerprint(conn))) this.foreign(conn);
  }

  /** Somebody else is at the other end of `conn`. If the call runs on it, the call ends; if not, only `conn` does. */
  private foreign(conn: any): void {
    if ((!this.mainConn || this.mainConn === conn) && !this.screens.has(conn)) { this.refuse('the certificate is not the one of that person'); return; }
    this.drop(conn);
  }
  private drop(conn: any): void { this.wired.delete(conn); try { conn.close?.(); } catch { /* already closed */ } }

  /** The certificate on the line against the ones that person's devices named in their signed answers. */
  private compareWithAnswer(): void {
    if (this.status !== 'open' || this.plain.size || !this.announced.length) return;
    const conn = this.mainConn ?? [...this.wired].find((c) => !this.screens.has(c));
    const seen = conn ? remoteFingerprint(conn) : undefined;
    if (seen === undefined) return; // not connected yet: asked again when it is
    const known = this.announced.find((f) => sameBytes(f, seen));
    if (!known) { this.refuse('the answer names another certificate'); return; }
    this.pinned = known; this.become('confirmed');
  }

  private setMode(mode: SendMode): void { this.mode = mode; this.sealer?.mode(mode); }
  private become(s: SealStatus): void { if (this.status !== s && !(this.status === 'sealed')) { this.status = s; this.on.status(s); } }
  private refuse(why: string): void { if (!this.over) { this.on.refused(why); this.end(); } }
  private say(conn: any, m: SealMessage): void { try { if (conn?.dataChannel?.readyState === 'open') conn.dataChannel.send(writeSealMessage(m)); } catch { /* the next connection says it */ } }
  private later(ms: number, f: () => void): void { const t = setTimeout(() => { this.timers.delete(t); if (!this.over) f(); }, ms); this.timers.add(t); }
}
