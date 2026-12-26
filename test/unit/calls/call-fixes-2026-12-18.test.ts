/**
 * Call fixes of 18 Dec 2026 (docs/plan/PROMPT_100_ERRORES_2026-12-18.md, section B).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { SIGNAL_SKEW_MS, signalBelongsToCall } from '@/lib/calls/ring-guard';
import { canMove, step, IDLE } from '@/lib/calls/machine';
import { CANCEL_BEFORE_MS, callEntryLabel, deriveCallLog, type CallSignal } from '@/lib/chat/callLog';
import { MAX_CALL_RECORDS, collapseCallRecords, type CallRecord } from '@/lib/wallet/callHistory';

const src = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');
const ui = src('components/terminal/LedgerChatV2.tsx');
const slice = (from: string, to: string) => ui.slice(ui.indexOf(from), ui.indexOf(to, ui.indexOf(from) + from.length));

describe('B34, B35: a signal from an earlier call never touches this one', () => {
  it('a hang-up sent before the call began is from an earlier call', () => {
    const began = 1_000_000;
    expect(signalBelongsToCall(began - SIGNAL_SKEW_MS - 1, began)).toBe(false);
    expect(signalBelongsToCall(began - 5 * 60_000, began)).toBe(false);
    expect(signalBelongsToCall(began - 1_000, began)).toBe(true); // clocks differ a little
    expect(signalBelongsToCall(began + 10_000, began)).toBe(true);
    expect(signalBelongsToCall(began, 0)).toBe(true); // no call on record: the older rules decide
  });
  it('the stream checks it before a hang-up ends a call or an answer silences a ring', () => {
    expect(ui).toContain('signalBelongsToCall(sentAtNs, callBeganAtRef.current, SIGNAL_SKEW_CROSS_DEVICE_MS)');
    expect(ui).toMatch(/fromCallPeer && !earlier && age > -120000/); // by its name first (lib/calls/call-ids.ts)
    expect(ui).toContain('signalBelongsToCall(sentAtNs, callBeganAtRef.current, isCallerRef.current ? SIGNAL_SKEW_CROSS_DEVICE_MS : SIGNAL_SKEW_SAME_CLOCK_MS)');
  });
});

describe('B11, B12: the state machine decides', () => {
  it('a finished call cannot come back, and the real ways out exist', () => {
    expect(canMove('idle', 'active')).toBe(false);
    expect(canMove('ringing', 'calling')).toBe(false);
    expect(step({ state: 'calling', resuming: false }, 'remote-hangup').state).toBe('idle');
    expect(step({ state: 'calling', resuming: false }, 'missed').state).toBe('idle');
    expect(step({ state: 'connecting', resuming: false }, 'declined').state).toBe('idle');
    expect(step(IDLE, 'connected')).toBe(IDLE);
  });
  it('setCallState refuses a move the machine does not allow', () => {
    expect(slice('const setCallState = useCallback(', '}, []);')).toMatch(/if \(!canMoveCall\(callStateRef\.current, s\)\) \{[\s\S]*?return;/);
  });
});

describe('B15: cancelling before an answer', () => {
  const offer = (fromMe: boolean, at = 0): CallSignal => ({ id: 'o', content: '__CALL_OFFER__:p:video', sentAtMs: at, fromMe });
  it('the caller who hangs up early cancelled; the other side missed it; 45 s is no answer', () => {
    const now = 10 * 60_000;
    const mine = deriveCallLog([offer(true), { id: 'h', content: '__CALL_HANGUP__', sentAtMs: 5_000, fromMe: true }], now)[0];
    expect(mine.status).toBe('cancelled');
    expect(callEntryLabel(mine)).toBe('Cancelled video call');
    const theirs = deriveCallLog([offer(false), { id: 'h', content: '__CALL_HANGUP__', sentAtMs: 5_000, fromMe: false }], now)[0];
    expect(callEntryLabel(theirs)).toBe('Missed video call');
    const timedOut = deriveCallLog([offer(true), { id: 'h', content: '__CALL_HANGUP__', sentAtMs: 45_000, fromMe: true }], now)[0];
    expect(timedOut.status).toBe('missed');
    expect(CANCEL_BEFORE_MS).toBeLessThan(45_000);
  });
});

describe('B13, B14, B27: the Calls tab', () => {
  const rec = (id: string, t: number, status: CallRecord['status'], durationSeconds = 0): CallRecord =>
    ({ id, peerAddress: '0x' + 'a'.repeat(40), type: 'video', direction: 'incoming', status, durationSeconds, timestamp: t });
  it('one call written by two devices is one line, with the best outcome', () => {
    const out = collapseCallRecords([rec('pc', 1_000, 'missed'), rec('phone', 3_000, 'answered', 125), rec('later', 600_000, 'missed')]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ status: 'answered', durationSeconds: 125, timestamp: 1_000 });
  });
  it('device sync keeps as many calls as the device', () => {
    expect(src('lib/sync/deviceState.ts')).toContain('MAX_CALL_RECORDS);');
    expect(MAX_CALL_RECORDS).toBeGreaterThanOrEqual(100);
  });
  it('a declined call is not shown as missed', () => {
    expect(ui).toContain("missed: c.status === 'missed' || (c.status !== 'declined' && c.status !== 'answered'");
    expect(ui).toContain('callHistory={collapseCallRecords(callHistoryList).map(');
  });
});

describe('B01-B10: starting and answering', () => {
  const start = slice('const startCall = async', 'const answerCall = async');
  const answer = slice('const answerCall = async', 'const declineCall = useCallback');
  it('B01: the block check runs while the microphone is asked for', () => {
    expect(start).toContain('const preflight = callPreflight(targetPeer);');
    expect(start.indexOf('getUserMedia(')).toBeLessThan(start.indexOf('await preflight'));
    expect(start).not.toContain('await callPreflight(');
  });
  it('B02: one call at a time, before and after the permission prompt', () => {
    expect(start.indexOf("if (callStateRef.current !== 'idle') {")).toBeLessThan(start.indexOf('getUserMedia('));
    expect(start.lastIndexOf("if (callStateRef.current !== 'idle') {")).toBeGreaterThan(start.indexOf('getUserMedia('));
  });
  it('B03: answering re-checks the call after every wait', () => {
    expect(answer).toContain('const stillThisCall = () =>');
    expect((answer.match(/if \(!stillThisCall\(\)\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
  it('B04, B19: only the caller of the ringing call is answered', () => {
    expect(ui).toContain('if (ringingId && !fromCalledPeer(connection.peer, ringingId)) {');
    expect(answer).toContain('if (pendingConn && callerId && !fromCalledPeer(pendingConn.peer, callerId)) {');
  });
  it('B05: an offer never rewrites the call id before it is known to be this call', () => {
    // The offer is now parsed first (L27, lib/calls/signals.ts): the age is read from it.
    const ring = slice('const ringForOffer = (', 'const callAge = signalAgeMs(offer, sentAtNs, Date.now());');
    expect(ring).not.toContain('remotePeerIdRef.current = callerPeerId');
  });
  it('B06: answering the callee dial waits for ICE like every other path', () => {
    const branch = slice("(callStateRef.current === 'calling' || callStateRef.current === 'connecting')", "console.warn('[Call] Received peer.on(call) in unexpected state:'");
    expect(branch).not.toContain("setCallState('active')");
  });
  it('B07, B08, B33', () => {
    expect(start).toContain("executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: targetPeer })");
    expect(answer).toContain('sayAnswered(callIdRef.current, sealed?.answerField());');
    expect(ui).toMatch(/const sayAnswered = [\s\S]{0,120}const peerId = myPeerIdRef\.current \|\| derivePeerId\(address!\);/);
    expect(start).not.toContain('tr("Ringing")');
  });
  it('B09: a ring that started from PeerJS is logged when missed', () => {
    // Every ring ends in the same place (26 Dec 2026): from PeerJS, from the offer, and a call that was waiting.
    expect(ui.match(/ringForRef\.current\((OFFER_FRESH_MS|ringWindowMs\(callAge\)|Math\.max\(1_000, WAITING_RING_MS)/g)).toHaveLength(5);
    expect(ui).toMatch(/ringForRef\.current = \(ms\) => \{[\s\S]{0,400}saveCallRecord\(address, \{ peerAddress: who, type: kind, direction: 'incoming', status: 'missed'/);
  });
});

describe('B17-B32: the rest of a call', () => {
  it('B17 listeners, B20 ring, B21 alert, B23 IP setting, B30 page leave, B31 tracks, B32 screen', () => {
    expect(ui).toContain('goLiveDetachRef.current?.();');
    expect(ui).toContain("if (ctx.state === 'suspended') void ctx.resume()");
    expect(ui).toContain("notifyIncomingCallRef.current(msgConvPeer, offerCallType);");
    // B23 is covered by L04: one effect compares the policy PeerJS was built with and the setting.
    expect(ui).toContain('}, [ipMaskingOn, callState]);');
    expect(ui).toContain("window.addEventListener('pagehide', onLeave);");
    expect(ui).toContain('watchLocalTracksRef.current(stream);');
    expect(ui).toContain("nav.wakeLock!.request('screen')");
  });
});
