/**
 * Wave 89, design 209: your own Ledger Relay for calls (ficha docs/plan/fichas/209-relay-propio.md).
 * Settings › Calls › Relay lists the organisation's relays and the ones added on this device, says
 * with an icon and a word whether each could carry a call, and adds a relay only after the same
 * check the call code makes (lib/relay/client.ts iceFromRelays). Behind NEXT_PUBLIC_LEDGER_RELAY:
 * without it, Settings shows nothing new and calls do what they did.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  addUserRelay, checkRelay, relayAddProblem, relayCheckStatus, relayHost, relayRows, relayUrlProblem, removeUserRelay, withScheme,
  RELAY_CHECK_TIMEOUT_MS,
} from '@/lib/relay/relay-choice';
import { candidateRelays, userRelays } from '@/lib/relay/relays';
import { RelaySheet, RELAY_HOWTO_URL } from '@/components/chat/settings/RelaySheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments, which explain what the board asked for and the code does not do. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const sheet = read('components/chat/settings/RelaySheet.tsx');
const logic = read('lib/relay/relay-choice.ts');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));

const memory = (init: string[] = []) => {
  const mem = new Map<string, string>(init.length ? [['hl.relays.user', JSON.stringify(init)]] : []);
  return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), mem };
};

type Route = { status?: number; body?: unknown; throws?: boolean; hang?: boolean };
/** A fetch that answers per URL and records what was asked, with which options. */
const stub = (routes: Record<string, Route>) => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const r = routes[url];
    if (!r || r.throws) throw new TypeError('Failed to fetch');
    if (r.hang) {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { f, calls };
};
const R = 'https://relay.example.org';
const INFO = { protocol: 'ledger-relay/0', capabilities: { turn: true, signalling: true, blobs: true, push: true } };
const TURN = { iceServers: [{ urls: 'turns:relay.example.org:5349', username: 'u', credential: 'c' }], ttl: 3600 };

describe('the address (209)', () => {
  it('takes an https origin, and a bare host as https', () => {
    expect(relayUrlProblem('https://relay.example.org')).toBeNull();
    expect(relayUrlProblem('relay.example.org')).toBeNull();
    expect(withScheme(' relay.example.org ')).toBe('https://relay.example.org');
    expect(relayUrlProblem('https://relay.example.org/')).toBeNull();
  });
  it('refuses http, a path, a query, credentials, localhost and other schemes', () => {
    for (const bad of ['http://relay.example.org', 'https://relay.example.org/v0', 'https://relay.example.org?x=1', 'https://u:p@relay.example.org', 'https://localhost', 'turn:relay.example.org:3478', 'javascript:alert(1)']) {
      expect(relayUrlProblem(bad), bad).toBe('Use an https address with no path, like https://relay.example.org.');
    }
    expect(relayUrlProblem('   ')).toBe("Type the relay's address.");
  });
});

