/**
 * 4 Dec 2026: nothing on screen may look cut. Rows wider than their box (role chips in Members, tabs
 * in Shared media, Favourites in Calls, sticker packs, the article toolbar, Status) ended in a hard
 * edge with the scrollbar hidden, so the last item read as missing. On the site, the architecture
 * diagram and the docs tables, code and flowcharts ran off the right edge of a phone.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { edgeMask, overflowEdges } from '@/components/shared/ScrollRow';
import { LAYOUTS } from '@/components/landing/site/Architecture';

function files(dir: string, out: string[] = []): string[] {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) files(p, out);
    else if (p.endsWith('.tsx')) out.push(p.split(path.sep).join('/'));
  }
  return out;
}

describe('ScrollRow', () => {
  it('knows which edges hide content', () => {
    expect(overflowEdges(0, 300, 300)).toEqual({ start: false, end: false });
    expect(overflowEdges(0, 300, 301)).toEqual({ start: false, end: false }); // sub-pixel slack
    expect(overflowEdges(0, 300, 600)).toEqual({ start: false, end: true });
    expect(overflowEdges(150, 300, 600)).toEqual({ start: true, end: true });
    expect(overflowEdges(300, 300, 600)).toEqual({ start: true, end: false });
    expect(overflowEdges(-150, 300, 600)).toEqual({ start: true, end: true }); // RTL
  });
  it('fades only the edges with more content', () => {
    expect(edgeMask(false, false)).toBe('');
    expect(edgeMask(false, true)).toMatch(/^linear-gradient\(to right, #141900 0, #141900 calc\(100% - 28px\), transparent 100%\)$/);
    expect(edgeMask(true, false)).toMatch(/transparent 0, #141900 28px, #141900 100%/);
  });
});

describe('no row hides its overflow without saying so', () => {
  it('every sideways row with a hidden scrollbar is a ScrollRow', () => {
    const offenders: string[] = [];
    for (const f of files('components')) {
      if (f.endsWith('components/shared/ScrollRow.tsx')) continue;
      const src = fs.readFileSync(f, 'utf8');
      for (const line of src.split('\n')) {
        if (/overflow-x-auto/.test(line) && /(scrollbar-width:none|scrollbar-hide|webkit-scrollbar\]:hidden)/.test(line)) offenders.push(`${f}: ${line.trim().slice(0, 100)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
  it('the member role chips and the shared-media tabs wrap', () => {
    expect(fs.readFileSync('components/communities/MemberSheet.tsx', 'utf8')).toMatch(/flex flex-wrap gap-1\.5 px-3 pb-2\.5" role="group"/);
    expect(fs.readFileSync('components/communities/CommunityMediaSheet.tsx', 'utf8')).toMatch(/flex flex-wrap gap-1\.5 px-3 pb-2\.5" role="tablist"/);
  });
});

describe('site and docs on a phone', () => {
  const inside = (r: { x: number; y: number; w: number; h: number }, W: number, H: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const k of ['wide', 'narrow'] as const) {
    it(`the ${k} architecture drawing keeps every box inside and apart`, () => {
      const L = LAYOUTS[k];
      const [, , W, H] = L.viewBox.split(' ').map(Number);
      for (const [id, r] of Object.entries(L.nodes)) expect(inside(r, W, H), id).toBe(true);
      const today = ['zkpassport', 'device', 'xmtp', 'peer', 'aztec', 'ethereum', 'server', 'turn'] as const;
      const relay = ['zkpassport', 'device', 'xmtp', 'peer', 'aztec', 'ethereum', 'onDevice', 'relays'] as const;
      for (const set of [today, relay]) for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
        expect(overlap(L.nodes[set[i]], L.nodes[set[j]]), `${set[i]} / ${set[j]}`).toBe(false);
      }
    });
  }
  it('the narrow drawing is shown below 640 px and nothing scrolls', () => {
    const css = fs.readFileSync('components/landing/site/site.module.css', 'utf8');
    expect(css).toMatch(/@media \(max-width: 639\.98px\) \{ \.archWide \{ display: none; \} \.archNarrow \{ display: block; \} \}/);
    expect(css).not.toMatch(/min-width: 760px/);
  });
  it('docs tables become cards, code wraps, flowcharts get a top-to-bottom twin', () => {
    const css = fs.readFileSync('components/docs/v2/Docs.module.css', 'utf8');
    expect(css).toMatch(/\.table td::before \{ content: attr\(data-label\)/);
    expect(css).toMatch(/\.pre \{ white-space: pre-wrap; overflow-wrap: anywhere;/);
    expect(css).toMatch(/\.diagramHasNarrow \.diagramNarrow \{ display: block; \}/);
    expect(fs.readFileSync('components/docs/v2/Blocks.tsx', 'utf8')).toContain('data-label={block.head[c]}');
    const dg = fs.readFileSync('components/docs/v2/Diagram.tsx', 'utf8');
    expect(dg).toContain('"$1TB"');
    expect(dg).toContain('Swipe sideways to see the whole diagram.');
  });
});
