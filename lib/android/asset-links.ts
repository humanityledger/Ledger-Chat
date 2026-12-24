/**
 * lib/android/asset-links.ts: what /.well-known/assetlinks.json says. Android opens ledgerchat.org inside the app
 * without a browser bar only if this file names the app and the certificate that signs it.
 *
 * ANDROID_APP_CERT_SHA256 holds the SHA-256 fingerprints, separated by commas: the one Google Play signs with
 * (Play Console, App integrity) and, for testing, the upload key's. They are public. The app is not named until
 * there is a valid one, and one malformed value names nobody: a wrong certificate would hand the site to another app.
 */
export const ANDROID_PACKAGE = 'org.ledgerchat.app';
const SHA256 = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export function certFingerprints(raw: string | undefined): string[] {
  const list = (raw ?? '').split(',').map((v) => v.trim().toUpperCase()).filter(Boolean);
  return list.every((v) => SHA256.test(v)) ? [...new Set(list)] : [];
}

export function assetLinks(raw: string | undefined) {
  const sha256_cert_fingerprints = certFingerprints(raw);
  if (!sha256_cert_fingerprints.length) return [];
  // Only opening links. Sharing sign-in credentials is another permission, and the app does not use it.
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints },
  }];
}
