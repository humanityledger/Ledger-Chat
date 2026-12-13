#!/usr/bin/env node
/**
 * Design preview (14 Dec 2026): renders one screen of the app outside Next.js, with fixed data, so it
 * can be compared with its board on the design canvas (docs/design/canvas/boards) in a plain
 * Chromium or WebKit. The whole app does not fit in the memory of a small Linux sandbox under
 * `next dev`; one screen does.
 *
 *   node scripts/design/preview/build.mjs <entry.tsx> [out-dir]
 *   python3 scripts/design/preview/shot.py <out-dir>/index.html <out.png> [WxH] [--dark]
 *
 * An entry exports `default function Preview()`. Next.js and wallet modules are replaced by the
 * small stand-ins in ./stubs. Tailwind is compiled once from app/globals.css into the out dir.
 */
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const entry = resolve(process.argv[2] || '');
const out = resolve(process.argv[3] || '/tmp/ld-preview');
if (!existsSync(entry)) { console.error('usage: build.mjs <entry.tsx> [out-dir]'); process.exit(2); }
mkdirSync(out, { recursive: true });

const STUBS = {
  'next/link': 'link.tsx',
  'next/navigation': 'navigation.ts',
  'next/image': 'image.tsx',
  'next/dynamic': 'dynamic.tsx',
  wagmi: 'wagmi.ts',
};

const stubPlugin = {
  name: 'ld-preview-stubs',
  setup(b) {
    // Absolute URLs in CSS are served by the app's public/ folder; the preview serves them the same way.
    b.onResolve({ filter: /^\// }, (a) => (a.kind === 'url-token' || a.kind === 'import-rule' ? { path: a.path, external: true } : undefined));
    // Node built-ins pulled in by server-side code paths of SDKs: never run in a screen preview.
    b.onResolve({ filter: /^(node:.*|net|tty|fs|fs\/promises|path|os|child_process|worker_threads|http|https|http2|stream|zlib|readline|perf_hooks|async_hooks|v8|vm|dns|tls|dgram|cluster|module|inspector)$/ }, () => ({ path: join(HERE, 'stubs', 'empty.ts') }));
    b.onResolve({ filter: /^(next\/link|next\/navigation|next\/image|next\/dynamic|wagmi)$/ }, (a) => ({ path: join(HERE, 'stubs', STUBS[a.path]) }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = join(ROOT, a.path.slice(2));
      for (const ext of ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '.json', '.css']) {
        if (existsSync(base + ext) && !base.endsWith('/') && (ext || /\.[a-z]+$/.test(base))) return { path: base + ext };
      }
      return { path: base };
    });
  },
};

const wrapper = join(HERE, '.entry.' + process.pid + '.tsx');
writeFileSync(wrapper, `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '@/lib/i18n/client';
import es from '@/lib/i18n/messages/es.json';
import Preview from ${JSON.stringify(entry)};
const lang = new URLSearchParams(location.search).get('lang') || 'es';
const messages = lang === 'es' ? es : {};
createRoot(document.getElementById('root')!).render(<I18nProvider locale={lang as any} messages={messages as any}><Preview /></I18nProvider>);
`);

await build({
  entryPoints: [wrapper],
  bundle: true,
  outfile: join(out, 'app.js'),
  format: 'iife',
  jsx: 'automatic',
  target: 'es2022',
  loader: { '.module.css': 'local-css', '.css': 'css', '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json' },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}', global: 'globalThis' },
  plugins: [stubPlugin],
  logLevel: 'error',
  absWorkingDir: ROOT,
});

const tw = join(out, 'tw.css');
if (!existsSync(tw)) execSync(`npx tailwindcss -i app/globals.css -o ${tw}`, { cwd: ROOT, stdio: 'ignore' });
const css = ['app/ledger-ds.css', 'app/glassmorphism.css', 'app/liquid-glass.css', 'app/ledger-chat-settings.css']
  .map((p) => readFileSync(join(ROOT, p), 'utf8')).join('\n');
writeFileSync(join(out, 'extra.css'), css);
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>:root{--font-inter:Inter}html,body{margin:0}#root{position:fixed;inset:0;display:flex;flex-direction:column}body{font-family:Inter,system-ui,sans-serif}</style>
<link rel="stylesheet" href="tw.css"><link rel="stylesheet" href="extra.css"><link rel="stylesheet" href="app.css">
</head><body><div id="root"></div><script src="app.js"></script></body></html>`);
(await import('node:fs')).unlinkSync(wrapper);
console.log(join(out, 'index.html'));
