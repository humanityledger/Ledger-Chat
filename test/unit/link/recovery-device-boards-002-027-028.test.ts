/**
 * Designs 002 (recover the account), 027 (new device: scan) and 028 (approve a new device), 15 Dec 2026:
 * the board structure on the screens that do this today, with the same actions as before, nothing that
 * moves by itself, and no sentence the code does not back.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { requestedWhen } from '@/lib/link/request-time';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const add = read('components/connect/AddThisDevice.tsx');
const scanner = read('components/link/PhoneLinkScanner.tsx');
const css = read('components/link/PhoneLink.module.css');
const approver = read('components/link/DeviceKeyApprover.tsx');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const rule = (sel: string) => {
  const i = css.indexOf(`\n${sel} {`);
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};

describe('requestedWhen (028)', () => {
  const at = new Date(2026, 11, 15, 22, 40, 0).getTime();
  it('says "just now" under a minute, and for a time ahead of this clock', () => {
    expect(requestedWhen(at, at)).toEqual({ key: 'Requested just now' });
    expect(requestedWhen(at, at + 59_999)).toEqual({ key: 'Requested just now' });
    expect(requestedWhen(at + 30_000, at)).toEqual({ key: 'Requested just now' });
  });
  it('gives the time of day after a minute', () => {
    const r = requestedWhen(at, at + 5 * 60_000, 'es');
    expect(r.key).toBe('Requested at {time}');
    expect(r.key === 'Requested at {time}' && r.params.time).toMatch(/22.40/);
  });
  it('never throws on a bad time or locale', () => {
    expect(requestedWhen(Number.NaN, at)).toEqual({ key: 'Requested just now' });
    expect(requestedWhen(at, at + 120_000, 'not a locale').key).toBe('Requested at {time}');
  });
});

describe('002: recovering the account, where the code does it (AddThisDevice)', () => {
  const help = add.slice(add.indexOf('data-testid="recovery-help"'), add.indexOf(") : phase.k === 'intro' ? ("));
  it('shows "If something went wrong" from the existing help row, without changing the two ways in', () => {
    expect(add).toMatch(/title=\{t\('What to do if you have none'\)\} onClick=\{\(\) => setHelp\(\(v\) => !v\)\}/);
    expect(add).toMatch(/onClick=\{busy \? undefined : onRetry\}/);
    expect(add).toMatch(/onClick=\{busy \? undefined : \(\) => void create\(\)\}/);
    expect(help).toContain("t('If something went wrong')");
    expect(help).toContain("t('You have neither')");
  });
  it('says only what is true: no reset, no second account, nothing about signing a stolen phone out', () => {
    expect(help).toContain('There is no password we could reset.');
    expect(help).toContain("t('Nobody can open it for you, not even us. Each person may hold only one account, so a new one is refused too.')");
    // Backed by the security model page and by the server (one person, one account).
    expect(read('lib/docs/pages/security.ts')).toContain('because each person may hold only one account, a new one is refused');
    expect(read('app/api/personhood/claim/route.ts')).toContain('one person, one account');
    expect(help).not.toMatch(/stolen|robado|brings? (your|the) chats/i);
  });
  it('links to the page that explains recovery, in a new tab, so the sign-in stays where it is', () => {
    expect(help).toMatch(/href="\/docs\/security-model" target="_blank" rel="noopener noreferrer"/);
    expect(help).toContain("t('How recovery works')");
  });
});

describe('027: scanning the code of the other device (PhoneLinkScanner)', () => {
  it('says what the screen does, where the code is and what happens next', () => {
    expect(scanner).toContain('data-testid="link-scan-hint"');
    expect(scanner).toContain("<b>{t('Link this device')}</b>");
    expect(scanner).toContain("t('On your other phone or computer: Settings → Linked devices → Show the code.')");
    expect(scanner).toContain("t('Your other device will ask you to confirm, and this device will create its own passkey with Face ID, your fingerprint or your screen lock.')");
  });
  it('states are an icon and a word, announced politely', () => {
    expect(scanner).toMatch(/role="status" aria-live="polite"/);
    expect(scanner).toMatch(/<Check size=\{14\} aria-hidden="true" \/>\{t\('Code found'\)\}/);
    expect(scanner).toMatch(/<AlertCircle size=\{14\} aria-hidden="true" \/>\{t\('This is not a Ledger Chat link code'\)\}/);
  });
  it('the window is still: no sweep, no breathing corners, no gold, no green glow', () => {
    expect(scanner).not.toContain('s.sweep');
    expect(rule('.win .bracket')).toMatch(/border-color: #ffffff;[^}]*animation: none/);
    expect(rule('.win .bracket')).not.toMatch(/f4d06a|d4a43a/);
    expect(rule(".win[data-found='true'] .bracket")).toMatch(/animation: none/);
    expect(rule(".win[data-found='true'] .bracket")).not.toContain('3ddc84');
    expect(rule('.hint .pill')).not.toMatch(/61, 220, 132/);
  });
  it('close is a 44 px target and still closes with Escape', () => {
    expect(rule('.close')).toMatch(/width: 44px; height: 44px/);
    expect(scanner).toMatch(/if \(e\.key === 'Escape'\) cb\.current\.onClose\(\)/);
  });
});

describe('028: approving a new device (DeviceKeyApprover)', () => {
  const dialog = approver.slice(approver.indexOf('data-testid="devkey-approve"'));
  it('has the board order: title, which device and when, the code under "Check that it matches", the warning', () => {
    const order = ["tr('Approve a device')", 'current.req.label}</p>', 'tr(when.key', "tr('Check that it matches')", '{current.code}', "tr('The same code appears on the other device')", '<LdNote icon="alert">'];
    let last = -1;
    for (const o of order) { const i = dialog.indexOf(o); expect(i, o).toBeGreaterThan(last); last = i; }
  });
  it('keeps the same answers: X and "Not me" refuse, one primary button asks for the passkey', () => {
    expect(dialog).toMatch(/className="ld-icon-btn" aria-label=\{tr\('Not me'\)\} onClick=\{deny\}/);
    expect(dialog).toMatch(/onClick=\{deny\} disabled=\{busy\} className="ld-btn ld-btn--secondary"/);
    expect(dialog).toMatch(/onClick=\{approve\} disabled=\{busy\} className="ld-btn ld-btn--primary"/);
    expect(dialog.match(/ld-btn--primary/g)).toHaveLength(1);
    expect(approver).toContain('g8.unlockPasskeyFor(');
  });
  it('says what approving gives, as before', () => {
    expect(dialog).toContain("tr('Whoever has that device will open your account, your messages and your balances. Different code, or not you? Tap Not me.')");
  });
  it('nothing spins or blinks: no looping spinner, the tab title is marked once', () => {
    expect(approver).not.toMatch(/animate-spin|Loader2/);
    const hidden = approver.slice(approver.indexOf('function alertHidden'), approver.indexOf('export function DeviceKeyApprover'));
    expect(hidden).not.toMatch(/setInterval/);
    expect(hidden).toContain('document.title = `\\u25CF ${mark}`;');
  });
  it('no raw colours in the dialog card itself', () => {
    const card = dialog.slice(dialog.indexOf('<div className="w-full'));
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
});

describe('texts', () => {
  it('every key the three screens show is in the four dictionaries', () => {
    const keys: string[] = [];
    for (const src of [add, scanner, approver]) for (const m of src.matchAll(/\b(?:t|tr)\('((?:[^'\\]|\\.)*)'/g)) keys.push(m[1].replace(/\\'/g, "'"));
    keys.push('Requested just now', 'Requested at {time}');
    expect(keys.length).toBeGreaterThan(40);
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
  });
});
