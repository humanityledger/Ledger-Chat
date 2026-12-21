/**
 * /docs/bn254 and /docs/zkpassport are the pages shared most during launch: their cards must carry their own URL and
 * a large-image Twitter card, not fall back to the site's root card (components/docs/v2/route.tsx).
 */
import { describe, expect, it } from 'vitest';
import { findDocBySlug } from '@/lib/docs/registry';
import { metadataFor } from '@/components/docs/v2/route';

describe('docs social metadata', () => {
  for (const slug of ['bn254', 'zkpassport']) {
    it(`/docs/${slug} has openGraph.url and a summary_large_image card`, () => {
      const entry = findDocBySlug(slug);
      expect(entry, slug).toBeTruthy();
      const m = metadataFor(entry!.page) as any;
      expect(m.openGraph.url).toBe(`/docs/${slug}`);
      expect(m.twitter.card).toBe('summary_large_image');
      expect(m.twitter.description).toBe(entry!.page.summary);
    });
  }
});
