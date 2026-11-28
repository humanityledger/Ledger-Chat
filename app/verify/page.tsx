import { redirect } from 'next/navigation';

/** /verify moved into /connect (29 Nov 2026): /connect is the only sign-in page. Old links still work. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const back = typeof sp?.redirect === 'string' && sp.redirect.startsWith('/') && !sp.redirect.startsWith('//') ? sp.redirect : '';
  redirect('/connect?verify=1' + (back ? '&redirect=' + encodeURIComponent(back) : ''));
}
