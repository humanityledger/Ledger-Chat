/**
 * Designs 164 (call that doesn't connect) and 180 (video settings), wave 53. Only what the code does.
 *
 * 164: a call reaches "connecting" only after it was answered; when no network path is found the call
 * closes on a sheet (not a 7 s notice) that says what happened, from what the app knows (voice or
 * video, who, whether our relay was offered), with «Call again» and «Write». Not the board's «Sara
 * didn't receive the call» (she answered), the relay's name or «12 s without an answer».
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CALL_FAILURE_KEYS, callFailureFrom, failureReasons } from '@/lib/calls/connect-failure';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const SARA = '0x1111111111111111111111111111111111111111';

describe('call that doesn\'t connect (164): the record', () => {
  it('keeps who, voice or video, and whether our relay was offered', () => {
    expect(callFailureFrom({ peer: SARA, kind: 'video', relayOffered: true, now: 5 })).toEqual({ peer: SARA, kind: 'video', relayOffered: true, at: 5 });
    expect(callFailureFrom({ peer: ` ${SARA} `, kind: 'audio', relayOffered: false, now: 5 })?.peer).toBe(SARA);
  });

  it('anything that is not video is a voice call', () => {
    for (const kind of [undefined, null, '', 'audio', 'screen']) expect(callFailureFrom({ peer: SARA, kind, relayOffered: false })?.kind).toBe('audio');
  });

  it('no sheet without someone to call back', () => {
    for (const peer of [null, undefined, '', 'sara', '0x123', 'group-harness-family', `${SARA}00`]) {
      expect(callFailureFrom({ peer, kind: 'audio', relayOffered: true }), String(peer)).toBeNull();
    }
  });

  it('what happened: the network path first, then the relay as it was', () => {
    expect(failureReasons({ relayOffered: true }).map((r) => r.id)).toEqual(['network', 'relay']);
    expect(failureReasons({ relayOffered: false }).map((r) => r.id)).toEqual(['network', 'no-relay']);
  });

  it('says nothing the app does not know', () => {
    const all = CALL_FAILURE_KEYS.join(' ');
    expect(all).not.toMatch(/didn't receive|did not receive|\d+\s?s\b|seconds|Europe|Settings ›/i);
    expect(all).toContain('was answered');
  });
});

describe('call that doesn\'t connect (164): the sheet', () => {
  it('draws the board: title, what happened, the note and two actions with icon and word', async () => {
    const { CallFailedSheet } = await import('@/components/chat/call/CallFailedSheet');
    const f = callFailureFrom({ peer: SARA, kind: 'audio', relayOffered: true })!;
    // The sheet portals into document.body; render its body through a stub of the portal.
    const src = read('components/chat/call/CallFailedSheet.tsx');
    expect(src).toMatch(/title=\{tr\("Couldn't connect"\)\}/);
    expect(src).toContain('className="ld-card" data-testid="call-failed-reasons"');
    expect(src).toContain('className="ld-note" data-testid="call-failed-note"');
    expect(src).toMatch(/data-testid="call-failed-again"[\s\S]*?<(Phone|Video)\b[\s\S]*?\{tr\("Call again"\)\}/);
    expect(src).toMatch(/data-testid="call-failed-write"[\s\S]*?<MessageSquare\b[\s\S]*?\{tr\("Write a message"\)\}/);
    // No hover-only action, nothing that pulses, no colour that says the state alone.
    expect(code('components/chat/call/CallFailedSheet.tsx')).not.toMatch(/hover:|animate-|#25D366|text-green|bg-green/);
    // Closed, it renders nothing.
    expect(renderToStaticMarkup(React.createElement(CallFailedSheet, { failure: null, onClose() {}, onCallAgain() {}, onWrite() {} }))).toBe('');
    expect(f.kind).toBe('audio');
  });

  it('the chat opens the sheet instead of the notice, before the call is torn down', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    const body = chat.slice(chat.indexOf('connectFailedRef.current = () => {'), chat.indexOf('const goLiveWhenConnectedRef'));
    expect(body).toMatch(/callFailureFrom\(\{ peer: callPeerAddrRef\.current, kind: callTypeRef\.current, relayOffered: ownTurnRef\.current \}\)/);
    expect(body.indexOf('setCallFailure(failure)')).toBeGreaterThan(-1);
    expect(body.indexOf('setCallFailure(failure)')).toBeLessThan(body.indexOf('performEndCallRef.current()'));
    // The notice stays only for a call without a peer to call back.
    expect(body).toMatch(/if \(failure\) setCallFailure\(failure\);\s*else toast\.error/);
  });

  it('«Call again» repeats the same kind of call with the same person; «Write» opens their chat', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    const mount = chat.slice(chat.indexOf('<CallFailedSheet'), chat.indexOf('<CallFailedSheet') + 900);
    expect(mount).toMatch(/onCallAgain=\{\(f\) => \{ void startCall\(f\.kind, f\.peer\); \}\}/);
    expect(mount).toMatch(/setActivePeer\(f\.peer\)/);
    expect(mount).toMatch(/inputRef\.current as any\)\?\.focus/);
    // A new call replaces an old failure sheet.
    expect(chat).toMatch(/if \(callState === 'calling' \|\| callState === 'ringing'\) setCallFailure\(null\)/);
  });

  it('every text is in the four dictionaries', () => {
    for (const [l, d] of dicts) for (const k of [...CALL_FAILURE_KEYS, 'Write a message', 'Call again', 'What happened']) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('opens in the conversation harness and CI shoots it', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toContain("case 'call-failed':");
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'call-failed'");
  });
});
