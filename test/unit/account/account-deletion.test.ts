/**
 * Delete account on the server (design 020; App Store 5.1.1(v), Google Play account deletion):
 * lib/account/deletion.ts, app/api/user/account/route.ts, components/settings/DeleteAccount*.tsx.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DELETE_CONFIRMATION, DELETED_MARK, PLAN, delegate, deleteAccountData, resolveAccountIds } from '@/lib/account/deletion';
import { requestAccountDeletion } from '@/lib/account/request-deletion';
import { isPersonhoodOpenPath } from '@/lib/personhood/config';
import { readDictionary } from '@/lib/i18n/fragments';

const W = '0x' + 'ab'.repeat(20);
const ids = { wallet: W, userIds: ['user-1'], authUserIds: ['auth-1'] };

/** A Prisma-like client that records every call. */
function fakeDb(opts: { owned?: Array<{ id: string }>; members?: Record<string, Array<{ walletAddress: string; role: string; joinedAt: Date }>>; stories?: Array<{ id: string }> } = {}) {
  const calls: Array<{ model: string; op: string; args: any }> = [];
  const db: any = new Proxy({}, {
    get(_t, model: string) {
      return new Proxy({}, {
        get(_u, op: string) {
          return async (args: any) => {
            calls.push({ model, op, args });
            if (op === 'findMany' && model === 'community') return opts.owned ?? [];
            if (op === 'findMany' && model === 'communityMember') return opts.members?.[args.where.communityId] ?? [];
            if (op === 'findMany' && model === 'story') return opts.stories ?? [];
            if (op === 'findMany') return [];
            if (op === 'findUnique') return null;
            return { count: 1 };
          };
        },
      });
    },
  });
  return { db, calls };
}

/** Models with a field that names an account (same rule as the plan's header). */
function accountModels(): string[] {
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  const out: string[] = [];
  for (const [, name, body] of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const hit = body.split('\n').some((l) => {
      const m = l.trim().match(/^(\w+)\s+String\??/);
      return !!m && /(wallet|address|userid|^owner|^sender|^recipient|^author|^peer|^viewer|^reporter|^issuer|^redeemedby|^receiverid|^actorid|blockedpeer)/i.test(m[1]);
    });
    if (hit) out.push(name);
  }
  return out;
}

describe('the deletion plan', () => {
  it('names every table that holds an account field, so a new table cannot keep data after a deletion', () => {
    const planned = new Set(PLAN.map((s) => s.model));
    const missing = accountModels().filter((m) => !planned.has(m));
    expect(missing).toEqual([]);
    expect(accountModels().length).toBeGreaterThan(60);
  });
  it('every step that runs is a delete, an anonymisation, a revocation or a handover, with a reason', () => {
    for (const s of PLAN) {
      expect(s.why.length, s.model).toBeGreaterThan(8);
      if (s.kind === 'keep' || s.kind === 'cascade') expect(s.run, s.model).toBeUndefined();
      else expect(typeof s.run, s.model).toBe('function');
    }
  });
  it('uses Prisma client names', () => {
    expect(delegate('NPSSurvey')).toBe('nPSSurvey');
    expect(delegate('QDCreditLedger')).toBe('qDCreditLedger');
    expect(delegate('User')).toBe('user');
  });
});

