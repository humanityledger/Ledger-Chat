import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { verifiedDisplayName } from '@/lib/personhood/keys';

const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

describe('verified name and gold tick (29 Nov 2026)', () => {
  it('first given name + surname initial, title case, as the document has them', () => {
    expect(verifiedDisplayName('STEFAN ANDREI', 'CIRISANU')).toBe('Stefan C.');
    expect(verifiedDisplayName('jean-luc', 'picard')).toBe('Jean-Luc P.');
    expect(verifiedDisplayName('MARÍA', 'ÁLVAREZ GÓMEZ')).toBe('María Á.');
    expect(verifiedDisplayName('ANNE<<', '')).toBe('Anne');
    expect(verifiedDisplayName('', 'X')).toBe('X');
    expect(verifiedDisplayName('', 'GONZALEZ DEL VALLE MENENDEZ')).toBe('Gonzalez D.');
    expect(verifiedDisplayName('', '')).toBeNull();
  });

  it('the server sets it from the proof and nothing can overwrite it', () => {
    const v = code('app/api/personhood/verify/route.ts');
    expect(v).toContain('verifiedDisplayName(check.firstname, check.lastname)');
    expect(v).toContain('bindPerson(wallet, dKey, pKey, shown)');
    expect(code('app/api/personhood/claim/route.ts')).toContain('keys.displayName');
    const store = code('lib/personhood/store.ts');
    expect(store).toContain('same && displayName && !mine.displayName');
    const profile = code('app/api/user/profile/route.ts');
    expect(profile).toContain('const displayName = verifiedName ?? requestedDisplayName');
  });

  it('usernames need a verified account; the release script is a dry run unless --apply', () => {
    expect(code('app/api/chat/username/route.ts')).toContain("code: 'VERIFY_FIRST'");
    const s = readFileSync('scripts/release-unverified-usernames.mjs', 'utf8');
    expect(s).toContain("process.argv.includes('--apply')");
    expect(s).toContain('if (!apply)');
  });

  it('the gold tick shows in the chat list, the chat header and Settings; Privacy shows Level 2 when verified', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    // The list row and the header are pure components since the harness (14 Dec 2026): LedgerChatV2
    // passes whether the name is verified, they draw the tick.
    expect(chat).toContain("verified={typeof verifiedName === 'string'}");
    expect(code('components/chat/list/ChatListRow.tsx')).toContain('{verified ? <GoldTick size={15} /> : null}');
    expect(chat).toContain("verified={typeof verifiedNameOf(activePeer) === 'string'}");
    expect(code('components/chat/conversation/ConversationHeader.tsx')).toContain('{p.verified ? <GoldTick size={16} /> : null}');
    expect(chat).toContain('if (ledgerSettings?.typing_indicators === false) continue;');
    const g8 = code('components/g8/HumanVerificationCenter.tsx');
    expect(g8).toContain('if (zkVerified) return G8Level.UniqueHuman;');
    expect(g8).not.toContain('Not available yet');
    expect(code('components/chat/LedgerSettingsFull.tsx')).toContain('onTap={nameLocked ? undefined : () => setEditingName(true)}');
  });
});
