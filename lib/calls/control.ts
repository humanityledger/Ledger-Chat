/**
 * lib/calls/control.ts: what one side of a call tells the other, device to device (24 Dec 2026).
 *
 * PeerJS opens a data channel inside every media connection (1.5 and later) and nobody used it. Two
 * things people saw came from not using it:
 *
 *   - Hanging up closes the connection, and the other side saw that close before any hang-up message:
 *     the message goes through the signalling server, the close does not. Measured in Chromium: the close
 *     at 8 to 10 ms, the message at 91 to 93 ms with 40 ms per hop to that server. The call read
 *     "Reconnecting…" each time the other person hung up. Now "bye" goes first, on the same path.
 *   - A camera turned off keeps sending black frames and its track never says "muted", so the other person
 *     saw a black rectangle, and a muted microphone was not announced at all. Now "state" says both.
 *
 * An app without this module ignores the messages: nothing in it reads the channel. Whatever arrives is
 * validated here and never shown as text.
 */

export interface MediaState {
  /** The microphone is on. */
  mic: boolean;
  /** A camera is on and being sent. */
  cam: boolean;
  /** The camera is on and its picture stopped, to leave the network to the voice (lib/calls/adapt.ts). */
  hold?: boolean;
}

export type CallControl = { t: 'bye' } | { t: 'bye-ack' } | ({ t: 'state' } & MediaState);

/** The part of a PeerJS MediaConnection used here. */
export interface ControlConn {
  dataChannel?: ControlChannel | null;
  close?: () => void;
  on?: (event: string, cb: (...args: any[]) => void) => unknown;
}
interface ControlChannel {
  readyState: string;
  send: (data: string) => void;
  addEventListener: (type: 'message', cb: (e: { data: unknown }) => void) => void;
}

const VERSION = 1;
const MAX_LENGTH = 256;

export function encodeControl(m: CallControl): string {
  return JSON.stringify({ hl: VERSION, ...m });
}

/** The message, or null for anything that is not exactly one of ours. */
export function parseControl(data: unknown): CallControl | null {
  if (typeof data !== 'string' || data.length > MAX_LENGTH) return null;
  let m: any;
  try { m = JSON.parse(data); } catch { return null; }
  if (!m || typeof m !== 'object' || m.hl !== VERSION) return null;
  if (m.t === 'bye' || m.t === 'bye-ack') return { t: m.t };
  if (m.t === 'state' && typeof m.mic === 'boolean' && typeof m.cam === 'boolean') return { t: 'state', mic: m.mic, cam: m.cam, ...(m.hold === true && !m.cam ? { hold: true } : {}) };
  return null;
}

/** Sends one message; false when the channel is not open (the call never connected, or it is over). */
export function sendControl(conn: ControlConn | null | undefined, m: CallControl): boolean {
  const dc = conn?.dataChannel;
  if (!dc || dc.readyState !== 'open') return false;
  try { dc.send(encodeControl(m)); return true; } catch { return false; }
}

const listening = new WeakSet<object>();

/**
 * Reads the messages of a connection. `onOpen` runs once the channel can be written to: the moment to say
 * how our microphone and camera are. The channel exists at once on the side that dials and only later on
 * the side that answers; PeerJS says it is open with the event "willCloseOnRemote" on both.
 */
export function listenControl(conn: ControlConn | null | undefined, on: { message: (m: CallControl) => void; open?: () => void; text?: (t: unknown) => void }): void {
  if (!conn) return;
  const attach = () => {
    const dc = conn.dataChannel;
    if (!dc || listening.has(dc)) return;
    listening.add(dc);
    dc.addEventListener('message', (e) => {
      on.text?.(e.data); // lib/calls/seal/session.ts reads its own messages here
      const m = parseControl(e.data);
      if (m) on.message(m);
    });
    if (dc.readyState === 'open') on.open?.();
  };
  conn.on?.('willCloseOnRemote', attach);
  if (conn.dataChannel?.readyState === 'open') attach();
}

/** How long a connection stays open after "bye", so the message is not lost with it. */
export const BYE_LINGER_MS = 250;

/** Ends a connection: says "bye", waits for the answer (or BYE_LINGER_MS) and closes. */
export function closeWithBye(conn: ControlConn | null | undefined, lingerMs = BYE_LINGER_MS): void {
  if (!conn) return;
  const close = () => { try { conn.close?.(); } catch { /* already closed */ } };
  if (!sendControl(conn, { t: 'bye' })) { close(); return; }
  let closed = false;
  const once = () => { if (closed) return; closed = true; clearTimeout(timer); close(); };
  const timer = setTimeout(once, lingerMs);
  conn.dataChannel?.addEventListener('message', (e) => { if (parseControl(e.data)?.t === 'bye-ack') once(); });
}

/**
 * A close is read by how the path was just before it. A network that fails goes through ICE
 * "disconnected" first; a connection closed while ICE was still up was closed by the other device: a
 * hang-up, a page that left, or a call that moved to a new connection (lib/calls/resume.ts). So nothing
 * is said for CLEAN_CLOSE_GRACE_MS, the time the hang-up message or the new connection needs to arrive;
 * only after that does the call start to recover.
 */
export const CLEAN_CLOSE_GRACE_MS = 1_200;
const lastIce = new WeakMap<object, string>();

export function trackPath(conn: ControlConn | null | undefined): void {
  if (!conn) return;
  conn.on?.('iceStateChanged', (state: unknown) => { if (typeof state === 'string') lastIce.set(conn, state); });
}
export function closedWhileUp(conn: object | null | undefined): boolean {
  const s = conn ? lastIce.get(conn) : undefined;
  return s === 'connected' || s === 'completed';
}

/** How our microphone and camera are, read from the tracks themselves. */
export function mediaStateOf(stream: { getAudioTracks(): TrackLike[]; getVideoTracks(): TrackLike[] } | null | undefined): MediaState {
  const on = (t: TrackLike) => t.enabled && t.readyState === 'live';
  return { mic: !!stream?.getAudioTracks().some(on), cam: !!stream?.getVideoTracks().some(on) };
}
type TrackLike = { enabled: boolean; readyState: string };

/**
 * A video sender left without a track when the camera was turned off: turning it on again puts the new
 * track there, with no second connection. Null when this connection never sent video.
 */
export function idleVideoSender(pc: { getTransceivers?: () => any[] } | null | undefined): { replaceTrack: (t: unknown) => Promise<void> } | null {
  const t = pc?.getTransceivers?.().find((x) => x?.receiver?.track?.kind === 'video' && !x.stopped && !x.sender?.track && /send/.test(String(x.currentDirection ?? x.direction ?? '')));
  return t?.sender ?? null;
}
