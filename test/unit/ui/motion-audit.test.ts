/**
 * Motion audit of Ledger Chat (11 Dec 2026): sheets open and close the same way everywhere, on the
 * compositor (transform and opacity), and group creation is no longer offered from the chat.
 */
import fs from 'node:fs';
import { sheetMotion } from '@/lib/ui/sheet-motion';

const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const requests = fs.readFileSync('components/chat/ContactRequestsPanel.tsx', 'utf8');
const glass = fs.readFileSync('app/glassmorphism.css', 'utf8');
const bubbles = fs.readFileSync('app/ledger-chat-settings.css', 'utf8');
const onboarding = fs.readFileSync('components/chat/LedgerChatOnboarding.tsx', 'utf8');

describe('group creation is not offered from the chat', () => {
  it('no button, menu item, empty-state action or modal opens it', () => {
    expect(chat).not.toMatch(/setShowCreateGroup|CreateGroupModal|NewGroupIcon/);
    expect(chat).not.toMatch(/onAddToGroup=/);
  });
});

describe('sheet motion (lib/ui/sheet-motion.ts)', () => {
  it('phones: the sheet rises from the bottom edge and leaves the same way, transform only', () => {
    const { sheet } = sheetMotion({ wide: false, reduced: false });
    expect(sheet.initial).toEqual({ y: '100%' });
    expect((sheet.exit as any).y).toBe('100%');
    expect(JSON.stringify(sheet)).not.toMatch(/filter|height|width|boxShadow/);
  });
  it('wider screens: it settles in from 98 %, with no starting half-opacity jump', () => {
    const { sheet } = sheetMotion({ wide: true, reduced: false });
    expect(sheet.initial).toEqual({ opacity: 0, scale: 0.98, y: 8 });
  });
  it('reduce motion: a short fade and nothing moves', () => {
    const { sheet, scrim } = sheetMotion({ wide: false, reduced: true });
    expect(sheet.initial).toEqual({ opacity: 0 });
    expect(scrim.initial).toEqual({ opacity: 0 });
  });
});

describe('contact requests', () => {
  it('uses the shared sheet motion instead of the 60 % opacity spring', () => {
    expect(requests).toMatch(/useSheetMotion\(\)/);
    expect(requests).not.toMatch(/initial=\{\{ y: 24, opacity: 0\.6 \}\}/);
  });
  it('closes with its exit animation: the chat keeps it inside AnimatePresence', () => {
    // The keyed child of AnimatePresence is its error boundary since X-40 (23 Dec 2026); the panel's exit runs inside it.
    const at = chat.indexOf('<SafeErrorBoundary key="contact-requests"');
    expect(at).toBeGreaterThan(0);
    expect(chat.slice(Math.max(0, at - 260), at)).toMatch(/<AnimatePresence>\s*\{showContactRequests && address && \(\s*$/);
    expect(chat.slice(at, at + 200)).toMatch(/^<SafeErrorBoundary [^\n]*>\s*<ContactRequestsPanel/);
  });
});

describe('app-wide sheets, dots and bubbles', () => {
  it('scrims fade in and sheets over them slide up, with backwards fill so framer exits still run', () => {
    expect(glass).toMatch(/\.lg-scrim \{[^}]*animation: lg-scrim-in 200ms ease-out backwards;/);
    expect(glass).toMatch(/@keyframes lg-sheet-up \{ from \{ translate: 0 100%; \}/);
    expect(glass).not.toMatch(/animation:[^;]*\bboth;/);
  });
  it('live and recording dots pulse with transform and opacity, never box-shadow', () => {
    const pulse = glass.match(/@keyframes lg-pulse \{([^\n]*)\}/)?.[1] ?? '';
    expect(pulse).toMatch(/scale: 3;/);
    expect(pulse).not.toMatch(/box-shadow/);
    expect(glass).not.toMatch(/@keyframes lg-pulse-red/);
  });
  it('reduce motion stops the dots and the sheet entrance', () => {
    expect(glass).toMatch(/\.lg-sync-dot::after, \.lg-rec-dot::after \{ animation: none; opacity: 0; \}/);
  });
  it('the aurora bubble style is a still gradient (no endless repaint of every sent bubble)', () => {
    const rule = bubbles.match(/\.bs-aurora\.msg-bubble-sent \{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(rule).not.toMatch(/animation:/);
  });
  it('onboarding steps never animate a blur, and the progress bar scales instead of resizing', () => {
    expect(onboarding).not.toMatch(/filter: 'blur/);
    expect(onboarding).toMatch(/animate=\{\{ scaleX: i \+ 1 <= step \? 1 : 0 \}\}/);
  });
});
