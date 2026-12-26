/**
 * Design 175 (call waiting), wave 82, ficha docs/plan/fichas/175-llamada-en-espera.md. Only what the code does.
 *
 * During a live call, one dial from someone else waits while its caller rings: the call screen shows
 * who is calling with «End the call with X and answer» and «Decline». Unanswered, it is a missed call
 * with the notice of before (B18). If the call in progress ends first, the waiting one rings. Not the
 * board's «Hold X and answer»: the app keeps one call at a time.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WAITING_RING_MS, endsWaiting, waitingCallFrom, waitingExpired, type WaitingInput } from '@/lib/calls/call-waiting';
import { RING_MS } from '@/lib/calls/pending-offer';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);

const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0x2222222222222222222222222222222222222222';
const derive = (a: string) => `ledger${a.slice(2, 12)}`;
const base = (over: Partial<WaitingInput> = {}): WaitingInput => ({
  meta: { from: MARC, callType: 'audio' },
  fromId: derive(MARC),
  state: 'active',
  callPeer: SARA,
  waiting: null,
  derive,
  blocked: () => false,
  held: () => false,
  now: 1_000,
  ...over,
});

describe('call waiting (175): which dial waits', () => {
  it('a dial from someone else during a live call waits, voice or video', () => {
    expect(waitingCallFrom(base())).toEqual({ peer: MARC, kind: 'audio', peerId: derive(MARC), since: 1_000 });
    expect(waitingCallFrom(base({ meta: { from: MARC, callType: 'video' } }))?.kind).toBe('video');
    // Anything that is not video is a voice call; the address is read in lower case.
    expect(waitingCallFrom(base({ meta: { from: MARC.toUpperCase().replace('0X', '0x'), callType: 'screen' } }))?.kind).toBe('audio');
    // A PeerJS id re-registered with a suffix is still that caller.
    expect(waitingCallFrom(base({ fromId: `${derive(MARC)}-r2` }))?.peerId).toBe(`${derive(MARC)}-r2`);
  });

  it('only while the call is live: calling, connecting, ringing and idle keep the old rule', () => {
    for (const state of ['idle', 'calling', 'ringing', 'connecting'] as const) expect(waitingCallFrom(base({ state })), state).toBeNull();
  });

  it('one at a time', () => {
    const first = waitingCallFrom(base())!;
    expect(waitingCallFrom(base({ waiting: first, meta: { from: '0x3333333333333333333333333333333333333333' }, fromId: derive('0x3333333333333333333333333333333333333333') }))).toBeNull();
  });

  it('never a shared screen, a resume or an answer dial', () => {
    expect(waitingCallFrom(base({ meta: { from: MARC, kind: 'screen' } }))).toBeNull();
    expect(waitingCallFrom(base({ meta: { from: MARC, kind: 'resume', callType: 'audio', reason: 'network' } }))).toBeNull();
    expect(waitingCallFrom(base({ meta: { from: MARC, kind: 'answer' } }))).toBeNull();
  });

  it('only a caller whose address matches the PeerJS id it came from', () => {
    for (const meta of [null, undefined, 'x', {}, { from: 'marc' }, { from: '0x123' }, { from: `${MARC}00` }]) {
      expect(waitingCallFrom(base({ meta })), JSON.stringify(meta)).toBeNull();
    }
    for (const fromId of [undefined, '', derive(SARA), `${derive(MARC)}x`, 42]) {
      expect(waitingCallFrom(base({ fromId })), String(fromId)).toBeNull();
    }
  });

  it('never the person already on the call, someone blocked or held by the shield', () => {
    expect(waitingCallFrom(base({ callPeer: MARC.toUpperCase().replace('0X', '0x') }))).toBeNull();
    expect(waitingCallFrom(base({ blocked: (a) => a === MARC }))).toBeNull();
    expect(waitingCallFrom(base({ held: (a) => a === MARC }))).toBeNull();
  });

  it('waits as long as the caller rings, and ends with that caller\'s end signal only', () => {
    expect(WAITING_RING_MS).toBe(RING_MS);
    expect(waitingExpired({ since: 0 }, RING_MS - 1)).toBe(false);
    expect(waitingExpired({ since: 0 }, RING_MS)).toBe(true);
    const w = waitingCallFrom(base())!;
    expect(endsWaiting(w, MARC)).toBe(true);
    expect(endsWaiting(w, ` ${MARC.toUpperCase().replace('0X', '0x')} `)).toBe(true);
    expect(endsWaiting(w, SARA)).toBe(false);
    expect(endsWaiting(null, MARC)).toBe(false);
    expect(endsWaiting(w, undefined)).toBe(false);
  });
});

describe('call waiting (175): the card', () => {
  it('draws who calls, voice or video, and two actions with icon and word', async () => {
    const { CallWaitingCard } = await import('@/components/chat/call/CallWaitingCard');
    const html = renderToStaticMarkup(React.createElement(CallWaitingCard, {
      callerName: 'Marc Vidal', callerAddress: MARC, isVideo: false, currentName: 'Sara Ruiz', onEndAndAnswer() {}, onDecline() {},
    }));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('Marc Vidal is calling you');
    expect(html).toContain('Voice call');
    expect(html).toContain('End the call with Sara Ruiz and answer');
    expect(html).toContain('Decline');
    expect(html).not.toMatch(/hold/i);
    const video = renderToStaticMarkup(React.createElement(CallWaitingCard, {
      callerName: 'Marc Vidal', callerAddress: MARC, isVideo: true, currentName: 'Sara Ruiz', onEndAndAnswer() {}, onDecline() {},
    }));
    expect(video).toContain('Video call');
  });

  it('texts through t(), the ld pieces, nothing on hover, nothing that pulses, no loose colour', () => {
    const src = read('components/chat/call/CallWaitingCard.tsx');
    expect(src).toMatch(/tr\("\{name\} is calling you"/);
    expect(src).toMatch(/tr\("End the call with \{name\} and answer"/);
    expect(src).toContain('ld-btn ld-btn--primary');
    expect(src).toContain('ld-btn ld-btn--text');
    expect(src).toMatch(/<PhoneOff\b[\s\S]*?\{tr\("Decline"\)\}/);
    const c = code('components/chat/call/CallWaitingCard.tsx');
    expect(c).not.toMatch(/hover:|animate-|setInterval|#[0-9a-f]{3,6}\b|text-green|bg-green/i);
  });
});

describe('call waiting (175): the chat', () => {
  const chat = code('components/terminal/LedgerChatV2.tsx');

  it('a dial in the unexpected-state branch is offered to call waiting before it is closed', () => {
    const at = chat.indexOf("holdWaitingCallRef.current(connection)) return;");
    expect(at).toBeGreaterThan(-1);
    const branch = chat.slice(at, at + 600);
    expect(branch.indexOf('noteBusyDialRef.current(connection)')).toBeGreaterThan(-1);
    expect(branch.indexOf('connection.close()')).toBeGreaterThan(-1);
  });

  it('keeps the connection, with a timer for the caller\'s ring and its close as a missed call', () => {
    const body = chat.slice(chat.indexOf('holdWaitingCallRef.current = (connection: any) => {'), chat.indexOf('dropWaitingCallRef.current = (how) => {'));
    expect(body).toMatch(/waitingCallFrom\(\{/);
    expect(body).toMatch(/blocked: \(a\) => blockedPeersRef\.current\.has\(a\)/);
    expect(body).toMatch(/held: \(a\) => g8Hold\(a\)/);
    expect(body).toMatch(/setTimeout\(gone, WAITING_RING_MS\)/);
    expect(body).toMatch(/connection\.on\('close', gone\)/);
  });

  it('missed is the old notice; declined tells the caller and logs it', () => {
    const drop = chat.slice(chat.indexOf('dropWaitingCallRef.current = (how) => {'), chat.indexOf('const ringWaitingCall = '));
    expect(drop).toMatch(/if \(how === 'missed'\) noteBusyDialRef\.current\(w\.connection\)/);
    const decline = chat.slice(chat.indexOf('const declineWaitingCall = '), chat.indexOf('const ringWaitingCallRef = '));
    expect(decline).toMatch(/callEndText\('decline', callIdOf\(w\.connection\)\), \{ to: w\.call\.peer \}/);
    expect(decline).toMatch(/status: 'declined'/);
  });

  it('end and answer hangs up the call as its red key does, then answers the waiting one', () => {
    const body = chat.slice(chat.indexOf('const answerWaitingCall = '), chat.indexOf('const declineWaitingCall = '));
    expect(body.indexOf('endCallRef.current()')).toBeGreaterThan(-1);
    expect(body.indexOf('endCallRef.current()')).toBeLessThan(body.indexOf('ringWaitingCall(w, true)'));
    const ring = chat.slice(chat.indexOf('const ringWaitingCall = '), chat.indexOf('const answerWaitingCall = '));
    expect(ring).toMatch(/pendingConnectionRef\.current = connection/);
    expect(ring).toMatch(/setCallState\('ringing'\)/);
    expect(ring).toMatch(/if \(answerNow\) \{ void answerCallRef\.current\(\); return; \}/);
  });

  it('the waiting caller\'s end signal makes it missed; a free line makes it ring', () => {
    expect(chat).toMatch(/endsWaiting\(waitingNow, msgConvPeer\) && signalBelongsToCall\(sentAtNs, waitingNow\.since, SIGNAL_SKEW_CROSS_DEVICE_MS\)\) dropWaitingCallRef\.current\('missed'\)/);
    expect(chat).toMatch(/if \(callState !== 'idle'\) return;\s*const w = waitingCallRef\.current;[\s\S]{0,400}ringWaitingCallRef\.current\(w, false\)/);
  });

  it('the card shows only over a live call', () => {
    expect(chat).toMatch(/\{waitingCall && callState === 'active' && surfaceVisible && isMounted[\s\S]{0,120}<CallWaitingCard/);
  });
});

describe('call waiting (175): texts, harness and board', () => {
  it('the new texts are in the four dictionaries', () => {
    for (const [l, d] of dicts) {
      for (const k of ['{name} is calling you', 'End the call with {name} and answer', 'Decline', 'Voice call', 'Video call']) {
        expect(d[k], `${l}: ${k}`).toBeTruthy();
      }
      expect(d['{name} is calling you'], l).toContain('{name}');
      expect(d['End the call with {name} and answer'], l).toContain('{name}');
    }
  });

  it('the harness draws it and the shots take it', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toMatch(/case 'call-waiting':[\s\S]*?<CallWaitingCard/);
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toContain("'call-poor', 'call-waiting', 'backup'");
    expect(read('scripts/ui/screenshots.mjs')).toContain("'call-poor', 'call-waiting', 'backup'");
  });

  it('the board no longer offers to hold the first call', () => {
    const gen = read('docs/design/canvas/gen/s3.py');
    const board = gen.slice(gen.indexOf("page('D175.dc.html'"), gen.indexOf('BUILT.append(175)'));
    expect(board).not.toContain('<button type="button" class="bp">Poner a Sara en espera y responder</button>');
    expect(board).toContain('<button type="button" class="bp">Colgar a Sara y responder</button>');
    expect(board).toContain('[FUNCIÓN PROPUESTA] Poner a Sara en espera');
  });

  it('the fichas: 175 approved in its narrowest form, 173 and 178 need the operator', () => {
    expect(read('docs/plan/fichas/175-llamada-en-espera.md')).toMatch(/^Estado: Aprobada por delegación del operador \(16-12-2026\)/m);
    for (const f of ['173-sala-de-espera.md', '178-unirse-por-enlace.md']) {
      expect(read(`docs/plan/fichas/${f}`), f).toMatch(/^Estado: Propuesta\. Necesita decisión del operador/m);
    }
  });
});
