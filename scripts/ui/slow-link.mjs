// scripts/ui/slow-link.mjs: a slow piece of road for the UDP of one person (scripts/ui/calls-two-person.mjs).
// It sits between that person's browser and the relay and holds back each datagram as a phone's network
// does: a speed, a queue that fills and then drops, a delay, its variation, and losses that come in runs.
// Each direction on its own. Numbers of the laboratory (docs/plan/PROMPT_LLAMADAS_2026-12-24.md, Part 7),
// not of any operator.
import dgram from 'node:dgram';

/** kbps, ms, fraction. `queueMs` is how much the road can hold before it drops. */
export const PROFILES = {
  P0: { name: 'Wi-Fi', up: 20_000, down: 50_000, delay: 8, jitter: 2, loss: 0, queueMs: 200 },
  P2: { name: 'good 4G', up: 6_000, down: 15_000, delay: 25, jitter: 10, loss: 0.003, queueMs: 200 },
  P3: { name: 'crowded 4G', up: 1_000, down: 3_000, delay: 45, jitter: 30, loss: 0.01, queueMs: 400 },
  P4: { name: 'good 3G', up: 600, down: 1_600, delay: 75, jitter: 25, loss: 0.01, queueMs: 300 },
  P5: { name: 'bad 3G', up: 200, down: 350, delay: 150, jitter: 50, loss: 0.03, queueMs: 400 },
  P6: { name: 'the edge of coverage', up: 60, down: 90, delay: 250, jitter: 80, loss: 0.05, queueMs: 500 },
};

function direction(profile, kbps, deliver) {
  let freeAt = 0; let lastOut = 0; let bad = false;
  const stats = { bytes: 0, packets: 0, dropped: 0 };
  const send = (data) => {
    const p = profile(); const now = performance.now();
    if (!p) { stats.bytes += data.length + 28; stats.packets += 1; deliver(data); return; }
    // Losses in runs (Gilbert): on average `loss`, about three in a row.
    bad = bad ? Math.random() < 0.66 : Math.random() < (p.loss * 0.34) / Math.max(1e-6, 1 - p.loss);
    const wait = Math.max(0, freeAt - now);
    if (bad || wait > p.queueMs) { stats.dropped += 1; return; }
    freeAt = now + wait + ((data.length + 28) * 8) / p[kbps];
    // The order is kept: a phone's network holds datagrams back, it does not shuffle them.
    lastOut = Math.max(lastOut, freeAt + p.delay + Math.random() * p.jitter);
    stats.bytes += data.length + 28; stats.packets += 1;
    setTimeout(() => deliver(data), Math.max(0, lastOut - performance.now()));
  };
  return { send, stats };
}

/** Listens on `port` for one person's browser and passes everything to host:to; with no profile, as it comes. */
export async function slowLink({ host, port, to, profile = null }) {
  let current = profile;
  const front = dgram.createSocket('udp4'); const ends = new Map();
  front.on('message', (data, from) => {
    const key = `${from.address}:${from.port}`;
    let e = ends.get(key);
    if (!e) {
      const back = dgram.createSocket('udp4');
      // One radio for all the sockets of that person: they share the speed and the queue.
      e = { back, from };
      back.on('message', (d) => roads.down.send({ length: d.length, d, from }));
      back.on('error', () => {});
      ends.set(key, e);
    }
    roads.up.send({ length: data.length, d: data, back: e.back });
  });
  const roads = {
    up: direction(() => current, 'up', (x) => x.back.send(x.d, to, host, () => {})),
    down: direction(() => current, 'down', (x) => front.send(x.d, x.from.port, x.from.address, () => {})),
  };
  await new Promise((ok, no) => { front.once('error', no); front.bind(port, host, ok); });
  return { use: (p) => { current = p; }, stats: () => ({ up: { ...roads.up.stats }, down: { ...roads.down.stats } }), close: () => { try { front.close(); } catch { /* closed */ } for (const e of ends.values()) try { e.back.close(); } catch { /* closed */ } } };
}
