/**
 * GET /.well-known/assetlinks.json: ledgerchat.org says which Android app is its own (Digital Asset Links). Chrome and Android
 * read it; without it the app shows Chrome's address bar and links do not open in it.
 *
 * ANDROID_APP_CERTS: the SHA-256 of each certificate the app is signed with, as Play Console shows them (Test and release >
 * App integrity > App signing), separated by commas. Google signs what people install, so that one is needed; the upload key's
 * only to try a build by hand. Empty or wrong: 404, and no app is ours.
 */
import { NextResponse } from 'next/server';
import { androidCerts } from '@/lib/platform/android-certs';
import { PLAY_APP_ID } from '@/lib/platform/play-edition';

export const dynamic = 'force-dynamic';

export function GET() {
  const certs = androidCerts();
  if (!certs) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  // Opening the site's addresses, and nothing else: no permission to use the passkeys or passwords saved for it.
  return NextResponse.json(
    [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: PLAY_APP_ID, sha256_cert_fingerprints: certs } }],
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
