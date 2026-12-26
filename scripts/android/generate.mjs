#!/usr/bin/env node
/**
 * Writes the Android project (android/app and its Gradle files) from android/twa-manifest.json, with Bubblewrap,
 * and applies what its template leaves open. Run it after changing that file, never edit the output by hand:
 *
 *   npm install --no-save --ignore-scripts --legacy-peer-deps @bubblewrap/core@1.28.1
 *   node scripts/android/generate.mjs
 *
 * Icons and the web manifest come from this tree, not from the live site. test/unit/android/project.test.ts
 * fails when the committed project no longer matches these rules.
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, cpSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..');
const ANDROID = path.join(ROOT, 'android');
const OWN = path.join(ROOT, 'scripts/android/java');
const APP = ['app/src/main', 'app/src/main/java/org/ledgerchat/app'];
const config = JSON.parse(readFileSync(path.join(ANDROID, 'twa-manifest.json'), 'utf8'));

/** What the installed app says about itself on ChromeOS. Version 1.0 has no payments (lib/edition/play.ts). */
const WEB_MANIFEST = {
  name: config.name, short_name: config.launcherName, description: 'Encrypted messages, calls and communities.',
  start_url: config.startUrl, display: config.display, background_color: config.backgroundColor, theme_color: config.themeColor,
  icons: [
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
/** The addresses of ledgerchat.org that open in the app. Any other link keeps opening in the browser. */
const APP_PATHS = ['/chat', '/join', '/u', '/communities'];

/** One transparent pixel. */
const EMPTY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==', 'base64');

const swap = (file, pairs) => {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path.relative(ROOT, file)}: the template changed, "${from.trim()}" is gone`);
    text = text.replaceAll(from, to);
  }
  writeFileSync(file, text);
};

const FILES = {
  '/icon-512.png': 'public/icon-512.png',
  '/icon-maskable-512.png': 'public/icon-maskable-512.png',
  '/android/monochrome-512.png': 'android/branding/monochrome-512.png',
};
const server = createServer((req, res) => {
  if (req.url === '/manifest.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(WEB_MANIFEST)); return; }
  const file = FILES[req.url];
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': 'image/png' });
  res.end(readFileSync(path.join(ROOT, file)));
});
server.keepAliveTimeout = 1;
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const local = `http://127.0.0.1:${server.address().port}`;
const out = mkdtempSync(path.join(tmpdir(), 'twa-'));
try {
  const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');
  const here = (u) => u.replace(`https://${config.host}`, local);
  const m = new TwaManifest({ ...config, iconUrl: here(config.iconUrl), maskableIconUrl: here(config.maskableIconUrl), monochromeIconUrl: here(config.monochromeIconUrl), webManifestUrl: here(config.webManifestUrl) });
  const wrong = m.validate();
  if (wrong) throw new Error(wrong);
  await new TwaGenerator().createTwaProject(out, m, new ConsoleLog('android'));

  const main = path.join(out, APP[0]);
  swap(path.join(main, 'AndroidManifest.xml'), [
    // Nothing of the app goes to a cloud copy or to another phone.
    ['android:allowBackup="true"', 'android:allowBackup="false"'],
    ['<data android:scheme="https"\n                    android:host="@string/hostName"\n                \n                />',
      `<data android:scheme="https" android:host="@string/hostName" />\n${APP_PATHS.map((p) => `                <data android:pathPrefix="${p}" />`).join('\n')}`],
  ]);
  swap(path.join(out, 'build.gradle'), [['jcenter()', 'mavenCentral()']]); // jcenter closed
  swap(path.join(out, 'app/build.gradle'), [
    [`${local}/manifest.json`, config.webManifestUrl],
    ["implementation fileTree(include: ['*.jar'], dir: 'libs')", "implementation fileTree(include: ['*.jar'], dir: 'libs')\n    testImplementation 'junit:junit:4.13.2'"],
  ]);
  swap(path.join(out, APP[1], 'LauncherActivity.java'), [[
    '        // Get the original launch Url.\n        Uri uri = super.getLaunchingUrl();\n\n        \n\n        return uri;',
    '        // This activity is open to other apps, so the address they pass is checked before it is opened.\n        Uri uri = super.getLaunchingUrl();\n        return Uri.parse(LaunchUrls.safe(uri == null ? null : uri.toString(), getString(R.string.launchUrl)));',
  ]]);
  // Opening shows the colour of the page and then the sign-in, with no picture in between. The picture stays declared, and empty:
  // without it the library draws nothing at all while the browser starts, and the phone's home screen shows through.
  const res = path.join(main, 'res');
  const splashes = readdirSync(res).map((d) => path.join(res, d, 'splash.png')).filter((f) => existsSync(f));
  if (!splashes.length) throw new Error('the generator wrote no splash.png');
  for (const f of splashes) writeFileSync(f, EMPTY_PNG);
  cpSync(path.join(OWN, 'LaunchUrls.java'), path.join(out, APP[1], 'LaunchUrls.java'));
  cpSync(path.join(OWN, 'LaunchUrlsTest.java'), path.join(out, 'app/src/test/java/org/ledgerchat/app/LaunchUrlsTest.java'));

  rmSync(path.join(ANDROID, 'app'), { recursive: true, force: true });
  // Not the Gradle wrapper: the template ships an old one that matches no published checksum. Ours is Gradle's own
  // (`gradle wrapper`), and .github/workflows/android.yml checks it.
  for (const f of ['app', 'build.gradle', 'gradle.properties', 'settings.gradle']) {
    if (!existsSync(path.join(out, f))) throw new Error(`the generator did not write ${f}`);
    cpSync(path.join(out, f), path.join(ANDROID, f), { recursive: true });
  }
  console.log(`android/ written: ${config.packageId} ${config.appVersion} (${config.appVersionCode})`);
} finally {
  server.closeAllConnections();
  server.close();
  rmSync(out, { recursive: true, force: true });
}
process.exit(0); // the HTTP/2 client Bubblewrap uses keeps its sockets open
