// Credentials for Ledger Chat's own XMTP backend, which accepts short-lived ES256 JWTs.
// The agent exchanges its agent key for one at POST {appUrl}/api/agents/xmtp-token (see docs/LEDGERCHAT_SIDE.md).
// Same contract as Ledger Chat's browser source (lib/xmtp/v8/credentials.ts): reuse until a minute before expiry,
// never two requests at once.

export const TOKEN_PATH = '/api/agents/xmtp-token';
export const REFRESH_MARGIN_S = 60;

/** What each refusal means for the person running the agent, and what to do about it. */
export function credentialAdvice(status, code) {
  if (code === 'UNREACHABLE') return 'Check the internet connection and LEDGERCHAT_APP_URL.';
  if (status === 401 || code === 'UNAUTHORIZED') return 'The agent key was not accepted. In Ledger Chat, open Settings → Ledger Chat Agent, link this agent again and put the new key in LEDGERCHAT_AGENT_KEY.';
  if (status === 403 || code === 'AGENT_REVOKED') return 'This agent was revoked in Ledger Chat. Link it again in Settings → Ledger Chat Agent if you still want it.';
  if (status === 503 || code === 'NOT_CONFIGURED') return 'Agents are not switched on for this Ledger Chat server yet.';
  if (status === 429 || code === 'RATE_LIMITED') return 'Too many credential requests. Wait ten minutes and try again.';
  if (code === 'MALFORMED') return 'The server answered with something that is not a credential. Check LEDGERCHAT_APP_URL points at Ledger Chat.';
  return 'Try again in a minute; if it keeps failing, run "ledgerchat-agent doctor".';
}

export class CredentialUnavailableError extends Error {
  constructor(status, code, detail = '') {
    super(`Ledger Chat did not issue an XMTP credential (${status || 'no answer'} ${code}${detail ? `: ${detail}` : ''}). ${credentialAdvice(status, code)}`);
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
  /** The last refusal, kept so a failure the XMTP library wraps can still be explained. */
  lastError = null;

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
    try {
      let res;
      try {
        res = await this.fetchImpl(this.url, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.agentKey}`, 'content-type': 'application/json' },
          body: '{}',
          redirect: 'error',
          signal: AbortSignal.timeout(15_000),
        });
      } catch (e) {
        throw new CredentialUnavailableError(0, 'UNREACHABLE', e?.cause?.code ?? e?.message ?? String(e));
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const code = typeof body?.error === 'string' && /^[A-Z_]{2,40}$/.test(body.error) ? body.error : `HTTP_${res.status}`;
        throw new CredentialUnavailableError(res.status, code);
      }
      const cred = toCredential(await res.json().catch(() => null));
      this.#current = cred;
      this.lastError = null;
      return cred;
    } catch (e) {
      this.lastError = e;
      throw e;
    }
  }
}
