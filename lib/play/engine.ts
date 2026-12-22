/**
 * lib/play/engine.ts: the physics and the rules of Overlap (/play), without the page (22 Dec 2026,
 * docs/launch/OVERLAP.md).
 *
 * Chat bubbles fall into a box. Two equal ones that touch overlap and become the next one, up to the two
 * bubbles of the logo. The simulation is position based (small substeps, one pass each), which keeps a
 * full box still. It uses only + - * / and sqrt, and its own random numbers, so the same seed and the same
 * moves give the same game on every device (test/unit/play/engine.test.ts plays one twice and compares).
 */

export const W = 400;
export const H = 620;
/** Bubbles that rest above this line end the game. */
export const LINE = 104;
export const DROP_Y = 50;
export const TICK = 1 / 60;
const SUBSTEPS = 8;
const GRAVITY = 1700;
const FRICTION = 0.32;

/** Radius of each size, from the smallest to the logo. */
export const RADIUS = [17, 23, 30, 38, 46, 55, 65, 76, 88, 101, 115] as const;
export const TOP = RADIUS.length - 1;
/** Only the first five sizes are dealt. */
export const DEALT = 5;
const DEAL_WEIGHT = [30, 27, 21, 14, 8];
export const SPAM_RADIUS = 21;
export const GOLD_RADIUS = 20;

/** Points for making a bubble of this size, before the combo. */
export const worth = (size: number): number => (size + 1) * (size + 2) * 5;
export const LOGO_BONUS = 5000;
export const SPAM_POINTS = 40;
/** Seconds between two merges that still count as a chain. */
export const CHAIN = 1.15;
export const multiplier = (chain: number): number => Math.min(6, 1 + (chain - 1) * 0.5);

/** Points at which each stage starts. The sky changes, and spam comes more often. */
export const STAGES = [0, 2000, 10000, 25000, 45000, 70000, 100000, 150000] as const;
export const stageOf = (score: number): number => { let s = 0; while (s + 1 < STAGES.length && score >= STAGES[s + 1]) s++; return s; };
/** Drops between two spam bubbles in each stage. The first stage has none. */
const SPAM_EVERY = [Infinity, 11, 9, 8, 7, 6, 5, 5];
/** Every so many drops the next one is a gold tick, which raises whatever it touches. */
const GOLD_EVERY = 24;

export type Kind = 'bubble' | 'spam' | 'gold';
export interface Body {
  id: number; kind: Kind; size: number;
  x: number; y: number; px: number; py: number; vx: number; vy: number;
  /** Turn, and its speed. */
  a: number; pa: number; w: number;
  /** Radius now; it grows to its size in a moment, so a new bubble pushes the others instead of blowing them away. */
  r: number;
  age: number;
  /** Seconds resting above the line. */
  over: number;
}

export type Power = 'vanish' | 'shake' | 'verify';
export const POWERS: readonly Power[] = ['vanish', 'shake', 'verify'];
export const MAX_POWER = 5;
export const METER = 120;

export type Move = { do: 'drop'; x: number } | { do: 'swap' } | { do: 'shake' } | { do: 'vanish' | 'verify'; id: number };

export type GameEvent =
  | { type: 'drop'; x: number; y: number; r: number }
  | { type: 'land'; id: number; x: number; y: number; hit: number }
  | { type: 'merge'; x: number; y: number; r: number; size: number; points: number; chain: number; from: [number, number, number, number]; fromR: number; id: number }
  | { type: 'logo'; x: number; y: number; points: number }
  | { type: 'spam'; x: number; y: number }
  | { type: 'blocked'; x: number; y: number; points: number }
  | { type: 'power'; power: Power }
  | { type: 'used'; power: Power; x: number; y: number }
  | { type: 'stage'; stage: number }
  | { type: 'over' };

export interface State {
  seed: number;
  /** Two streams of random numbers: what is dealt never depends on what the player does. */
  rnd: [deal: number, rest: number];
  tick: number; nextId: number;
  bodies: Body[];
  now: { kind: Kind; size: number }; next: { kind: Kind; size: number };
  swapped: boolean;
  /** Ticks until the next bubble can be dropped. */
  wait: number;
  drops: number; sinceSpam: number; score: number; stage: number;
  chain: number; lastMerge: number; bestChain: number; merges: number; blocked: number;
  /** The biggest size made in this game. */
  biggest: number; logos: number;
  meter: number; powers: Record<Power, number>; nextPower: number;
  over: boolean;
}

