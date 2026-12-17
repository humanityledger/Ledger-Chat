/**
 * 4 Dec 2026: one person, one account, any of their documents. ZKPassport lets a person add a
 * passport and an ID card; each has its own identifier, so each gives its own docKey. A further
 * document of the same person (same personKey) is linked to the account once they are signed in to it,
 * and from then on signing in with that document names the account like the first one does.
 */
import { describe, expect, it } from 'vitest';

type Row = { wallet: string; docKey: string; personKey: string | null; displayName?: string | null; createdAt: Date };
const bindings: Row[] = [];
const documents: Array<{ docKey: string; wallet: string }> = [];
const match = (r: any, where: any): boolean => {
  if (where.OR) return where.OR.some((w: any) => match(r, w));
  return Object.entries(where).every(([k, v]) => r[k] === v);
};
const fake = {
  personhoodBinding: {
    findUnique: async ({ where }: any) => bindings.find((r) => match(r, where)) ?? null,
    findFirst: async ({ where }: any) => bindings.find((r) => match(r, where)) ?? null,
    findMany: async ({ where }: any) => bindings.filter((r) => match(r, where)),
    create: async ({ data }: any) => {
      if (bindings.some((r) => r.wallet === data.wallet || r.docKey === data.docKey || (data.personKey && r.personKey === data.personKey))) throw Object.assign(new Error('dup'), { code: 'P2002' });
      bindings.push({ ...data, createdAt: new Date() });
      return data;
    },
    update: async ({ where, data }: any) => Object.assign(bindings.find((r) => match(r, where))!, data),
  },
  personhoodDocument: {
    findUnique: async ({ where }: any) => documents.find((d) => d.docKey === where.docKey) ?? null,
    create: async ({ data }: any) => {
      if (documents.some((d) => d.docKey === data.docKey)) throw Object.assign(new Error('dup'), { code: 'P2002' });
      documents.push(data);
      return data;
    },
  },
  user: { updateMany: async () => ({ count: 0 }) },
  // The suspension check fails closed (17 Dec 2026): the table has to exist, empty here.
  personSuspension: { findMany: async () => [] },
};

// lib/prisma.ts uses globalThis.prisma when it is set: the store runs against the fake above.
let loaded: Promise<typeof import('@/lib/personhood/store')> | null = null;
const st = () => (loaded ??= ((globalThis as any).prisma = fake, import('@/lib/personhood/store')));

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const PASSPORT = 'd'.repeat(64), DNI = 'e'.repeat(64), OTHER = 'f'.repeat(64);
const ME = '1'.repeat(64), SOMEONE = '2'.repeat(64);

describe('a person with a passport and an ID card', () => {
  it('first document: the account is created and bound', async () => {
    expect(await (await st()).bindPerson(A, PASSPORT, ME, 'Stefan C.')).toEqual({ ok: true, already: false });
  });

  it('signed out, the second document is recognised as returning, but the account is not named yet', async () => {
    const b = await (await st()).bindingFor(DNI, ME);
    expect(b?.wallet).toBe(A);
    expect(b?.docMatch).toBe(false);
  });

  it('signed in to that account, the second document is linked to it', async () => {
    expect(await (await st()).bindPerson(A, DNI, ME)).toEqual({ ok: true, already: true });
    expect(documents).toEqual([{ docKey: DNI, wallet: A }]);
  });

  it('from then on, either document names the account (any device, either document)', async () => {
    expect((await (await st()).bindingFor(PASSPORT, ME))?.docMatch).toBe(true);
    const viaDni = await (await st()).bindingFor(DNI, ME);
    expect(viaDni?.wallet).toBe(A);
    expect(viaDni?.docMatch).toBe(true);
  });

  it('another account can never take either document, nor this person', async () => {
    expect(await (await st()).bindPerson(B, DNI, ME)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
    expect(await (await st()).bindPerson(B, PASSPORT, ME)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
    expect(await (await st()).bindPerson(B, OTHER, ME)).toEqual({ ok: false, code: 'PERSON_TAKEN' });
  });

  it('a different person cannot link their document to this account', async () => {
    expect(await (await st()).bindPerson(A, OTHER, SOMEONE)).toEqual({ ok: false, code: 'WALLET_TAKEN' });
    expect(documents.some((d) => d.docKey === OTHER)).toBe(false);
  });
});
