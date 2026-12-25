/**
 * lib/auth/signInTime.ts: the time written in the sign-in message is the server's.
 *
 * /api/siwe/verify refuses a message dated more than a minute ahead or ten minutes ago. The message used to carry the time of
 * the device, so a phone or a computer with its clock wrong could not enter at all, and the page said so for three seconds, in
 * English. On 24 Dec 2026 somebody tried nine times in two minutes and left (production, all 401).
 *
 * Nothing is loosened: how fresh a sign-in is was always decided by the nonce, which the server seals with its own time
 * (lib/security/siweNonce.ts), and both checks stay as they were. The chat still tells the person that the clock is wrong
 * (components/system/DeviceChecks.tsx).
 */
export const SIGN_IN_TIME_HEADER = 'x-sign-in-time';

/** From the answer of /api/siwe/nonce. A server that does not send it yet still dates its answer; without either, the device's. */
export function signInTime(headers: { get(name: string): string | null } | null | undefined, device: Date = new Date()): string {
  for (const name of [SIGN_IN_TIME_HEADER, 'date']) {
    const at = Date.parse(headers?.get(name) ?? '');
    if (Number.isFinite(at)) return new Date(at).toISOString();
  }
  return device.toISOString();
}
