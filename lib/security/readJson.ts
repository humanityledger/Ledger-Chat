/**
 * lib/security/readJson.ts — the one way an API route reads a JSON object from a request.
 *
 * `await req.json()` accepts any size and any JSON value: `null` is valid JSON and destructuring it
 * answered 500. This reader gives a route either a plain object or a finished 4xx answer:
 *
 *  - the size limit is applied while the body arrives, not after it is all in memory;
 *  - invalid UTF-8, invalid JSON, and anything that is not an object → 400;
 *  - deeper than `maxDepth` → 400;
 *  - a `__proto__`, `constructor` or `prototype` key at any level → 400;
 *  - a NUL character in a key or a text → 400 (PostgreSQL cannot store it).
 *
 *   const { body, refused } = await readJson(req, { maxBytes: 4_096 });
 *   if (refused) return refused;
 */
import { NextResponse } from 'next/server';

export interface ReadJsonOptions {
  /** Bytes, not characters. Default 64 KB. */
  maxBytes?: number;
  /** Levels of nested objects and arrays; the body itself is level 1. Default 20. */
  maxDepth?: number;
  /** An empty request counts as {} (routes whose body is optional). Default false. */
  allowEmpty?: boolean;
  /** Texts may carry NUL: only for a route that strips it itself, so a pasted text still gets through. Default false. */
  allowNul?: boolean;
}

export type ReadJsonResult<T> =
  | { body: T; refused?: undefined }
  | { body?: undefined; refused: NextResponse };

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function refuse(status: 400 | 413): { refused: NextResponse } {
  const [error, code] = status === 413 ? ['The request is too large.', 'TOO_LARGE'] : ['Invalid request.', 'BAD_REQUEST'];
  return { refused: NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store' } }) };
}

/** The body as bytes, or null as soon as it passes the limit. */
async function readBytes(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get('content-length') || 0) > maxBytes) return null;
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return all;
}

/** Depth, keys and texts. A loop, not recursion: a deep body must not exhaust the stack. */
export function isSafeJson(root: unknown, maxDepth: number, allowNul = false): boolean {
  const pending: Array<[unknown, number]> = [[root, 1]];
  while (pending.length) {
    const [value, depth] = pending.pop()!;
    if (typeof value === 'string') {
      if (!allowNul && value.includes('\u0000')) return false;
    } else if (value && typeof value === 'object') {
      if (depth > maxDepth) return false;
      for (const [key, child] of Object.entries(value)) {
        if (FORBIDDEN_KEYS.has(key) || key.includes('\u0000')) return false;
        pending.push([child, depth + 1]);
      }
    }
  }
  return true;
}

export async function readJson<T extends object = Record<string, unknown>>(
  req: Request,
  { maxBytes = 64 * 1024, maxDepth = 20, allowEmpty = false, allowNul = false }: ReadJsonOptions = {},
): Promise<ReadJsonResult<T>> {
  let parsed: unknown;
  try {
    const bytes = await readBytes(req, maxBytes);
    if (!bytes) return refuse(413);
    if (bytes.byteLength === 0 && allowEmpty) return { body: {} as T };
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return refuse(400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !isSafeJson(parsed, maxDepth, allowNul)) return refuse(400);
  return { body: parsed as T };
}
