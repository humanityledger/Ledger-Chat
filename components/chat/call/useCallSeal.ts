'use client';
/**
 * components/chat/call/useCallSeal.ts: where the chat keeps the seal of the call in progress
 * (lib/calls/seal/session.ts). 26 Dec 2026.
 *
 * Nothing here can stop a call from being placed or answered: whatever is missing (a browser that cannot,
 * a worker that does not start, an offer without the field) gives null within `READY_MS`, and the call goes on
 * as calls did before.
 */
import { useMemo, useRef, useState } from 'react';
import { inRollout, ROLLOUT_SALT } from '@/lib/flags/rollout';
import { tuneOpusSdp } from '@/lib/calls/media';
import type { ParsedCallSignal } from '@/lib/calls/signals';
import { sealableVideo } from '@/lib/calls/seal/codec';
import { canSealHere, FrameSealer } from '@/lib/calls/seal/frames';
import { offerFingerprint, sameBytes, shownFingerprint, type CallIdentity } from '@/lib/calls/seal/identity';
import type { CallSeal, SealStatus } from '@/lib/calls/seal/session';

/** On for everyone. NEXT_PUBLIC_CALL_SEAL takes it away as NEXT_PUBLIC_CALL_ADAPT does: "0" for nobody, "20%" for one in five accounts. */
const sealOn = (account: string | null | undefined) => inRollout(process.env.NEXT_PUBLIC_CALL_SEAL || '1', account, ROLLOUT_SALT.callSeal);
/** The longest a call waits for its seal to be ready, while the microphone is being asked for. */
const READY_MS = 1_200;
/** An offer is kept as long as a phone can be ringing for it, and a little more. */
const KEEP_OFFER_MS = 60_000;
/** Offers kept of each person: someone cancels and calls again, or calls from another device. */
const KEEP_OFFERS = 4;
/** How long a dial that their signed offers do not account for waits for the offer that does. */
export const OFFER_COMING_MS = 4_000;

const modules = () => Promise.all([import('@/lib/calls/seal/session'), import('@/lib/calls/seal/agreement')]);
type Offer = { callId: string; peerId: string; seal: string | null; certificate: Uint8Array | null; at: number; read: number };