function random(s: State, stream: 0 | 1): number {
  s.rnd[stream] = (s.rnd[stream] + 0x6d2b79f5) >>> 0;
  let t = s.rnd[stream];
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
}

function deal(s: State): { kind: Kind; size: number } {
  const n = s.drops + 1;
  if (n % GOLD_EVERY === 0) return { kind: 'gold', size: 0 };
  let x = random(s, 0) * 100;
  for (let i = 0; i < DEALT; i++) { x -= DEAL_WEIGHT[i]; if (x < 0) return { kind: 'bubble', size: i }; }
  return { kind: 'bubble', size: 0 };
}

export function create(seed: number): State {
  const s: State = {
    seed: seed >>> 0, rnd: [seed >>> 0, (seed ^ 0x9e3779b9) >>> 0], tick: 0, nextId: 1, bodies: [], now: { kind: 'bubble', size: 0 }, next: { kind: 'bubble', size: 1 }, swapped: false, wait: 0,
    drops: 0, sinceSpam: 0, score: 0, stage: 0, chain: 0, lastMerge: -999, bestChain: 0, merges: 0, blocked: 0, biggest: 0, logos: 0,
    meter: 0, powers: { vanish: 1, shake: 1, verify: 1 }, nextPower: 0, over: false,
  };
  s.next = deal(s);
  return s;
}

export const radiusOf = (b: { kind: Kind; size: number }): number => (b.kind === 'spam' ? SPAM_RADIUS : b.kind === 'gold' ? GOLD_RADIUS : RADIUS[b.size]);
/** Where a bubble may fall: never through a wall. Tenths, so a move is the same number wherever it is replayed. */
export const clampX = (x: number, r: number): number => Math.round(Math.min(W - r - 0.5, Math.max(r + 0.5, x)) * 10) / 10;

function add(s: State, kind: Kind, size: number, x: number, y: number, vx = 0, vy = 0, r = radiusOf({ kind, size })): Body {
  const b: Body = { id: s.nextId++, kind, size, x, y, px: x, py: y, vx, vy, a: 0, pa: 0, w: 0, r, age: 0, over: 0 };
  s.bodies.push(b);
  return b;
}

/** Applies a move. False if it is not possible now, and then nothing changes. */
export function act(s: State, m: Move, out: GameEvent[]): boolean {
  if (s.over) return false;
  if (m.do === 'drop') {
    if (s.wait > 0) return false;
    const r = radiusOf(s.now);
    const x = clampX(m.x, r);
    add(s, s.now.kind, s.now.size, x, DROP_Y, 0, 120);
    out.push({ type: 'drop', x, y: DROP_Y, r });
    s.drops++; s.sinceSpam++; s.wait = 26; s.swapped = false;
    s.now = s.next; s.next = deal(s);
    return true;
  }
  if (m.do === 'swap') {
    if (s.swapped || s.wait > 0) return false;
    const n = s.now; s.now = s.next; s.next = n; s.swapped = true;
    return true;
  }
  if (s.powers[m.do] <= 0) return false;
  if (m.do === 'shake') {
    if (!s.bodies.length) return false;
    for (const b of s.bodies) { b.vx += (random(s, 1) - 0.5) * 900; b.vy -= 260 + random(s, 1) * 520; b.over = 0; }
    s.powers.shake--; out.push({ type: 'used', power: 'shake', x: W / 2, y: H / 2 });
    return true;
  }
  const b = s.bodies.find((q) => q.id === m.id);
  if (!b || (m.do === 'verify' && (b.kind !== 'bubble' || b.size >= TOP))) return false;
  s.powers[m.do]--;
  out.push({ type: 'used', power: m.do, x: b.x, y: b.y });
  if (m.do === 'vanish') s.bodies.splice(s.bodies.indexOf(b), 1);
  else { b.size++; b.age = 0; s.biggest = Math.max(s.biggest, b.size); }
  return true;
}

const mass = (b: Body): number => b.r * b.r;

