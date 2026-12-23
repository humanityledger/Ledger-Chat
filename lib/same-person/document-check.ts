/** The check a contact makes of "the same document as before" (lib/same-person/document.ts), on their own device. */
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose';

let keys: Promise<JSONWebKeySet | null> | null = null;
const published = () => (keys ??= fetch('/api/xmtp/jwks').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((k) => { if (!k) keys = null; return k; }));

/** For the account `wallet`, that device and no other. */
export async function checkDocument(token: string, device: string, wallet: string, set?: JSONWebKeySet, now = Date.now()): Promise<boolean> {
  const jwks = set ?? (await published());
  if (!jwks?.keys?.length) return false;
  try {
    const { payload } = await jwtVerify(token, createLocalJWKSet(jwks), { algorithms: ['ES256'], issuer: 'https://ledgerchat.org', audience: 'same-person', currentDate: new Date(now) });
    return payload.how === 'document' && payload.device === device && payload.sub === wallet.toLowerCase();
  } catch { return false; }
}

/** The ticket of the sign-in page, in this tab only, until the chat has a device key to use it for. */
const TICKET = 'hl.same-document.ticket';
export const keepTicket = (t: unknown): void => { try { if (typeof t === 'string' && t) sessionStorage.setItem(TICKET, t); } catch { /* blocked */ } };

export async function exchangeTicket(device: string): Promise<string | null> {
  let ticket: string | null = null;
  try { ticket = sessionStorage.getItem(TICKET); sessionStorage.removeItem(TICKET); } catch { /* blocked */ }
  if (!ticket) return null;
  const r = await fetch('/api/personhood/same-person', { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket, device }) }).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => null) : null;
  return typeof j?.statement === 'string' ? j.statement : null;
}
