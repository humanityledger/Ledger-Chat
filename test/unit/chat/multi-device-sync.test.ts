/**
 * Same account open on a phone and a computer (28 Nov 2026): messages the live stream missed in a
 * visible chat are fetched and stored by the global scan, and a text sent from the other device to
 * another chat is never pulled into the open one by the optimistic-text shortcut.
 *
 * 30 Nov 2026: throttle lowered to 10 s and slice raised to 8 so multi-device convergence is
 * faster. Pending missed peers survive across poll cycles via pendingMissedRef.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');

describe('multi-device sync', () => {
  it('stores messages the stream missed in visible chats, bounded per run', () => {
    expect(src).toContain('const missedSince = new Map<string, number>()');
    // Peers that couldn't be fetched due to throttle/cap are remembered in pendingMissedRef
    // so they are retried on the next poll instead of being dropped once curMs advances.
    expect(src).toContain('pendingMissedRef.current.set(p,');
    expect(src).toMatch(/nowMs - \(missedFetchAtRef\.current\.get\(p\) \?\? 0\) > 10_000\)/);
    expect(src).toMatch(/\.slice\(0, 20\)/);
    expect(src).toMatch(/const raw = await recentDmMessagesFull\(client, peer, 30\);[\s\S]{0,3600}chatDB\.saveMessages/);
  });

  it('keeps the newest preview when one person has several DM handles', () => {
    expect(src).toMatch(/\(!prevUpd \|\| msgMs > toMs\(prevUpd\.lastAt\)\)/);
  });

  it('matches an optimistic text to the open chat only when the message peer agrees', () => {
    expect(src).toMatch(/optimisticContentMap\.current\.has\(content\) &&\s*\(!normalizedMsgPeer \|\| normalizedMsgPeer === 'unknown' \|\| normalizedMsgPeer === normalizedActivePeer\)/);
  });

  it('syncs wallpapers and delete-for-me across devices via device-sync', () => {
    // Wallpaper changes in setConvWallpaper call setSynced with wallpaper:<peer>.
    expect(src).toMatch(/setSynced\(address, \{ \[`wallpaper:\$\{/);
    // Delete-for-me calls setSynced with delmsg:<id>.
    expect(src).toMatch(/setSynced\(address, \{ \[`delmsg:\$\{id\}`\]/);
    // The onSync handler processes wallpaper: and delmsg: keys from remote.
    expect(src).toContain("keys.filter(k => k.startsWith('wallpaper:'))");
    expect(src).toContain("keys.filter(k => k.startsWith('delmsg:'))");
  });

  it('applies __EDIT__ signals found in fetchHistorical and the fallback poll', () => {
    // fetchHistorical collects edits in historicalEdits and applies to mappedMsgs.
    expect(src).toContain('const historicalEdits: Record<string, string> = {}');
    // The fallback poll processes __EDIT__, __REVOKE__, __PIN__, __UNPIN__ from polled messages.
    expect(src).toContain('processedPollSignalIdsRef');
    expect(src).toContain('pollEdits');
  });

  it('calls syncDeviceSync and pxeEngine.refresh on resume/visibility change', () => {
    expect(src).toContain('syncDeviceSync().catch(() => {})');
    expect(src).toContain('pxeEngine.refresh(effectiveAddress)');
    expect(src).toContain('forceFullSyncRef.current = true');
  });

  it('publishes read:<peer> for 32-hex XMTP group IDs in publishReadRef', () => {
    // publishReadRef accepts both 0x-address and 32-hex XMTP group IDs.
    expect(src).toMatch(/!isXmtpConversationId\(p\)\)\) return/);
  });

  it('clears unread badges already marked read on the other device after each sync', () => {
    expect(src).toContain("getSynced(address, `read:${p}`)");
    // After sync, unread badges for chats read on the other device are cleared.
    expect(src).toContain('clearUnread');
  });
});
