// scripts/calls/seal-page.ts: runs in the page of seal-engines.mjs. Two ends of a call in one page, with the app's own
// code (lib/calls/seal), sound from an oscillator and a picture from a canvas that never stops changing.
import { CallSeal } from '../../lib/calls/seal/session';
import { calleeAgree, callerAgree, callerStart, decodeOfferSeal } from '../../lib/calls/seal/agreement';
import { newCallIdentity } from '../../lib/calls/seal/identity';
import { FrameSealer } from '../../lib/calls/seal/frames';
import { sealableVideo } from '../../lib/calls/seal/codec';
import { sealOne, openOne } from '../../lib/calls/seal/stream';
import { streamKey } from '../../lib/calls/seal/sframe';

const worker = () => new Worker('/worker.js');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function media() {
  const ctx = new AudioContext(); await Promise.race([ctx.resume(), wait(1000)]); const tone = ctx.createOscillator(); const out = ctx.createMediaStreamDestination(); tone.connect(out); tone.start();
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; document.body.append(c); const g = c.getContext('2d')!; let n = 0;
  setInterval(() => { n += 1; for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${(n * 7 + i * 9) % 360} 80% 50%)`; g.fillRect((i * 16 + n * 5) % 640, (i * 37) % 360, 90, 60); } g.fillStyle = '#fff'; g.font = '80px sans-serif'; g.fillText(String(n), 200, 200); }, 40);
  return new MediaStream([...out.stream.getTracks(), ...(c as any).captureStream(25).getTracks()]);
}

/** Only `codec` for the picture. */
const only = (sdp: string, codec: string) => sealableVideo(sdp).split(/(?=^m=)/m).map((part) => {
  if (!part.startsWith('m=video')) return part;
  const pts = [...part.matchAll(/^a=rtpmap:(\d+) ([\w-]+)\//gm)].filter((m) => m[2].toUpperCase() === codec).map((m) => m[1]);
  const first = part.split('\r\n')[0].split(' ');
  return part.replace(/^m=video .*$/m, [...first.slice(0, 3), ...pts].join(' ')).split('\r\n').filter((l) => { const m = /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+) /.exec(l); return !m || pts.includes(m[1]); }).join('\r\n');
}).join('');

const read = async (pc: RTCPeerConnection) => { const o = { frames: 0, packets: 0, energy: 0, codec: '' }; const all = await pc.getStats(); all.forEach((r: any) => { if (r.type !== 'inbound-rtp') return; if (r.kind === 'video') { o.frames += r.framesDecoded ?? 0; o.codec = (all as any).get(r.codecId)?.mimeType ?? o.codec; } else { o.packets += r.packetsReceived ?? 0; o.energy += r.totalAudioEnergy ?? 0; } }); return o; };

/**
 * One call. `wrongKeys`: the side that receives is given other keys, which is what anyone else has. `late`: they already talk
 * when the seal is put on at one side. Some browsers leave it out then, and the call has to go on without it.
 */
async function call(codec: string, wrongKeys: boolean, late = false) {
  const [ia, ib] = [await newCallIdentity(), await newCallIdentity()]; if (!ia || !ib) return { error: 'no identity' };
  const [sa, sb] = [await FrameSealer.start(worker), await FrameSealer.start(worker)]; if (!sa || !sb) return { error: 'no worker' };
  if (wrongKeys) { const real = sb.keys.bind(sb); sb.keys = (x, y) => real(x, Uint8Array.from(y, (v) => v ^ 1)); }
  const said: string[] = []; const on = (who: string) => ({ status: (s: string) => { said.push(`${who} ${s}`); }, refused: (w: string) => { said.push(`${who} refused: ${w}`); } });
  const a = await CallSeal.startCaller(ia, sa, on('caller')); const b = await CallSeal.startCallee(a.callId, decodeOfferSeal(a.offerField())!, ib, sb, on('callee'));
  if (wrongKeys) sb.onShut = () => {}; // someone else has no way to say that they cannot open it
  const pa = new RTCPeerConnection({ certificates: [ia.certificate], bundlePolicy: 'max-bundle' }); const pb = new RTCPeerConnection({ certificates: [ib.certificate], bundlePolicy: 'max-bundle' });
  pa.onicecandidate = (e) => { void pb.addIceCandidate(e.candidate ?? undefined).catch(() => {}); }; pb.onicecandidate = (e) => { void pa.addIceCandidate(e.candidate ?? undefined).catch(() => {}); };
  const ca: any = { peerConnection: pa, on() {}, close: () => pa.close() }; const cb: any = { peerConnection: pb, on() {}, close: () => pb.close() };
  const join = (c: any, seal: CallSeal, dc: RTCDataChannel) => { c.dataChannel = dc; dc.onmessage = (e) => seal.heard(c, e.data); const open = () => seal.opened(c); if (dc.readyState === 'open') open(); else dc.onopen = open; };
  const [ma, mb] = [await media(), await media()]; let channel: RTCDataChannel | null = null;
  for (const t of ma.getTracks()) pa.addTrack(t, ma);
  join(ca, a, pa.createDataChannel('c')); pb.ondatachannel = (e) => { channel = e.channel; if (!late) join(cb, b, e.channel); };
  const el = document.createElement('video'); el.volume = 0.05; el.autoplay = true; el.playsInline = true; document.body.append(el); pb.ontrack = (e) => { el.srcObject = e.streams[0]; void el.play().catch(() => {}); };
  const el2 = document.createElement('video'); el2.volume = 0.05; el2.autoplay = true; el2.playsInline = true; document.body.append(el2); pa.ontrack = (e) => { el2.srcObject = e.streams[0]; void el2.play().catch(() => {}); };
  a.wire(ca); // in the same breath as addTrack, like the app
  for (const t of mb.getTracks()) pb.addTrack(t, mb);
  if (!late) b.wire(cb);
  const o = await pa.createOffer(); await pa.setLocalDescription({ type: 'offer', sdp: only(o.sdp!, codec) }); await pb.setRemoteDescription(pa.localDescription!);
  const r = await pb.createAnswer(); await pb.setLocalDescription({ type: 'answer', sdp: only(r.sdp!, codec) }); await pa.setRemoteDescription(pb.localDescription!);
  if (late) { while (!channel) await wait(20); await wait(1500); b.wire(cb, { running: true }); join(cb, b, channel); }
  const t0 = performance.now(); while (!(late && said.some((x) => /confirmed/.test(x))) && said.filter((x) => /sealed/.test(x)).length < 2 && performance.now() - t0 < 12_000) await wait(20);
  const agreedMs = Math.round(performance.now() - t0); await wait(wrongKeys || late ? 5000 : 2500); /* past the moment in which frames on their way are taken */ const [a1, b1] = [await read(pa), await read(pb)]; await wait(3000); const [a2, b2] = [await read(pa), await read(pb)];
  const out = { codec: b2.codec, agreedMs, said, state: pa.connectionState, toCallee: { frames: b2.frames - b1.frames, packets: b2.packets - b1.packets, energy: b2.energy - b1.energy }, toCaller: { frames: a2.frames - a1.frames, packets: a2.packets - a1.packets, energy: a2.energy - a1.energy } };
  a.end(); b.end(); pa.close(); pb.close(); return out;
}

/** What agreeing on the keys costs each side, in milliseconds, the first time and later. */
async function agreeing() {
  const one = async () => {
    const f = new Uint8Array(32).fill(1); let t = performance.now(); const took = () => { const d = performance.now() - t; t = performance.now(); return Math.round(d * 10) / 10; };
    const { offer, pair } = await callerStart(f, 1); const start = took(); const b = await calleeAgree('a-call-of-the-bench', offer, f, 1); const callee = took();
    const keys = await callerAgree('a-call-of-the-bench', offer, pair, f, b.message as any); const caller = took(); if (!keys) throw new Error('no keys'); return { start, callee, caller };
  };
  const first = await one(); for (let i = 0; i < 5; i++) await one(); return { first, later: await one() };
}

/** What one frame costs, sealed and opened, in microseconds. */
async function cost() {
  const k = await streamKey(crypto.getRandomValues(new Uint8Array(64)), 0, ['encrypt', 'decrypt']); const res: Record<string, number> = {};
  for (const [name, kind, bytes] of [['voice', 'audio', 90], ['picture', 'video', 12_000]] as const) {
    const f = new Uint8Array(bytes).fill(7); f[0] = 1; const n = 1500; const t = performance.now();
    for (let i = 0; i < n; i++) await openOne(() => k, kind, (await sealOne(k, i, kind, f))!);
    res[name] = Math.round(((performance.now() - t) / n) * 1000);
  }
  return res;
}
(window as any).bench = { call, cost, agreeing, has: () => typeof (window as any).RTCRtpScriptTransform === 'function' };
