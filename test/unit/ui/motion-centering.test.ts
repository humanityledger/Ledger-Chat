/**
 * 13 Dec 2026: the call's "More" sheet was centred with `transform: translateX(-50%)` in its CSS module,
 * but it is a framer-motion element that animates y and scale, and framer-motion writes the whole
 * transform inline. The centring was lost: the sheet started at the middle of the call and ran off the
 * right edge (Chrome, 620 px window). This test finds that pattern in every component: an animated
 * motion element whose CSS-module class centres itself with translate(-50%).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) {
      if (d.name !== 'node_modules') tsxFiles(p, out);
    } else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/** Classes in a CSS module that centre themselves with a -50% translate. */
function centringClasses(cssPath: string): Set<string> {
  const css = fs.readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Set<string>();
  for (const m of css.matchAll(/\.([A-Za-z_][\w-]*)\s*\{([^}]*)\}/g)) {
    if (/transform\s*:\s*translate[XY]?\(\s*-50%/.test(m[2])) out.add(m[1]);
  }
  return out;
}

export function motionCentringConflicts(roots = ['components', 'app']): string[] {
  const found: string[] = [];
  for (const f of roots.flatMap((r) => tsxFiles(r))) {
    const src = fs.readFileSync(f, 'utf8');
    for (const [, alias, rel] of src.matchAll(/import (\w+) from '(\.{1,2}\/[\w./-]+\.module\.css)'/g)) {
      const cssPath = path.join(path.dirname(f), rel);
      if (!fs.existsSync(cssPath)) continue;
      const bad = centringClasses(cssPath);
      if (!bad.size) continue;
      for (const m of src.matchAll(/<motion\.\w+([^>]*?)>/gs)) {
        const attrs = m[1];
        if (!/\b(initial|animate|exit|layout|drag)\b/.test(attrs)) continue;
        for (const c of bad) {
          if (new RegExp(`\\b${alias}\\.${c}\\b`).test(attrs)) found.push(`${f}:${src.slice(0, m.index).split('\n').length} ${alias}.${c}`);
        }
      }
    }
  }
  return found;
}

describe('motion elements keep their centring', () => {
  it('no animated motion element is centred by a CSS translate(-50%)', () => {
    expect(motionCentringConflicts()).toEqual([]);
  });
  it('the call "More" sheet is centred with margins and stays inside the call', () => {
    const css = fs.readFileSync('components/chat/call/CallChrome.module.css', 'utf8');
    const more = css.match(/\.more\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(more).not.toMatch(/transform/);
    expect(more).toMatch(/left:\s*0;/);
    expect(more).toMatch(/right:\s*0;/);
    expect(more).toMatch(/margin-inline:\s*auto;/);
    expect(more).toMatch(/width:\s*min\(400px,\s*calc\(100% - 24px/);
  });
  it('the scanner catches the old pattern', () => {
    const dir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-motion-'));
    try {
      fs.writeFileSync(path.join(dir, 'x.module.css'), '.box { position: absolute; left: 50%; transform: translateX(-50%); }');
      fs.writeFileSync(path.join(dir, 'X.tsx'), "import s from './x.module.css';\nexport const X = () => <motion.div className={s.box} animate={{ y: 0 }} />;\n");
      expect(motionCentringConflicts([dir]).length).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
