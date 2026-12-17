/**
 * Call and video call visibility, after a live test on an iPhone and an Android (17 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { videoFit } from '@/components/chat/call/CallChrome';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('the large picture is not cut when its shape is opposite to the screen', () => {
  it('upright phone camera in a wide tile (a computer): the whole picture', () => {
    expect(videoFit(9 / 16, 16 / 9)).toBe('contain');
    expect(videoFit(3 / 4, 1.6)).toBe('contain');
  });
  it('laptop camera on an upright phone: the whole picture', () => {
    expect(videoFit(16 / 9, 390 / 844)).toBe('contain');
  });
  it('same shapes fill the screen, as before', () => {
    expect(videoFit(9 / 16, 390 / 844)).toBe('cover');
    expect(videoFit(16 / 9, 1440 / 900)).toBe('cover');
    // Nearly square pictures never get bars.
    expect(videoFit(1.1, 0.95)).toBe('cover');
  });
  it('before the first frame, cover', () => {
    expect(videoFit(0, 0.5)).toBe('cover');
    expect(videoFit(NaN, 1)).toBe('cover');
  });
  it('the call screen draws both large pictures with StageVideo', () => {
    const src = read('components/terminal/LedgerChatV2.tsx');
    expect(src).toMatch(/<StageVideo stream=\{localStream\} mirror=\{activeCamera === 'user'\} attach=\{attachVideo\} \/>/);
    expect(src).toMatch(/<StageVideo stream=\{remoteStream\} attach=\{attachVideo\} \/>/);
    expect(src).not.toMatch(/autoPlay playsInline muted className="w-full h-full object-cover"/);
  });
});

describe('the small self view takes the picture shape and fits short screens', () => {
  const css = read('components/chat/call/CallChrome.module.css');
  it('a wide camera gets a wide tile', () => {
    expect(css).toMatch(/\.pipWide \{ width: 160px; height: 112px; \}/);
    expect(read('components/chat/call/CallChrome.tsx')).toMatch(/addEventListener\('loadedmetadata', measure, true\)/);
  });
  it('the large tile needs height too, and a sideways phone gets a smaller one', () => {
    expect(css).toMatch(/@media \(min-width: 768px\) and \(min-height: 600px\) \{ \.pip \{/);
    expect(css).not.toMatch(/@media \(min-width: 768px\) \{ \.pip \{/);
    expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 500px\) \{\s*\.pip \{ width: 96px/);
  });
  it('corners stay clear of the notch on a sideways phone', () => {
    expect(read('components/chat/call/CallChrome.tsx')).toMatch(/max\(16px, env\(safe-area-inset-left, 0px\)\)/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toMatch(/pl-\[max\(16px,env\(safe-area-inset-left\)\)\]/);
  });
});

describe('ringing screens on a phone held sideways keep their keys on screen', () => {
  const css = read('components/chat/call/CallScreens.module.css');
  it('side by side below 500 px of height', () => {
    const block = css.slice(css.indexOf('@media (orientation: landscape) and (max-height: 500px)'));
    expect(block).toMatch(/grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/);
    expect(block).toMatch(/\.screen > \.capsule \{ grid-column: 1 \/ -1; \}/);
    expect(block).toMatch(/\.stage \{ padding: 64px 24px 104px; \}/);
  });
});

describe('words on call screens are in the reader\'s language', () => {
  it('no English-only status on the window and the island', () => {
    expect(read('components/activities/CallWindow.tsx')).toMatch(/phase === 'outgoing' \? t\("Calling"\) : t\("Connecting"\)/);
    const p = read('components/activities/presentations.tsx');
    expect(p).toMatch(/label: tr\("Call ended"\)/);
    expect(p).toMatch(/tr\("Calling"\) : phase === 'connecting' \? tr\("Connecting"\) : warn \? tr\("Reconnecting"\)/);
  });
  it('an unknown caller is named in the reader\'s language', () => {
    const src = read('components/terminal/LedgerChatV2.tsx');
    expect(src).not.toMatch(/: 'Unknown caller'/);
    expect(src).not.toMatch(/peerName: callPeer \? getDisplayName\(callPeer\) : 'Unknown'/);
  });
  it('clocks are not rewritten by a page translator (they froze on a translated page)', () => {
    expect(read('components/chat/call/CallScreens.tsx')).toMatch(/<span translate="no">\{formatCallDuration/);
    expect(read('components/activities/CallWindow.tsx')).toMatch(/className=\{s\.chip\} aria-hidden="true" translate="no"/);
  });
});

describe('notices and buttons stay clear of the notch, the top bar and the dock', () => {
  const src = read('components/terminal/LedgerChatV2.tsx');
  it('no fixed pixel tops or bottoms for the call notices', () => {
    expect(src).not.toMatch(/absolute top-\[120px\] left-1\/2/);
    expect(src).not.toMatch(/absolute top-\[72px\] left-1\/2/);
    expect(src).not.toMatch(/absolute bottom-\[132px\] left-1\/2/);
  });
  it('the island keys wrap instead of running out of it', () => {
    const css = read('components/activities/activities.module.css');
    expect(css).toMatch(/\.actions \{\s*display: flex;\s*flex-wrap: wrap;/);
    expect(css).toMatch(/\.btn \{[^}]*flex: none;\s*white-space: nowrap;/);
  });
  it('the floating window says it is waiting before the first frame, not a black box', () => {
    expect(read('components/activities/CallWindow.tsx')).toMatch(/ratio === null && \(\s*<div className=\{s\.noVideo\}/);
  });
});
