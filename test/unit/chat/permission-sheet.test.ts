/** Designs 085 and 174 (14 Dec 2026): a refused microphone or camera opens a sheet, not a toast. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const sheet = fs.readFileSync('components/chat/PermissionSheet.tsx', 'utf8');

describe('PermissionSheet', () => {
  it('opens for a refused call (174) and a refused voice note (085)', () => {
    expect(chat).toMatch(/setPermissionAsk\(\{ kind: 'call', video: type === 'video' \}\);/);
    expect(chat).toMatch(/name === 'NotAllowedError' \|\| \(err as any\)\?\.name === 'PermissionDeniedError'\) setPermissionAsk\(\{ kind: 'voice' \}\);/);
  });
  it('tries again from the tap (a user gesture), or without the camera', () => {
    expect(chat).toMatch(/if \(a\?\.kind === 'voice'\) void startRecording\(\);/);
    expect(chat).toMatch(/void startCall\('audio', lastCallAskRef\.current\.peer\)/);
  });
  it('never claims it can open the phone settings', () => {
    expect(sheet).not.toMatch(/t\('[^']*Open Settings|href=|app-settings:|intent:/);
  });
});