describe('the check is what the call code asks (209)', () => {
  it('ready: info with TURN, then credentials without a token, never with cookies', async () => {
    const { f, calls } = stub({ [`${R}/v0/info`]: { body: INFO }, [`${R}/v0/turn`]: { body: TURN } });
    expect(await checkRelay('relay.example.org', f)).toBe('ok');
    expect(calls.map((c) => c.url)).toEqual([`${R}/v0/info`, `${R}/v0/turn`]);
    for (const c of calls) {
      expect(c.init?.credentials).toBe('omit');
      expect(JSON.stringify(c.init?.headers ?? {})).not.toMatch(/authorization/i);
    }
  });
  it('each failure has its own answer, and none throws', async () => {
    expect(await checkRelay('http://x.example', stub({}).f)).toBe('invalid');
    expect(await checkRelay(R, stub({}).f)).toBe('unreachable');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { status: 503 } }).f)).toBe('unreachable');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: { protocol: 'other/1', capabilities: { turn: true } } } }).f)).toBe('not-a-relay');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: '<html>' } }).f)).toBe('not-a-relay');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: { ...INFO, capabilities: { ...INFO.capabilities, turn: false } } } }).f)).toBe('no-turn');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: INFO }, [`${R}/v0/turn`]: { status: 401 } }).f)).toBe('no-access');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: INFO }, [`${R}/v0/turn`]: { body: { iceServers: [{ urls: 'turn:x' }] } } }).f)).toBe('no-access');
  });
  it('gives up after its time limit, both requests together', async () => {
    expect(RELAY_CHECK_TIMEOUT_MS).toBe(8000);
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { hang: true } }).f, 20)).toBe('unreachable');
    expect(await checkRelay(R, stub({ [`${R}/v0/info`]: { body: INFO }, [`${R}/v0/turn`]: { hang: true } }).f, 20)).toBe('unreachable');
  });
  it('every answer is an icon and a word, and every refusal says why', () => {
    expect(relayCheckStatus('checking')).toEqual({ kind: 'muted', label: 'Checking' });
    expect(relayCheckStatus('ok')).toEqual({ kind: 'ok', label: 'Ready for calls' });
    for (const c of ['no-access', 'no-turn', 'not-a-relay', 'invalid', 'unreachable'] as const) {
      expect(relayCheckStatus(c).kind).not.toBe('ok');
      expect(relayAddProblem(c)).toMatch(/\.$/);
    }
    expect(relayAddProblem('duplicate')).toBe('That relay is already on the list.');
  });
});

