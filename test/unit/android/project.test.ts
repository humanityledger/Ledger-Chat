/**
 * The Android app (android/README.md): what the committed project declares, and the file that ties it to the site.
 * The project is generated (scripts/android/generate.mjs), so these rules must survive the next generation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { GET } from '@/app/.well-known/assetlinks.json/route';
import { ANDROID_PACKAGE, assetLinks, certFingerprints } from '@/lib/android/asset-links';
import { isPublicPath } from '@/middleware';

const read = (p: string) => readFileSync(p, 'utf8');
const twa = JSON.parse(read('android/twa-manifest.json'));
const manifest = read('android/app/src/main/AndroidManifest.xml');
const gradle = read('android/app/build.gradle');
const A = Array.from({ length: 32 }, () => 'AB').join(':');
const B = Array.from({ length: 32 }, () => '0C').join(':');

describe('the project matches its configuration', () => {
  it('is this app, at this version, for the Android level Google Play asks for', () => {
    expect(twa.packageId).toBe(ANDROID_PACKAGE);
    expect(gradle).toContain(`applicationId "${ANDROID_PACKAGE}"`);
    expect(gradle).toContain(`versionCode ${twa.appVersionCode}\n`);
    expect(gradle).toContain(`versionName "${twa.appVersion}"`);
    expect(twa.appVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(gradle).toMatch(/targetSdkVersion 36\b/);
    expect(gradle).toContain(`hostName: '${twa.host}'`);
    expect(gradle).toContain(`launchUrl: '${twa.startUrl}'`);
  });
  it('opens in the browser engine, never in a WebView: passkeys and the message store need it', () => {
    expect(twa.fallbackType).toBe('customtabs');
    expect(gradle).toContain("fallbackType: 'customtabs'");
  });
  it('asks for one permission and keeps its data on the phone', () => {
    expect([...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1])).toEqual(['android.permission.POST_NOTIFICATIONS']);
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).not.toMatch(/usesCleartextTraffic="true"|debuggable="true"/);
  });
  it('only links to the app itself open in it', () => {
    expect([...manifest.matchAll(/android:pathPrefix="([^"]+)"/g)].map((m) => m[1])).toEqual(['/chat', '/join', '/u', '/communities']);
    expect(manifest.match(/android:scheme="[^"]+"/g)).toEqual(['android:scheme="https"']);
  });
  it('opens with the colour of the page and no picture: the first thing seen is the sign-in', () => {
    const splashes = execFileSync('git', ['ls-files', 'android/app/src/main/res'], { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('/splash.png'));
    expect(splashes.length).toBeGreaterThan(3);
    for (const f of splashes) {
      const png = readFileSync(f);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], f).toEqual([1, 1]);
    }
    expect(manifest).toContain('android.support.customtabs.trusted.SPLASH_IMAGE_DRAWABLE');
  });
  it('checks every address another app passes, and says it is version 1.0', () => {
    const src = 'android/app/src/main/java/org/ledgerchat/app/';
    expect(read(`${src}LauncherActivity.java`)).toContain('LaunchUrls.safe(');
    expect(read(`${src}LaunchUrls.java`)).toBe(read('scripts/android/java/LaunchUrls.java'));
    expect(read('android/app/src/test/java/org/ledgerchat/app/LaunchUrlsTest.java')).toBe(read('scripts/android/java/LaunchUrlsTest.java'));
    expect(new URL(twa.startUrl, 'https://ledgerchat.org').searchParams.get('source')).toBe('twa');
    expect(twa.shareTarget.action).toContain('source=twa');
  });
  it('says nothing about money, and nothing of the machine that wrote it', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'android'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(xml|json|gradle|properties|java)$/.test(f) && existsSync(f));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(read(f), f).not.toMatch(/\b(payments?|crypto|cusdc|finance)\b|127\.0\.0\.1/i);
  });
  it('never carries a signing key', () => {
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 64 << 20 });
    expect(tracked).not.toMatch(/\.(keystore|jks|p12|aab|apk)$/m);
    expect(read('.gitignore')).toMatch(/^\*\.keystore$/m);
  });
});

describe('/.well-known/assetlinks.json', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('names no app until the certificate is set', () => {
    expect(assetLinks(undefined)).toEqual([]);
    expect(assetLinks('')).toEqual([]);
  });
  it('one malformed value names nobody', () => {
    for (const bad of ['x', A.slice(0, -1), `${A}:AB`, A.replaceAll(':', ''), `${A},nope`]) expect(certFingerprints(bad), bad).toEqual([]);
  });
  it('names the app and its certificates, with one permission', () => {
    expect(assetLinks(` ${A.toLowerCase()} , ${B}, ${A}`)).toEqual([{
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'org.ledgerchat.app', sha256_cert_fingerprints: [A, B] },
    }]);
  });
  it('is served as JSON to anyone', async () => {
    expect(isPublicPath('/.well-known/assetlinks.json')).toBe(true);
    vi.stubEnv('ANDROID_APP_CERT_SHA256', A);
    const res = GET();
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    expect((await res.json())[0].target.sha256_cert_fingerprints).toEqual([A]);
  });
});