describe('deleting', () => {
  it('refuses anything but a lowercase address', async () => {
    const { db } = fakeDb();
    await expect(deleteAccountData(db, { ...ids, wallet: W.toUpperCase().replace('0X', '0x') })).rejects.toThrow();
    await expect(deleteAccountData(db, { ...ids, wallet: 'not-an-address' })).rejects.toThrow();
  });
  it('touches only this account, and deletes User and AuthUser last', async () => {
    const { db, calls } = fakeDb({ stories: [{ id: 's1' }] });
    await deleteAccountData(db, ids);
    const writes = calls.filter((c) => c.op !== 'findMany' && c.op !== 'findUnique');
    for (const c of writes) {
      const where = JSON.stringify(c.args.where);
      expect(where.includes(W) || where.includes('user-1') || where.includes('auth-1') || where.includes('s1'), `${c.model}.${c.op} ${where}`).toBe(true);
    }
    const order = writes.map((c) => c.model);
    expect(order.indexOf('forumPost')).toBeLessThan(order.indexOf('user'));
    expect(order.indexOf('forumTopic')).toBeLessThan(order.indexOf('user'));
    expect(order.at(-1)).toBe('authUser');
  });
  it('support: keeps abuse and child-safety tickets without the address, deletes the rest; a suspension stays', async () => {
    const { db, calls } = fakeDb();
    await deleteAccountData(db, ids);
    const t = calls.filter((c) => c.model === 'supportTicket');
    expect(t.map((c) => c.op)).toEqual(['updateMany', 'deleteMany']);
    expect(t[0].args).toEqual({ where: { wallet: W, category: { in: ['abuse', 'child_safety'] } }, data: { wallet: DELETED_MARK } });
    expect(t[1].args).toEqual({ where: { wallet: W } });
    const m = calls.filter((c) => c.model === 'supportMessage');
    expect(m).toEqual([{ model: 'supportMessage', op: 'updateMany', args: { where: { authorWallet: W }, data: { authorWallet: DELETED_MARK } } }]);
    expect(calls.some((c) => c.model === 'personSuspension')).toBe(false);
  });
  it('keeps the passport fingerprints and removes the verified name; revokes the credential instead of deleting it', async () => {
    const { db, calls } = fakeDb();
    await deleteAccountData(db, ids);
    const binding = calls.filter((c) => c.model === 'personhoodBinding');
    expect(binding).toEqual([{ model: 'personhoodBinding', op: 'updateMany', args: { where: { wallet: W }, data: { displayName: null } } }]);
    expect(calls.some((c) => c.model === 'personhoodDocument')).toBe(false);
    const cred = calls.filter((c) => c.model === 'humanCredential');
    expect(cred).toHaveLength(1);
    expect(cred[0].op).toBe('updateMany');
    expect(cred[0].args.data.revokedAt instanceof Date).toBe(true);
    expect(calls.some((c) => c.model === 'feeJuiceGrant')).toBe(false);
  });
  it('a report you filed and an invite you used stay, without your address', async () => {
    const { db, calls } = fakeDb();
    await deleteAccountData(db, ids);
    expect(calls.find((c) => c.model === 'moderationReport')?.args).toEqual({ where: { reporterAddress: W }, data: { reporterAddress: DELETED_MARK } });
    expect(calls.filter((c) => c.model === 'g8InviteRedemption').map((c) => c.args.data)).toEqual([{ issuer: DELETED_MARK }, { redeemedBy: DELETED_MARK }]);
    expect(calls.find((c) => c.model === 'auditLog')?.args.data).toEqual({ userId: null, ipAddress: null });
  });
  it('a community you own passes to the longest-serving admin; one where you are alone is deleted with its posts', async () => {
    const { db, calls } = fakeDb({
      owned: [{ id: 'c-shared' }, { id: 'c-alone' }],
      members: {
        'c-shared': [
          { walletAddress: '0xmember-early', role: 'MEMBER', joinedAt: new Date('2026-01-01') },
          { walletAddress: '0xadmin-late', role: 'ADMIN', joinedAt: new Date('2026-06-01') },
          { walletAddress: '0xadmin-early', role: 'ADMIN', joinedAt: new Date('2026-03-01') },
        ],
      },
    });
    await deleteAccountData(db, ids);
    expect(calls.find((c) => c.model === 'community' && c.op === 'update')?.args).toEqual({ where: { id: 'c-shared' }, data: { ownerAddress: '0xadmin-early' } });
    expect(calls.find((c) => c.model === 'communityPost' && c.args.where.communityId === 'c-alone')).toBeTruthy();
    expect(calls.find((c) => c.model === 'community' && c.op === 'delete')?.args).toEqual({ where: { id: 'c-alone' } });
  });
  it('resolves the account from its address, adding the session id of an email account', async () => {
    const db: any = {
      user: { findUnique: async () => ({ id: 'user-9' }) },
      authUser: { findMany: async () => [{ id: 'auth-9' }] },
    };
    expect(await resolveAccountIds(db, W.toUpperCase().replace('0X', '0x'), '1234abcd-0000-4000-8000-000000000000')).toEqual({
      wallet: W, userIds: ['user-9'], authUserIds: ['auth-9', '1234abcd-0000-4000-8000-000000000000'],
    });
    expect((await resolveAccountIds(db, W, W)).authUserIds).toEqual(['auth-9']);
  });
});

