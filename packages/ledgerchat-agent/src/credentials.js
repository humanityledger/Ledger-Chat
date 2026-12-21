// Credentials for Ledger Chat's own XMTP backend, which accepts short-lived ES256 JWTs.
// The agent exchanges its agent key for one at POST {appUrl}/api/agents/xmtp-token (see docs/LEDGERCHAT_SIDE.md).
// Same contract as Ledger Chat's browser source (lib/xmtp/v8/credentials.ts): reuse until a minute before expiry,
// never two requests at once.

export const TOKEN_PATH = '/api/agents/xmtp-token';
export const REFRESH_MARGIN_S = 60;

export class CredentialUnavailableError extends Error {
  constructor(status, code) {
    super(`Ledger Chat did not issue an XMTP credential (${status} ${code}).`);
    this.status = status;
    this.code = code;
  }
}

export function toCredential(body) {
  const value = typeof body?.headerValue === 'string' ? body.headerValue : '';
  const exp = Number.isInteger(body?.expiresAt) ? body.expiresAt : NaN;
  if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value) || !Number.isFinite(exp)) throw new CredentialUnavailableError(200, 'MALFORMED');
  return { value, expiresAtSeconds: BigInt(exp) };
}

export class AgentCredentialSource {
  #current = null;
  #inflight = null;

  constructor({ appUrl, agentKey, fetchImpl = (u, i) => fetch(u, i), nowSeconds = () => Math.floor(Date.now() / 1000) }) {
    this.url = `${appUrl}${TOKEN_PATH}`;
    this.agentKey = agentKey;
    this.fetchImpl = fetchImpl;
    this.nowSeconds = nowSeconds;
  }

  async credential() {
    const c = this.#current;
    if (c && Number(c.expiresAtSeconds) - REFRESH_MARGIN_S > this.nowSeconds()) return c;
    if (!this.#inflight) this.#inflight = this.#fetchOne().finally(() => { this.#inflight = null; });
    return this.#inflight;
  }

  reset() { this.#current = null; }

  async #fetchOne() {
    const res = await this.fetchImpl(this.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.agentKey}`, 'content-type': 'application/json' },
      body: '{}',
      redirect: 'error',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new CredentialUnavailableError(res.status, String(body?.error ?? `HTTP_${res.status}`));
    }
    const cred = toCredential(await res.json().catch(() => null));
    this.#current = cred;
    return cred;
  }
}
