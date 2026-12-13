/**
 * lib/xmtp/v8/credentials.ts — where SDK 8 gets the credential for our own XMTP backend (phase M3).
 *
 * POST /api/xmtp/token returns { headerValue: "Bearer <ES256 JWT>", expiresAt: <Unix seconds> }
 * (lib/xmtp/backend-token.ts). SDK 8 takes { value, expiresAtSeconds, name? }, with the full
 * "Bearer …" string as the value and the header `authorization` by default (xmtp.org, Browser SDK
 * upgrade guide). The source reuses a credential until a minute before it expires and never shares
 * one request between two refreshes.
 */
import type { Credential, CredentialSource } from '@xmtp/browser-sdk-v8';

export const TOKEN_ROUTE = '/api/xmtp/token';
/** Refresh this long before the credential expires, so a request never leaves with a dying token. */
export const REFRESH_MARGIN_S = 60;

export class CredentialUnavailableError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`The XMTP credential is not available (${status} ${code}).`);
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export function toCredential(body: unknown): Credential {
  const b = body as { headerValue?: unknown; expiresAt?: unknown } | null;
  const value = typeof b?.headerValue === 'string' ? b.headerValue : '';
  const exp = typeof b?.expiresAt === 'number' && Number.isInteger(b.expiresAt) ? b.expiresAt : NaN;
  if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value) || !Number.isFinite(exp)) {
    throw new CredentialUnavailableError(200, 'MALFORMED');
  }
  return { value, expiresAtSeconds: BigInt(exp) };
}

export class TokenCredentialSource implements CredentialSource {
  private current: Credential | null = null;
  private inflight: Promise<Credential> | null = null;

  constructor(
    private readonly fetchImpl: Fetch = (i, init) => fetch(i, init),
    private readonly nowSeconds: () => number = () => Math.floor(Date.now() / 1000),
  ) {}

  async credential(): Promise<Credential> {
    const c = this.current;
    if (c && Number(c.expiresAtSeconds) - REFRESH_MARGIN_S > this.nowSeconds()) return c;
    if (!this.inflight) {
      this.inflight = this.fetchOne().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  /** Forget the cached credential, e.g. after sign-out or when the backend rejected it. */
  reset(): void {
    this.current = null;
  }

  private async fetchOne(): Promise<Credential> {
    const res = await this.fetchImpl(TOKEN_ROUTE, { method: 'POST', credentials: 'include', cache: 'no-store' });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new CredentialUnavailableError(res.status, String(body?.error ?? 'HTTP_' + res.status));
    }
    const cred = toCredential(await res.json().catch(() => null));
    this.current = cred;
    return cred;
  }
}
