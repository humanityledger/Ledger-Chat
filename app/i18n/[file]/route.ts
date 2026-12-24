import { NextRequest } from 'next/server';
import { dictionaryFile } from '@/lib/i18n/dictionary-file';
import { LOCALES, type Locale } from '@/lib/i18n/locales';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /i18n/<language>.<hash>.js: the texts of a language, kept by the browser for a year (lib/i18n/dictionary-file.ts). Public, the same for
 * everybody. It goes as plain text on purpose: Next.js presses it, and takes Content-Encoding out of what a route sends, so a body pressed here would
 * reach the browser as noise. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const m = (await ctx.params).file.match(/^([a-z]{2})\.([0-9a-f]{16})\.js$/);
  const file = m && (LOCALES as readonly string[]).includes(m[1]) ? await dictionaryFile(m[1] as Locale) : null;
  if (!m || !file) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(file.code, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      // While a new version is being deployed, a page of one server can ask another for a file it does not have: it gets
      // the texts it does have, and they are not kept under the wrong name.
      'Cache-Control': m[2] === file.hash ? 'public, max-age=31536000, immutable' : 'no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}
