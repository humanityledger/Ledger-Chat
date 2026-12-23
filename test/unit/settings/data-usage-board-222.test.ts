/**
 * Design 222 (23 Dec 2026): Data usage, Settings › Storage and data (ficha
 * docs/plan/fichas/222-uso-de-datos.md). What this device sent and received this month for files
 * and calls, counted here and never sent; data saver is the existing call_data_saver.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DATA_USAGE_KEY, SEEN_MAX, addUsage, callBytesDelta, callBytesFromStats, emptyUsage, monthOf, monthStart,
  parseDataUsage, readDataUsage, recordDataUsage, type DataUsage,
} from '@/lib/chat/data-usage';
import { shouldWipeLocalKey } from '@/lib/settings/localWipe';
import { DataUsageView } from '@/components/chat/settings/DataUsageCard';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const card = read('components/chat/settings/DataUsageCard.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const storageTab = settings.slice(settings.indexOf("{activeTab === 'storage' && ("), settings.indexOf("{activeTab === 'about' && <AboutPanel />}"));

const DEC_23 = new Date(2026, 11, 23, 15, 0).getTime();
const JAN_2 = new Date(2027, 0, 2, 9, 0).getTime();

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}
const stats = (...r: unknown[]) => ({ forEach(cb: (x: never) => void) { r.forEach(x => cb(x as never)); } });

describe('Data usage (222): the month', () => {
  it('is the local calendar month, from its first day', () => {
    expect(monthOf(DEC_23)).toBe('2026-12');
    expect(monthOf(JAN_2)).toBe('2027-01');
    expect(monthStart(DEC_23)).toBe(new Date(2026, 11, 1).getTime());
  });
  it('reads nothing from nothing, from another shape or from bad JSON', () => {
    for (const raw of [null, '', '{', '[]', '{"v":2,"month":"2026-12"}', '{"v":1,"month":"december"}', '7']) {
      const u = parseDataUsage(raw, DEC_23);
      expect(u).toMatchObject({ v: 1, month: '2026-12', files: 0, calls: 0, seen: [] });
      expect(u.since).toBe(DEC_23); // first time this device counts
    }
  });
  it('a stored older month starts again at zero, counted from the 1st', () => {
    const old = JSON.stringify({ v: 1, month: '2026-12', since: DEC_23, files: 500, calls: 9, seen: ['aa'] });
    const u = parseDataUsage(old, JAN_2);
    expect(u).toMatchObject({ month: '2027-01', files: 0, calls: 0, seen: [], since: new Date(2027, 0, 1).getTime() });
  });
  it('keeps this month\'s figures, cleans bad numbers and bounds since and seen', () => {
    const raw = JSON.stringify({ v: 1, month: '2026-12', since: -5, files: 1234.9, calls: -3, seen: [...Array.from({ length: SEEN_MAX + 5 }, (_, i) => i.toString(16)), 7, 'x'.repeat(40)] });
    const u = parseDataUsage(raw, DEC_23);
    expect(u.files).toBe(1234);
    expect(u.calls).toBe(0);
    expect(u.since).toBe(monthStart(DEC_23));
    expect(u.seen.length).toBe(SEEN_MAX);
    expect(u.seen.every(s => typeof s === 'string' && s.length <= 16)).toBe(true);
  });
});

describe('Data usage (222): counting', () => {
  it('adds bytes by kind and ignores bad input', () => {
    let u: DataUsage = emptyUsage(DEC_23);
    u = addUsage(u, 'files', 1000, DEC_23);
    u = addUsage(u, 'calls', 250.7, DEC_23);
    for (const bad of [0, -1, NaN, Infinity, Number('x')]) u = addUsage(u, 'files', bad, DEC_23);
    u = addUsage(u, 'wallet' as never, 99, DEC_23);
    expect(u).toMatchObject({ files: 1000, calls: 250 });
  });
  it('a download with a digest counts once a month', () => {
    let u = emptyUsage(DEC_23);
    u = addUsage(u, 'files', 500, DEC_23, 'ABCDEF0123456789ffff');
    u = addUsage(u, 'files', 500, DEC_23, 'abcdef0123456789ffff');
    expect(u.files).toBe(500);
    expect(u.seen).toEqual(['abcdef0123456789']);
    u = addUsage(u, 'files', 500, JAN_2, 'abcdef0123456789ffff');
    expect(u).toMatchObject({ month: '2027-01', files: 500 });
  });
  it('remembers at most SEEN_MAX digests, oldest dropped, and caps one count', () => {
    let u = emptyUsage(DEC_23);
    for (let i = 0; i < SEEN_MAX + 3; i++) u = addUsage(u, 'files', 1, DEC_23, i.toString(16).padStart(16, '0'));
    expect(u.seen.length).toBe(SEEN_MAX);
    expect(u.seen[0]).toBe((3).toString(16).padStart(16, '0'));
    const big = addUsage(emptyUsage(DEC_23), 'files', 1e15, DEC_23);
    expect(big.files).toBe(40 * 1024 ** 3);
  });
  it('records in storage under a ledger_ key that Delete all data removes, and reads it back', () => {
    const s = new MemStorage();
    recordDataUsage('files', 2048, { storage: s, now: DEC_23 });
    recordDataUsage('calls', 4096, { storage: s, now: DEC_23 });
    recordDataUsage('files', 2048, { storage: s, now: DEC_23, digest: 'ff00' });
    recordDataUsage('files', 2048, { storage: s, now: DEC_23, digest: 'ff00' });
    expect(readDataUsage(s, DEC_23)).toMatchObject({ files: 4096, calls: 4096 });
    expect(DATA_USAGE_KEY.startsWith('ledger_')).toBe(true);
    expect(shouldWipeLocalKey(DATA_USAGE_KEY)).toBe(true);
  });
  it('never throws with a storage that fails or with none', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(() => recordDataUsage('files', 10, { storage: broken, now: DEC_23 })).not.toThrow();
    expect(readDataUsage(broken, DEC_23)).toMatchObject({ files: 0, calls: 0 });
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => recordDataUsage('calls', 10, { storage: full, now: DEC_23 })).not.toThrow();
  });
});

describe('Data usage (222): calls', () => {
  it('takes transport totals first, candidate pairs otherwise, null with neither', () => {
    expect(callBytesFromStats(stats(
      { type: 'transport', bytesSent: 100, bytesReceived: 50 },
      { type: 'candidate-pair', bytesSent: 90, bytesReceived: 40 },
    ))).toBe(150);
    expect(callBytesFromStats(stats(
      { type: 'candidate-pair', bytesSent: 90, bytesReceived: 40 },
      { type: 'candidate-pair', bytesSent: 10, bytesReceived: NaN },
      { type: 'inbound-rtp', bytesReceived: 999 },
    ))).toBe(140);
    expect(callBytesFromStats(stats({ type: 'inbound-rtp', bytesReceived: 5 }, null))).toBeNull();
  });
  it('counts each connection\'s bytes since its last reading, once', () => {
    const a = {}; const b = {};
    expect(callBytesDelta(a, 1000)).toBe(1000);
    expect(callBytesDelta(a, 1500)).toBe(500);
    expect(callBytesDelta(a, 1500)).toBe(0);
    expect(callBytesDelta(a, 200)).toBe(200); // a new transport after a network change
    expect(callBytesDelta(b, 300)).toBe(300);
    expect(callBytesDelta(a, null)).toBe(0);
    expect(callBytesDelta(a, -4)).toBe(0);
  });
  it('the call quality check counts the call\'s bytes, on this device only', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    const loop = chat.slice(chat.indexOf('const stats = await peerConn.getStats();'), chat.indexOf('const q = callQualityFromStats('));
    expect(loop).toContain("callBytesDelta(peerConn, callBytesFromStats(stats))");
    expect(loop).toContain("recordDataUsage('calls', used)");
  });
});

describe('Data usage (222): where files are counted', () => {
  it('each upload counts after it succeeded', () => {
    const send = read('lib/chat/send-attachment.ts');
    expect(send.indexOf("recordDataUsage('files', enc.ciphertext.byteLength)")).toBeGreaterThan(send.indexOf("throw new AttachmentError('The server stored something other than what was sent')"));
    const large = read('lib/chat/large-file.ts');
    expect(large).toMatch(/pieces\[i\] = `\$\{id\}\.\$\{digest\}`;\n\s+recordDataUsage\('files', cipher\.byteLength\)/);
    const status = read('lib/chat/status-media.ts');
    expect(status.match(/recordDataUsage\('files', enc\.ciphertext\.byteLength\)/g)?.length).toBe(2);
  });
  it('each download counts after it was checked, the cached ones once by digest', () => {
    const bubble = read('components/chat/RemoteAttachmentBubble.tsx');
    expect(bubble.indexOf("recordDataUsage('files', ciphertext.byteLength, { digest: att.contentDigest })")).toBeGreaterThan(bubble.indexOf('const plain = await decryptAttachment(ciphertext, att);'));
    expect(read('lib/chat/status-media.ts')).toContain("recordDataUsage('files', cipher.byteLength, { digest: m.contentDigest })");
    expect(read('lib/chat/private-notes.ts')).toContain("recordDataUsage('files', cipher.byteLength, { digest: remote.att.contentDigest })");
    const large = read('lib/chat/large-file.ts');
    expect(large.indexOf("recordDataUsage('files', bytes.byteLength)")).toBeGreaterThan(large.indexOf('A piece of the file does not match'));
  });
  it('nothing new leaves the device: the counter makes no request', () => {
    const lib = read('lib/chat/data-usage.ts');
    expect(lib).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|syncRuntime|lib\/sync/);
    expect(card).not.toMatch(/fetch\(/);
  });
});

describe('Data usage (222): the card', () => {
  const noop = () => {};
  it('this month, files and calls, the data saver and what is not counted', () => {
    const u: DataUsage = { ...emptyUsage(monthStart(DEC_23)), files: 1.1 * 1024 ** 3, calls: 380 * 1024 ** 2 };
    const html = renderToStaticMarkup(React.createElement(DataUsageView, { usage: u, now: DEC_23, dataSaver: true, onDataSaver: noop }));
    expect(html).toContain('Data usage');
    expect(html).toContain('This month');
    expect(html).toContain('Files and photos');
    expect(html).toContain('1.10 GB');
    expect(html).toContain('380.00 MB');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Counted on this device and never sent.');
    expect(html).toContain('Messages and the wallet are not counted here');
    expect(html).not.toContain('Nothing counted yet this month.');
    expect(html).not.toMatch(/Wallet<\/span>|Messages<\/span>/);
  });
  it('says since when, empty and loading', () => {
    const fresh = renderToStaticMarkup(React.createElement(DataUsageView, { usage: emptyUsage(DEC_23), now: DEC_23, dataSaver: false, onDataSaver: noop }));
    expect(fresh).toContain('Since');
    expect(fresh).toContain('Nothing counted yet this month.');
    expect(fresh).toContain('aria-checked="false"');
    const loading = renderToStaticMarkup(React.createElement(DataUsageView, { usage: null, now: DEC_23, dataSaver: false, onDataSaver: noop }));
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('…');
    expect(loading).not.toContain('Nothing counted yet');
  });
  it('one heading, every text through t(), ld pieces, nothing on hover, nothing that moves, only tokens', () => {
    expect(card.match(/<h2 /g)?.length).toBe(1);
    expect(card).not.toMatch(/<h1/);
    expect(card).toMatch(/className="ld-card ld-card--pad/);
    expect(card).toContain('className="ld-row');
    expect(card).toContain('ld-switch');
    expect(card).not.toMatch(/animate-|animation|onMouseEnter|group-hover|hover:|#[0-9a-fA-F]{3,6}\b/);
    for (const m of card.matchAll(/>\s*([A-Z][a-z][^<>{}]{3,})\s*</g)) throw new Error(`text outside t(): ${m[1]}`);
  });
  it('lives in Storage and data, with the synced call_data_saver', () => {
    expect(storageTab).toContain('<DataUsageCard');
    expect(storageTab).toContain("dataSaver={settings.call_data_saver === true}");
    expect(storageTab).toContain("updateSetting('call_data_saver', on)");
  });
  it('the four languages carry its texts', () => {
    const keys = [...card.matchAll(/\bt\("([^"]+)"/g)].map(m => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(11);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
    const es = JSON.parse(read('lib/i18n/messages/es.json')) as Record<string, string>;
    expect(es['Counted on this device and never sent.']).toBe('Las cifras se cuentan en este dispositivo y no se envían.');
  });
});
