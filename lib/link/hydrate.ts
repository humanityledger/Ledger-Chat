/**
 * lib/link/hydrate.ts: the computer turns the claim its phone sealed for it into a session (app/api/auth/qr-hydrate).
 *
 * The claim works once. If the connection breaks while the answer comes back, the server may already have signed this browser in, so a
 * second try that is told "expired" is checked against the session itself before anything is called a failure (25 Dec 2026: the screen
 * stayed on "signing in" for good when the first answer was lost).
 */
const TRIES = 3;
const ADDRESS = /^0x[0-9a-f]{40}$/;
export interface Hydrated { address: string | null; deviceId: string | null }

/** The account this browser is signed in to, as the server sees it: an older session of another account must not pass for this one. */
async function signedInAs(request: typeof fetch): Promise<string | null> {
  const r = await request('/api/auth/verify-session', { credentials: 'include', cache: 'no-store' }).catch(() => null);
  const d = r?.ok ? ((await r.json().catch(() => null)) as { user?: { address?: string } } | null) : null;
  return d?.user?.address ? String(d.user.address).toLowerCase() : null;
}

/** What the server signed in, or null when it said no. `wallet` and `deviceId` are the ones the phone sealed with the claim. */
export async function hydrateFromPhone(
  { uuid, claim, wallet, deviceId }: { uuid: string; claim: string; wallet?: string; deviceId?: string },
  { request = fetch, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) }: { request?: typeof fetch; wait?: (ms: number) => Promise<void> } = {},
): Promise<Hydrated | null> {
  for (let i = 0; i < TRIES; i++) {
    if (i) await wait(1_000 * i);
    const r = await request('/api/auth/qr-hydrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ uuid, claim }),
    }).catch(() => null);
    if (!r || r.status >= 500) continue;
    if (r.ok) {
      const d = (await r.json().catch(() => ({}))) as { address?: string; deviceId?: string };
      const address = String(d.address || wallet || '').toLowerCase();
      return { address: ADDRESS.test(address) ? address : null, deviceId: d.deviceId ?? null };
    }
    // Refused at the first try: the code expired, or this is not the browser that showed it.
    if (i === 0) return null;
    break;
  }
  const mine = String(wallet || '').toLowerCase();
  return ADDRESS.test(mine) && (await signedInAs(request)) === mine ? { address: mine, deviceId: deviceId ?? null } : null;
}