/** `identity`: the certificate of the connections of this page (LedgerChatV2, where PeerJS is built with it). */
export function useCallSeal(account: string | null | undefined, identity: () => Promise<CallIdentity | null>, onRefused: (why: string) => void) {
  const mine = useRef(identity); mine.current = identity;
  const who = useRef(account); who.current = account;
  const [status, setStatus] = useState<SealStatus>('open');
  const refused = useRef(onRefused); refused.current = onRefused;
  const current = useRef<CallSeal | null>(null);
  const offers = useRef(new Map<string, Offer[]>());
  /**
   * A worker for a call that is answered before its offer comes: it is in the way of the sound from the start, letting
   * it through, because some browsers leave out one that is put on later. The seal takes it when the offer arrives.
   */
  const spare = useRef<FrameSealer | null>(null);

  return { status, ...useMemo(() => {
    /** `make`, or null if it fails or takes too long; one that comes too late is closed. */
    const soon = async (make: () => Promise<CallSeal | null>, running = false): Promise<CallSeal | null> => {
      if (!sealOn(who.current)) return null;
      let late = false;
      const made = make().catch((e) => { console.warn('[Call] no seal for this call:', String((e as Error)?.message ?? e).slice(0, 120)); return null; });
      if (running) return made; // nobody waits for it, and its worker is already in the call
      void made.then((s) => { if (late) s?.end(); });
      return Promise.race([made, new Promise<null>((r) => setTimeout(() => { late = true; r(null); }, READY_MS))]);
    };
    /** The offers this person signed a moment ago, the newest first. */
    const fresh = (from: string | null | undefined): Offer[] => (from && sealOn(who.current) ? offers.current.get(from.toLowerCase()) ?? [] : []).filter((o) => Date.now() - o.read <= KEEP_OFFER_MS);
    const last = (from: string | null | undefined): Offer | undefined => { const o = fresh(from)[0]; return o?.seal && o.callId ? o : undefined; };
    /**
     * The offer of the call `conn` belongs to. The signalling server carries the name of the call in that dial and could
     * change it, so a name nobody signed gives nothing here: `stranger` decides about the connection.
     */
    const offerOf = (from: string | null | undefined, conn: any): Offer | undefined => {
      const says = conn?.metadata?.callId;
      return says === undefined ? last(from) : fresh(from).find((o) => o.seal && o.callId && o.callId === says);
    };
    /**
     * This person has signed offers, and none of them is of whoever shows this certificate. An older app names no
     * certificate in its offer: if that is the last one, nothing can be said.
     */
    const stranger = (from: string | null | undefined, conn: any): boolean => {
      const theirs = fresh(from);
      return !!theirs[0]?.certificate && !theirs.some((o) => sameBytes(o.certificate, shownFingerprint(conn)));
    };
    const sealer = async (running = false) => {
      const s = spare.current; spare.current = null;
      if (s && !running) s.mode('wait');
      return s ?? (canSealHere() ? FrameSealer.start() : null);
    };
    const keepSpare = async () => {
      if (spare.current || !canSealHere()) return;
      const s = await FrameSealer.start();
      if (spare.current) { s?.close(); return; }
      s?.mode('clear'); spare.current = s;
    };
    /** What a session says counts only while it is the one of the call in progress. */
    const events = () => {
      let mine: CallSeal | null = null;
      return {
        own: (s: CallSeal) => { mine = s; return s; },
        on: { status: (s: SealStatus) => { if (current.current === mine) setStatus(s); }, refused: (why: string) => { if (current.current === mine) refused.current(why); } },
      };
    };

    return {
      current,
      /** The seal of a call we are about to place. */
      caller: () => soon(async () => {
        const [me, [{ CallSeal: Seal }]] = await Promise.all([mine.current(), modules()]);
        if (!me) return null;
        const e = events();
        return e.own(await Seal.startCaller(me, await sealer(), e.on));
      }),
      stranger,
      /** Whether a call of this name was signed by them. */
      isSigned: (from: string | null | undefined, conn: any) => !!offerOf(from, conn),
      /** Their last signed offer: whom to dial, and by which name, when the connection that rang is not theirs. */
      lastOffer: (from: string | null | undefined): { callId: string; peerId: string } | null => last(from) ?? null,
      /**
       * Whether a dial can be answered as theirs. Their page may have been loaded again and called once more, with its
       * offer still on the way: it is waited for. True at once when nothing speaks against it.
       */
      accounted: async (from: string | null | undefined, conn: any): Promise<boolean> => {
        for (const end = Date.now() + OFFER_COMING_MS; stranger(from, conn); await new Promise((r) => setTimeout(r, 100))) if (Date.now() > end) return false;
        return true;
      },
      /** Our certificate, for an answer to a call that is not sealed (yet): the caller compares it with the one on the line. */
      answerField: async (): Promise<string | undefined> => {
        if (!sealOn(who.current)) return undefined;
        const late = new Promise<undefined>((r) => setTimeout(() => r(undefined), READY_MS));
        const field = Promise.all([mine.current(), modules()]).then(([me, [, { encodeAnswerSeal }]]) => (me ? encodeAnswerSeal({ flags: 0, fingerprint: me.fingerprint }) : undefined), () => undefined);
        return Promise.race([field, late]);
      },
      /** Every offer that arrives, whatever the phone is doing. */
      noteOffer: (from: string, sig: ParsedCallSignal, sentAtMs: number) => {
        if (sig.type !== 'offer' || !sig.peerId) return;
        const now = Date.now(); const person = from.toLowerCase();
        for (const [k, all] of offers.current) { const left = all.filter((o) => now - o.read <= KEEP_OFFER_MS); if (left.length) offers.current.set(k, left); else offers.current.delete(k); }
        const had = offers.current.get(person) ?? [];
        if (had.some((o) => o.callId === (sig.callId ?? '') && o.at === sentAtMs)) return; // read twice: the stream and the poll
        const one: Offer = { callId: sig.callId ?? '', peerId: sig.peerId, seal: sig.seal ?? null, certificate: sig.seal ? offerFingerprint(sig.seal) : null, at: sentAtMs, read: now };
        offers.current.set(person, [one, ...had].sort((a, b) => b.at - a.at).slice(0, KEEP_OFFERS));
      },
      /** The seal of a call we are answering. `conn`: the connection that rang; null, their last offer. `running`: we already talk. */
      callee: (from: string | null | undefined, conn: any, running = false) => soon(async () => {
        const o = offerOf(from, conn);
        // Its offer has not come: the last call of theirs, a minute ago, says nothing of this one. Nothing to keep if it came from an older app.
        if (!o?.seal) { if (!running && !fresh(from).some((x) => !x.seal && x.callId === (conn?.metadata?.callId ?? ''))) await keepSpare(); return null; }
        const [me, [{ CallSeal: Seal }, { decodeOfferSeal }]] = await Promise.all([mine.current(), modules()]);
        const offer = decodeOfferSeal(o.seal);
        if (!me || !offer) return null;
        const e = events();
        return e.own(await Seal.startCallee(o.callId, offer, me, offer.flags & 1 ? await sealer(running) : null, e.on));
      }, running),
      /** A new connection of a call that is not sealed (yet). In the same breath as the call that made it. */
      dress: (conn: any, screen = false) => { if (!current.current) spare.current?.attach(conn?.peerConnection, screen); },
      /** From here on it is the seal of the call in progress. */
      begin: (s: CallSeal | null) => { if (current.current !== s) current.current?.end(); current.current = s; setStatus(s?.status ?? 'open'); },
      /**
       * An answer of the person we are calling, whatever call it names (the chat leaves out those of calls that are over):
       * they answered, with this certificate, and if the name is one we never gave, somebody changed it on the way.
       */
      noteAnswer: async (sig: ParsedCallSignal) => {
        const s = current.current;
        if (!s) return;
        const [, { decodeAnswerSeal }] = await modules();
        if (current.current === s) s.noteAnswer(decodeAnswerSeal(sig.seal ?? ''), sig.peerId ?? '');
      },
      end: () => { current.current?.end(); current.current = null; spare.current?.close(); spare.current = null; setStatus('open'); },
      /** The options of every connection of a call. */
      sdp: () => ({ sdpTransform: (sdp: string) => { const tuned = tuneOpusSdp(sdp); return current.current?.media || spare.current ? sealableVideo(tuned) : tuned; } }),
    };
  }, []) };
}
