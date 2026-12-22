/** The physics and the rules of Overlap (/play, lib/play/engine.ts, 22 Dec 2026). */
import {
  H, LINE, LOGO_BONUS, MAX_POWER, RADIUS, STAGES, TOP, W, act, clampX, create, multiplier, radiusOf, stageOf, step, worth,
  type Body, type GameEvent, type Move, type State,
} from '@/lib/play/engine';

const put = (s: State, kind: Body['kind'], size: number, x: number, y: number): Body => {
  const r = radiusOf({ kind, size });
  const b: Body = { id: s.nextId++, kind, size, x, y, px: x, py: y, vx: 0, vy: 0, a: 0, pa: 0, w: 0, r, age: 1, over: 0 };
  s.bodies.push(b); return b;
};
const run = (s: State, seconds: number): GameEvent[] => { const out: GameEvent[] = []; for (let i = 0; i < seconds * 60; i++) step(s, out); return out; };
/** Plays with drops spread over the box until it ends. */
function play(seed: number, every = 45, moves: [number, Move][] = []): { s: State; moves: [number, Move][]; out: number; fastest: number } {
  const s = create(seed); let k = 0, out = 0, fastest = 0; const ev: GameEvent[] = [];
  while (!s.over && s.tick < 60 * 60 * 20) {
    if (s.tick % every === 0 && s.wait === 0) { const m: Move = { do: 'drop', x: ((k++ * 0.618034) % 1) * W }; if (act(s, m, ev)) moves.push([s.tick, m]); }
    if (s.tick % 700 === 699 && s.powers.shake > 0) { const m: Move = { do: 'shake' }; if (act(s, m, ev)) moves.push([s.tick, m]); }
    step(s, ev); ev.length = 0;
    for (const b of s.bodies) {
      if (b.x - b.r < -4 || b.x + b.r > W + 4 || b.y + b.r > H + 4 || !Number.isFinite(b.x + b.y + b.a)) out++;
      fastest = Math.max(fastest, Math.hypot(b.vx, b.vy));
    }
  }
  return { s, moves, out, fastest };
}

describe('Overlap: the box', () => {
  it('ends, never lets a bubble through a wall and never blows up, over many games', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = play(seed * 7919);
      expect(g.s.over).toBe(true); expect(g.out).toBe(0); expect(g.fastest).toBeLessThanOrEqual(1500); expect(g.s.drops).toBeGreaterThan(40);
    }
  });

  it('the same seed and the same moves give exactly the same game', () => {
    const { s, moves } = play(2026);
    const t = create(2026); let i = 0; const ev: GameEvent[] = [];
    while (!t.over && t.tick < 60 * 60 * 20) { while (moves[i]?.[0] === t.tick) act(t, moves[i++][1], ev); step(t, ev); ev.length = 0; }
    expect(t).toEqual(s);
  });

  it('a game saved half way and loaded goes on the same', () => {
    const a = create(99); for (let i = 0; i < 20; i++) { act(a, { do: 'drop', x: 30 + i * 17 }, []); run(a, 0.6); }
    const b = JSON.parse(JSON.stringify(a)) as State;
    run(a, 5); run(b, 5);
    expect(b).toEqual(a);
  });

  it('what is dealt does not depend on what the player does', () => {
    const dealt = (shake: boolean) => { const s = create(5), out: string[] = []; s.powers.shake = MAX_POWER; for (let i = 0; i < 40; i++) { s.bodies = s.bodies.slice(0, 3); act(s, { do: 'drop', x: 50 + i * 7 }, []); if (shake && i % 9 === 0) act(s, { do: 'shake' }, []); run(s, 0.6); s.over = false; out.push(s.next.kind + s.next.size); } return out; };
    expect(dealt(true)).toEqual(dealt(false));
  });

  it('a full box comes to rest', () => {
    const s = create(1); [6, 5, 4, 3, 2, 1, 0, 5, 3].forEach((size, i) => put(s, 'bubble', size, 60 + ((i * 97) % 290), 560 - i * 50));
    run(s, 12);
    for (const b of s.bodies) expect(Math.hypot(b.vx, b.vy)).toBeLessThan(8);
  });
});

