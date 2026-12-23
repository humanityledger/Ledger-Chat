/**
 * "The same document as before", for a new device (server only; docs/design/SAME_PERSON.md).
 *
 * Signing in with a document already compares it with the one of the account (lib/personhood/store.ts). When it is the SAME
 * document, and not only the same name and birth date, the sign-in page gets a ticket for thirty minutes; the chat, once
 * its device has a key, exchanges it for a statement about that one device, signed with the ES256 key whose public half is
 * at /api/xmtp/jwks. The person sends it to their contacts, who check it themselves. Nothing is stored.
 *
 * What it asks people to trust: our server, and the proofs of ZKPassport, which rest on BN254 (lib/security/bn254.ts).
 */
import { SignJWT, importJWK, jwtVerify } from 'jose';
import { bindingForWallet, linkedWalletFor } from '@/lib/personhood/store';
import { TOKEN_ISSUER, type BackendTokenKeys } from '@/lib/xmtp/backend-token';

const KIND = 'same-document-v1';
export const TICKET_TTL_S = 30 * 60;
export const STATEMENT_TTL_S = 45 * 86_400;
/** Not the audience of our XMTP backend: neither accepts the other's. */
export const STATEMENT_AUDIENCE = 'same-person';

const secret = () => { const raw = process.env.JWT_SECRET; return raw ? new TextEncoder().encode(raw) : null; };

/** Asked BEFORE binding: afterwards every document of the account is linked to it. */
export async function sameDocument(wallet: string, docKey: string): Promise<boolean> {
  const w = wallet.toLowerCase(), mine = await bindingForWallet(w).catch(() => null);
  return !!mine && (mine.docKey === docKey || (await linkedWalletFor(docKey).catch(() => null))?.toLowerCase() === w);
}

export async function signTicket(wallet: string, now = Date.now()): Promise<string | null> {
  const key = secret(), iat = Math.floor(now / 1000);
  return key ? new SignJWT({ kind: KIND }).setProtectedHeader({ alg: 'HS256' }).setSubject(wallet.toLowerCase()).setIssuedAt(iat).setExpirationTime(iat + TICKET_TTL_S).sign(key) : null;
}
export async function ticketIsOf(ticket: unknown, wallet: string, now = Date.now()): Promise<boolean> {
  const key = secret();
  if (!key || typeof ticket !== 'string' || ticket.length > 1000) return false;
  try {
    const { payload } = await jwtVerify(ticket, key, { algorithms: ['HS256'], currentDate: new Date(now) });
    return payload.kind === KIND && payload.sub === wallet.toLowerCase();
  } catch { return false; }
}

export async function signStatement(wallet: string, device: string, keys: Pick<BackendTokenKeys, 'privateJwk'>, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  return new SignJWT({ device, how: 'document' }).setProtectedHeader({ alg: 'ES256', kid: keys.privateJwk.kid, typ: 'JWT' })
    .setIssuer(TOKEN_ISSUER).setAudience(STATEMENT_AUDIENCE).setSubject(wallet.toLowerCase()).setIssuedAt(iat).setExpirationTime(iat + STATEMENT_TTL_S)
    .sign(await importJWK(keys.privateJwk, 'ES256'));
}
