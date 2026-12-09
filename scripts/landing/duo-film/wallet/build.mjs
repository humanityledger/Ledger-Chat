// Bundles the real wallet components for the film (no node_modules here: React, esbuild and Tailwind
// come from the repo's node_modules or FILM_NODE_MODULES; packages that are not installed become stubs or the shims in ./shims).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(HERE, '../../../..');
// Tailwind and its helpers: the repo's own node_modules, or FILM_NODE_MODULES.
const NM = process.env.FILM_NODE_MODULES ?? path.join(REPO, 'node_modules');
const SH = (f) => path.join(HERE, 'shims', f);
const OVERRIDE = {
  'lucide-react': SH('lucide.js'),
  'framer-motion': SH('motion.js'),
  'sonner': SH('sonner.js'),
  'next/link': SH('next-link.js'),
  'next/dynamic': SH('next-dynamic.js'),
  'next/navigation': SH('next-navigation.js'),
  'next/image': SH('next-image.js'),
  'wagmi': SH('wagmi.js'),
  'qrcode': SH('qrcode.js'),
  'zustand': SH('zustand.js'),
  'zustand/middleware': SH('stub.js'),
  '@/lib/aztec/wallet/useAztecWallet': SH('useAztecWallet.tsx'),
};
const missing = new Set();
const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.json', '/index.ts', '/index.tsx', '/index.js'];
const plugin = {
  name: 'film',
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (OVERRIDE[a.path]) return { path: OVERRIDE[a.path] };
      if (a.path.startsWith('@/')) {
        const base = path.join(REPO, a.path.slice(2));
        for (const e of exts) if (fs.existsSync(base + e) && fs.statSync(base + e).isFile()) return { path: base + e };
        missing.add(a.path); return { path: SH('stub.js') };
      }
      if (a.path.startsWith('.') || a.path.startsWith('/')) return undefined;
      if (a.path.startsWith('node:')) return { path: SH('stub.js') };
      try { return { path: require.resolve(a.path, { paths: [NM] }) }; } catch { missing.add(a.path); return { path: SH('stub.js') }; }
    });
  },
};
const res = await esbuild.build({
  entryPoints: [path.join(HERE, 'src/harness.tsx')],
  bundle: true, outdir: path.join(HERE, 'public/build'), format: 'esm', platform: 'browser', target: 'es2022',
  jsx: 'automatic', loader: { '.png': 'dataurl', '.svg': 'text', '.woff2': 'dataurl' }, metafile: true, logLevel: 'error',
  define: {
    'process.env.NODE_ENV': '"development"',
    'process.env.NEXT_PUBLIC_AZTEC_NETWORK': '"alpha"',
    'process.env.NEXT_PUBLIC_AZTEC_ALPHA_ENABLED': '"true"',
    'process.env.NEXT_PUBLIC_AZTEC_TOKENS': JSON.stringify(JSON.stringify({ CUSDC: { address: '0x30112e52178143b74cf6037d047bbba924f4b0db8aab587a340aacfc6ecb4f38', symbol: 'cUSDC', decimals: 6 } })),
    'process.env.NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS': JSON.stringify(JSON.stringify({ '0x30112e52178143b74cf6037d047bbba924f4b0db8aab587a340aacfc6ecb4f38': '1000' })),
    'process.env': '{}',
    'import.meta.url': '"http://127.0.0.1/"',
  },
  plugins: [plugin],
  alias: { react: path.join(NM, 'react'), 'react-dom': path.join(NM, 'react-dom') },
});
fs.writeFileSync(path.join(HERE, 'public/build/meta.json'), JSON.stringify(res.metafile));
console.log('missing (stubbed):', [...missing].sort().join(', '));
// Tailwind: every class-looking token in the repo files that went into the bundle.
const files = Object.keys(res.metafile.inputs).map((f) => path.resolve(process.cwd(), f)).filter((f) => f.startsWith(REPO));
const cand = new Set();
for (const f of files.concat([path.join(HERE, 'src/harness.tsx')])) {
  if (!/\.(tsx?|jsx?)$/.test(f) || !fs.existsSync(f)) continue;
  for (const t of fs.readFileSync(f, 'utf8').split(/[\s"'`{}]+/)) if (t && t.length < 160) { cand.add(t); cand.add(t.replace(/^\$\{|[,;]$/g, '')); }
}
const { compile } = require(path.join(NM, 'tailwindcss/dist/lib.js'));
const load = async (id, base) => {
  const p = id === 'tailwindcss' ? path.join(NM, 'tailwindcss/index.css') : id.startsWith('tailwindcss/') ? path.join(NM, id + (id.endsWith('.css') ? '' : '.css')) : path.resolve(base, id);
  return { path: p, base: path.dirname(p), content: fs.readFileSync(p, 'utf8') };
};
const input = fs.readFileSync(path.join(HERE, 'src/tw.css'), 'utf8');
const c = await compile(input, { base: HERE, loadStylesheet: load, loadModule: async () => ({ module: {}, base: HERE }) });
const unlayer = (css) => {
  css = css.replace(/@layer [\w\s,-]+;/g, '');
  let out = '', i = 0;
  while (i < css.length) {
    const m = /@layer\s+[\w-]+\s*\{/g; m.lastIndex = i; const r = m.exec(css);
    if (!r) { out += css.slice(i); break; }
    out += css.slice(i, r.index);
    let d = 1, j = r.index + r[0].length;
    for (; j < css.length && d; j++) { if (css[j] === '{') d++; else if (css[j] === '}') d--; }
    out += unlayer(css.slice(r.index + r[0].length, j - 1));
    i = j;
  }
  return out;
};
// The Duo's inner display: env(safe-area-inset-*) as Safari gives it there (status bar 30, home indicator 18).
const safe = (css) => css.replace(/env\(\s*safe-area-inset-top\s*(,[^)]*)?\)/g, '30px').replace(/env\(\s*safe-area-inset-bottom\s*(,[^)]*)?\)/g, '18px').replace(/env\(\s*safe-area-inset-(left|right)\s*(,[^)]*)?\)/g, '0px');
fs.writeFileSync(path.join(HERE, 'public/build/tw.css'), safe(unlayer(c.build([...cand]))));
for (const f of ['public/app.css', 'public/build/harness.css']) fs.writeFileSync(path.join(HERE, f), safe(fs.readFileSync(path.join(HERE, f), 'utf8')));
console.log('tailwind:', cand.size, 'candidates; repo files', files.length);
