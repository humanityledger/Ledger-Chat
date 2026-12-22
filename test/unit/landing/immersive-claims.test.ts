import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as C from '@/lib/landing/content';
import { COMMUNITY_MLS_ON } from '@/lib/landing/claims';
import mainnet from '../../../deployments/aztec-mainnet.json';

// The live landing (app/page.tsx → SiteLanding). The immersive one was deleted on 17 Dec 2026.
const DIR = 'components/landing/site';
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const sources = [...readdirSync(DIR).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => read(join(DIR, f))), read('lib/landing/content.ts'), read('app/page.tsx')];
const text = JSON.stringify(C);

describe('the immersive landing says only what the code and the record back', () => {
  it('never claims an audit, E2E communities, a deployed portal, sponsorship or Studio', () => {
    for (const src of [...sources, text]) {
      expect(src).not.toMatch(/\baudited\b|audit seal|certified/i);
      // A sentence that says communities are NOT end-to-end encrypted is the honest limit, not a claim.
      // Since 24 November 2026 new communities are MLS groups (lib/communities/legacy.ts): a sentence
      // may say so only when it names that date, so it can never read as "every community".
      const sentences = src.split(/(?<=[.!?])\s+|\n/).filter((x) => /communit/i.test(x) && /end[- ]to[- ]end/i.test(x));
      expect(sentences.filter((x) => !/\b(not|never|no|nor|isn't|aren't)\b/i.test(x) && !(COMMUNITY_MLS_ON && /(since|from) 24 November 2026/.test(x)))).toEqual([]);
      // A denial ("Nothing is sponsored", "no sponsored fee payer") is the honest statement, not a claim.
      const backers = [...src.matchAll(/(.{0,24})(partner|powered by Aztec Labs|backed by|sponsor)/gi)];
      expect(backers.filter((m) => !/\b(nothing is|no|not|never)\b[^.]*$/i.test(m[1])).map((m) => m[0])).toEqual([]);
      expect(src).not.toMatch(/\bStudio\b|\bQDS\b/);
      expect(src).not.toMatch(/revolutionary|unprecedented|military[- ]grade/i);
    }
    expect((mainnet as { audit: unknown }).audit).toBeNull();
    expect(C.PAYMENTS.small).toMatch(/internal security review, not an external audit/);
  });

  it('the portal copy follows the build: "next" until HLPortal is configured', () => {
    expect(C.PORTAL_DEPLOYED).toBe(Boolean(process.env.NEXT_PUBLIC_HL_PORTAL));
    expect(/next: written and tested, not yet deployed/.test(C.ETHEREUM.small)).toBe(!C.PORTAL_DEPLOYED);
  });

  it('no hand-written live figure: counts come from /api/stats/live or the build', () => {
    for (const src of sources) {
      expect(src).not.toMatch(/\b\d[\d,.]*\s*(users|accounts|visitors|downloads|people)\b/i);
      expect(src).not.toMatch(/thousands of|millions of|trusted by/i);
    }
  });

  it('the first payment is the recorded one, with the full note', () => {
    expect(C.FIRST_PAYMENT.block - C.FIRST_PAYMENT.tokenBlock).toBe(20);
    expect(C.FIRST_PAYMENT.tx).toMatch(/^0x[0-9a-f]{64}$/);
    expect(C.FIRST_PAYMENT.token).toBe('0x1f49571a48699da4e70e1b7dbc5afcea5bb712f7b2cfaf432353e694851e24e5');
    expect(C.RECORD.note).toMatch(/internal security review, not an external audit, and payments on Alpha have a cap per payment/);
    for (const m of C.MILESTONES) expect(m.hash).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('the wave-1 classes are the ones in the closed alpha record', () => {
    expect(C.WAVE1_CLASSES.map((c) => c.id)).toEqual((mainnet as { closedAlpha: { classes: string[] } }).closedAlpha.classes);
  });

  it('third-party marks are only official files, or the plain name', () => {
    expect(C.BRAND_FILES.aztec === null || C.BRAND_FILES.aztec.startsWith('/brand/')).toBe(true);
    expect(C.BRAND_FILES.ethereum === null || C.BRAND_FILES.ethereum.startsWith('/brand/')).toBe(true);
    // Trademark attribution only: no independence sentence on the landing (master plan, decision 6).
    expect(C.TRADEMARKS).toBe('Aztec and Ethereum are trademarks of their respective owners.');
    for (const src of sources) expect(src).not.toMatch(/independent project/i);
  });
});


describe('the fuller landing stays true', () => {
  it('features never present communities as end-to-end encrypted', () => {
    const communities = C.FEATURES.flatMap((g) => g.items).find((f) => f.title === 'Communities');
    if (COMMUNITY_MLS_ON) {
      expect(communities?.body).toMatch(/Private communities created since 24 November 2026 keep their posts in an end-to-end encrypted MLS group/);
      expect(communities?.body).toMatch(/Public ones, and older ones, are stored on our server and are not end-to-end encrypted/);
    } else {
      expect(communities?.body).toMatch(/stored on our server and are not end-to-end encrypted/);
    }
    for (const g of C.FEATURES) for (const f of g.items) expect(`${f.title} ${f.body}`).not.toMatch(/audit|sponsor|partner/i);
  });
  it('the next wave names the real condition (HLC retired, 17 Dec 2026): contracts that support cUSDC', () => {
    expect(C.NEXT_WAVE).toMatch(/once their contracts support cUSDC/);
    expect(C.NEXT_WAVE).not.toMatch(/HLC/);
  });
});
