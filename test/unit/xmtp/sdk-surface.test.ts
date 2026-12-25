/**
 * The list of what the app uses of SDK 5.2 stays closed (phase F0, docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md).
 * If this fails you used something new of the old SDK: add its row to scripts/xmtp/sdk-map.json with what
 * does the same in SDK 8, so that the move to our own backend does not forget it.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { readMap, surface, unmapped } from '@/scripts/xmtp/sdk-surface.mjs';

const TYPES = readFileSync('node_modules/@xmtp/browser-sdk-v8/typescript-wasm/public-values.gen.d.ts', 'utf8');

describe('what the app uses of the XMTP SDK', () => {
  const list = surface() as Array<{ member: string; ordinary: boolean; files: string[] }>;
  const map = readMap() as Record<string, string>;

  it('finds the SDK in the code', () => {
    const used = list.filter((u) => !u.ordinary).map((u) => u.member);
    for (const m of ['getConversationById', 'listDms', 'sentAtNs', 'streamAllMessages', 'installationIds']) expect(used).toContain(m);
  });

  it('every member in use says what replaces it', () => {
    expect(unmapped(list, map)).toEqual([]);
  });

  it('notices a member nobody wrote down', () => {
    const { listDms: _gone, ...rest } = map;
    expect(unmapped(list, rest)).toEqual(['listDms']);
  });

  it('the replacements exist in the installed SDK 8', () => {
    const calls = Object.values(map).flatMap((v) => [...v.matchAll(/\b(?:client|conversations|conversation|group|dm|preferences|Client)\.([a-zA-Z]+)\(/g)].map((m) => m[1]));
    expect(calls.length).toBeGreaterThan(25);
    for (const c of new Set(calls)) expect(TYPES, c).toMatch(new RegExp(`\\b${c}(<T>)?\\(`));
  });

  // The SDK never answers a call whose kind is a number (25 Dec 2026, scripts/xmtp/new-device.mjs).
  it('the kind of an account is always said in words', () => {
    const files = ['app', 'components', 'hooks', 'lib'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
    expect(files.length).toBeGreaterThan(500);
    const wrong = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/identifierKind:\s*([^,}\n]+)/g)].filter((m) => !/^(['"]Ethereum['"]|IdentifierKind;?|string;?|unknown;?)/.test(m[1].trim())).map((m) => `${f}: ${m[1].trim()}`));
    expect(wrong).toEqual([]);
  });
});
