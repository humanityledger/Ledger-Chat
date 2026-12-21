/**
 * Designs 031 (chat history backup), 032 (restore a backup) and 218 (Aztec node), 15 Dec 2026:
 * Settings › Data and backup on the board structure, with the same behaviour as before, and the
 * failures that used to show in English now translated.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { backupErrorMessage, backupProblem, KNOWN_BACKUP_MESSAGES } from '@/lib/backup/messages';
import { MIN_PASSPHRASE, passphraseProblem } from '@/lib/backup/encrypted-archive';
import { nodeUrlProblem } from '@/lib/aztec/wallet/node-choice';
import { nodeChoiceAction } from '@/components/chat/settings/NodeChoiceSheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const backup = read('components/chat/settings/HistoryBackupSheet.tsx');
const node = read('components/chat/settings/NodeChoiceSheet.tsx');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));

describe('backup failures say what happened, in the reader language', () => {
  it('maps every sentence the archive and the restore throw to a key', () => {
    expect(backupProblem(passphraseProblem('short'))).toEqual({ key: 'Use at least {n} characters.', params: { n: MIN_PASSPHRASE } });
    expect(backupProblem(passphraseProblem('a'.repeat(MIN_PASSPHRASE)))).toEqual({ key: 'Use more than one repeated character.' });
    expect(backupProblem(passphraseProblem('a long enough phrase'))).toBeNull();
    for (const m of KNOWN_BACKUP_MESSAGES) expect(backupErrorMessage(new Error(m), 'Restore failed.')).toEqual({ key: m });
  });
  it('the sentences in the code are the ones the map knows', () => {
    const archive = read('lib/backup/encrypted-archive.ts');
    const restore = read('lib/chat/indexeddb.ts');
    for (const m of ['This is not a Ledger Chat archive.', 'Wrong passphrase or damaged file.', 'Use more than one repeated character.']) expect(archive).toContain(`'${m}'`);
    for (const m of ['This archive does not contain a chat history.', 'This archive belongs to another wallet. Sign in with that wallet to restore it.']) expect(restore).toContain(`'${m}'`);
  });
  it('a file that is not JSON is "not an archive", never the parser message', () => {
    let err: unknown;
    try { JSON.parse('\u0089PNG'); } catch (e) { err = e; }
    expect(backupErrorMessage(err, 'Restore failed.')).toEqual({ key: 'This is not a Ledger Chat archive.' });
  });
  it('unknown or empty errors fall back to the sheet sentence', () => {
    expect(backupErrorMessage(new Error('QuotaExceededError: internal'), 'Export failed.')).toEqual({ key: 'Export failed.' });
    expect(backupErrorMessage(undefined, 'Restore failed.')).toEqual({ key: 'Restore failed.' });
    expect(backupErrorMessage('', 'Restore failed.')).toEqual({ key: 'Restore failed.' });
  });
  it('every key the sheets can show is in the four dictionaries', () => {
    const keys = [...KNOWN_BACKUP_MESSAGES, 'Use at least {n} characters.', 'Export failed.', 'Restore failed.', 'The two passphrases differ.', 'Choose the archive file first.',
      'That is not a valid URL.', 'Use https (http only for a node on this computer).', 'Do not put credentials in the URL.', 'Remove the query and the fragment.', 'Use this node', 'Use the public node'];
    for (const src of [backup, node]) for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) keys.push(m[1]);
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
  });
});

describe('031 backup and 032 restore', () => {
  it('031: the backup is the page, with one primary action and restore as a row', () => {
    expect(backup).toContain('data-testid="history-backup"');
    expect(backup).not.toContain('role="tablist"');
    expect(backup).toContain('onClick={() => go(\'restore\')}');
    expect(backup).toContain('t("Download the backup")');
    expect(backup.match(/ld-btn--primary/g)).toHaveLength(2); // one in each page
    expect(backup).toContain('t("Without the passphrase nobody can open the file, not even us. If you forget it, the backup cannot be recovered.")');
  });
  it('032: restore has Back, shows the chosen file and its size, and says it never deletes', () => {
    expect(backup).toContain('data-testid="history-restore"');
    expect(backup).toContain('aria-label={t("Back")}');
    expect(backup).toContain('file.name');
    expect(backup).toContain('formatBytes(file.size)');
    expect(backup).toContain('disabled={busy || !file || !pass}');
    expect(backup).toContain('t("Restoring never deletes: it adds the chats and messages in the backup to this device.")');
  });
  it('same behaviour: seal, download and merge; the GDPR download stays', () => {
    expect(backup).toContain('sealArchive(snap, pass)');
    expect(backup).toContain('.lcarchive');
    expect(backup).toContain('restoreChatHistory(snap, undefined, account)');
    expect(backup).toMatch(/href="\/api\/user\/export" download/);
  });
  it('no invented date or file name from the board sample, and no raw colours', () => {
    expect(backup.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.lcbak|13 dic|1,4 GB/);
    expect(backup + node).not.toMatch(/#15171c|#5b606b|#b42318|#d0d5dd/);
    expect(backup + node).not.toMatch(/hover:/);
    expect(backup + node).not.toMatch(/animate-(spin|pulse|ping)/);
  });
});

describe('218 Aztec node', () => {
  it('one action that follows the choice', () => {
    expect(nodeChoiceAction('own', null, '')).toEqual({ label: 'Use this node', enabled: false });
    expect(nodeChoiceAction('own', null, 'http://example.org')).toEqual({ label: 'Use this node', enabled: false });
    expect(nodeChoiceAction('own', null, 'https://node.example.org')).toEqual({ label: 'Use this node', enabled: true });
    expect(nodeChoiceAction('public', null, '')).toEqual({ label: 'Use the public node', enabled: false });
    expect(nodeChoiceAction('public', 'https://node.example.org', 'https://node.example.org')).toEqual({ label: 'Use the public node', enabled: true });
    expect(nodeUrlProblem('http://localhost:8080')).toBeNull();
  });
  it('a radio group with the two choices, saving as before, and the refusal translated', () => {
    expect(node).toContain('<LdRadioGroup<NodeChoice>');
    expect(node).toContain('setChosenNodeUrl(value)');
    expect(node).toContain('setChosenNodeUrl(null)');
    expect(node).toContain('{t(problem)}');
    expect(node).not.toContain('{problem}</p>');
  });
  it('does not claim what the code does not do', () => {
    // The address is checked when the wallet opens, not on saving; "recommended" is not in the code.
    expect(node).not.toMatch(/t\("Check and save"\)|t\("Recommended"\)/);
    expect(node).toContain('A node you choose is never replaced by our relay.');
  });
});

describe('harness', () => {
  it('the three sheets open in the conversation harness and are shot by CI', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    const shots = read('scripts/ui/screenshots.mjs');
    for (const s of ['backup', 'restore', 'aztec-node']) {
      expect(h).toContain(`case '${s}':`);
      expect(shots).toContain(`'${s}'`);
    }
    expect(h).toContain('initialMode="restore"');
  });
});
