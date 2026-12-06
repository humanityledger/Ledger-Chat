/**
 * Call screens, still porcelain (6 Dec 2026): ringing and the voice stage on the liquid glass
 * materials, with nothing that loops. The old screens breathed a halo, rippled three rings, filled
 * three dots in turn, blinked a beacon and pulsed the Answer key, forever.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const screens = read('components/chat/call/CallScreens.tsx');
const css = read('components/chat/call/CallScreens.module.css');
const chat = read('components/terminal/LedgerChatV2.tsx');

describe('call screens are still', () => {
  it('no looping animation: nothing breathes, ripples, blinks or pulses', () => {
    expect(css).not.toMatch(/\binfinite\b/);
    expect(css).not.toMatch(/@keyframes\s+(breathe|ripple|beacon|dots|nudge|answer)\b/);
    for (const gone of ['s.ring', 's.halo', 's.ellipsis', 's.acceptPulse']) expect(screens).not.toContain(gone);
  });

  it('arrives once, and reduced motion keeps it still, voice picture included', () => {
    expect(css).toMatch(/@keyframes appear/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.voice \{ transition: none; transform: none !important; \}/);
  });

  it('the voice picture moves only with the other person\'s voice', () => {
    expect(screens).toMatch(/useVoicePulse\(levelStream, connected, pulse\)/);
    expect(screens).toMatch(/<div ref=\{pulseRef\} className=\{s\.voice\}>/);
  });
});

describe('call screens use the liquid glass materials', () => {
  it('the official logo in the glass capsule, and the keys take the pointer light', () => {
    expect(screens).toMatch(/import \{ LedgerChatIcon \} from '@\/components\/shared\/LedgerChatLogo'/);
    expect(screens).toMatch(/tr\("\{0\}Ledger Chat", \{ 0: <LedgerChatIcon size=\{18\} \/> \}\)/);
    expect(screens).toMatch(/'lg-lens' : 'lg-lens lg-lens-dark'/);
    expect(css).toMatch(/:global\(html\[data-lg-fx\]\) \.key:active \{ scale: none; \}/);
  });

  it('quiet modes: reduced transparency drops the blur, forced colours draw borders', () => {
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)/);
    expect(css).toMatch(/@media \(forced-colors: active\)/);
  });
});

describe('call screens speak correctly', () => {
  it('the dialog names the kind of call in the reader\'s language, not an English word in a slot', () => {
    expect(screens).toMatch(/tr\("Incoming video call from \{peerName\}", \{ peerName \}\) : tr\("Incoming voice call from \{peerName\}", \{ peerName \}\)/);
    expect(screens).not.toMatch(/value: isVideo \? 'video' : 'voice'/);
  });

  it('the clock is a timer beside the status, so a screen reader does not read it every second', () => {
    expect(screens).toMatch(/<span role="status" aria-live="polite">\{status\}<\/span>/);
    expect(screens).toMatch(/role="timer" aria-label=\{tr\("Call duration"\)\}/);
  });

  it('every new text has its Spanish, German, Russian and Chinese entry', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['Calling', 'Call duration', 'Incoming video call from {peerName}', 'Incoming voice call from {peerName}']) expect(d[k], `${lang}: ${k}`).toBeTruthy();
    }
  });
});

describe('Message on an incoming call', () => {
  it('declines, then opens that person\'s chat with the composer ready', () => {
    expect(chat).toMatch(/onMessage=\{\(\) => \{\s*const caller = callPeerAddrRef\.current;\s*void declineCall\(\);\s*if \(caller && \/\^0x\[0-9a-f\]\{40\}\$\/i\.test\(caller\)\) \{/);
    expect(chat).toMatch(/setSidebarTab\('chats'\); setShowList\(false\);\s*setTimeout\(\(\) => \(inputRef\.current as any\)\?\.focus\?\.\(\), 250\);\s*\}\s*\}\}/);
  });
});
