/**
 * Wave 51 (16 Dec 2026): the missing piece of designs 029 (a link code that no longer works) and 043
 * (Undo after a chat-list action), with every sentence backed by the code.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { LINK_CODE_TTL_SEC, linkCodeSpent } from '@/lib/link/link-code';
import { UNDO_MS, canUndo, inverseOf, undoToastOptions, type ListAction } from '@/lib/chat/swipe-undo';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));

const add = read('components/connect/AddThisDevice.tsx');
const screen = read('components/link/PhoneLinkScreen.tsx');
const connect = read('components/landing/ConnectPage.tsx');
const relay = read('lib/auth/deviceKeyRelay.ts');
const requestRoute = read('app/api/auth/device-key/request/route.ts');
const v2 = read('components/terminal/LedgerChatV2.tsx');

describe('029 a link code that no longer works', () => {
  it('two minutes, as the server keeps it, and single use', () => {
    expect(relay).toMatch(new RegExp(`export const INVITE_TTL_SEC = ${LINK_CODE_TTL_SEC};`));
    expect(LINK_CODE_TTL_SEC).toBe(120);
    // Used once: claimInvite takes the code out of the store (takeOnce).
    expect(relay).toContain('const raw = await takeOnce(inviteKey(id));');
  });
  it('only INVITE_INVALID on a request made with a code is a spent code', () => {
    expect(requestRoute).toContain("code: 'INVITE_INVALID'");
    expect(linkCodeSpent('INVITE_INVALID', 'dki-0123.abc')).toBe(true);
    expect(linkCodeSpent('INVITE_INVALID', null)).toBe(false);
    expect(linkCodeSpent('INVITE_INVALID', '')).toBe(false);
    expect(linkCodeSpent('RATE_LIMITED', 'dki-0123.abc')).toBe(false);
    expect(linkCodeSpent(undefined, 'dki-0123.abc')).toBe(false);
  });
  it('the phone shows its own screen with one way on: scan another code', () => {
    expect(add).toContain("if (linkCodeSpent(code, invite)) { setPhase({ k: 'spent' }); return; }");
    expect(add).toContain('data-testid="link-code-spent"');
    expect(add).toContain("t('This code no longer works')");
    expect(add).toContain('onClick={onScanAgain}');
    // The title does not say "expired": the server cannot tell expired, used and unknown apart.
    expect(add).not.toMatch(/t\('This code has expired'\)/);
    expect(screen).toContain('onScanAgain={onScanAgain}');
    expect(connect).toContain('onScanAgain={() => { setLinkInvite(null); setLinkScanner(true); }}');
  });
  it('nothing loops or pulses on that screen', () => {
    const block = add.slice(add.indexOf("phase.k === 'spent'"), add.indexOf("phase.k === 'spent'") + 1400);
    expect(block).not.toMatch(/spinner|animate-|pulse/);
    expect(block).toContain('<Clock size={28}');
  });
});

describe('043 Undo after a chat-list action', () => {
  it('archive, mute and pin have an inverse; read and delete do not', () => {
    const all: ListAction[] = ['archive', 'unarchive', 'pin', 'unpin', 'mute', 'unmute', 'read', 'delete'];
    expect(all.filter(canUndo)).toEqual(['archive', 'unarchive', 'pin', 'unpin', 'mute', 'unmute']);
    for (const a of all.filter(canUndo)) expect(inverseOf(inverseOf(a) as ListAction)).toBe(a);
    expect(inverseOf('read')).toBeNull();
    expect(inverseOf('delete')).toBeNull();
  });
  it('the notice offers Undo for 4 seconds and runs it once', () => {
    const undo = vi.fn();
    const o = undoToastOptions('Deshacer', undo);
    expect(UNDO_MS).toBe(4000);
    expect(o.duration).toBe(4000);
    expect(o.action.label).toBe('Deshacer');
    o.action.onClick();
    o.action.onClick();
    expect(undo).toHaveBeenCalledTimes(1);
  });
  it('the island in the chat draws the action button and honours the duration', () => {
    const bridge = read('components/activities/ToastBridge.tsx');
    const notices = read('lib/activities/notices.ts');
    expect(bridge).toContain("setAction(id, 'action', st.action ? runButton(t.action) : undefined);");
    expect(notices).toContain("if (typeof t.duration === 'number' && t.duration > 0) return t.duration;");
  });
  it('pin, unmute, mute, archive and move to inbox carry Undo; Undo writes the old value back', () => {
    expect(v2).toContain('toast.success(on ? tr("Pinned") : tr("Unpinned"), undoToastOptions(tr("Undo"), () => applyPin(key, !on)));');
    expect(v2).toContain('toast.success(tr("Unmuted"), undoToastOptions(tr("Undo"), () => applyMute(key, true, until)));');
    expect(v2).toContain('toast.success(tr("Muted"), undoToastOptions(tr("Undo"), () => applyMute(key, false)));');
    expect(v2).toContain('const undo = undoToastOptions(tr("Undo"), () => applyArchive(key, isArchived));');
    expect(v2).toContain('toast.success(tr("Archived"), undo);');
    expect(v2).toContain('toast.success(tr("Moved to your inbox"), undo);');
    // Mark as read stays without Undo: the cleared count is not kept.
    expect(v2).toContain('toast.success(tr("Marked as read"));');
  });
  it('delete from the swipe asks first, like the right-click menu', () => {
    expect(v2).toContain("onDelete={() => setListConfirm({ kind: 'delete', peer: conv.peerAddress })}");
    expect(v2).not.toContain('onDelete={() => deleteConversation(conv.peerAddress)}');
  });
});

describe('texts of the wave in es, de, ru and zh', () => {
  const keys = [...new Set([...keysIn(add.slice(add.indexOf("phase.k === 'spent'"))), 'Undo', 'Pinned', 'Unpinned', 'Muted', 'Unmuted', 'Archived', 'Moved to your inbox', 'Delete chat'])];
  it.each(LOCALES)('%s has every key', (l) => {
    const missing = keys.filter((k) => typeof dicts[l][k] !== 'string' || !dicts[l][k].trim());
    expect(missing).toEqual([]);
  });
  it('the menu path names the real labels of Settings in each language', () => {
    const k = 'Link codes last two minutes and work only once. Show a new one on your other device: Settings → Linked devices → Show the code.';
    for (const l of LOCALES) {
      expect(dicts[l][k]).toContain(dicts[l]['Linked devices']);
      expect(dicts[l][k]).toContain(dicts[l]['Show the code']);
    }
  });
});
