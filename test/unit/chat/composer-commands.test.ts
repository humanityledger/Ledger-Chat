/**
 * The "/" commands of the composer (2 Dec 2026): one short list of actions that work, typed or
 * picked; a typed command is never sent to the other person.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { COMPOSER_COMMANDS, availableCommands, commandMenu, parseComposerCommand } from '@/lib/chat/composerCommands';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const dm = { paymentsEnabled: true, isDm: true };

describe('composer commands', () => {
  it('only actions useful to most people; the text-formatting and price commands are gone', () => {
    expect(COMPOSER_COMMANDS.map((c) => c.cmd)).toEqual(['/pay', '/request', '/poll', '/schedule', '/meet', '/gif', '/location', '/studio']);
    for (const gone of ['/me', '/shrug', '/code', '/table', '/urgent', '/online', '/away', '/dnd', '/price', '/ens', '/gas', '/sequencer', '/help', '/clear']) {
      expect(parseComposerCommand(gone, dm)).toBeNull();
    }
    expect(existsSync(path.join(root, 'lib/bots/botInterceptor.ts'))).toBe(false);
  });
  it('payments off hides /pay and /request; a group hides /request', () => {
    expect(availableCommands({ paymentsEnabled: false, isDm: true }).map((c) => c.id)).not.toContain('pay');
    expect(availableCommands({ paymentsEnabled: true, isDm: false }).map((c) => c.id)).toEqual(['pay', 'poll', 'schedule', 'meet', 'gif', 'location', 'studio']);
  });
  it('the menu filters by prefix and closes after a space', () => {
    expect(commandMenu('/', dm)?.length).toBe(8);
    expect(commandMenu('/p', dm)?.map((c) => c.cmd)).toEqual(['/pay', '/poll']);
    expect(commandMenu('/pay 1', dm)).toBeNull();
    expect(commandMenu('/zzz', dm)).toBeNull();
    expect(commandMenu('hello', dm)).toBeNull();
  });
  it('typed: exact command or command + amount; ordinary text stays text', () => {
    expect(parseComposerCommand('/poll', dm)).toEqual({ id: 'poll' });
    expect(parseComposerCommand(' /PAY ', dm)).toEqual({ id: 'pay' });
    expect(parseComposerCommand('/pay 10', dm)).toEqual({ id: 'pay', amount: '10' });
    expect(parseComposerCommand('/request 1,5', dm)).toEqual({ id: 'request', amount: '1.5' });
    expect(parseComposerCommand('/pay 0', dm)).toBeNull();
    expect(parseComposerCommand('/pay ten dollars', dm)).toBeNull();
    expect(parseComposerCommand('/poll what now', dm)).toBeNull();
    expect(parseComposerCommand('/payment is due', dm)).toBeNull();
  });
  it('the chat runs commands before sending and shows one menu', () => {
    const c = read('components/terminal/LedgerChatV2.tsx');
    expect(c).toMatch(/const typedCommand = parseComposerCommand\(inputText, commandCtx\);\s*if \(typedCommand\) \{\s*setInputText\(''\);\s*runComposerCommand\(typedCommand\.id, typedCommand\.amount\);\s*return;/);
    expect(c).toMatch(/const list = commandMenu\(inputText, commandCtx\);/);
    expect(c).not.toMatch(/showBotSuggestions|transformClientCommand|executeBotCommand|SLASH_COMMANDS/);
  });
});
