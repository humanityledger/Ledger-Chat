import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Contact Requests shows everyone who asked to talk to you', () => {
  const panel = read('components/chat/ContactRequestsPanel.tsx');

  it('lists server requests and the first messages held by the privacy shield', () => {
    expect(panel).toMatch(/fetch\('\/api\/chat\/contacts\/request\?direction=incoming', \{ credentials: 'include'/);
    expect(panel).toMatch(/listQuarantined\(me\)/);
    expect(panel).toMatch(/window\.addEventListener\(QUARANTINE_EVENT, loadHeld\)/);
    expect(panel).toMatch(/acceptRequest\(me, peer\)/);
    expect(panel).toMatch(/dismissRequest\(me, peer\)/);
  });

  it('never sends an address header: the session identifies you (CLAUDE.md §3)', () => {
    expect(panel).not.toMatch(/x-web3-address/);
  });

  it('opening someone by QR code, link or @username sends them a request, once per pair', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat.match(/addedByHandle = true;/g)?.length).toBe(2);
    expect(chat).toMatch(/if \(addedByHandle && \/\^0x\[a-fA-F0-9\]\{40\}\$\/\.test\(peer\)\) \{/);
    expect(chat).toMatch(/body: JSON\.stringify\(\{ toAddress: target \}\),/);
    // The server keeps one request per pair (idempotent) and rate-limits.
    const route = read('app/api/chat/contacts/request/route.ts');
    expect(route).toContain("status: 'ALREADY_PENDING'");
    expect(route).toContain("prefix: 'rl:contact-req'");
  });

  // 14 Dec 2026: the shared sheet follows the design standard (designs 182, 186: Inter titles at
  // 17/22, rows as cards) in the app's liquid glass (crystal sheet, static glass rows).
  it('Contact Requests and New Group share one sheet style: the design standard in liquid glass', () => {
    expect(panel).toMatch(/import s from '\.\/sheets\/HumanSheet\.module\.css';/);
    const group = read('components/chat/CreateGroupModal.tsx');
    expect(group).toMatch(/import hs from '\.\/sheets\/HumanSheet\.module\.css';/);
    expect(group).not.toMatch(/lg-recessed/);
    const css = read('components/chat/sheets/HumanSheet.module.css');
    expect(css).not.toMatch(/font-family: var\(--hl-font-display/);
    expect(css).toMatch(/\.title \{[^}]*font-size: 17px;[^}]*font-weight: 600;/);
    expect(css).toMatch(/\.sheet \{[^}]*backdrop-filter: var\(--lg-blur-sheet/);
  });
});