describe('Overlap: the rules', () => {
  it('two equal ones become the next one, in the middle, and give its points', () => {
    const s = create(1); put(s, 'bubble', 2, 180, H - RADIUS[2]); put(s, 'bubble', 2, 180 + RADIUS[2] * 2, H - RADIUS[2]);
    const m = run(s, 0.5).filter((e) => e.type === 'merge');
    expect(m).toHaveLength(1); expect(s.bodies.map((b) => b.size)).toEqual([3]); expect(s.score).toBe(worth(3)); expect(s.biggest).toBe(3);
  });

  it('different ones do not', () => {
    const s = create(1); put(s, 'bubble', 2, 180, H - RADIUS[2]); put(s, 'bubble', 3, 180 + RADIUS[2] + RADIUS[3], H - RADIUS[3]);
    expect(run(s, 1).some((e) => e.type === 'merge')).toBe(false); expect(s.bodies).toHaveLength(2);
  });

  it('merges in a row multiply the points, up to six times', () => {
    expect([1, 2, 3, 11, 40].map(multiplier)).toEqual([1, 1.5, 2, 6, 6]);
  });

  it('two logos disappear with the great prize', () => {
    const s = create(1); put(s, 'bubble', TOP, 100, H - RADIUS[TOP]); put(s, 'bubble', TOP, 100 + RADIUS[TOP] * 1.6, H - RADIUS[TOP] * 2.4);
    const out = run(s, 2);
    expect(out.some((e) => e.type === 'logo')).toBe(true); expect(s.bodies).toHaveLength(0); expect(s.score).toBeGreaterThanOrEqual(LOGO_BONUS); expect(s.logos).toBe(1);
  });

  it('spam never merges, and a merge next to it blocks it', () => {
    const s = create(1); put(s, 'spam', 0, 150, H - 21); put(s, 'spam', 0, 192, H - 21);
    run(s, 1); expect(s.bodies).toHaveLength(2);
    put(s, 'bubble', 3, 192 + 21 + RADIUS[3], H - RADIUS[3]); put(s, 'bubble', 3, 192 + 21 + RADIUS[3] * 3 - 1, H - RADIUS[3]);
    const out = run(s, 0.5);
    expect(out.some((e) => e.type === 'merge')).toBe(true);
    expect(s.blocked).toBe(1); expect(s.bodies.filter((b) => b.kind === 'spam')).toHaveLength(1); // the far one stays
  });

  it('the gold tick levels up what it touches and blocks spam', () => {
    const s = create(1); put(s, 'bubble', 5, 200, H - RADIUS[5]); put(s, 'gold', 0, 200, H - RADIUS[5] * 2 - 24);
    run(s, 1); expect(s.bodies.map((b) => [b.kind, b.size])).toEqual([['bubble', 6]]);
    const t = create(1); put(t, 'spam', 0, 200, H - 21); put(t, 'gold', 0, 200, H - 70);
    run(t, 1); expect(t.bodies).toHaveLength(0); expect(t.blocked).toBe(1);
  });

  it('powers: vanish, upgrade and shake, only while there are some', () => {
    const s = create(1); const a = put(s, 'bubble', 4, 100, H - RADIUS[4]), b = put(s, 'bubble', 6, 260, H - RADIUS[6]);
    expect(act(s, { do: 'verify', id: a.id }, [])).toBe(true); expect(a.size).toBe(5);
    expect(act(s, { do: 'verify', id: a.id }, [])).toBe(false);
    expect(act(s, { do: 'vanish', id: 12345 }, [])).toBe(false); expect(s.powers.vanish).toBe(1);
    expect(act(s, { do: 'vanish', id: b.id }, [])).toBe(true); expect(s.bodies).toEqual([a]);
    expect(act(s, { do: 'shake' }, [])).toBe(true); expect(a.vy).toBeLessThan(0);
  });

  it('swaps the one in hand once for every drop', () => {
    const s = create(3); const [now, next] = [s.now, s.next];
    expect(act(s, { do: 'swap' }, [])).toBe(true); expect([s.now, s.next]).toEqual([next, now]);
    expect(act(s, { do: 'swap' }, [])).toBe(false);
    act(s, { do: 'drop', x: 200 }, []); run(s, 0.6); expect(act(s, { do: 'swap' }, [])).toBe(true);
  });

  it('ends only when a bubble rests above the line, not when one falls past it', () => {
    const s = create(1); act(s, { do: 'drop', x: 200 }, []); run(s, 4); expect(s.over).toBe(false);
    let y = H; for (const size of [9, 8, 7, 6]) { y -= RADIUS[size]; put(s, 'bubble', size, 200, y); y -= RADIUS[size]; }
    expect(y).toBeLessThan(LINE);
    const t = create(1); t.bodies = [{ ...s.bodies[1], y: LINE, vy: 0, vx: 0, over: 2.19, age: 5 }];
    step(t, []); step(t, []); expect(t.over).toBe(true); expect(act(t, { do: 'drop', x: 1 }, [])).toBe(false);
  });

  it('nothing can be dropped through a wall, and the stages go up', () => {
    expect(clampX(-50, 40)).toBeGreaterThanOrEqual(40); expect(clampX(9999, 40)).toBeLessThanOrEqual(W - 40);
    expect([0, STAGES[1] - 1, STAGES[1], 9_999_999].map(stageOf)).toEqual([0, 0, 1, STAGES.length - 1]);
  });
});
