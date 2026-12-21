/** Design 201 (14 Dec 2026): Username — the name with its state as an icon and a word, the rules, what a change does. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { USERNAME_MAX, USERNAME_MIN, USERNAME_PROBLEM_TEXT, usernameProblem } from '@/lib/chat/usernames';

const src = fs.readFileSync('components/chat/profile/ProfileShare.tsx', 'utf8');
const editor = src.slice(src.indexOf('export function UsernameEditor'), src.indexOf('// ─── Share: QR code and link'));
const route = fs.readFileSync('app/api/chat/username/route.ts', 'utf8');
const dict = (l: string) => JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')) as Record<string, string>;

describe('Username (201)', () => {
  it('shows the state as an ld-status with an icon, and nothing spins', () => {
    expect(editor).toContain('data-testid="username-editor"');
    expect(editor).toContain('className={`ld-status ld-status--${status.tone}`}');
    expect(editor).toContain('<StatusIcon');
    expect(editor).not.toContain('animate-spin');
  });
  it('translates the lines that carry the name, instead of looking them up as fixed keys', () => {
    expect(editor).toContain('tr("@{name} is taken. Usernames are unique: choose another one.", { name: canonical })');
    expect(editor).toContain('tr("@{name} is available.", { name: canonical })');
    expect(editor).not.toMatch(/text: `@\$\{canonical\}/);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = dict(l);
      for (const t of Object.values(USERNAME_PROBLEM_TEXT)) expect(d[t], `${l}: ${t}`).toBeTruthy();
    }
  });
  it('states the real length from the code, not the board sample', () => {
    expect(editor).toContain('tr("From {min} to {max} characters.", { min: USERNAME_MIN, max: USERNAME_MAX })');
    expect(usernameProblem('ab')).toBe('short');
    expect(usernameProblem('abc')).toBeNull();
    expect(usernameProblem('a'.repeat(USERNAME_MAX + 1))).toBe('long');
    expect(USERNAME_MIN).toBe(3);
  });
  it('says changing the name keeps the link, because the server changes only the name', () => {
    expect(editor).toContain('your link and QR code keep working');
    expect(route).toContain('prisma.chatUsername.update({ where: { walletAddress: who }, data: { username } })');
    expect(editor).not.toMatch(/stops working|deja de funcionar/);
  });
  it('one primary action, Cancel as text', () => {
    expect(editor.match(/ld-btn--primary/g)?.length).toBe(1);
    expect(editor).toContain('className="ld-btn ld-btn--text w-full"');
  });
});
