/**
 * The verification tables in memory, with what matters of PostgreSQL and Prisma: unique columns, writes that
 * run only when awaited, and a transaction that leaves nothing behind when one of its writes fails.
 */
type Row = Record<string, any>;
const UNIQUE: Record<string, string[]> = { binding: ['wallet', 'docKey', 'personKey'], document: ['docKey'], chip: ['wallet'], challenge: ['nonce'], signkey: ['wallet'] };

export class PersonhoodDb {
  t: Record<string, Row[]> = { binding: [], document: [], chip: [], challenge: [], suspension: [], user: [], screening: [], signkey: [] };
  down = false;

  private match(r: Row, where: any): boolean {
    if (where.OR) return where.OR.some((w: any) => this.match(r, w));
    return Object.entries(where).every(([k, v]: [string, any]) => {
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        return ('in' in v ? v.in.includes(r[k]) : true) && ('gt' in v ? r[k] > v.gt : true) && ('lt' in v ? r[k] < v.lt : true)
          && ('startsWith' in v ? String(r[k]).startsWith(v.startsWith) : true) && ('hasSome' in v ? v.hasSome.some((x: any) => (r[k] ?? []).includes(x)) : true);
      }
      return (r[k] ?? null) === v;
    });
  }
  private lazy<T>(run: () => T) {
    const go = async () => { if (this.down) throw new Error('database down'); return run(); };
    return { run, then: (a: any, b: any) => go().then(a, b), catch: (b: any) => go().catch(b) };
  }
  private table(name: string) {
    const rows = () => this.t[name];
    const insert = (data: Row) => {
      for (const c of UNIQUE[name] ?? []) if (data[c] != null && rows().some((r) => r[c] === data[c])) throw Object.assign(new Error('unique'), { code: 'P2002' });
      const row = { createdAt: new Date(), usedAt: null, claimedAt: null, ...data };
      rows().push(row);
      return row;
    };
    const find = (where: any) => rows().find((r) => this.match(r, where));
    return {
      findUnique: ({ where }: any) => this.lazy(() => { const r = find(where); return r ? { ...r } : null; }),
      findFirst: ({ where }: any) => this.lazy(() => { const r = find(where); return r ? { ...r } : null; }),
      findMany: ({ where }: any) => this.lazy(() => rows().filter((r) => this.match(r, where ?? {})).map((r) => ({ ...r }))),
      create: ({ data }: any) => this.lazy(() => insert(data)),
      update: ({ where, data }: any) => this.lazy(() => Object.assign(find(where)!, data)),
      updateMany: ({ where, data }: any) => this.lazy(() => { const hit = rows().filter((r) => this.match(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; }),
      upsert: ({ where, create, update }: any) => this.lazy(() => { const r = find(where); return r ? Object.assign(r, update) : insert(create); }),
      delete: ({ where }: any) => this.lazy(() => { this.t[name] = rows().filter((r) => !this.match(r, where)); return {}; }),
      deleteMany: ({ where }: any) => this.lazy(() => { this.t[name] = rows().filter((r) => !this.match(r, where)); return {}; }),
    };
  }
  client() {
    return {
      personhoodBinding: this.table('binding'), personhoodDocument: this.table('document'), personhoodChipCheck: this.table('chip'),
      personhoodChallenge: this.table('challenge'), personSuspension: this.table('suspension'), user: this.table('user'), personhoodScreening: this.table('screening'), accountSignInKey: this.table('signkey'),
      // All its writes in one step of the event loop: nobody sees half of it, and undoing it undoes only its own.
      $transaction: async (ops: { run: () => unknown }[]) => {
        await Promise.resolve();
        if (this.down) throw new Error('database down');
        const before = structuredClone(this.t);
        try { return ops.map((o) => o.run()); } catch (e) { this.t = before; throw e; }
      },
    };
  }
  reset() { this.t = { binding: [], document: [], chip: [], challenge: [], suspension: [], user: [], screening: [], signkey: [] }; this.down = false; }
}
