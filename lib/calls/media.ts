/**
 * lib/calls/media.ts
 *
 * Media settings for 1:1 calls in Ledger Chat (PeerJS / WebRTC), in one place:
 *
 *   - capture: echo cancellation, noise suppression and gain control on the microphone; 720p30
 *     camera. All are `ideal` hints, so the single getUserMedia call (Android keeps the user
 *     gesture only for one) never fails on a device that cannot meet them.
 *   - Opus tuned for speech: in-band FEC (covers lost packets without retransmission delay), mono,
 *     32 kbps cap, 10 ms minimum packet time. Applied to the SDP of every offer and answer. RED
 *     (preferRed) is no longer forced first: reordering payloads by hand is the one SDP change
 *     here that touches what each browser sends, and Safari↔Chrome calls must work before
 *     anything else. The browsers still negotiate RED by themselves where both want it.
 *   - sending: voice has the highest priority on the link; a camera sends 720p30 up to 2.5 Mbps
 *     (HD on 4G and 5G) and balances frame rate against resolution under congestion; a shared
 *     screen keeps its resolution (text stays readable). Data saver: 360p15, 0.5 Mbps.
 *   - ICE: few servers (each extra one slows candidate gathering), STUN first, then our TURN
 *     (lib/calls/ice.ts).
 */

import type { SendLevel } from '@/lib/calls/adapt';
import { hasStun, shapeIceServers } from './ice';
import { organisationRelays, relayEnabled } from '@/lib/relay/relays';
import { iceFromRelays } from '@/lib/relay/client';

export const CALL_AUDIO: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: { ideal: 1 },
};

export function callVideo(facingMode: 'user' | 'environment' = 'user', saver = false): MediaTrackConstraints {
  return saver
    ? { facingMode, width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } }
    : { facingMode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
}

export function callConstraints(kind: 'audio' | 'video'): MediaStreamConstraints {
  return { audio: CALL_AUDIO, video: kind === 'video' ? callVideo('user') : false };
}

const OPUS_PARAMS: Record<string, string> = {
  useinbandfec: '1',
  stereo: '0',
  'sprop-stereo': '0',
  maxaveragebitrate: '32000',
  maxplaybackrate: '48000',
  minptime: '10',
};

/** Rewrites the Opus fmtp line(s) of an SDP for speech. Leaves everything else untouched. */
export function tuneOpusSdp(sdp: string): string {
  if (typeof sdp !== 'string' || !sdp) return sdp;
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(eol);
  const opus = new Set<string>();
  for (const l of lines) {
    const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(l);
    if (m) opus.add(m[1]);
  }
  if (!opus.size) return sdp;
  const seen = new Set<string>();
  const out = lines.map((l) => {
    const m = /^a=fmtp:(\d+) (.*)$/.exec(l);
    if (!m || !opus.has(m[1])) return l;
    seen.add(m[1]);
    const params = new Map<string, string>();
    for (const kv of m[2].split(';')) {
      const [k, v] = kv.split('=').map((x) => x.trim());
      if (k) params.set(k, v ?? '');
    }
    for (const [k, v] of Object.entries(OPUS_PARAMS)) params.set(k, v);
    return `a=fmtp:${m[1]} ${[...params].map(([k, v]) => `${k}=${v}`).join(';')}`;
  });
  // An Opus payload without an fmtp line gets one, right after its rtpmap.
  const result: string[] = [];
  for (const l of out) {
    result.push(l);
    const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(l);
    if (m && !seen.has(m[1])) {
      result.push(`a=fmtp:${m[1]} ${Object.entries(OPUS_PARAMS).map(([k, v]) => `${k}=${v}`).join(';')}`);
      seen.add(m[1]);
    }
  }
  return result.join(eol);
}

/**
 * Puts RED (RFC 2198 audio redundancy, Chrome and Edge) first in each audio m-line when the SDP
 * offers it. Only the order changes: a browser without RED answers plain Opus.
 */