/** One contact: pushes the two apart and lets them roll on each other. n points from p to q. */
function solve(p: Body, q: Body | null, nx: number, ny: number, depth: number): void {
  const wp = 1 / mass(p), wq = q ? 1 / mass(q) : 0;
  const push = depth / (wp + wq);
  p.x -= nx * push * wp; p.y -= ny * push * wp;
  if (q) { q.x += nx * push * wq; q.y += ny * push * wq; }
  // Friction: what the two surfaces slid on each other in this substep, as far as the pressure allows.
  const tx = -ny, ty = nx;
  const slide = (p.x - p.px - (q ? q.x - q.px : 0)) * tx + (p.y - p.py - (q ? q.y - q.py : 0)) * ty + p.r * (p.a - p.pa) + (q ? q.r * (q.a - q.pa) : 0);
  // A disc turns with half its mass at the edge: r² / (m r² / 2) = 2 / m.
  let f = -slide / (3 * wp + 3 * wq);
  const most = FRICTION * push;
  if (f > most) f = most; else if (f < -most) f = -most;
  p.x += tx * f * wp; p.y += ty * f * wp; p.a += (2 * f * wp) / p.r;
  if (q) { q.x -= tx * f * wq; q.y -= ty * f * wq; q.a += (2 * f * wq) / q.r; }
}

function gain(s: State, base: number): number { const p = Math.round(base * multiplier(s.chain)); s.score += p; return p; }

/** Two that do something when they touch. */
const meet = (p: Body, q: Body): boolean => p.kind === 'gold' || q.kind === 'gold' || (p.kind === 'bubble' && q.kind === 'bubble' && p.size === q.size);

/** One sixtieth of a second. */
export function step(s: State, out: GameEvent[]): void {
  if (s.over) return;
  s.tick++;
  if (s.wait > 0) s.wait--;
  const bodies = s.bodies;
  const h = TICK / SUBSTEPS;
  for (const b of bodies) {
    b.age += TICK;
    const full = radiusOf(b);
    if (b.r < full) b.r = Math.min(full, b.r + full * TICK * 5.5);
  }
  const touching: [Body, Body][] = [];
  for (let k = 0; k < SUBSTEPS; k++) {
    for (const b of bodies) {
      b.vy += GRAVITY * h;
      b.px = b.x; b.py = b.y; b.pa = b.a;
      b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
    }
    for (let i = 0; i < bodies.length; i++) {
      const p = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const q = bodies[j];
        const dx = q.x - p.x, dy = q.y - p.y, reach = p.r + q.r;
        const d2 = dx * dx + dy * dy;
        const near = reach + 0.6;
        if (d2 >= near * near) continue;
        const d = Math.sqrt(d2);
        // A touch counts even if they bounce apart in the same sixtieth of a second.
        if (meet(p, q) && !touching.some((t) => t[0] === p && t[1] === q)) touching.push([p, q]);
        if (d < reach) {
          if (d > 1e-6) solve(p, q, dx / d, dy / d, reach - d);
          else solve(p, q, 0, 1, reach); // exactly on top of each other: one goes up
        }
      }
      if (p.y + p.r > H) solve(p, null, 0, 1, p.y + p.r - H);
      if (p.x - p.r < 0) solve(p, null, -1, 0, p.r - p.x);
      if (p.x + p.r > W) solve(p, null, 1, 0, p.x + p.r - W);
    }
    for (const b of bodies) {
      const vx = (b.x - b.px) / h, vy = (b.y - b.py) / h;
      // The jump in speed is how hard it hit something: the page squashes it and makes a sound.
      if (b.vy - vy > 330 && b.age > 0.03) out.push({ type: 'land', id: b.id, x: b.x, y: b.y + b.r, hit: Math.min(1, (b.vy - vy) / 1300) });
      const drag = 1 - 0.55 * h;
      b.vx = vx * drag; b.vy = vy * drag; b.w = ((b.a - b.pa) / h) * (1 - 1.6 * h);
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 > 1_960_000) { const c = 1400 / Math.sqrt(v2); b.vx *= c; b.vy *= c; }
    }
  }

  // Merges, oldest pair first, so the order never depends on the device.
  if (s.chain > 0 && (s.tick - s.lastMerge) * TICK > CHAIN) s.chain = 0;
  const gone = new Set<Body>();
  const born: Body[] = [];
  for (const [p, q] of touching) {
    if (gone.has(p) || gone.has(q)) continue;
    if (p.kind === 'gold' || q.kind === 'gold') {
      const g = p.kind === 'gold' ? p : q, b = g === p ? q : p;
      if (b.kind === 'spam') { gone.add(b); gone.add(g); s.blocked++; const points = gain(s, SPAM_POINTS * 3); out.push({ type: 'blocked', x: b.x, y: b.y, points }); continue; }
      if (b.kind !== 'bubble' || b.size >= TOP) { gone.add(g); continue; }
      gone.add(g); gone.add(b);
      merge(s, b, g, b.size + 1, born, out);
      continue;
    }
    if (p.age < 0.07 || q.age < 0.07) continue; // seen before it is gone
    gone.add(p); gone.add(q);
    if (p.size === TOP) {
      chain(s); s.logos++;
      const points = gain(s, LOGO_BONUS);
      out.push({ type: 'logo', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, points });
      continue;
    }
    merge(s, p, q, p.size + 1, born, out);
  }
  if (gone.size) {
    // A merge blocks the spam that touches the new bubble or either of the two it was made of.
    const merged: [x: number, y: number, r: number][] = born.map((n) => [n.x, n.y, RADIUS[n.size]]);
    if (born.length) for (const g of gone) if (g.kind === 'bubble') merged.push([g.x, g.y, g.r]);
    for (const b of bodies) {
      if (b.kind !== 'spam' || gone.has(b)) continue;
      if (merged.some(([x, y, r]) => { const dx = x - b.x, dy = y - b.y, d = r + b.r + 7; return dx * dx + dy * dy < d * d; })) {
        gone.add(b); s.blocked++;
        out.push({ type: 'blocked', x: b.x, y: b.y, points: gain(s, SPAM_POINTS) });
      }
    }
    s.bodies = bodies.filter((b) => !gone.has(b)).concat(born);
  }

  const stage = stageOf(s.score);
  if (stage > s.stage) { s.stage = stage; out.push({ type: 'stage', stage }); }
  if (s.sinceSpam >= SPAM_EVERY[s.stage] && s.wait === 0) {
    s.sinceSpam = 0;
    const x = clampX(random(s, 1) * W, SPAM_RADIUS);
    add(s, 'spam', 0, x, DROP_Y - 30, 0, 60);
    out.push({ type: 'spam', x, y: DROP_Y });
  }

  for (const b of s.bodies) {
    const still = b.vx * b.vx + b.vy * b.vy < 3600;
    if (b.y - b.r < LINE && b.age > 0.9 && still) b.over += TICK; else b.over = Math.max(0, b.over - TICK * 3);
    if (b.over > 2.2) { s.over = true; out.push({ type: 'over' }); return; }
  }
}

