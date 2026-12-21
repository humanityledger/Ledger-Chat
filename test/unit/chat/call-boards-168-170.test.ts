/**
 * Designs 168 (minimised call) and 170 (video call on a computer), wave 50. Only what the code does:
 * the minimised call is the island, which now says «Call with Sara» in words, does not breathe, and
 * has «Back» with its icon to return to the full call; on a computer the other person's camera is a
 * framed tile with their name on it, between the top bar and the dock, and the self view keeps its
 * drag and swap inside that tile. No group call (163 and 172 are a new function), no «People» key.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { present } from '@/components/activities/presentations';
import { FRAMED_INSET, SelfView, StageTag, framedStageClass } from '@/components/chat/call/CallChrome';
import { toDisplayName } from '@/lib/activities/values';
import type { AnyActivity, CallPhase } from '@/lib/activities/types';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const NEW_KEYS = ['Call with {name}', 'Back to the call'];

const NOW = 1_800_000_000_000;
const call = (phase: CallPhase, extra: Partial<{ micMuted: boolean; connectedAt: number }> = {}): AnyActivity => ({
  id: 'call', kind: 'call', startedAt: NOW - 2_000_000,
  attributes: { peer: toDisplayName('Sara Ruiz'), media: 'audio' },
  state: { phase, micMuted: false, cameraOff: false, remoteVideo: false, connectedAt: NOW - 1_930_000, ...extra },
} as AnyActivity);
const ctx = { now: NOW, controls: null, toWindow: () => undefined, dismiss: () => undefined, remote: null };
const html = (n: React.ReactNode) => renderToStaticMarkup(React.createElement(React.Fragment, null, n));

describe('minimised call (168)', () => {
  it('the capsule says what it is in words: «Call with Sara Ruiz» and the time', () => {
    const v = present(call('active'), ctx);
    expect(v.label).toBe('Call with Sara Ruiz');
    expect(html(v.trailing)).toContain('32:10');
    expect(v.spoken).toMatch(/^Call with Sara Ruiz, /);
  });

  it('nothing breathes while the call is minimised, in any phase', () => {
    for (const phase of ['outgoing', 'connecting', 'active', 'reconnecting'] as CallPhase[]) {
      expect(present(call(phase), ctx).live).toBe(false);
    }
  });

  it('the expanded island returns to the full call with an icon and the word «Back»', () => {
    const h = html(present(call('active'), ctx).expanded);
    expect(h).toContain('data-testid="island-call-back"');
    expect(h).toMatch(/data-testid="island-call-back"[^>]*>[\s\S]*?<svg[\s\S]*?<\/svg>\s*Back to the call<\/button>/);
    // The visible word is the button's name: no aria-label that would replace it.
    expect(h).not.toMatch(/aria-label="Open the full call"/);
    // The other keys are unchanged: mute, floating window, end.
    expect(h).toContain('aria-label="Mute"');
    expect(h).toContain('aria-label="Show in a floating window"');
    expect(h).toContain('aria-label="End call"');
  });

  it('a muted or reconnecting call keeps its words and its state', () => {
    const muted = present(call('active', { micMuted: true }), ctx);
    expect(muted.label).toBe('Call with Sara Ruiz');
    expect(muted.spoken).toContain('muted');
    const re = present(call('reconnecting'), ctx);
    expect(re.tone).toBe('warn');
    expect(html(re.trailing)).toContain('Reconnecting');
  });
});

describe('video call on a computer (170)', () => {
  const chat = code('components/terminal/LedgerChatV2.tsx');
  const css = read('components/chat/call/CallChrome.module.css');

  it('framed only for a live video call outside the compact (phone) layout', () => {
    expect(chat).toMatch(/const callFramed = remoteVideoOn && callState === 'active' && !compactLayout;/);
    expect(chat).toMatch(/className=\{callFramed \? framedStageClass : 'absolute inset-0'\} data-hl-call-stage=""/);
    // A tap on a framed video does not hide the chrome: it does not cover anything.
    expect(chat).toMatch(/onClick=\{remoteVideoOn && !callFramed \? callChrome\.toggle : undefined\}/);
  });

  it('the tile says whose picture it is, and swaps to «You» with the self view', () => {
    expect(chat).toMatch(/\{callFramed && \(\s*<StageTag name=\{callViewsSwapped \? tr\("You"\) : \(callPeer \? getDisplayName\(callPeer\) : tr\("Your contact"\)\)\} \/>/);
    expect(renderToStaticMarkup(React.createElement(StageTag, { name: 'Sara Ruiz' }))).toMatch(/data-testid="call-stage-tag">Sara Ruiz</);
  });

  it('no shade over a framed video: the top bar and the dock sit on the background, not on the picture', () => {
    expect(chat).toMatch(/remoteVideoOn && remoteStream && callState === 'active' && !callFramed && \(/);
  });

  it('the self view keeps drag and swap, and settles inside the framed tile', () => {
    expect(chat).toMatch(/framed=\{callFramed\}/);
    const tr = renderToStaticMarkup(React.createElement(SelfView, { corner: 'tr', onCorner: () => undefined, label: 'x', framed: true, children: React.createElement('div') }));
    expect(tr).toContain(`top:${FRAMED_INSET.top + 16}px`);
    expect(tr).toContain(`right:${FRAMED_INSET.side + 16}px`);
    const bl = renderToStaticMarkup(React.createElement(SelfView, { corner: 'bl', onCorner: () => undefined, label: 'x', framed: true, children: React.createElement('div') }));
    expect(bl).toContain(`bottom:${FRAMED_INSET.bottom + 16}px`);
    expect(bl).toContain(`left:${FRAMED_INSET.side + 16}px`);
    // On a phone, the corners are the screen's, 16 px in, or clear of the notch when held sideways (17 Dec 2026).
    const phone = renderToStaticMarkup(React.createElement(SelfView, { corner: 'tr', onCorner: () => undefined, label: 'x', children: React.createElement('div') }));
    expect(phone).toContain('right:max(16px, env(safe-area-inset-right, 0px))');
  });

  it('the CSS frame uses the same numbers as FRAMED_INSET, with a 16 px radius and nothing that moves', () => {
    const rule = css.match(/\.framedStage \{([\s\S]*?)\}/)?.[1] ?? '';
    expect(rule).toContain(`top: ${FRAMED_INSET.top}px;`);
    expect(rule).toContain(`bottom: ${FRAMED_INSET.bottom}px;`);
    expect(rule).toContain(`left: ${FRAMED_INSET.side}px;`);
    expect(rule).toContain(`right: ${FRAMED_INSET.side}px;`);
    expect(rule).toContain('border-radius: 16px;');
    expect(typeof framedStageClass).toBe('string');
    const tag = css.match(/\.stageTag \{([\s\S]*?)\}/)?.[1] ?? '';
    expect(tag).toContain('font-size: 13px;');
    expect(tag).not.toMatch(/animation|transition/);
  });
});

describe('harness, screenshots and texts (wave 50)', () => {
  it('call-desktop shows the frame, its name, the self view and the dock; call-minimised puts a call in the island', () => {
    const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(harness).toMatch(/'call-sharing', 'call-desktop', 'call-minimised', 'call-minimised-open'\] as const;/);
    expect(harness).toMatch(/store\.setPresentation\('island'\);\s*if \(open\) store\.expand\('call'\);/);
    expect(harness).toMatch(/case 'call-desktop':[\s\S]*?framedStageClass[\s\S]*?<StageTag[\s\S]*?<SelfView[^>]*framed[\s\S]*?<CallDock/);
    expect(read('scripts/ui/screenshots.mjs')).toMatch(/'call-sharing', 'call-desktop', 'call-minimised', 'call-minimised-open'\];/);
  });

  it('the new texts are in es, de, ru and zh, with the placeholder kept', () => {
    for (const [l, d] of dicts) {
      for (const k of NEW_KEYS) expect(d[k], `${l}: ${k}`).toBeTruthy();
      expect(d['Call with {name}']).toContain('{name}');
    }
    expect(dicts[0][1]['Back to the call']).toBe('Volver');
  });

  it('the board of 168 is a call between two people, as in the app', () => {
    const gen = read('docs/design/canvas/gen/s3.py');
    expect(gen).toMatch(/CHAT\(168, 'Sara Ruiz'/);
    expect(gen).toContain('Llamada con Sara Ruiz · 32:10');
    expect(gen).not.toMatch(/CHAT\(168, 'Estudio Arce'/);
  });
});
