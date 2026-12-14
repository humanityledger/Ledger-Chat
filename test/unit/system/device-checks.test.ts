/** Designs 294, 299, 300: browser features, clock and storage, checked on the device. */
import fs from 'node:fs';
import { clockIsWrong, clockSkewMs, formatBytes, missingFeatures, skewMinutes, storageLow } from '@/lib/system/deviceChecks';

const full = {
  crypto: { subtle: {}, getRandomValues: () => undefined },
  indexedDB: {},
  WebAssembly: { instantiate: () => undefined },
  BigInt: () => undefined,
};

describe('294 browser features', () => {
  it('a current browser lacks nothing', () => {
    expect(missingFeatures(full)).toEqual([]);
  });
  it('names exactly what is missing', () => {
    expect(missingFeatures({ ...full, indexedDB: undefined })).toEqual(['indexeddb']);
    expect(missingFeatures({ ...full, crypto: {} })).toEqual(['webcrypto']);
    expect(missingFeatures({})).toEqual(['webcrypto', 'indexeddb', 'webassembly', 'bigint']);
  });
  it('the page names features, not invented minimum versions', () => {
    const c = fs.readFileSync('components/system/DeviceChecks.tsx', 'utf8');
    expect(c).not.toMatch(/\[VERSI|minimum version|min(imum)? v\d/i);
    expect(c).toContain('testId="unsupported-browser"');
  });
});

describe('300 clock', () => {
  const server = 'Mon, 14 Dec 2026 10:00:00 GMT';
  const t = Date.parse(server);
  it('measures from the middle of the request; seconds of rounding are not skew', () => {
    expect(clockSkewMs(server, t - 200, t + 200)).toBe(0);
    expect(clockSkewMs(server, t + 12 * 60_000, t + 12 * 60_000 + 400)).toBe(12 * 60_000 + 200);
    expect(clockSkewMs(null, 0, 0)).toBeNull();
    expect(clockSkewMs('nonsense', 0, 0)).toBeNull();
  });
  it('wrong beyond 2 minutes either way', () => {
    expect(clockIsWrong(90_000)).toBe(false);
    expect(clockIsWrong(-3 * 60_000)).toBe(true);
    expect(clockIsWrong(null)).toBe(false);
    expect(skewMinutes(-12 * 60_000)).toBe(12);
  });
  it('asks only our own ping endpoint', () => {
    const c = fs.readFileSync('components/system/DeviceChecks.tsx', 'utf8');
    expect(c).toContain("fetch('/api/ping?n=clock', { cache: 'no-store' })");
    expect((c.match(/fetch\(/g) || []).length).toBe(1);
  });
});

describe('299 storage', () => {
  it('low under 200 MB free or over 95 % used', () => {
    expect(storageLow({ usage: 100, quota: 150 * 1024 * 1024 }).low).toBe(true);
    expect(storageLow({ usage: 0, quota: 10 * 1024 ** 3 }).low).toBe(false);
    expect(storageLow({ usage: 9.7 * 1024 ** 3, quota: 10 * 1024 ** 3 }).low).toBe(true);
    expect(storageLow(null)).toEqual({ low: false, free: null });
  });
  it('formats what is left', () => {
    expect(formatBytes(180 * 1024 ** 2)).toBe('180 MB');
    expect(formatBytes(1.2 * 1024 ** 3)).toBe('1.2 GB');
  });
});

describe('mounted around the chat', () => {
  it('ChatSurface wraps the chat, and the sheets wait until it is on screen', () => {
    expect(fs.readFileSync('components/chat/surface/ChatSurface.tsx', 'utf8')).toContain('<DeviceChecks active={visible}>');
    const c = fs.readFileSync('components/system/DeviceChecks.tsx', 'utf8');
    expect(c).toContain('open={active && wrongClock}');
  });
});
