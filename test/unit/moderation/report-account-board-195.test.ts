/**
 * Wave 90, design 195: report an account. Contact info › Report account opens the report sheet in
 * account mode: the title says what is reported, the account's own reasons (scam or fake investment,
 * pretends to be someone else, spam, and the ones every report has), an optional «Details» field sent
 * only when written, and a note that says what moderation receives and that the account is not told who
 * reported it. The details travel in the report's existing `evidence` field: nothing new is stored, the
 * escalation rules do not change, and nothing about the reporter reaches the reported account.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_REPORT_REASONS, REPORT_DETAILS_MAX, accountReportBody, cleanReportDetails, isKnownReportReason,
} from '@/lib/moderation/report-reasons';
import { REPORT_REASON_VALUES, groupReports, type ReportRow } from '@/lib/moderation/policy';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments, which explain what the board asked for and the code does not do. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const sheet = read('components/chat/ReportMessageSheet.tsx');
const route = read('app/api/moderation/report/route.ts');
const v2 = read('components/terminal/LedgerChatV2.tsx');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const ADDR = '0x' + 'ab'.repeat(20);

describe('195 reasons and details (logic)', () => {
  it('an account has the board reasons first and keeps every reason a report already had', () => {
    const values = ACCOUNT_REPORT_REASONS.map((r) => r.value);
    expect(values.slice(0, 3)).toEqual(['investment_scam', 'impersonation', 'spam']);
    for (const v of ['harassment', 'sexual', 'child_safety', 'other']) expect(values).toContain(v);
    expect(new Set(values).size).toBe(values.length);
  });
  it('the server stores every account reason as is (not cut to an unknown string)', () => {
    for (const r of ACCOUNT_REPORT_REASONS) expect(isKnownReportReason(r.value)).toBe(true);
    expect(REPORT_REASON_VALUES).toContain('investment_scam');
    expect(REPORT_REASON_VALUES).toContain('impersonation');
    expect(isKnownReportReason('ban_them')).toBe(false);
    expect(isKnownReportReason(42)).toBe(false);
  });
  it('details: trimmed, without NUL, cut to the limit, null when empty or not text', () => {
    expect(cleanReportDetails('  sent me a fake exchange link  ')).toBe('sent me a fake exchange link');
    expect(cleanReportDetails('a\u0000b')).toBe('ab');
    expect(cleanReportDetails('   ')).toBeNull();
    expect(cleanReportDetails('')).toBeNull();
    expect(cleanReportDetails(undefined)).toBeNull();
    expect(cleanReportDetails({ text: 'x' })).toBeNull();
    expect(cleanReportDetails('x'.repeat(REPORT_DETAILS_MAX + 40))).toHaveLength(REPORT_DETAILS_MAX);
  });
  it('the body carries details only when written; the same input gives the same body', () => {
    expect(accountReportBody(ADDR, 'spam', '', 1)).toEqual({ kind: 'account', reportedAddress: ADDR, timestamp: 1, reason: 'spam' });
    expect(accountReportBody(ADDR, 'spam', '  ', 1)).not.toHaveProperty('evidence');
    expect(accountReportBody(ADDR, 'impersonation', ' says he is my bank ', 2))
      .toEqual({ kind: 'account', reportedAddress: ADDR, timestamp: 2, reason: 'impersonation', evidence: 'says he is my bank' });
    expect(accountReportBody(ADDR, 'other', 'x', 3)).toEqual(accountReportBody(ADDR, 'other', 'x', 3));
  });
  it('the operator view counts reporters and never lists who they are', () => {
    const rows: ReportRow[] = [
      { messageHash: `account:${ADDR}`, reporterAddress: '0x' + '01'.repeat(20), reason: 'investment_scam', status: 'PENDING', timestamp: '2026-12-24T08:00:00Z', kind: 'account', reportedAddress: ADDR, evidence: 'fake exchange' },
      { messageHash: `account:${ADDR}`, reporterAddress: '0x' + '02'.repeat(20), reason: 'impersonation', status: 'PENDING', timestamp: '2026-12-24T09:00:00Z', kind: 'account', reportedAddress: ADDR },
    ];
    const [g] = groupReports(rows);
    expect(g).toMatchObject({ kind: 'account', reporters: 2, reasons: { investment_scam: 1, impersonation: 1 }, evidence: ['fake exchange'] });
    const out = JSON.stringify(g);
    expect(out).not.toContain('01'.repeat(20));
    expect(out).not.toContain('02'.repeat(20));
  });
});

describe('195 route: same rules, the details in the existing field', () => {
  it('keeps the details of an account report, never of a community report', () => {
    expect(route).toMatch(/: kind === 'message' \|\| kind === 'account' \? cleanEvidence\(body\?\.evidence\) : null;/);
  });
  it('escalation, one report per person and the caller from the session do not change', () => {
    expect(route).toMatch(/const ESCALATE_AT = 3;/);
    expect(route).toMatch(/reportCount >= \(childSafety \? 1 : ESCALATE_AT\)/);
    expect(route).toMatch(/where: \{ messageHash, reporterAddress \}/);
    expect(route).toMatch(/const reporterAddress = await getVerifiedCaller\(req\)/);
    expect(route).toMatch(/prefix: 'rl:mod-report'/);
  });
  it('the answer to the reporter names nobody, and nothing is sent to the reported account', () => {
    const answer = route.slice(route.lastIndexOf('return NextResponse.json({'));
    expect(answer).not.toMatch(/reporterAddress|reportedAddress/);
    expect(code(route)).not.toMatch(/notify\w*\(\s*safeReported|sendTo\w*\(\s*safeReported/);
  });
  it('the operator panel names the two new reasons', () => {
    const panel = read('components/operator/OperatorPanel.tsx');
    expect(panel).toMatch(/investment_scam: 'Scam or fake investment', impersonation: 'Pretends to be someone else'/);
  });
});

describe('195 sheet (structure)', () => {
  it('account mode: its title, its reasons, the details field and the note', () => {
    expect(sheet).toContain('title={target === \'account\' ? t("Report an account") : target === \'member\' ? t("Report a member")');
    expect(sheet).toContain('(account ? ACCOUNT_REPORT_REASONS : REPORT_REASONS).map(r => ({ value: r.value, label: t(r.label) }))');
    expect(sheet).toMatch(/\{account && \(\s*<div>\s*<label htmlFor="report-account-details"/);
    expect(sheet).toContain('maxLength={REPORT_DETAILS_MAX}');
    expect(sheet).toContain('t("Details (optional)")');
    expect(sheet).toContain('t("The account is not told who reported it.")');
    expect(sheet).toContain('t("We send moderation this account\'s address, the reason and the details you wrote. No messages are sent. The chat stays end to end encrypted.")');
  });
  it('the details reset on open, go only from account mode, and never from a community report', () => {
    expect(sheet).toMatch(/setDetails\(''\); \} \}, \[open\]\)/);
    expect(sheet).toContain("const sendDetails = account ? details.trim() : '';");
    expect(sheet).toMatch(/target === 'community'[^\n]*\n\s*\? <PrimaryButton onClick=\{\(\) => onReport\(reason, false, false, sendDetails\)\}/); // '' unless it is an account or a member
  });
  it('the message report is as it was: same reasons, the attached-text switch only for a message', () => {
    expect(sheet).toMatch(/\{ value: 'spam', label: 'Spam or scam' \}/);
    expect(sheet).toMatch(/\{target === 'message' && \(\s*<LdToggleRow/);
  });
  it('the norm: no spinner, no hover-only action, no new colour, nothing from the board the code does not do', () => {
    const c = code(sheet);
    expect(c).not.toMatch(/animate-spin|animate-pulse|Loader2/);
    expect(c).not.toMatch(/group-hover|hover:/);
    expect(c).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    expect(c).not.toMatch(/PLAZO|we review|within \d/i);
  });
  it('the chat sends the details with the account report and still blocks when asked', () => {
    expect(v2).toContain('const reportAccount = async (address: string, reason: string, details = \'\') => {');
    expect(v2).toContain('body: JSON.stringify(accountReportBody(address, reason, details, Date.now())),');
    expect(v2).toMatch(/onReport=\{\(reason, alsoBlock, _includeText, details\) => \{[\s\S]{0,200}void reportAccount\(who, reason, details\);\s*if \(alsoBlock\) blockPeer\(who\);/);
  });
  it('harness: /chat?e2e=conversation&sheet=report-account, with its shot', () => {
    const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(harness).toContain("'links', 'report', 'report-account', 'revoke',");
    expect(harness).toContain('<ReportMessageSheet open target="account" preview={FIXTURE_PEER.displayLabel} onReport={noop} onClose={noop} />');
    expect(read('scripts/ui/screenshots.mjs')).toContain("'links', 'report', 'report-account', 'revoke',");
  });
});

describe('195 texts and map', () => {
  const keys = [
    'Scam or fake investment', 'Pretends to be someone else', 'Spam', 'Report an account', 'Details (optional)',
    'What happened, in your own words', 'The account is not told who reported it.',
    "We send moderation this account's address, the reason and the details you wrote. No messages are sent. The chat stays end to end encrypted.",
  ];
  it('every new text is in es, de, ru and zh', () => {
    for (const l of LOCALES) for (const k of keys) expect([l, k, typeof dicts[l][k]]).toEqual([l, k, 'string']);
    expect(dicts.es['Pretends to be someone else']).toBe('Se hace pasar por otra persona');
    expect(dicts.es['Scam or fake investment']).toBe('Estafa o inversión falsa');
  });
  it('the map row is Integrado and the PENDIENTE row says what stayed out', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 195 |')) ?? '';
    expect(row).toMatch(/ \| Integrado \|$/);
    const p = read('docs/design/PENDIENTE_2026-12-14.md').split('\n').find((l) => l.startsWith('| 195 |')) ?? '';
    expect(p).toMatch(/\*\*Integrado\*\* \(ola 90\)/);
    expect(p).toContain('[PLAZO DE RESPUESTA]');
  });
});