export function preferRed(sdp: string): string {
  if (typeof sdp !== 'string' || !/a=rtpmap:\d+ red\/48000/i.test(sdp)) return sdp;
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(eol);
  // Section boundaries: each m= line starts one.
  const starts = lines.map((l, i) => (l.startsWith('m=') ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < starts.length; k++) {
    const at = starts[k];
    if (!lines[at].startsWith('m=audio ')) continue;
    const end = k + 1 < starts.length ? starts[k + 1] : lines.length;
    const red = new Set<string>();
    for (let i = at + 1; i < end; i++) {
      const m = /^a=rtpmap:(\d+) red\/48000/i.exec(lines[i]);
      if (m) red.add(m[1]);
    }
    if (!red.size) continue;
    const parts = lines[at].split(' ');
    const head = parts.slice(0, 3);
    const pts = parts.slice(3);
    lines[at] = [...head, ...pts.filter((p) => red.has(p)), ...pts.filter((p) => !red.has(p))].join(' ');
  }
  return lines.join(eol);
}

type SenderLike = {
  track: { kind: string; contentHint?: string; getSettings?: () => { width?: number; height?: number } } | null;
  getParameters: () => any;
  setParameters: (p: any) => Promise<void>;
};

/**
 * Camera sending, in bits per second. 720p30 needs about 1.5 to 2.5 Mbps to look sharp; 4G and 5G
 * links usually carry that, and the browser's congestion control still lowers it on a weak link.
 * The old 1.5 Mbps cap with 'maintain-framerate' made the first sign of congestion drop the picture
 * below HD; 'balanced' trades a few frames for resolution first.
 */
export const CAMERA_MAX_BITRATE = 2_500_000;
export const CAMERA_SAVER_BITRATE = 500_000;
/** The small picture of a bad network (lib/calls/adapt.ts): 180 lines, 12 a second. */
export const CAMERA_LIGHT = { bitrate: 100_000, fps: 12, lines: 180 };
/** Voice, by level: Opus stays clear at 16 kbps and leaves room on a way out of 60. */
export const VOICE_BITRATE = { full: 32_000, light: 24_000, voice: 16_000 } as const;

/** Sending priorities and caps. Best effort: a browser that refuses a field keeps its default. */
export async function tuneSenders(pc: { getSenders: () => SenderLike[] } | null | undefined, opts: { screen?: boolean; saver?: boolean; level?: SendLevel } = {}) {
  if (!pc?.getSenders) return;
  const level = opts.level ?? 'full';
  await Promise.all(
    pc.getSenders().map(async (sender) => {
      const kind = sender.track?.kind;
      if (!kind) return;
      try {
        const p = sender.getParameters() ?? {};
        if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        for (const e of p.encodings) {
          if (kind === 'audio') {
            e.priority = 'high';
            e.networkPriority = 'high';
            e.maxBitrate = VOICE_BITRATE[level];
          } else if (opts.screen) {
            e.maxBitrate = 2_500_000;
            e.maxFramerate = 15;
            e.priority = 'medium';
          } else if (level !== 'full') {
            // 'voice': the picture stops, and starts again with a key frame when this is true.
            e.active = level !== 'voice';
            e.maxBitrate = CAMERA_LIGHT.bitrate;
            e.maxFramerate = CAMERA_LIGHT.fps;
            const { width = 0, height = 0 } = sender.track?.getSettings?.() ?? {};
            e.scaleResolutionDownBy = Math.max(1, Math.min(width, height) / CAMERA_LIGHT.lines || 1);
            e.priority = 'low';
          } else {
            e.active = true;
            e.maxBitrate = opts.saver ? CAMERA_SAVER_BITRATE : CAMERA_MAX_BITRATE;
            e.maxFramerate = opts.saver ? 15 : 30;
            e.scaleResolutionDownBy = 1; // send what the camera captures; congestion control scales on its own
            e.priority = 'low';
          }
        }
        if (kind === 'video') p.degradationPreference = opts.screen ? 'maintain-resolution' : 'balanced';
        await sender.setParameters(p);
      } catch {
        /* not supported here: browser defaults */
      }
    }),
  );
}

/**
 * ICE servers when the server has no TURN service: STUN only. The public "openrelayproject" relay
 * used to be listed here; its shared credentials no longer allocate (checked from ledgerchat.org:
 * error 701 on every URL), so it only slowed candidate gathering. Without TURN, two people behind
 * strict NATs or mobile carriers cannot reach each other: /api/calls/ice says `source: 'none'` and
 * the call screen reports it instead of staying silent.
 */
export const FALLBACK_ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
];

/**
 * ICE servers for this account: short-lived TURN credentials from /api/calls/ice when the server
 * has a TURN service, else STUN only. The list is trimmed and ordered by lib/calls/ice.ts (STUN
 * first, one URL per TURN transport); a public STUN is added only when ours has none.
 * `refreshInMs`: when to fetch again, before the credentials expire (PeerJS reads its config for
 * every new connection, so a long session keeps working TURN).
 */
