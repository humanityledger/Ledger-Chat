/**
 * M3 "one tab at a time" (docs/xmtp/SELF_HOSTED_MIGRATION.md, deep pass 21 Dec 2026): the SDK 8 client of one account and
 * backend runs in one tab. A second tab learns that at once instead of opening the same database twice.
 */
import { describe, expect, it } from 'vitest';
import { acquireV8TabLock, v8TabLockName, type LocksLike } from '@/lib/xmtp/v8/tab-lock';

/** Web Locks with exclusive + ifAvailable semantics, shared by the "tabs" of one origin. */
function fakeLocks(): LocksLike {
  const held = new Set<string>();
  return {
    async request(name, _opts, cb) {
      if (held.has(name)) return cb(null);
      held.add(name);
      try { await cb({ name }); } finally { held.delete(name); }
    },
  };
}

describe('acquireV8TabLock', () => {
  it('the first tab gets it, a second tab does not, and after release the second can', async () => {
    const locks = fakeLocks();
    const a = await acquireV8TabLock('acct-backend', locks);
    expect(a).toBeTypeOf('function');
    expect(await acquireV8TabLock('acct-backend', locks)).toBeNull();
    a!();
    await new Promise((r) => setTimeout(r, 0));
    const b = await acquireV8TabLock('acct-backend', locks);
    expect(b).toBeTypeOf('function');
    b!();
  });
  it('different accounts or backends do not block each other', async () => {
    const locks = fakeLocks();
    const a = await acquireV8TabLock('acct1-backend', locks);
    const b = await acquireV8TabLock('acct2-backend', locks);
    expect(a && b).toBeTruthy();
    a!(); b!();
  });
  it('the lock name is namespaced', () => {
    expect(v8TabLockName('x')).toBe('hl.xmtp.v8.x');
  });
  it('without Web Locks it does not block (the database handle stays the last guard)', async () => {
    expect(await acquireV8TabLock('acct-backend', undefined)).toBeTypeOf('function');
  });
  it('release is idempotent', async () => {
    const locks = fakeLocks();
    const a = await acquireV8TabLock('k', locks);
    a!(); a!();
    await new Promise((r) => setTimeout(r, 0));
    expect(await acquireV8TabLock('k', locks)).toBeTypeOf('function');
  });
});
