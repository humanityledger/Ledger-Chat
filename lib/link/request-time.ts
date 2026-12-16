/**
 * lib/link/request-time.ts: when a new device asked to open the account, in words (design 028, 15 Dec 2026).
 *
 * The approval dialog (components/link/DeviceKeyApprover.tsx) shows the moment the request was made,
 * from the server's `at`. Under a minute it says "just now"; after that the local time of day. A request
 * lives fifteen minutes, so the day is never needed. A time in the future (clock skew between this
 * device and the server) counts as "just now".
 */
export type RequestedWhen =
  | { key: 'Requested just now' }
  | { key: 'Requested at {time}'; params: { time: string } };

export function requestedWhen(at: number, now: number, locale?: string): RequestedWhen {
  if (!Number.isFinite(at) || now - at < 60_000) return { key: 'Requested just now' };
  let time: string;
  try {
    time = new Date(at).toLocaleTimeString(locale || undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    const d = new Date(at);
    time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return { key: 'Requested at {time}', params: { time } };
}
