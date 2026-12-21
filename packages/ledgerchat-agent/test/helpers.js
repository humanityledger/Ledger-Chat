export class FakeTransport {
  constructor() { this.sent = []; this.onMessage = null; this.failNext = false; this.started = 0; this.stopped = 0; }
  async start(onMessage) { this.onMessage = onMessage; this.started++; }
  async send(text, key) {
    if (this.failNext) { this.failNext = false; throw new Error('network down'); }
    this.sent.push({ text, key });
    return `msg-${this.sent.length}`;
  }
  address() { return '0x00000000000000000000000000000000000000aa'; }
  async stop() { this.stopped++; }
  fromOwner(text) { this.onMessage({ id: `in-${Math.random()}`, fromOwner: true, text }); }
  fromStranger(text) { this.onMessage({ id: `in-${Math.random()}`, fromOwner: false, text }); }
}

export function clock(start = Date.UTC(2026, 11, 21, 12)) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => { t += ms; };
  return now;
}

export function codes(...list) {
  let i = 0;
  return () => list[i++ % list.length];
}
