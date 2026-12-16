/**
 * The in-call chrome (3 Dec 2026): one dock, a "More" sheet with reactions, a self view that moves
 * to any corner and swaps, chrome that hides over video, and reactions sent end to end encrypted.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CALL_REACTIONS, CALL_REACTION_PREFIX, callReactionSignal, parseCallReaction } from '@/lib/calls/reactions';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const chat = read('components/terminal/LedgerChatV2.tsx');
const chrome = read('components/chat/call/CallChrome.tsx');

describe('call reactions', () => {
  it('only the listed emojis travel and are drawn', () => {
    expect(callReactionSignal('❤️')).toBe(`${CALL_REACTION_PREFIX}❤️`);
    expect(callReactionSignal('<img src=x>')).toBeNull();
    expect(parseCallReaction(`${CALL_REACTION_PREFIX}👍`)).toBe('👍');
    expect(parseCallReaction(`${CALL_REACTION_PREFIX}hello`)).toBeNull();
    expect(parseCallReaction('👍')).toBeNull();
    expect(CALL_REACTIONS.length).toBe(7);
  });
  it('are call signals over XMTP, never shown as messages, and drawn only from the person on the call', () => {
    expect(CALL_REACTION_PREFIX.startsWith('__CALL_')).toBe(true);
    expect(chat).toMatch(/executeSendRef\.current\?\.\(signal, \{ to: callPeerAddrRef\.current \|\| undefined \}\)/);
    expect(chat).toMatch(/const reaction = parseCallReaction\(content\);[\s\S]{0,200}&& fromCallPeer\) pushCallReactionRef\.current\(reaction, true\);/);
    expect(chat).toMatch(/if \(now - lastReactionAtRef\.current < CALL_REACTION_GAP_MS\) return;/);
  });
});

describe('call screen', () => {
  it('uses the dock, the More sheet, the self view and the signal orb', () => {
    for (const x of ['<CallDock', '<CallMoreSheet', '<SelfView', '<SignalOrb', '<FloatingReactions']) expect(chat).toContain(x);
    expect(chat).not.toMatch(/<CallControls/);
  });
  it('offers only what the browser can do', () => {
    expect(chat).toMatch(/onAudioOutput=\{canPickOutput && audioOutputs\.length > 1 \?/);
    expect(chat).toMatch(/\.\.\.\(canShareScreen && !isMobile \? \[\{ key: 'share'/);
  });
  it('swaps the two pictures only while both are cameras, and hides the chrome only over video', () => {
    expect(chat).toMatch(/const callViewsSwapped = callSwapped && remoteVideoOn && localHasVideo && !isCamOff;/);
    // Wave 50 (170): on a computer the video is a framed tile, so the chrome covers nothing and stays.
    expect(chat).toMatch(/const callChrome = useAutoHide\(remoteVideoOn && callState === 'active' && !callFramed, 4500, callMoreOpen \|\| showCallSettings\);/);
  });
  it('resets the chrome when a call ends', () => {
    expect(chat).toMatch(/setCallSwapped\(false\); setCallMoreOpen\(false\); setCallReactions\(\[\]\);/);
  });
  it('every key has a label and a pressed state where it toggles', () => {
    expect(chrome).toMatch(/aria-pressed=\{camOn\}/);
    expect(chrome).toMatch(/aria-pressed=\{micMuted\}/);
    expect(chrome).toMatch(/aria-label=\{tr\("End call"\)\}/);
    expect(chrome).toMatch(/aria-expanded=\{!!moreOpen\}/);
  });
});
