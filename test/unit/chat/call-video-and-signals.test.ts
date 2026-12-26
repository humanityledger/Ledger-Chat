import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync(path.join(process.cwd(), 'components/terminal/LedgerChatV2.tsx'), 'utf8');

describe('video calls', () => {
  it('sets the active connection ref in the same tick as the state', () => {
    expect(src).toMatch(/const setActiveConnection = \(conn: any\) => \{\s*activeConnectionRef\.current = conn;\s*(?:if \(conn\) callSeal[^\n]*\n\s*)?setActiveConnectionState\(conn\);/);
    expect(src).not.toMatch(/useEffect\(\(\) => \{ activeConnectionRef\.current = activeConnection; \}/);
  });

  it('shows the other camera when its frames arrive and starts every call video', () => {
    expect(src).toMatch(/st\.getVideoTracks\(\)\.some\(\(t\) => t\.readyState === 'live' && !t\.muted\)/);
    expect(src).toMatch(/callType === 'video' && remoteHasVideo && \(callState === 'active' \|\| remoteVideoLive\)/);
    expect(src).toMatch(/if \(stream && el\.paused\) el\.play\(\)\.catch\(\(\) => \{\}\);/);
    expect(src).not.toMatch(/ref=\{el => \{ if \(el && el\.srcObject !== remoteStream\) el\.srcObject = remoteStream; \}\}/);
  });

  it('offers screen sharing where the browser can capture the screen, and says so where it cannot', () => {
    // The "More" sheet lists "Share screen" only where the browser can capture it (computers).
    expect(src).toMatch(/\.\.\.\(canShareScreen && !isMobile \? \[\{ key: 'share'[^\n]*void toggleScreenShare\(\)/);
    expect(src).toMatch(/This browser cannot share your screen/);
  });
});

describe('call signals reach the person being called', () => {
  it('sends the offer to the call target, not to the chat that was open', () => {
    expect(src).toMatch(/executeSend\(callOfferText\(\{ peerId: myStablePeerId, kind: type, callId, seal: sealed\?\.offerField\(\) \}\), \{ to: targetPeer \}\)/);
    // L23 (18 Dec 2026): a call signal without a recipient is refused before the open chat is used.
    expect(src).toMatch(/const executeSend = async \(content: string, opts: \{ to\?: string \} = \{\}\): Promise<boolean> => \{[\s\S]{0,500}if \(isCallSig && !opts\.to\) \{[\s\S]{0,200}const activePeer = opts\.to \|\| activePeerState;/);
  });
  it('answer, decline and hang up go to the person in the call', () => {
    const sent = src.match(/executeSend(?:Ref\.current(?:\?\.)?)?\((?:callEndText|callAnswerText)\([^;]*;/g) ?? [];
    expect(sent.length).toBeGreaterThanOrEqual(10);
    for (const line of sent) expect(line).toMatch(/\{ to(?:: [\w.]+(?: \|\| undefined)?)? \}/);
    // Every end carries the name of its call (lib/calls/call-ids.ts): none is written by hand any more.
    expect(src).not.toMatch(/\('__CALL_(?:HANGUP|DECLINE)__'/);
  });
  it('the Calls tab starts voice calls as audio', () => {
    expect(src).toMatch(/handleStartCall\(type === 'video' \? 'video' : 'audio', addr\)/);
  });
});