describe('the list on this device (209)', () => {
  it('adds once, removes once, and the call code reads the same list', () => {
    const s = memory();
    expect(addUserRelay('casa.relay.example', s)).toEqual(['https://casa.relay.example']);
    expect(addUserRelay('https://casa.relay.example/', s)).toEqual(['https://casa.relay.example']);
    expect(addUserRelay('http://bad.example', s)).toEqual(['https://casa.relay.example']);
    expect(addUserRelay('https://b.example', s)).toEqual(['https://casa.relay.example', 'https://b.example']);
    // iceFromRelays builds its candidates from userRelays(): the relay added here is one of them.
    expect(candidateRelays({ organisation: [], user: userRelays(s), pinned: false }).map((r) => r.url)).toEqual(['https://casa.relay.example', 'https://b.example']);
    expect(removeUserRelay('https://casa.relay.example', s)).toEqual(['https://b.example']);
    expect(removeUserRelay('https://casa.relay.example', s)).toEqual(['https://b.example']);
  });
  it('broken storage: nothing is added and nothing throws', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(() => addUserRelay('https://b.example', broken)).not.toThrow();
    expect(() => removeUserRelay('https://b.example', broken)).not.toThrow();
  });
  it('rows: the organisation first, no duplicates, and pinning hides the device list', () => {
    const organisation = [{ url: R, source: 'organisation' as const }];
    const user = [{ url: R, source: 'user' as const }, { url: 'https://b.example', source: 'user' as const }];
    expect(relayRows({ organisation, user, pinned: false }).map((r) => [r.url, r.source])).toEqual([[R, 'organisation'], ['https://b.example', 'user']]);
    expect(relayRows({ organisation, user, pinned: true }).map((r) => r.url)).toEqual([R]);
    expect(relayHost('https://relay.example.org:8443')).toBe('relay.example.org:8443');
  });
  it('nothing about the list is synced or sent to our server', () => {
    expect(code(logic)).not.toMatch(/\/api\//);
    expect(code(logic)).not.toMatch(/lib\/sync|updateSetting|settings\/schema/);
    expect(code(sheet)).not.toMatch(/\/api\//);
    expect(code(sheet)).not.toMatch(/updateSetting|lib\/sync/);
  });
});

describe('the sheet (209)', () => {
  const organisation = [{ url: R, source: 'organisation' as const }];
  it('renders the rows with a word each, a remove button for yours only, and the add form', () => {
    const html = renderToStaticMarkup(React.createElement(RelaySheet, { onClose: () => undefined, organisation, pinned: false, storage: memory(['https://casa.relay.example']), fetchImpl: stub({}).f }));
    expect(html).toContain('data-testid="relay-sheet"');
    expect(html).toContain('relay.example.org');
    expect(html).toContain('casa.relay.example');
    expect(html).toContain('ld-status');
    expect(html.match(/>Remove</g)).toHaveLength(1);
    expect(html).toContain('id="relay-url"');
    expect(html).toContain(RELAY_HOWTO_URL);
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it('pinned to the organisation: no add form, and it says why', () => {
    const html = renderToStaticMarkup(React.createElement(RelaySheet, { onClose: () => undefined, organisation, pinned: true, storage: memory(['https://casa.relay.example']), fetchImpl: stub({}).f }));
    expect(html).toContain('data-testid="relay-pinned"');
    expect(html).not.toContain('id="relay-url"');
    expect(html).not.toContain('casa.relay.example');
  });
  it('empty: says so, and no list', () => {
    const html = renderToStaticMarkup(React.createElement(RelaySheet, { onClose: () => undefined, organisation: [], pinned: false, storage: memory(), fetchImpl: stub({}).f }));
    expect(html).toContain('data-testid="relay-empty"');
    expect(html).not.toContain('data-testid="relay-list"');
  });
  it('the structure the norm asks for: ld pieces, no spinner, no hover-only action, no latency figure', () => {
    expect(sheet).toContain('LdStatus');
    expect(sheet).toContain('ld-btn--primary');
    expect(sheet).not.toMatch(/animate-spin|animate-pulse|Loader2/);
    expect(sheet).not.toMatch(/group-hover|hover:/);
    expect(code(sheet)).not.toMatch(/\bms\b|latency|toFixed/);
    expect(sheet).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(sheet).not.toMatch(/eslint-disable|@ts-ignore|as any/);
    // The board said «llamadas y avisos»: the app does not use the relay's push, so no text promises it.
    for (const m of sheet.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) expect(m[1]).not.toMatch(/notif|push/i);
    expect(sheet).toContain('t("Nothing was saved.")');
  });
  it('Settings shows the row only where the build switches relays on', () => {
    expect(settings).toMatch(/\{relayEnabled\(\) && \(\s*<Row[\s\S]{0,400}setModal\('call_relay'\)/);
    expect(settings).toContain("{modal === 'call_relay' && <RelaySheet onClose={() => setModal(null)} />}");
  });
  it('the harness has the sheet, with a stub fetch and memory storage, and a shot entry', () => {
    const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(harness).toMatch(/case 'relay':[\s\S]{0,300}fetchImpl=\{harnessRelayFetch\}/);
    expect(harness).toContain("'aztec-node', 'relay',");
    expect(read('scripts/ui/screenshots.mjs')).toContain("'aztec-node', 'relay',");
  });
  it('every key the sheet and its logic show is in the four dictionaries', () => {
    const keys: string[] = ['Relay', "Your organisation's relays, or one of your own"];
    for (const m of sheet.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) keys.push(m[1]);
    for (const c of ['checking', 'ok', 'no-access', 'no-turn', 'not-a-relay', 'invalid', 'unreachable'] as const) keys.push(relayCheckStatus(c).label);
    for (const c of ['duplicate', 'no-access', 'no-turn', 'not-a-relay', 'invalid', 'unreachable'] as const) keys.push(relayAddProblem(c));
    keys.push(relayUrlProblem('') as string);
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
    // The quoted switch name is the switch's own label in each language.
    const note = 'A relay carries your calls when they cannot connect directly, and always while «Always through the relay» is on. It only passes encrypted voice and video, so it cannot listen, but it sees your IP address and when you call.';
    for (const l of LOCALES) expect(dicts[l][note]).toContain(dicts[l]['Always through the relay']);
  });
});