export async function loadIceConfig(fetchImpl: typeof fetch = fetch): Promise<{ iceServers: RTCIceServer[]; refreshInMs: number; own: boolean }> {
  // Ledger Relay (flag NEXT_PUBLIC_LEDGER_RELAY, off by default): TURN from the organisation's or
  // the user's relays first, so calls do not depend on our backend. Any failure falls through to
  // the path below, unchanged.
  if (relayEnabled()) {
    const fromRelay = await iceFromRelays(fetchImpl).catch(() => null);
    if (fromRelay) {
      const own = shapeIceServers(fromRelay.iceServers);
      if (own.length) {
        const refreshInMs = Math.max(5 * 60_000, (fromRelay.ttl - 15 * 60) * 1000);
        return { iceServers: hasStun(own) ? own : [...own, ...FALLBACK_ICE], refreshInMs, own: true };
      }
    }
  }
  try {
    // Without a limit, a request that never ends left this device out of calls until the page was loaded again.
    const res = await fetchImpl('/api/calls/ice', { credentials: 'include', cache: 'no-store', ...(typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? { signal: AbortSignal.timeout(10_000) } : {}) });
    if (res.ok) {
      const data = await res.json();
      const own = shapeIceServers(data?.iceServers);
      if (own.length) {
        const ttl = Number(data?.ttl);
        const refreshInMs = Number.isFinite(ttl) && ttl > 0 ? Math.max(5 * 60_000, (ttl - 15 * 60) * 1000) : 60 * 60_000;
        return { iceServers: hasStun(own) ? own : [...own, ...FALLBACK_ICE], refreshInMs, own: true };
      }
    }
  } catch {
    /* offline or signed out: fallback */
  }
  return { iceServers: FALLBACK_ICE, refreshInMs: 10 * 60_000, own: false };
}

let kept: { who: string; config: { iceServers: RTCIceServer[]; own: boolean }; until: number } | null = null;
/**
 * The same, asked once while it is still good (26 Dec 2026). Losing the signalling socket used to ask the
 * server for relay credentials again, each time, for each person, though the ones at hand lasted hours.
 * An answer without a relay of ours is not kept: the next try may find it.
 */
export async function iceConfigFor(who: string, fetchImpl: typeof fetch = fetch, now: () => number = Date.now): Promise<{ iceServers: RTCIceServer[]; refreshInMs: number; own: boolean }> {
  if (kept && kept.who === who && kept.until - now() > 60_000) return { ...kept.config, refreshInMs: kept.until - now() };
  const fresh = await loadIceConfig(fetchImpl);
  kept = fresh.own ? { who, config: { iceServers: fresh.iceServers, own: true }, until: now() + fresh.refreshInMs } : null;
  return fresh;
}

export async function loadIceServers(fetchImpl: typeof fetch = fetch): Promise<RTCIceServer[]> {
  return (await loadIceConfig(fetchImpl)).iceServers;
}

/**
 * PeerJS signalling server. Unset: the public PeerJS cloud (free, best effort, shared). A
 * self-hosted PeerServer (the `peerjs/peerjs-server` image, one small Railway service) removes that
 * dependency: NEXT_PUBLIC_PEERJS_HOST (+ _PORT, _PATH, _KEY). All clients must use the same one.
 */
type Health = 'ok' | 'wrong' | 'silent';

/** ok: the relay answered. wrong: something else did, or it answered an error. silent: nothing did. */
async function relayHealth(url: string, fetchImpl: typeof fetch, ms: number): Promise<Health> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Health>((resolve) => { timer = setTimeout(() => { ctrl?.abort(); resolve('silent'); }, ms); });
  const ask = (async (): Promise<Health> => {
    try {
      const res = await fetchImpl(url, { cache: 'no-store', signal: ctrl?.signal });
      const body = res.ok ? await res.json().catch(() => null) : null;
      return body && body.ok === true ? 'ok' : 'wrong';
    } catch {
      return 'silent';
    }
  })();
  try { return await Promise.race([ask, late]); } finally { if (timer) clearTimeout(timer); }
}

/** Whether this device's own network works: our site answers at all. */
async function siteAnswers(fetchImpl: typeof fetch, ms: number): Promise<boolean> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => { timer = setTimeout(() => { ctrl?.abort(); resolve(false); }, ms); });
  const ask = fetchImpl('/api/ping', { cache: 'no-store', signal: ctrl?.signal }).then((r) => r.ok, () => false);
  try { return await Promise.race([ask, late]); } finally { if (timer) clearTimeout(timer); }
}

