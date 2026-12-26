// scripts/load/signalling.mjs: how many people one Ledger Relay holds for calls (26 Dec 2026).
//   node scripts/load/signalling.mjs            (18,000 people; needs `ulimit -n` of 20,000)
//   PEOPLE=5000 PING=25000 CALLS=20 node scripts/load/signalling.mjs
//
// The real relay (relay/src/server.mjs) in its own process, and people in others, on this machine only.
// Each person holds one socket and says HEARTBEAT every PING ms, as PeerJS does; CALLS calls a second are
// set up between random pairs (OFFER, ANSWER, 12 candidates). Measured: memory for each person, processor
// used, and how long an OFFER takes to arrive.
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PEOPLE = Number(process.env.PEOPLE || 18_000);
const PING = Number(process.env.PING || 5_000);
const CALLS = Number(process.env.CALLS || 20);
const SECONDS = Number(process.env.SECONDS || 40);
const PORT = Number(process.env.PORT || 18_080);
const EACH = 9_000;
const me = fileURLToPath(import.meta.url);
const role = process.argv[2];

if (role === 'relay') {
  const { createRelay } = await import('../../relay/src/server.mjs');
  const { readConfig } = await import('../../relay/src/config.mjs');
  // The address of every person here is this machine's: the limit by address is not what is measured.
  const relay = createRelay(readConfig({ RELAY_PEER_MAX_CLIENTS: '1000000', RELAY_TRUST_PROXY: '1' }));
  await relay.attachSignalling();
  relay.server.listen(PORT, () => process.send({ up: true }));
} else if (role === 'people') {
  const { WebSocket } = await import('ws');
  const [from, to] = process.argv.slice(3).map(Number);
  const socks = []; const waits = []; let lost = 0;
  const say = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const join = (i) => new Promise((ok) => {
    const ip = `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/peerjs/peerjs?key=peerjs&id=ledger${i}&token=t${i}`, { headers: { 'x-forwarded-for': ip }, perMessageDeflate: false });
    let beat;
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'OPEN') { socks[i - from] = ws; setTimeout(() => { beat = setInterval(() => say(ws, { type: 'HEARTBEAT' }), PING); }, Math.random() * PING); ok(true); }
      if (m.type === 'OFFER') { waits.push(performance.timeOrigin + performance.now() - m.payload.at); say(ws, { type: 'ANSWER', dst: m.src, payload: { sdp: 'x'.repeat(2_500) } }); }
    });
    ws.on('close', () => { clearInterval(beat); lost += 1; ok(false); });
    ws.on('error', () => ok(false));
  });
  for (let i = from; i < to; i += 100) await Promise.all(Array.from({ length: Math.min(100, to - i) }, (_, k) => join(i + k)));
  process.send({ joined: socks.filter(Boolean).length });
  process.on('message', (m) => {
    if (m.call) {
      const ws = socks[m.call[0] - from]; if (!ws) return;
      const dst = `ledger${m.call[1]}`;
      say(ws, { type: 'OFFER', dst, payload: { at: performance.timeOrigin + performance.now(), sdp: 'x'.repeat(2_500) } });
      for (let k = 0; k < 12; k++) say(ws, { type: 'CANDIDATE', dst, payload: { candidate: 'x'.repeat(160) } });
    }
    if (m.stop) { process.send({ waits, lost }); setTimeout(() => process.exit(0), 200); }
  });
} else {
  const proc = (pid) => { const s = readFileSync(`/proc/${pid}/status`, 'utf8'); const t = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return { mb: Number(/VmRSS:\s+(\d+)/.exec(s)[1]) / 1024, cpu: (Number(t[11]) + Number(t[12])) / 100 }; };
  const once = (p, key) => new Promise((ok) => { const f = (m) => { if (m[key] !== undefined) { p.off('message', f); ok(m); } }; p.on('message', f); });
  const relay = fork(me, ['relay'], { execArgv: [] }); await once(relay, 'up');
  const empty = proc(relay.pid);
  const people = []; let joined = 0; const t0 = Date.now();
  for (let i = 0; i < PEOPLE; i += EACH) { const p = fork(me, ['people', String(i), String(Math.min(PEOPLE, i + EACH))]); joined += (await once(p, 'joined')).joined; people.push(p); }
  const inMs = Date.now() - t0;
  await new Promise((r) => setTimeout(r, 6_000));
  const a = proc(relay.pid); const start = Date.now();
  const dial = setInterval(() => { const x = Math.floor(Math.random() * PEOPLE), y = Math.floor(Math.random() * PEOPLE); if (x !== y) people[Math.floor(x / EACH)].send({ call: [x, y] }); }, 1000 / CALLS);
  await new Promise((r) => setTimeout(r, SECONDS * 1000)); clearInterval(dial);
  const b = proc(relay.pid); const secs = (Date.now() - start) / 1000;
  await new Promise((r) => setTimeout(r, 1_000));
  const ends = await Promise.all(people.map((p) => { const e = once(p, 'waits'); p.send({ stop: true }); return e; }));
  const waits = ends.flatMap((e) => e.waits).sort((x, y) => x - y); const at = (q) => Math.round((waits[Math.floor(waits.length * q)] ?? NaN) * 10) / 10;
  console.log(JSON.stringify({ people: PEOPLE, joined, joinedInMs: inMs, pingMs: PING, callsPerSecond: CALLS, relayMb: Math.round(b.mb), kbEach: Math.round(((a.mb - empty.mb) * 1024) / joined * 10) / 10, cpuPercent: Math.round(((b.cpu - a.cpu) / secs) * 1000) / 10, offers: waits.length, offerMs: { p50: at(0.5), p99: at(0.99), max: at(0.999) }, lost: ends.reduce((n, e) => n + e.lost, 0) }));
  relay.kill(); process.exit(0);
}
