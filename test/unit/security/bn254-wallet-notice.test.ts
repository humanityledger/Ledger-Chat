/**
 * The BN254 notice in the private wallet (prompt F0.4, 7 Dec 2026): shown once per device until
 * dismissed, remembered in this browser only, linking to /docs/bn254. The permanent "Proofs (BN254)"
 * line in the Security view is separate and always shown.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { WALLET_NOTICE, NOTICE_STORAGE_KEY, dismissNotice, noticeVisible, type NoticeStorage } from '@/lib/security/wallet-notice';
import { STATUS_NOTICES } from '@/lib/status/notices';

function memory(): NoticeStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, String(v)) };
}
const broken: NoticeStorage = {
  getItem: () => { throw new Error('blocked'); },
  setItem: () => { throw new Error('blocked'); },
};

describe('wallet security notice', () => {
  it('repeats the /status notice and links to /docs/bn254', () => {
    expect(WALLET_NOTICE).not.toBeNull();
    expect(STATUS_NOTICES.map((n) => n.id)).toContain(WALLET_NOTICE!.id);
    expect(WALLET_NOTICE!.href).toBe('/docs/bn254');
    expect(WALLET_NOTICE!.title).toBe('Security notice about BN254');
  });
  it('shows until dismissed, then stays hidden on this device', () => {
    const s = memory();
    expect(noticeVisible(WALLET_NOTICE, s)).toBe(true);
    expect(dismissNotice(WALLET_NOTICE!, s)).toBe(true);
    expect(s.data.get(NOTICE_STORAGE_KEY)).toBe(WALLET_NOTICE!.id);
    expect(noticeVisible(WALLET_NOTICE, s)).toBe(false);
  });
  it('a later notice shows again after an older one was dismissed', () => {
    const s = memory();
    s.setItem(NOTICE_STORAGE_KEY, 'older-notice');
    expect(noticeVisible(WALLET_NOTICE, s)).toBe(true);
  });
  it('blocked or missing storage shows the notice and reports that the dismissal was not kept', () => {
    expect(noticeVisible(WALLET_NOTICE, broken)).toBe(true);
    expect(noticeVisible(WALLET_NOTICE, null)).toBe(true);
    expect(dismissNotice(WALLET_NOTICE!, broken)).toBe(false);
    expect(dismissNotice(WALLET_NOTICE!, null)).toBe(false);
    expect(noticeVisible(null, memory())).toBe(false);
  });
  it('the wallet overview renders it, and it sends nothing anywhere', () => {
    const panel = fs.readFileSync('components/zk/ZkWalletPanel.tsx', 'utf8');
    expect(panel).toMatch(/view === 'overview' && ready && <SecurityNotice \/>/);
    const ui = fs.readFileSync('components/zk/wallet/SecurityNotice.tsx', 'utf8');
    expect(ui).not.toMatch(/fetch\(|sendBeacon|document\.cookie/);
    expect(ui).toMatch(/dismissNotice\(/);
    // The permanent line stays in the Security view.
    expect(fs.readFileSync('components/zk/wallet/SecurityCenter.tsx', 'utf8')).toMatch(/Proofs \(BN254\)/);
  });
  it('its texts are in every interface dictionary', () => {
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of [WALLET_NOTICE!.title, WALLET_NOTICE!.linkLabel, 'Dismiss']) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
