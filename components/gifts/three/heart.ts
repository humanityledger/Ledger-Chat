/**
 * Secret heart: a locket of enamel over engraved metal, bound in gold. Touched, its key flies to the lock, turns, and
 * the heart opens on its hinge: inside, on velvet, the two bubbles of Ledger Chat around a stone.
 */
import * as THREE from 'three';
import { bake, brilliant, engraved, flatUV, glints, halo, hold, pave, puff, sparks, step, stone, type Glints } from './craft';
import { TAU, back, flourish, lacquer, logoShapes, mat, mesh, metal, rim, rounded, solid, tube, type Finish, type Piece } from './studio';

/** The heart surface, a³ = (x² + 9z²/80) y³, written with the cube root so its slope never vanishes. */
const F = (x: number, y: number, z: number): number => x * x + 2.25 * z * z + y * y - 1 - y * Math.cbrt(x * x + 0.1125 * z * z + 1e-6);
const solve = (at: (k: number) => number, hi: number): number => { let lo = 0; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (at(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
/** The front of the heart at x, y. */
const front = (x: number, y: number): number => (F(x, y, 0) >= 0 ? 0 : solve((z) => F(x, y, z), 1));

/** Half of the heart, the one that looks at +z; `size` under 1 makes the inside of the shell. */
function shell(size = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 150, 56, 0, TAU, 0, Math.PI / 2); g.rotateX(Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, e = 1e-3, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const r = solve((k) => F(v.x * k, v.y * k, v.z * k), 1.6), x = v.x * r, y = v.y * r, z = v.z * r; p.setXYZ(i, x * size, y * size, z * size);
    v.set(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)); if (v.lengthSq() < 1e-14) v.set(0, 1, 0); v.normalize(); n.setXYZ(i, v.x, v.y, v.z);
  }
  return flatUV(g, 2.6, 0, 0.1);
}

export function key(m: THREE.Material, gem: THREE.Material): THREE.Group {
  const k = new THREE.Group(), ring = (x: number, y: number): void => { k.add(mesh(new THREE.TorusGeometry(0.15, 0.036, 14, 48), m, [x, y, 0])); };
  ring(-0.085, 0.56); ring(0.085, 0.5); k.add(mesh(new THREE.SphereGeometry(0.052, 24, 16).scale(1, 1.25, 0.8), gem, [0, 0.53, 0]));
  k.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.86, 20), m, [0, -0.06, 0]));
  for (const [y, r] of [[0.33, 0.064], [0.27, 0.05], [-0.18, 0.048]] as const) { const t = mesh(new THREE.TorusGeometry(r, 0.018, 10, 30), m, [0, y, 0]); t.rotation.x = Math.PI / 2; k.add(t); }
  k.add(mesh(solid(rounded(0.2, 0.075, 0.018), 0.055, 0.014), m, [0.1, -0.43, 0]), mesh(solid(rounded(0.14, 0.06, 0.018), 0.055, 0.014), m, [0.075, -0.31, 0]), mesh(new THREE.SphereGeometry(0.042, 16, 12), m, [0, -0.49, 0])); return bake(k);
}

