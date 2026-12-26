/** Sealed frames of sound, VP8 and H.264: what goes in comes out, and nothing in between looks like a slice. */
import { describe, expect, it } from 'vitest';
import { sealableVideo, escapeH264, unescapeH264 } from '@/lib/calls/seal/codec';
import { openOne, sealOne } from '@/lib/calls/seal/stream';
import { streamKey } from '@/lib/calls/seal/sframe';

const rnd = (n: number, few = false) => { const b = crypto.getRandomValues(new Uint8Array(n)); return few ? b.map((x) => x & 3) : b; };
const key = () => streamKey(rnd(32), 1, ['encrypt', 'decrypt']);
const starts = (d: Uint8Array) => { const at: number[] = []; for (let i = 0; i + 2 < d.length; i++) if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1) at.push(i); return at; };

const must = async (...a: Parameters<typeof sealOne>) => (await sealOne(...a))!;

describe('frames of a sealed call', () => {
  it('sound: every byte is sealed', async () => {
    const k = await key(); const frame = rnd(83); const sealed = await must(k, 5, 'audio', frame);
    expect(sealed.length).toBe(83 + 17);
    expect(await openOne(() => k, 'audio', sealed)).toEqual(frame);
    expect(await openOne(() => k, 'video', sealed)).toBeNull();
  });
  it('VP8: only the tag stays readable, and it cannot be changed', async () => {
    const k = await key();
    for (const [first, clear] of [[0x50, 10], [0x51, 3]] as const) {
      const frame = rnd(900); frame[0] = first; const sealed = await must(k, 300, 'video', frame);
      expect(sealed.subarray(0, clear)).toEqual(frame.subarray(0, clear));
      expect(sealed.length).toBe(900 + 1 + 2 + 16);
      expect(await openOne(() => k, 'video', sealed)).toEqual(frame);
      const bad = Uint8Array.from(sealed); bad[2] ^= 4; expect(await openOne(() => k, 'video', bad)).toBeNull();
      expect(await openOne(() => k, 'screen', sealed)).toBeNull();
    }
    for (const [n, first] of [[3, 1], [4, 1], [10, 0], [11, 0]]) { const f = rnd(n); f[0] = first; expect(await openOne(() => k, 'video', await must(k, n, 'video', f))).toEqual(f); }
    for (const [n, first] of [[0, 0], [2, 1], [9, 0]]) { const f = rnd(n); f[0] = first; expect(await sealOne(k, n, 'video', f)).toBeNull(); }
  });
  it('H.264: the settings pass, the slices do not, and no new start appears', async () => {
    const k = await key();
    const settings = [0, 0, 0, 1, 0x67, 0x42, 0xc0, 0x1f, 0, 0, 0, 1, 0x68, 0xce, 0x3c, 0x80];
    for (let round = 0; round < 200; round++) {
      const slice = [0, 0, 1, round % 2 ? 0x65 : 0x41, 0x88, round & 255, ...rnd(40 + round * 3, round % 3 === 0)];
      const frame = Uint8Array.from([...(round % 2 ? settings : []), ...slice]);
      const sealed = await must(k, round, 'video', frame);
      const clear = frame.length - slice.length + 6;
      expect(sealed.subarray(0, clear)).toEqual(frame.subarray(0, clear));
      expect(starts(sealed.subarray(clear - 2)).length, 'no start of a slice inside').toBe(0);
      expect(await openOne(() => k, 'video', sealed)).toEqual(frame);
      // What a browser does on the way: other settings in front, a start of four bytes, zeros at the end.
      if (round % 2) expect(await openOne(() => k, 'video', Uint8Array.from([0, 0, 0, 1, 0x67, 1, 2, 3, 0, ...sealed.subarray(settings.length), 0, 0]))).not.toBeNull();
    }
  });
  it('escaping is undone exactly, whatever the bytes', () => {
    for (let i = 0; i < 3000; i++) { const d = rnd(i % 97, i % 2 === 0); const b: [number, number] = [i & 1, (i >> 1) & 1]; const e = escapeH264(d, b); expect(unescapeH264(e, b)).toEqual(d); }
    expect(unescapeH264(new Uint8Array(4), [1, 1])).toBeNull();
  });
});

describe('the video formats of a sealed call', () => {
  const sdp = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2', 'm=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 45 46 103 104 116 117', 'a=rtpmap:96 VP8/90000', 'a=rtcp-fb:96 nack pli', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 VP9/90000', 'a=fmtp:98 profile-id=0', 'a=rtpmap:99 rtx/90000', 'a=fmtp:99 apt=98', 'a=rtpmap:45 AV1/90000', 'a=rtpmap:46 rtx/90000', 'a=fmtp:46 apt=45', 'a=rtpmap:103 H264/90000', 'a=rtpmap:104 rtx/90000', 'a=fmtp:104 apt=103', 'a=rtpmap:116 red/90000', 'a=rtpmap:117 ulpfec/90000', 'a=mid:1', ''].join('\r\n');
  it('VP9 and AV1 go, with what belongs to them; the rest stays as it was', () => {
    const out = sealableVideo(sdp);
    expect(out).toContain('m=video 9 UDP/TLS/RTP/SAVPF 96 97 103 104 116 117\r\n');
    expect(out).not.toMatch(/VP9|AV1|apt=98|apt=45|fmtp:98/);
    expect(out).toContain('m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\n');
    expect(out).toContain('a=mid:1'); expect(sealableVideo(out)).toBe(out);
  });
  it('an offer without any of ours is not touched', () => {
    const only = sdp.replace('VP8', 'VP9').replace('H264', 'H265'); expect(sealableVideo(only)).toBe(only);
    expect(sealableVideo('v=0\r\n')).toBe('v=0\r\n');
  });
});
