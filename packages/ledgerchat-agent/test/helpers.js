export class FakeTransport {
  constructor() { this.sent = []; this.attempts = []; this.onMessage = null; this.failNext = false; this.failTimes = 0; this.started = 0; this.stopped = 0; this.startOpts = null; }
  async start(onMessage, opts) { this.onMessage = onMessage; this.started++; this.startOpts = opts ?? null; }
  async send(text, key) {
    this.attempts.push({ text, key });
    if (this.failTimes > 0) { this.failTimes--; throw new Error('network down'); }
    if (this.failNext) { this.failNext = false; throw new Error('network down'); }
    this.sent.push({ text, key });
    return `msg-${this.sent.length}`;
  }
  address() { return '0x00000000000000000000000000000000000000aa'; }
  async stop() { this.stopped++; }
  fromOwner(text, extra = {}) { this.onMessage({ id: `in-${Math.random()}`, fromOwner: true, text, ...extra }); }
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