describe('the route and the screens', () => {
  const route = readFileSync('app/api/user/account/route.ts', 'utf8');
  it('only the signed-in account, a typed confirmation, a rate limit, one transaction', () => {
    expect(route).toMatch(/export async function DELETE\(req: Request\)/);
    expect(route).toMatch(/await requireWallet\(req\)/);
    expect(route).toMatch(/getClientIP\(req\)/);
    expect(route).toMatch(/checkRateLimit\(/);
    expect(route).toMatch(/body\?\.confirm !== DELETE_CONFIRMATION/);
    expect(route).toMatch(/prisma\.\$transaction\(/);
    expect(route).not.toMatch(/x-forwarded-for|x-wallet-address|x-web3-address/i);
    expect(route).not.toMatch(/^export (const|function) (?!dynamic|runtime|DELETE)/m); // Next.js route files export handlers and config only
    expect(DELETE_CONFIRMATION).toBe('DELETE');
  });
  it('the app asks the server first and reports each outcome', async () => {
    const reply = (status: number) => (async () => ({ ok: status === 200, status })) as unknown as typeof fetch;
    expect(await requestAccountDeletion(reply(200))).toBe('deleted');
    expect(await requestAccountDeletion(reply(401))).toBe('signed_out');
    expect(await requestAccountDeletion(reply(429))).toBe('rate_limited');
    expect(await requestAccountDeletion(reply(503))).toBe('failed');
    expect(await requestAccountDeletion((async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBe('failed');
    let sent: any;
    await requestAccountDeletion((async (_u: string, init: any) => { sent = init; return { ok: true, status: 200 }; }) as unknown as typeof fetch);
    expect(sent.method).toBe('DELETE');
    expect(JSON.parse(sent.body)).toEqual({ confirm: 'DELETE' });
  });
  it('a person who has not verified yet, or is signed out, can still reach deletion', () => {
    expect(isPersonhoodOpenPath('/api/user/account')).toBe(true);
    expect(isPersonhoodOpenPath('/account/delete')).toBe(true);
    expect(readFileSync('middleware.ts', 'utf8')).toMatch(/'\/account\/delete',/);
  });
  it('Settings offers it next to Delete all data, and wipes this device only after the server deleted', () => {
    const s = readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
    expect((s.match(/setModal\('deleteAccount'\)/g) ?? []).length).toBe(2);
    const sheet = readFileSync('components/settings/DeleteAccountSheet.tsx', 'utf8');
    expect(sheet).toMatch(/if \(outcome === 'deleted'\) \{\s*await onDeleted\(\);/);
    const page = readFileSync('components/settings/DeleteAccountPage.tsx', 'utf8');
    expect(page).not.toMatch(/localStorage\.clear|sessionStorage\.clear/); // the private wallet stays on the device
  });
  it('the public page says what goes and what stays before anybody presses the button (Google Play)', () => {
    const page = readFileSync('components/settings/DeleteAccountPage.tsx', 'utf8');
    expect(page.indexOf('<DeletedAndKept />')).toBeGreaterThan(0);
    expect(page.indexOf('<DeletedAndKept />')).toBeLessThan(page.indexOf('{open ? ('));
    const list = readFileSync('components/settings/DeleteAccountSheet.tsx', 'utf8');
    for (const said of ['We delete your profile', 'We keep two keyed fingerprints', 'We also keep, without your address, the reports you filed', 'A suspension is kept too.']) expect(list).toContain(said);
  });
  it('every sentence is in the four dictionaries', () => {
    const src = ['components/settings/DeleteAccountSheet.tsx', 'components/settings/DeleteAccountPage.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n');
    const keys = [...src.matchAll(/tr\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(15);
    for (const l of ['es', 'ru', 'de', 'zh'] as const) {
      const d = readDictionary(l);
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