const isRelayChoice = (o: { host?: string; path?: string; key?: string }) => !!o.host && o.path === '/peerjs/' && o.key === 'peerjs';
const healthUrl = (o: { host?: string; port?: number }) => `https://${o.host}${o.port && o.port !== 443 ? `:${o.port}` : ''}/health`;

/**
 * The PeerServer to use now. When the Ledger Relay is the choice and it is down or misconfigured (a
 * relay domain serving another site), call set-up falls back to the public PeerJS cloud.
 *
 * Two people find each other only on the same server, so this must not depend on how fast one phone's
 * network is. Until 24 Dec 2026 a relay that took more than 2.5 s to answer counted as down: a phone with
 * a weak signal went to the cloud while the other stayed on the relay, the call rang (that travels by
 * XMTP) and never connected. Now a silent relay is "down" only when our own site does answer this device
 * and the relay still says nothing after `patientMs`.
 */
export async function pickPeerServer(
  opts: { host?: string; port?: number; path?: string; key?: string; secure?: boolean } = peerServerOptions(),
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 2500,
  patientMs = 8000,
): Promise<{ host?: string; port?: number; path?: string; key?: string; secure?: boolean }> {
  if (!isRelayChoice(opts)) return opts; // not the relay
  const first = await relayHealth(healthUrl(opts), fetchImpl, timeoutMs);
  if (first === 'ok') return opts;
  if (first === 'wrong') return {};
  // Nothing answered. If our site does not answer either, it is this device's network: keep the relay,
  // where the other person is. PeerJS keeps trying to reach it.
  if (!(await siteAnswers(fetchImpl, timeoutMs))) return opts;
  return (await relayHealth(healthUrl(opts), fetchImpl, patientMs)) === 'ok' ? opts : {};
}

/** While on the public cloud because the relay was down: how often to look whether it is back. */
export const RELAY_RETURN_MS = 30_000;

/** True when this device is on the public cloud (`chosen`) though the relay is the choice, and the relay answers again. */
export async function relayIsBack(
  chosen: { host?: string },
  opts: { host?: string; port?: number; path?: string; key?: string; secure?: boolean } = peerServerOptions(),
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (chosen.host || !isRelayChoice(opts)) return false;
  return (await relayHealth(healthUrl(opts), fetchImpl, 5000)) === 'ok';
}

export function peerServerOptions(env: Record<string, string | undefined> = {
  NEXT_PUBLIC_PEERJS_HOST: process.env.NEXT_PUBLIC_PEERJS_HOST,
  NEXT_PUBLIC_PEERJS_PORT: process.env.NEXT_PUBLIC_PEERJS_PORT,
  NEXT_PUBLIC_PEERJS_PATH: process.env.NEXT_PUBLIC_PEERJS_PATH,
  NEXT_PUBLIC_PEERJS_KEY: process.env.NEXT_PUBLIC_PEERJS_KEY,
  NEXT_PUBLIC_LEDGER_RELAY: process.env.NEXT_PUBLIC_LEDGER_RELAY,
  NEXT_PUBLIC_LEDGER_RELAYS: process.env.NEXT_PUBLIC_LEDGER_RELAYS,
}): { host?: string; port?: number; path?: string; key?: string; secure?: boolean } {
  const host = (env.NEXT_PUBLIC_PEERJS_HOST || '').trim();
  if (!host || !/^[a-z0-9.-]+$/i.test(host)) {
    // No PeerServer of our own: the organisation's Ledger Relay, when it is switched on, carries the
    // call set-up instead of the public PeerJS cloud (relay/src/signalling.mjs, PeerJS protocol at
    // /peerjs/peerjs). Its first listed relay is used; https only (lib/relay/relays.ts).
    const relay = relayEnabled({ NEXT_PUBLIC_LEDGER_RELAY: env.NEXT_PUBLIC_LEDGER_RELAY })
      ? organisationRelays({ NEXT_PUBLIC_LEDGER_RELAYS: env.NEXT_PUBLIC_LEDGER_RELAYS })[0]
      : undefined;
    if (!relay) return {};
    const u = new URL(relay.url);
    return { host: u.hostname, port: u.port ? Number(u.port) : 443, path: '/peerjs/', key: 'peerjs', secure: true };
  }
  const port = Number(env.NEXT_PUBLIC_PEERJS_PORT || 443);
  const path = (env.NEXT_PUBLIC_PEERJS_PATH || '/').trim() || '/';
  const key = (env.NEXT_PUBLIC_PEERJS_KEY || '').trim();
  return { host, port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 443, path, ...(key ? { key } : {}), secure: true };
}
