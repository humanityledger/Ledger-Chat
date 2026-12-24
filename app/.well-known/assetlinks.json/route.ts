import { assetLinks } from '@/lib/android/asset-links';

export const runtime = 'nodejs';
// Read at each request: the operator adds the certificate without a new build.
export const dynamic = 'force-dynamic';

/** GET /.well-known/assetlinks.json: ties the Android app to this domain (lib/android/asset-links.ts). Public. */
export function GET() {
  return Response.json(assetLinks(process.env.ANDROID_APP_CERT_SHA256), { headers: { 'Cache-Control': 'public, max-age=300' } });
}
