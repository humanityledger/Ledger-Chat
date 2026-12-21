/**
 * lib/agents/keys.ts: agent keys (docs/design/AGENT_BRIDGE.md §1–§2).
 *
 * An agent key is shown to its owner once ("lca_" + 43 base64url characters, 32 random bytes) and
 * stored only as HMAC-SHA256(AGENT_KEY_PEPPER, key). Agents are off when the pepper is missing or short.
 * Server only.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const AGENT_KEY_PREFIX = 'lca_';
export const AGENT_KEY_RE = /^lca_[A-Za-z0-9_-]{43}$/;
export const AGENT_NAME_RE = /^[\p{L}\p{N} ._-]{1,40}$/u;
export const MIN_PEPPER_LENGTH = 32;
export const MAX_ACTIVE_AGENTS = 5;

export function newAgentKey(): string {
  return AGENT_KEY_PREFIX + randomBytes(32).toString('base64url');
}

export function isAgentKey(v: unknown): v is string {
  return typeof v === 'string' && AGENT_KEY_RE.test(v);
}

/** The pepper, or null: agents stay off until the operator sets AGENT_KEY_PEPPER (32+ characters). */
export function agentPepper(env: Record<string, string | undefined> = { AGENT_KEY_PEPPER: process.env.AGENT_KEY_PEPPER }): string | null {
  const p = env.AGENT_KEY_PEPPER;
  return typeof p === 'string' && p.length >= MIN_PEPPER_LENGTH ? p : null;
}

export function hashAgentKey(key: string, pepper: string): string {
  return createHmac('sha256', pepper).update(key, 'utf8').digest('hex');
}

/** Constant-time comparison of two hex digests of the same length. */
export function sameDigest(a: string, b: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/** "Bearer lca_…" → the key, or null. Nothing else is accepted. */
export function bearerAgentKey(header: string | null | undefined): string | null {
  if (typeof header !== 'string') return null;
  const m = header.match(/^Bearer (lca_[A-Za-z0-9_-]{43})$/);
  return m ? m[1] : null;
}

export function normalizeAgentAddress(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const a = v.trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(a) ? a : null;
}

export function normalizeAgentName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.trim().replace(/\s+/g, ' ');
  return AGENT_NAME_RE.test(n) ? n : null;
}
