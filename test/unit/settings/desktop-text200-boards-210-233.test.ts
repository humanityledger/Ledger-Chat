/**
 * Wave 49 (16 Dec 2026), plan wave 52 «Ajustes en escritorio y apariencia»: design 210 (Settings on a
 * computer) and design 233 (text at 200 %). 230 (the dark theme seen in a conversation) is reclassified:
 * the dark themes only colour the conversation canvas and bubbles (lib/chat/themes.ts), while the board
 * draws a dark header and composer too.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** Without comments: the notes name the board's words on purpose. */
const code = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const settings = read('components/chat/LedgerSettingsFull.tsx');
const profileCard = read('components/chat/profile/ProfileShare.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const board = read('docs/design/canvas/gen/s4.py');
const themes = read('lib/chat/themes.ts');
const map = read('docs/design/INTEGRATION_MAP.md');
const pending = read('docs/design/PENDIENTE_2026-12-14.md');
const mapRow = (n: string) => map.split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';
const pendingRow = (n: string) => pending.split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';

/** The setting row component (const Row = … up to the Group that follows it). */
const rowSrc = code(settings.slice(settings.indexOf('const Row = ('), settings.indexOf('const Group = (')));
/** The settings header and the content pane's opening. */
const headerSrc = code(settings.slice(settings.indexOf('className="ld-header relative z-10"'), settings.indexOf('Section Navigation')));
const contentSrc = settings.slice(settings.indexOf('data-testid="settings-content"'), settings.indexOf('</h2>', settings.indexOf('data-testid="settings-content"')));

describe('210 Settings on a computer', () => {
  it('keeps the two panes: the list stays on the left and marks the open section', () => {
    expect(settings).toContain("data-layout={phone ? 'phone' : wide ? 'two-panes' : 'one-pane'}");
    expect(settings).toContain("aria-current={activeTab === item.id ? 'page' : undefined}");
  });
  it('the open section is the page title: ld-display, on the left, a token colour, focus kept', () => {
    expect(contentSrc).toContain('data-testid="settings-section-title"');
    expect(contentSrc).toContain('ld-display');
    expect(contentSrc).toContain('sectionTitleRef.current = el');
    expect(contentSrc).not.toMatch(/text-center|text-\[15px\]|text-\[#15171c\]/);
  });
  it('uses the 32 px desktop margin in two panes and 16 px on a phone (NORMA §2)', () => {
    expect(contentSrc).toContain("${wide ? 'px-8 pt-8' : 'px-4 pt-5'}");
  });
  it('the board shows only what Privacy has: no «who can message you» choice, no link previews', () => {
    const d210 = board.slice(board.indexOf('DRAW(210'), board.indexOf('M(211'));
    expect(d210).not.toMatch(/Quién puede escribirte|Vistas previas de enlaces/);
    expect(d210).toContain('Última conexión y en línea');
    expect(settings).toContain('label={tr("Last seen and online")}');
    expect(settings).toContain('label={tr("Read receipts")}');
    expect(settings).toContain('label={tr("Typing indicators")}');
  });
  it('is captured at 1440 × 900, light and dark', () => {
    expect(shots).toContain("['1440x900', { width: 1440, height: 900 }, 1]");
    expect(shots).toContain('harness-settings-privacy-${label}-${scheme}.png');
  });
});

describe('233 text at 200 %: rows grow and nothing is cut', () => {
  it('a setting row lets its value wrap instead of cutting it with an ellipsis', () => {
    expect(rowSrc).not.toMatch(/\btruncate\b|nowrap|textOverflow|line-clamp/);
    expect(rowSrc).toContain('max-w-[45%]');
    expect(rowSrc).toContain('[overflow-wrap:anywhere]');
    expect(rowSrc).toContain('ld-row');
  });
  it('the header title wraps onto a second line and the header grows with it', () => {
    expect(headerSrc).not.toMatch(/nowrap|textOverflow|ellipsis|\btruncate\b/);
    expect(headerSrc).toContain("overflowWrap: 'anywhere'");
    expect(headerSrc).toContain("minHeight: 64");
    expect(headerSrc).toContain("height: 'auto'");
  });
  it('the username line on the profile card wraps too', () => {
    const card = code(profileCard.slice(profileCard.indexOf('export function ProfileHeaderCard'), profileCard.indexOf('Choose a username')));
    expect(card).not.toMatch(/ld-meta truncate/);
    expect(card).toContain('block ld-meta [overflow-wrap:anywhere]');
  });
  it('rows keep a minimum height, never a fixed one', () => {
    const css = read('app/ledger-ds.css');
    const ldRow = css.split('\n').find((l) => l.startsWith('.ld-row {')) ?? '';
    expect(ldRow).toContain('min-height: 56px');
    expect(ldRow).not.toMatch(/[^-]height: \d/);
  });
  it('is captured as a 390 px phone at 200 % zoom (195 CSS px at scale 4)', () => {
    expect(shots).toContain("['390x844-zoom200', { width: 195, height: 422 }, 4]");
    expect(shots).toContain('harness-settings-list-${label}-${scheme}.png');
  });
});

describe('map and PENDIENTE', () => {
  it('210 and 233 are integrated; the status column holds one word', () => {
    for (const n of ['210', '233']) {
      expect(mapRow(n), n).toMatch(/ \| Integrado \|$/);
      expect(pendingRow(n), n).toContain('Integrado');
    }
  });
  it('230 was «Falta una parte» here; wave 76 integrated it (test/unit/chat/dark-theme-board-230.test.ts)', () => {
    expect(themes).toMatch(/A dark theme also reaches the conversation's own\n \* bar and composer \(design 230/);
    expect(pendingRow('230')).toContain('Integrado');
    expect(mapRow('230')).toMatch(/ \| Integrado \|$/);
  });
});
