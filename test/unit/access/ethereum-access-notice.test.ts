/**
 * R6 (PROTOCOLO_MAESTRO §10), 13 Dec 2026: the chat warns an unverified account in the last days of entering
 * without ZKPassport (lib/access/ethereum-wallet.ts, components/personhood/EthereumAccessNotice.tsx). Before this,
 * only /wallet said so, and an account that uses the chat never opens /wallet.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ETHEREUM_ACCESS_NOTICE_DAYS,
  ETHEREUM_ACCESS_UNTIL,
  ethereumAccessClosingSoon,
  ethereumAccessDaysLeft,
  ethereumAccessOpen,
} from '@/lib/access/ethereum-wallet';
import { noticeDay } from '@/components/personhood/EthereumAccessNotice';

const END = Date.parse(ETHEREUM_ACCESS_UNTIL);
const DAY = 86_400_000;
const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('days left', () => {
  it('counts whole days, 1 on the last day, 0 once closed', () => {
    expect(ethereumAccessDaysLeft(END)).toBe(1);
    expect(ethereumAccessDaysLeft(END - 1)).toBe(1);
    expect(ethereumAccessDaysLeft(END - DAY)).toBe(1);
    expect(ethereumAccessDaysLeft(END - DAY - 1)).toBe(2);
    expect(ethereumAccessDaysLeft(END - 10 * DAY)).toBe(10);
    expect(ethereumAccessDaysLeft(END + 1)).toBe(0);
  });
  it('a broken date counts as closed, as ethereumAccessOpen does', () => {
    expect(ethereumAccessDaysLeft(END - DAY, 'soon')).toBe(0);
    expect(ethereumAccessOpen(END - DAY, 'soon')).toBe(false);
  });
  it('agrees with ethereumAccessOpen at the edge', () => {
    for (const t of [END - 1, END, END + 1]) expect(ethereumAccessDaysLeft(t) > 0).toBe(ethereumAccessOpen(t));
  });
});

describe('closing soon', () => {
  it('only in the last ETHEREUM_ACCESS_NOTICE_DAYS days of the access', () => {
    expect(ETHEREUM_ACCESS_NOTICE_DAYS).toBe(14);
    expect(ethereumAccessClosingSoon(END - 30 * DAY)).toBe(false);
    expect(ethereumAccessClosingSoon(END - 14 * DAY - 1)).toBe(false);
    expect(ethereumAccessClosingSoon(END - 14 * DAY)).toBe(true);
    expect(ethereumAccessClosingSoon(END - 3 * DAY)).toBe(true);
    expect(ethereumAccessClosingSoon(END)).toBe(true);
    expect(ethereumAccessClosingSoon(END + 1)).toBe(false);
  });
  it('the notice window starts on 18 December 2026 and does not move the end date', () => {
    expect(ETHEREUM_ACCESS_UNTIL).toBe('2026-12-31T23:59:59Z');
    expect(ethereumAccessClosingSoon(Date.parse('2026-12-17T23:59:58Z'))).toBe(false);
    expect(ethereumAccessClosingSoon(Date.parse('2026-12-18T00:00:00Z'))).toBe(true);
  });
});

describe('the notice in the chat', () => {
  const n = read('components/personhood/EthereumAccessNotice.tsx');
  it('is mounted in the chat next to the welcome', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain("import { EthereumAccessNotice as EthereumAccessNoticeWeb } from '@/components/personhood/EthereumAccessNotice';");
    expect(chat).toContain('const EthereumAccessNotice = moneyOnly(EthereumAccessNoticeWeb);'); // not in the Android app 1.0 (lib/edition/play.ts)
    expect(chat).toContain('<EthereumAccessNotice wallet={address} />');
  });
  it('shows only to an account the server calls unverified, in the window, without chat-without-document', () => {
    expect(n).toContain('!ethereumAccessClosingSoon() || chatWithoutDocument() || seenToday(w)');
    // An unknown or failed answer shows nothing: only an explicit "verified: false" opens it.
    expect(n).toContain("if (off || !st || st.verified !== false) return;");
  });
  it('changes no rule: it only reads the date and sends the person to the ZKPassport step', () => {
    expect(n).toContain('window.location.assign(personhoodVerifyUrl(\'\'))');
    expect(n).not.toMatch(/ETHEREUM_ACCESS_UNTIL\s*=/);
    expect(n).not.toMatch(/fetch\([^)]*method:\s*'POST'/);
  });
  it('comes back at most once a day per account', () => {
    expect(noticeDay(Date.parse('2026-12-20T23:00:00Z'))).toBe('2026-12-20');
    expect(noticeDay(Date.parse('2026-12-21T00:00:00Z'))).toBe('2026-12-21');
    expect(n).toContain("const SEEN_KEY = 'hl.eth-access-notice.v1:';");
  });
  it('says what is true after R6 option B: the chat closes, the wallet still opens to take money out', () => {
    expect(n).toContain('From 1 January, the chat opens only after verifying with ZKPassport.');
    expect(n).toContain('Your private wallet still opens so you can take your money out: your balance stays in your Aztec account.');
  });
});