export function heart(f: Finish, rank = 0): Piece {
  const group = new THREE.Group(), beat = new THREE.Group(), SIZE = 1.28; beat.scale.setScalar(SIZE); beat.position.y = -0.08; group.add(beat);
  const waves = engraved(110, 5), pearl = new THREE.Color(f.main).getHSL({ h: 0, s: 0, l: 0 }).l > 0.75;
  const enamel = pearl ? lacquer(f.main, { roughness: 0.22, bumpMap: waves, bumpScale: 0.5, iridescence: 1, iridescenceIOR: 1.65, iridescenceThicknessRange: [200, 460], envMapIntensity: 1.05 })
    : rim(lacquer(f.main, { roughness: 0.3, metalness: 0.6, bumpMap: waves, bumpScale: 0.95, clearcoatRoughness: 0.02, envMapIntensity: 1.3 }), f.glow, 0.55, 2.4), gold = metal(f.metal, 0.14), diamonds = stone('#ffffff', 0.95, 1), gem = stone(f.detail, 1.1);
  const velvet = mat(new THREE.Color(f.second).lerp(new THREE.Color(f.main), 0.35), { roughness: 0.95, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(f.glow), side: THREE.BackSide, envMapIntensity: 0.5 });

  // Two halves joined by a hinge on the left
  const HX = -1.13, lid = new THREE.Group(), door = new THREE.Group(), rear = new THREE.Group(); lid.position.x = HX; door.position.x = -HX; lid.add(door); beat.add(lid, rear);
  const body = shell(), inside = shell(0.945); door.add(mesh(body, enamel), mesh(inside, velvet, [0, 0.004, 0])); const half = new THREE.Group(); half.rotation.y = Math.PI; rear.add(half); half.add(mesh(body.clone(), enamel), mesh(inside.clone(), velvet, [0, 0.004, 0]));

  // The gold of the edge, half on each side
  const line: THREE.Vector3[] = []; for (let i = 0; i < 180; i++) { const a = (i / 180) * TAU + Math.PI / 2, x = Math.cos(a), y = Math.sin(a), r = solve((k) => F(x * k, y * k, 0), 1.6); line.push(new THREE.Vector3(x * r, y * r, 0)); }
  const goldF = new THREE.Group(), goldB = new THREE.Group(); door.add(goldF); rear.add(goldB);
  for (const [g, s] of [[goldF, 1], [goldB, -1]] as const) {
    const at = (k: number, z: number): THREE.Vector3[] => line.map((p) => new THREE.Vector3(p.x * k, p.y * k, z * s)); g.add(mesh(tube(at(1.002, 0.022), 0.03, true, 360), gold), mesh(tube(at(0.972, 0.012), 0.024, true, 300), gold), mesh(tube(at(0.988, 0.086), 0.0115, true, 360), gold));
    if (rank < 3) for (let i = 0; i < 56; i++) { const p = line[Math.round((i / 56) * 180) % 180]; if (p.y > 0.93 && Math.abs(p.x) < 0.1) continue; g.add(mesh(new THREE.SphereGeometry(0.0175, 10, 8), gold, [p.x * 0.97, p.y * 0.97, 0.13 * s])); }
    else { const small = pave(line.map((p) => new THREE.Vector3(p.x * 0.972, p.y * 0.972, 0)), 0.07, 0.03, 0.125, diamonds, false); if (s > 0) door.add(small); else { small.rotation.y = Math.PI; rear.add(small); } }
  }
  for (let i = 0; i < 3; i++) (i % 2 ? goldF : goldB).add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.115, 18), gold, [HX - 0.02, 0.36 + (i - 1) * 0.125, 0]));

  // Flourishes laid on the enamel, front and back
  const on = (x: number, y: number, up: number): THREE.Vector3 => new THREE.Vector3(x, y, front(x, y) + up), leaf = new THREE.SphereGeometry(0.05, 14, 10).scale(1, 0.42, 0.34);
  for (const side of [-1, 1]) for (const face of [1, -1]) {
    const home = face > 0 ? goldF : goldB;
    const lay = (path: readonly (readonly [number, number])[], thick: number, leaves: readonly number[]): void => {
      const pts = path.map(([x, y]) => { const q = on(side * x, y, 0.005); q.z *= face; return q; }); home.add(mesh(tube(pts, thick, false, 120), gold)); const end = pts[pts.length - 1]; home.add(mesh(new THREE.SphereGeometry(thick * 2.1, 14, 10), rank >= 4 && face > 0 ? gem : gold, [end.x, end.y, end.z]));
      for (const u of leaves) { const i = Math.round(u * (pts.length - 2)), d = pts[i + 1].clone().sub(pts[i]).normalize(), m = mesh(leaf.clone(), gold, [pts[i].x, pts[i].y, pts[i].z]); m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(d.x * 0.8 - d.y * 0.6 * side, d.y * 0.8 + d.x * 0.6 * side, d.z)); m.position.add(new THREE.Vector3(-d.y * 0.045 * side, d.x * 0.045 * side, 0)); home.add(m); }
    };
    lay(flourish([0.3, 0.24], 1.02, 1.02, (u) => -0.5 - 21 * u ** 3), 0.0135, [0.2, 0.4, 0.6]); lay(flourish([0.36, 0.36], 1.95, 0.5, (u) => 1.6 + 25 * u ** 3), 0.0105, [0.34]);
    lay(flourish([0.32, -0.02], -0.62, 0.8, (u) => -0.3 - 23 * u ** 3), 0.0125, [0.25, 0.5]); lay(flourish([0.42, -0.02], 0.1, 0.52, (u) => 1.4 + 26 * u ** 3), 0.01, [0.35]);
  }

  // The lock
  const plate = new THREE.Group(), PZ = front(0, 0.1) + 0.012; plate.position.set(0, 0.1, PZ); door.add(plate); const plateGold = new THREE.Group(); plate.add(plateGold);
  const outer = new THREE.Shape(); for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, r = 0.285 + 0.016 * Math.cos(a * 10); if (i) outer.lineTo(Math.cos(a) * r, Math.sin(a) * r); else outer.moveTo(r, 0); } outer.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0.035, 0.07, -Math.PI * 0.32, Math.PI * 1.32, false); hole.lineTo(-0.062, -0.13); hole.lineTo(0.062, -0.13); hole.closePath(); outer.holes.push(hole);
  plateGold.add(mesh(solid(outer, 0.075, 0.026, { segments: 6 }), gold), mesh(new THREE.TorusGeometry(0.15, 0.011, 10, 64), gold, [0, 0, 0.038])); plate.add(mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ color: '#120208' }), [0, 0, -0.018], false));
  const inner = new THREE.MeshBasicMaterial({ color: f.glow, transparent: true, opacity: 0, toneMapped: false }); plate.add(mesh(new THREE.CircleGeometry(0.15, 32), inner, [0, 0, -0.012], false));
  const ring = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * TAU) * 0.215, Math.sin((i / 48) * TAU) * 0.215, 0)); const around = pave(ring, 0.112, 0.036, 0.042, rank >= 3 ? diamonds : gem, false); plate.add(around);
  // The loop it hangs from
  const top = solve((k) => F(0, k, 0), 1.6); goldB.add(mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.13, 24), gold, [0, top + 0.03, 0]), mesh(new THREE.TorusGeometry(0.115, 0.03, 14, 48), gold, [0, top + 0.19, 0]));

  // What it keeps
  const treasure = new THREE.Group(); treasure.position.set(0.02, 0.12, -0.2); rear.add(treasure); const L = logoShapes(), T = 1.16; const both = new THREE.Group(); treasure.add(both);
  for (const [shape, z, d, m] of [[L.second, -0.03, 0.16, gold], [L.first, 0.05, 0.16, lacquer('#ffffff', { roughness: 0.2, iridescence: 0.7, iridescenceIOR: 1.5 })], [L.crossing, 0.05, 0.27, gold]] as const) { const q = mesh(puff(shape, d, 0.1, { n: 44 }), m, [0, 0, z]); q.scale.setScalar(T); both.add(q); }
  const heartStone = mesh(brilliant(), gem, [0, 0.06, 0.2]); heartStone.scale.setScalar(0.15); treasure.add(heartStone);
  const frame = new THREE.Group(); frame.position.set(0, 0.14, 0.02); door.add(frame); frame.visible = false; const oval = Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos((i / 60) * TAU) * 0.5, Math.sin((i / 60) * TAU) * 0.55, 0)); frame.add(mesh(tube(oval, 0.028, true, 160), gold));
  // The left leaf: a mirror of polished gold with a crossing cut in it
  const mirror = mesh(new THREE.CircleGeometry(0.5, 64).scale(1, 1.1, 1), Object.assign(metal(f.metal, 0.22), { bumpMap: waves, bumpScale: 0.8, side: THREE.BackSide }), [0, 0, 0], false); frame.add(mirror); const cut = new THREE.Group(); cut.position.z = -0.012; cut.rotation.y = Math.PI; cut.scale.setScalar(0.62); frame.add(cut);
  cut.add(mesh(solid(L.second, 0.05, 0.02), gold, [0, 0, 0]), mesh(solid(L.first, 0.08, 0.02), gold), mesh(solid(L.crossing, 0.12, 0.02), enamel));
  bake(goldF); bake(goldB); bake(plateGold);

  const shine: Glints[] = [glints(door, [[0.62, 0.72, 0.5], [-0.75, 0.55, 0.45], [0.27, 0.3, PZ + 0.1]], 0.4), glints(treasure, [[0.03, 0.12, 0.34], [-0.3, 0.32, 0.2], [0.34, -0.24, 0.15]], 0.5)], fly = sparks(200, f.metal, 0.15); group.add(fly.points);
  const rays = rank >= 5 ? halo(f.metal, 6) : null; if (rays) { rays.mesh.position.z = -1.6; group.add(rays.mesh); }

  // The key belongs to the door, so it goes with it when it opens
  const k = key(gold, gem); door.add(k); const flash = new THREE.PointLight(f.glow, 0, 5, 1.4); flash.position.set(0, 0.2, 0.9); rear.add(flash);
  const rest = new THREE.Vector3(), into = new THREE.Vector3(0, 0.135, PZ + 0.62), qRest = new THREE.Quaternion(), qIn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), END = 7.4;
  let since = -1, shed = 0, clicked = false;
  return {
    group,
    tick(t, dt) {
      if (since >= 0) { since += dt; if (since > END) since = -1; } const s = since < 0 ? 99 : since;
      const b = (t * 0.95) % 1, lub = Math.exp(-((b - 0.08) ** 2) / 0.0016) + 0.6 * Math.exp(-((b - 0.27) ** 2) / 0.0022), open = hold(s, 1.95, 2.9, 5.1, 5.95), look = hold(s, 0, 0.8, 1.75, 2.5) + hold(s, 5.7, 6.2, 6.5, 7.3) * 0.7;
      beat.scale.setScalar(SIZE * (1 + lub * 0.028 * (1 - open)) * (1 - open * 0.4)); beat.position.set(open * 0.84 + look * 0.3, -0.08 + open * 0.02, 0); beat.rotation.set(look * 0.12, -look * 0.56 + open * 0.12, 0); group.position.y = Math.sin(t * 1.1) * 0.04;
      lid.rotation.y = -open * 2.62; frame.visible = open > 0.02; treasure.visible = open > 0.02; treasure.rotation.y = Math.sin(t * 1.3) * 0.28 * open; treasure.position.z = -0.2 + open * 0.26; heartStone.rotation.z = t * 0.7;
      const a = t * 0.55; rest.set(1.0 + Math.sin(a) * 0.055, -0.5 + Math.sin(t * 1.4) * 0.047, 0.56 + Math.cos(a) * 0.08); qRest.setFromEuler(new THREE.Euler(0.15, Math.sin(t * 0.8) * 0.9 - 0.2, -0.5 + Math.sin(t * 1.1) * 0.06));
      const go = hold(s, 0, 0.8, 6.5, 7.3), push = hold(s, 0.85, 1.15, 6.3, 6.5), turn = s < 1.25 || s > 90 ? 0 : s < 1.75 ? back((s - 1.25) / 0.5) : 1 - step(s, 6, 6.3);
      k.position.lerpVectors(rest, into, go); k.position.z -= push * 0.27; k.quaternion.slerpQuaternions(qRest, qIn, go); if (turn) k.rotateY(turn * Math.PI / 2); k.scale.setScalar(0.72);
      const hit = s > 1.6 && s < 3 ? Math.exp(-(s - 1.6) * 3) : 0; inner.opacity = Math.max(hit, turn * 0.9, 0.25 + lub * 0.5); flash.intensity = open * 4 + hit * 6;
      if (s < 1.6) clicked = false; else if (s < 3 && !clicked) { clicked = true; fly.fire(46, (i, r) => { const q = (i / 46) * TAU, v = 1 + r() * 1.6; return { p: [-0.32, 0.06, 1.0], v: [Math.cos(q) * v, Math.sin(q) * v, 0.6 + r()], life: 0.5 + r() * 0.5 }; }); }
      if (open > 0.35 && s < 5.2 && (shed += dt) > 0.026) { shed = 0; fly.fire(1, (_, r) => ({ p: [0.86 + (r() - 0.5) * 1.1, -0.1 + (r() - 0.5) * 0.9, 0.35], v: [(r() - 0.5) * 0.9, 0.9 + r() * 1.1, 0.3 + r() * 0.5], life: 0.9 + r() * 0.9 })); }
      fly.tick(dt, 0.15, 1.1); shine[0].tick(t, hit); shine[1].tick(open > 0.02 ? t * 1.6 : 0, open * 0.25); rays?.tick(t, 0.7 + open * 0.5 + hit * 0.6);
    },
    play() { if (since < 0) since = 0; },
  };
}
