/**
 * Designs 166 (schedule a call), 171 (sharing your screen) and 177 (call ended: summary), wave 46.
 * Only what the code does: the schedule sheet says who the call is with and where the invitation
 * goes (no link, no reminder: they do not exist); the share bar says with whom, what is shared and
 * how to stop, in words (no file name, no "notifications hidden"); a finished call in the chat opens
 * a summary built from the call log alone (no quality, route or data figures: nothing keeps them).
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { callSummaryOf, deriveCallLog, type CallEntry, type CallSignal } from '@/lib/chat/callLog';
import { I18nProvider } from '@/lib/i18n/client';

// The chat's sheets render into <body> once mounted; on the server they render in place for the test.
vi.mock('@/components/chat/ui/BodyPortal', () => ({ BodyPortal: ({ children }: { children: React.ReactNode }) => children }));

import { CallSummarySheet } from '@/components/chat/call/CallSummarySheet';
import { ScreenShareBar } from '@/components/chat/call/CallChrome';
import { ScheduleMeetingSheet } from '@/components/chat/ScheduleMeetingSheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const es = dicts[0][1];
const html = (el: React.ReactElement, messages?: Record<string, string>) =>
  renderToStaticMarkup(messages ? React.createElement(I18nProvider, { locale: 'es', messages, children: el }) : el);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

const NOTE_166 = 'Sent as an encrypted message in this chat. You both get a Join button ten minutes before. Nothing goes into a calendar unless you add it from the card.';
const NOTE_177 = "Ledger Chat does not record calls. This summary comes from the call's messages in this chat, which are end-to-end encrypted; the other person sees the same call.";
const NEW_KEYS = [
  'Sharing your screen with {name}', 'Only what you chose in the browser is shared, without sound.', NOTE_166, 'Voice only',
  'Call again', 'Back to chat', 'Who called', '{start} to {end}', NOTE_177, 'Started {time}', '{label}, {length}. Show the summary',
];

const T0 = Date.UTC(2026, 11, 16, 10, 0, 0);
const sig = (id: string, content: string, atS: number, fromMe: boolean): CallSignal => ({ id, content, sentAtMs: T0 + atS * 1000, fromMe });

describe('call summary from the log (177, lib)', () => {
  it('an answered call with its hang-up has a summary: start at the answer, end at the hang-up, its length', () => {
    const [e] = deriveCallLog([sig('o', '__CALL_OFFER__:peer-1:audio', 0, true), sig('a', '__CALL_ANSWER__:peer-2', 5, false), sig('h', '__CALL_HANGUP__', 773, true)], T0 + 900_000);
    const s = callSummaryOf(e);
    expect(s).toEqual({ kind: 'audio', callerIsMe: true, startedAtMs: T0 + 5000, endedAtMs: T0 + 773_000, durationSec: 768 });
  });

  it('no summary while it rings or is in progress, nor for a missed, declined or never-ended call', () => {
    const base = { id: 'x', callerIsMe: false, kind: 'video', startedAtMs: T0 } as const;
    for (const status of ['ringing', 'ongoing', 'missed', 'declined'] as const) {
      expect(callSummaryOf({ ...base, status, durationSec: 10 } as CallEntry)).toBeNull();
    }
    // Re-judged as answered after four hours with no hang-up: no length, so no summary.
    expect(callSummaryOf({ ...base, status: 'answered', answeredAtMs: T0 } as CallEntry)).toBeNull();
    expect(callSummaryOf({ ...base, status: 'answered', durationSec: -1 } as CallEntry)).toBeNull();
    expect(callSummaryOf({ ...base, status: 'answered', durationSec: Number.NaN } as CallEntry)).toBeNull();
    expect(callSummaryOf(null)).toBeNull();
    expect(callSummaryOf(undefined)).toBeNull();
  });

  it('without an end time it is the start plus the length; a zero-second call still has one', () => {
    const s = callSummaryOf({ id: 'y', callerIsMe: false, kind: 'video', status: 'answered', startedAtMs: T0, durationSec: 61.4 });
    expect(s).toMatchObject({ startedAtMs: T0, endedAtMs: T0 + 61_000, durationSec: 61, callerIsMe: false, kind: 'video' });
    expect(callSummaryOf({ id: 'z', callerIsMe: true, kind: 'audio', status: 'answered', startedAtMs: T0, durationSec: 0 })?.durationSec).toBe(0);
  });
});

describe('call ended: summary (177)', () => {
  const summary = { kind: 'audio' as const, callerIsMe: true, startedAtMs: T0, endedAtMs: T0 + 768_000, durationSec: 768 };
  const sheet = (props: Partial<React.ComponentProps<typeof CallSummarySheet>> = {}, messages?: Record<string, string>) =>
    html(React.createElement(CallSummarySheet, { summary, onClose: () => undefined, onCallAgain: () => undefined, ...props }), messages);

  it('says the length, who called and when, then "Call again" and "Back to chat"', () => {
    const h = sheet({ peerName: 'Sara Ruiz' });
    expect(h).toContain('Call ended');
    expect(h).toContain('data-testid="call-summary-length"');
    expect(text(h)).toContain('12:48');
    expect(text(h)).toContain('Sara Ruiz');
    expect(text(h)).toContain('Voice call');
    expect(h).toContain('Who called');
    expect(text(h)).toMatch(/Who called\s+You/);
    expect(h).toContain('Call again');
    expect(h).toContain('Back to chat');
    expect(h.replace(/&#x27;/g, "'")).toContain(NOTE_177);
  });

  it('shows no quality, route or data figures: the app does not keep them after a call', () => {
    const t = text(sheet());
    expect(t).not.toMatch(/\bMB\b|\bms\b|%|Route|Relay|Direct|quality/i);
    expect(code('components/chat/call/CallSummarySheet.tsx')).not.toMatch(/rttMs|getStats|bytesReceived|callRoute/);
  });

  it('closed when there is no summary; an incoming call names the other person, or "Your contact"', () => {
    expect(sheet({ summary: null })).not.toContain('call-summary');
    expect(text(sheet({ summary: { ...summary, callerIsMe: false }, peerName: 'Sara Ruiz' }))).toMatch(/Who called\s+Sara Ruiz/);
    expect(text(sheet({ summary: { ...summary, callerIsMe: false } }))).toMatch(/Who called\s+Your contact/);
  });

  it('reads in Spanish from the dictionary', () => {
    const t = text(sheet({}, es));
    expect(t).toContain('Llamar otra vez');
    expect(t).toContain('Volver al chat');
    expect(t).toContain('Ledger Chat no graba las llamadas.');
  });

  it('the chat line opens it only for a finished call, and its texts go through tr', () => {
    const bubble = code('components/chat/MessageBubble.tsx');
    const log = bubble.slice(bubble.indexOf('const CallLogBubble'), bubble.indexOf("CallLogBubble.displayName"));
    expect(log).toContain('const summary = callSummaryOf(e);');
    expect(log).toContain('onOpen={summary ? () => setSummaryOpen(true) : undefined}');
    expect(log).toContain('tr("Ringing")');
    expect(log).toContain('tr("Started {time}", { time: at })');
    expect(log).not.toMatch(/'Ringing'|`Started \$\{at\}`/);
    // The legacy green of the call back button is gone; missed is the danger token with its icon and word.
    const calls = bubble.slice(bubble.indexOf('function CallRow('), bubble.indexOf("CallLogBubble.displayName"));
    expect(calls).not.toMatch(/#1f9d55|#eaf6ef|#fdecec|#d93036/);
    expect(calls).toContain('text-[var(--ld-danger)]');
    expect(bubble).toContain('data-testid="call-log-open"');
  });
});

describe('sharing your screen (171)', () => {
  it('says with whom, that only the chosen surface is shared without sound, and has a 36 px Stop sharing button', () => {
    const h = html(React.createElement(ScreenShareBar, { peerName: 'Estudio Arce', onStop: () => undefined }));
    expect(h).toContain('role="status"');
    expect(h).toContain('data-testid="call-sharing-bar"');
    expect(h).toContain('Sharing your screen with Estudio Arce');
    expect(h).toContain('Only what you chose in the browser is shared, without sound.');
    expect(h).toMatch(/<button type="button"[^>]*>Stop sharing<\/button>/);
    const css = read('components/chat/call/CallChrome.module.css');
    const stop = css.slice(css.indexOf('.shareStop {'), css.indexOf('.shareStop:active'));
    expect(stop).toContain('height: 36px');
    expect(stop).toContain('min-width: 44px');
    expect(css.slice(css.indexOf('.shareBar {'), css.indexOf('.shareIcon'))).not.toMatch(/animation|infinite/);
  });

  it('the claim matches the capture: getDisplayMedia with no audio', () => {
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('getDisplayMedia({ video: true, audio: false })');
  });

  it('the call screen uses it instead of the old 12 px pill; no file name, no "notifications hidden"', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/\{isScreenSharing && \(\s*<ScreenShareBar/);
    expect(chat).not.toContain('{tr("You are sharing your screen")}');
    const bar = code('components/chat/call/CallChrome.tsx');
    expect(bar).not.toMatch(/notification|track\.label|\.pdf/i);
  });

  it('reads in Spanish', () => {
    const t = text(html(React.createElement(ScreenShareBar, { peerName: 'Pablo', onStop: () => undefined }), es));
    expect(t).toContain('Compartes tu pantalla con Pablo');
    expect(t).toContain('Dejar de compartir');
  });
});

describe('schedule a call (166)', () => {
  const sheet = (messages?: Record<string, string>) =>
    html(React.createElement(ScheduleMeetingSheet, { open: true, onClose: () => undefined, peerName: 'Sara Ruiz', onSend: async () => true }), messages);

  it('title, day and time, who it is with, voice only or video, then the note before the button', () => {
    const h = sheet();
    expect(h).toContain('for="meet-title"');
    expect(text(h)).toMatch(/Title/);
    expect(h).toContain('data-testid="meeting-with"');
    expect(text(h)).toMatch(/With\s+Sara Ruiz/);
    expect(h).toContain('Voice only');
    expect(h).toContain(NOTE_166);
    expect(h.indexOf('data-testid="meeting-note"')).toBeLessThan(h.indexOf('Send invitation'));
  });

  it('nothing the code does not do: no link, no reminder', () => {
    const t = text(sheet());
    expect(t).not.toMatch(/Create a link|Remind/);
    const src = code('components/chat/ScheduleMeetingSheet.tsx');
    expect(src).not.toMatch(/Create a link|reminder|Notification\(/i);
  });

  it('on the --ld-* tokens, an error with its icon, no old hex colours', () => {
    const src = read('components/chat/ScheduleMeetingSheet.tsx');
    expect(src).not.toMatch(/#[0-9a-f]{6}\b/i);
    expect(src).toContain('text-[var(--ld-danger)]');
    expect(src).toMatch(/<AlertCircle [^>]*aria-hidden="true" \/>/);
  });

  it('reads in Spanish', () => {
    const t = text(sheet(es));
    expect(t).toContain('Solo audio');
    expect(t).toContain('Título');
    expect(t).toMatch(/Con\s+Sara Ruiz/);
  });
});

describe('texts and harness (wave 46)', () => {
  it('every new text is in the four dictionaries', () => {
    for (const [l, d] of dicts) for (const k of NEW_KEYS) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('the three screens open in the conversation harness and CI shoots them', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    const shots = read('scripts/ui/screenshots.mjs');
    for (const name of ['meeting', 'call-ended', 'call-sharing']) {
      expect(h).toContain(`case '${name}':`);
      expect(shots.match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain(`'${name}'`);
    }
  });
});