function chain(s: State): void {
  s.chain++; s.merges++; s.lastMerge = s.tick;
  if (s.chain > s.bestChain) s.bestChain = s.chain;
}

function merge(s: State, p: Body, q: Body, size: number, born: Body[], out: GameEvent[]): void {
  chain(s);
  const points = gain(s, worth(size));
  const mp = mass(p), mq = mass(q), m = mp + mq;
  const x = (p.x * mp + q.x * mq) / m, y = (p.y * mp + q.y * mq) / m;
  const b: Body = {
    id: s.nextId++, kind: 'bubble', size, x: Math.min(W - RADIUS[size] * 0.7, Math.max(RADIUS[size] * 0.7, x)), y, px: x, py: y,
    vx: (p.vx * mp + q.vx * mq) / m, vy: Math.min(0, (p.vy * mp + q.vy * mq) / m) - 40, a: (p.a * mp + q.a * mq) / m, pa: 0, w: 0, r: RADIUS[size] * 0.66, age: 0, over: 0,
  };
  born.push(b);
  if (size > s.biggest) s.biggest = size;
  out.push({ type: 'merge', x: b.x, y: b.y, r: RADIUS[size], size, points, chain: s.chain, from: [p.x, p.y, q.x, q.y], fromR: Math.max(p.r, q.r), id: b.id });
  s.meter += 3 + size * 1.6 + (s.chain - 1) * 4;
  if (s.meter >= METER) {
    s.meter -= METER;
    const power = POWERS[s.nextPower % POWERS.length]; s.nextPower++;
    if (s.powers[power] < MAX_POWER) s.powers[power]++;
    out.push({ type: 'power', power });
  }
}
