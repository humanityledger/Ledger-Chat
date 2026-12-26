/**
 * lib/calls/seal/codec.ts: which bytes of a picture stay readable when it is sealed, and why. 26 Dec 2026.
 *
 * The browser cuts each frame into packets after we seal it, and puts it together before we open it. For
 * that it reads the first bytes of the frame itself, so those few cannot be sealed:
 *   VP8   the frame tag: 10 bytes of a key frame (they say its width and height), 3 of the others;
 *   H.264 everything up to the first slice (the settings of the encoder), its type, and two bytes more.
 * What they tell someone who recorded the call: the size of the picture and which frames are complete.
 * They are authenticated (they go in the metadata of SFrame), except the H.264 settings, which browsers
 * rewrite on the way.
 *
 * Sound has no such bytes: all of it is sealed. VP9 and AV1 are left out of the offer when a call can be
 * sealed (sealableVideo): their packets are cut by rules a sealed frame does not follow.
 */

/** Where an H.264 frame starts being sealed. Returns null for a frame that is not H.264 in Annex B form. */
function h264Slice(d: Uint8Array): number | null {
  if (!(d.length > 4 && d[0] === 0 && d[1] === 0 && (d[2] === 1 || (d[2] === 0 && d[3] === 1)))) return null;
  for (let i = 0; i + 3 < d.length; i++) {
    if (d[i] !== 0 || d[i + 1] !== 0 || d[i + 2] !== 1) continue;
    const type = d[i + 3] & 0x1f;
    if (type === 1 || type === 5) return i + 3;
    i += 3;
  }
  return null;
}

export interface Clear {
  /** How many bytes at the start stay readable. */
  bytes: number;
  /** Which of them are authenticated: from here to `bytes`. */
  from: number;
  /** H.264: the sealed part must not contain anything that looks like the start of a slice. */
  escape: boolean;
}
export function clearPart(frame: Uint8Array, media: 'audio' | 'video'): Clear {
  if (media === 'audio') return { bytes: 0, from: 0, escape: false };
  const slice = h264Slice(frame);
  if (slice !== null) return { bytes: slice + 3, from: slice, escape: true };
  return { bytes: frame.length > 0 && (frame[0] & 1) === 0 ? 10 : 3, from: 0, escape: false };
}

/** H.264 emulation prevention: 00 00 followed by 00 to 03 gets a 03 in between. `before`: the two bytes that precede. */
export function escapeH264(d: Uint8Array, before: [number, number]): Uint8Array {
  let zeros = before[1] === 0 ? (before[0] === 0 ? 2 : 1) : 0;
  const out = new Uint8Array(d.length + Math.ceil(d.length / 2) + 2); let n = 0;
  for (const b of d) {
    if (zeros === 2 && b <= 3) { out[n++] = 3; zeros = 0; }
    out[n++] = b;
    zeros = b === 0 ? Math.min(2, zeros + 1) : 0;
  }
  out[n++] = 0x80; // never ends in a zero, which may be cut off on the way
  return out.slice(0, n);
}
export function unescapeH264(d: Uint8Array, before: [number, number]): Uint8Array | null {
  let end = d.length;
  while (end > 0 && d[end - 1] === 0) end -= 1;
  if (end === 0 || d[end - 1] !== 0x80) return null;
  end -= 1;
  let zeros = before[1] === 0 ? (before[0] === 0 ? 2 : 1) : 0;
  const out = new Uint8Array(end); let n = 0;
  for (let i = 0; i < end; i++) {
    const b = d[i];
    if (zeros === 2 && b === 3) { zeros = 0; continue; }
    out[n++] = b;
    zeros = b === 0 ? Math.min(2, zeros + 1) : 0;
  }
  return out.slice(0, n);
}

/** The SDP without the video formats a sealed call cannot use. If nothing would be left, it stays as it was. */
export function sealableVideo(sdp: string): string {
  if (typeof sdp !== 'string' || !/^m=video /m.test(sdp)) return sdp;
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const parts = sdp.split(/(?=^m=)/m);
  return parts.map((part) => {
    if (!part.startsWith('m=video ')) return part;
    const lines = part.split(eol);
    const name = new Map<string, string>(); const apt = new Map<string, string>();
    for (const l of lines) {
      const r = /^a=rtpmap:(\d+) ([\w-]+)\//.exec(l); if (r) name.set(r[1], r[2].toUpperCase());
      const f = /^a=fmtp:(\d+) .*\bapt=(\d+)/.exec(l); if (f) apt.set(f[1], f[2]);
    }
    const head = lines[0].split(' '); const all = head.slice(3);
    const isPicture = (pt: string) => /^(VP8|H264)$/.test(name.get(pt) ?? '');
    const keep = new Set(all.filter((pt) => {
      const n = name.get(pt) ?? '';
      if (n === 'RTX') return isPicture(apt.get(pt) ?? '') || name.get(apt.get(pt) ?? '') === 'RED';
      return isPicture(pt) || n === 'RED' || n === 'ULPFEC' || n === 'FLEXFEC-03';
    }));
    if (![...keep].some(isPicture)) return part;
    lines[0] = [...head.slice(0, 3), ...all.filter((pt) => keep.has(pt))].join(' ');
    return lines.filter((l) => { const m = /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+) /.exec(l); return !m || keep.has(m[1]); }).join(eol);
  }).join('');
}
