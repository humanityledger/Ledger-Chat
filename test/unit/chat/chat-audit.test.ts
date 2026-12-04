import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { untranslated } from '../../helpers/untranslated';

// Regressions found in the November 2026 audit of Ledger Chat.
const src = untranslated(readFileSync(join(process.cwd(), 'components/terminal/LedgerChatV2.tsx'), 'utf8'));
const xmtp = readFileSync(join(process.cwd(), 'lib/xmtp/client.ts'), 'utf8');

describe('voice messages', () => {
  it('leaving the chat mid-recording discards the note instead of sending it', () => {
    const unmount = src.slice(src.indexOf('// Auditor Fix: Stop rogue timeouts'), src.indexOf('// Ringtone refs'));
    expect(unmount).toMatch(/isRecordingCancelledRef\.current = true;\s*\n\s*mediaRecorderRef\.current\.stop\(\)/);
  });

  it('opening another chat while recording cancels the recording', () => {
    expect(src).toContain('recordingPeerRef.current !== activePeer');
    expect(src).toMatch(/recordingPeerRef\.current !== activePeer\) \{\s*\n\s*cancelRecording\(\)/);
  });
});

describe('scheduled messages', () => {
  it('are stored with their chat, not fired at whichever chat is open', () => {
    expect(src).not.toMatch(/setTimeout\(\(\) => executeSendRef\.current\?\.\(txt\), delayMs\)/);
    expect(src).toContain('addScheduled(address, { peer: activePeer, content: txt, sendAt })');
    // The sender addresses each message to its own chat.
    expect(src).toContain('await sendMessage(client, m.peer, m.content, address)');
  });

  it('can be reached from the attach menu and a slash command', () => {
    expect(src).toContain("label: 'Schedule a message'");
    // The "/" commands live in lib/chat/composerCommands.ts (2 Dec 2026).
    expect(readFileSync(join(process.cwd(), 'lib/chat/composerCommands.ts'), 'utf8')).toContain("{ id: 'schedule', cmd: '/schedule'");
    expect(src).toContain("case 'schedule': setShowScheduleSheet(true); return;");
  });
});

describe('scheduled calls', () => {
  it('are offered in the attach menu, as /meet and in the Calls tab', () => {
    expect(src).toContain("label: 'Schedule a call'");
    expect(readFileSync(join(process.cwd(), 'lib/chat/composerCommands.ts'), 'utf8')).toContain("{ id: 'meet', cmd: '/meet'");
    expect(src).toContain("case 'meet': setShowMeetingSheet(true); return;");
    expect(src).toContain('onScheduleCall={(addr) =>');
  });

  it('never show their JSON as a preview', () => {
    expect(src).toMatch(/const meeting = parseMeeting\(cleanContent\);\s*\n\s*if \(meeting\) return meetingPreview\(meeting\);/);
  });
});

describe('history and logging', () => {
  it('keeps the loader up while a chat with history is still syncing', () => {
    expect(src).toContain('for (const wait of [1500, 3000, 6000, 10000])');
  });

  it('finds the DM by inbox before scanning every conversation', () => {
    const fn = xmtp.slice(xmtp.indexOf('export async function getMessages'), xmtp.indexOf('export async function discoverNewPeers'));
    expect(fn).toContain('client.conversations.getDmByInboxId(peerInboxId)');
    expect(fn.indexOf('getDmByInboxId')).toBeLessThan(fn.indexOf('client.conversations.listDms()'));
  });

  it('asks the XMTP SDK for warnings and errors only', () => {
    expect(xmtp).toContain("loggingLevel: 'warn'");
  });
});

describe('panels', () => {
  it('Escape closes the top panel, and the header menu opens one at a time', () => {
    expect(src).toContain('const closeChatPanels = useCallback(');
    // The menu closes first; items that open a panel close the others (toggles act in place).
    expect(src).toMatch(/setShowHeaderMenu\(false\);\s*\/\/ Toggles act in place; the others open their own panel\.\s*if \(item\.on === undefined\) closeChatPanels\(\);\s*item\.onClick\(\);/);
  });
});
