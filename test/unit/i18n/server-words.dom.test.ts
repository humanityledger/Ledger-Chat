// @vitest-environment jsdom
/** What the server answers reaches the person in their words, never as it comes (lib/i18n/server-words.ts, 25 Dec 2026). */
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { SAID, serverWords } from '@/lib/i18n/server-words';

const edition = vi.hoisted(() => ({ money: true }));
vi.mock('@/components/edition/useMoneyInApp', () => ({ useMoneyInApp: () => edition.money }));
vi.mock('@/components/settings/DeleteAccountSheet', () => ({
  DeletedAndKept: () => null,
  DeleteAccountSheet: ({ onDeleted }: { onDeleted: () => void }) => React.createElement('button', { type: 'button', 'data-testid': 'yes', onClick: onDeleted }, 'yes'),
}));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const dictionary = (l: string): Record<string, string> => Object.assign({}, JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')),
  ...readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`lib/i18n/messages/${l}.d/${f}`, 'utf8'))));

describe('the server\'s words', () => {
  const es = dictionary('es'), t = ((k: string) => es[k] ?? k) as never;

  it('are shown in the reader\'s language when they say something to the person', () => {
    expect(serverWords('This one-time invite has already been used.', 'x', t)).toBe('Alguien ya ha usado esta invitación, y solo vale una vez. Pide otra.');
    expect(serverWords('Message issued in future — check your device clock.', 'x', t)).toMatch(/^El reloj de este dispositivo/);
  });

  it('and otherwise the screen says its own', () => {
    for (const said of ['Internal server error', 'Forbidden — you are not the recipient of this request', '', null, undefined, 500, { a: 1 }, 'toString', '__proto__']) {
      expect(serverWords(said, 'No se ha podido.', t)).toBe('No se ha podido.');
    }
  });

  it('are the ones the server still says, each with its four translations', () => {
    const server = execSync('git ls-files app/api', { encoding: 'utf8' }).trim().split('\n').filter((f) => f.endsWith('.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(Object.keys(SAID).filter((k) => !server.includes(k))).toEqual([]);
    for (const l of ['es', 'de', 'ru', 'zh']) { const d = dictionary(l); expect(Object.values(SAID).filter((k) => !d[k]), l).toEqual([]); }
  });

  it('no other screen shows them as they come', () => {
    const raw = execSync(`git grep -n -E "toast\\.(error|warning)\\((d|data|res|r|j|body)\\??\\.error" -- components app ':!app/api' || true`, { encoding: 'utf8' });
    // Three in the chat itself, asked of its owner in docs/audit/PRODUCCION/CUENTA_3.md.
    expect(raw.split('\n').filter((x) => x && !/^components\/(terminal|communities)\//.test(x))).toEqual([]);
  });
});

describe('after deleting an account', () => {
  it.each([[true, /private wallet.*not while the wallet holds funds/], [false, /copy of your chats\. To erase it/]] as const)('with money in the app %s, it says what may stay in the browser and where to go', async (money, says) => {
    edition.money = money;
    const { DeleteAccountPage } = await import('@/components/settings/DeleteAccountPage');
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    await act(async () => root.render(React.createElement(DeleteAccountPage)));
    await act(async () => [...host.querySelectorAll('button')].at(-1)!.click());
    await act(async () => host.querySelector<HTMLElement>('[data-testid=yes]')!.click());
    expect(host.querySelector('[role=status]')?.textContent).toBe('Your account was deleted.');
    expect(host.textContent).toMatch(says);
    if (!money) expect(host.textContent).not.toMatch(/wallet|funds/i);
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/connect', '/']);
    await act(async () => root.unmount()); host.remove();
  });
});
