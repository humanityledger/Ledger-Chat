// @vitest-environment jsdom
/** The trial: only the accounts of the list see a way in, and any doubt means no. */
import { NextRequest } from 'next/server';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { caller } = vi.hoisted(() => ({ caller: { address: null as string | null } }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => caller.address }));
import { GET } from '@/app/api/agents/pilot/route';
import { askAgentPilot, useAgentEntry } from '@/lib/assistant/pilot';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = '0x' + 'a'.repeat(40); const B = '0x' + 'b'.repeat(40);
let root: Root | null = null; let shown: boolean[] = [];
const Probe = ({ account }: { account?: string | null }) => { shown.push(useAgentEntry(account)); return null; };
const draw = async (account?: string | null) => { root ??= createRoot(document.createElement('div')); await act(async () => { root!.render(React.createElement(Probe, { account })); }); await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); return shown.at(-1); };
const answers = (b: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(b), { status }));
afterEach(async () => { await act(async () => root?.unmount()); root = null; shown = []; caller.address = null; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('the trial', () => {
  it('the server answers about the signed-in account only, and tells nobody the list', async () => {
    const ask = async () => { const r = await GET(new NextRequest('https://ledgerchat.org/api/agents/pilot')); return [r.status, await r.json(), r.headers.get('cache-control')]; };
    vi.stubEnv('AGENT_PILOT_ACCOUNTS', `${A.toUpperCase().replace('0X', '0x')}, `);
    expect(await ask()).toEqual([401, { error: 'Authentication required.' }, 'no-store']);
    caller.address = A; expect(await ask()).toEqual([200, { account: A, allowed: true }, 'no-store']);
    caller.address = B; expect(await ask()).toEqual([200, { account: B, allowed: false }, 'no-store']);
    // A typo empties the list instead of opening it.
    vi.stubEnv('AGENT_PILOT_ACCOUNTS', `${B},0x123`); expect((await ask())[1]).toEqual({ account: B, allowed: false });
    vi.stubEnv('AGENT_PILOT_ACCOUNTS', ''); expect((await ask())[1]).toEqual({ account: B, allowed: false });
  });
  it('no answer, a strange one or one about somebody else is a no', async () => {
    expect(await askAgentPilot(A, answers({ allowed: true, account: A }))).toBe(true);
    for (const f of [answers({ allowed: true, account: B }), answers({ allowed: 'true', account: A }), answers({ allowed: true }), answers(null), answers({}, 401), vi.fn(async () => { throw new TypeError('x'); })]) expect(await askAgentPilot(A, f as typeof fetch)).toBe(false);
  });
  it('off asks nothing and shows nothing; for everyone it asks nothing either', async () => {
    const f = answers({ allowed: true, account: A }); vi.stubGlobal('fetch', f);
    vi.stubEnv('NEXT_PUBLIC_AGENT_CHAT', ''); expect(await draw(A)).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_AGENT_CHAT', '1'); expect(await draw(B)).toBe(true);
    expect(f).not.toHaveBeenCalled();
  });
  it('in the trial it follows the account: another person on the same device does not see it', async () => {
    vi.stubEnv('NEXT_PUBLIC_AGENT_CHAT', 'pilot');
    let who = A;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ account: who, allowed: who === A }))));
    expect(await draw(null)).toBe(false);
    expect(await draw(A)).toBe(true);
    who = B; expect(await draw(B)).toBe(false);
  });
});
