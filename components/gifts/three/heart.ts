/** Secret heart: a heart of deep enamel bound in gold, with a keyhole that is the crossing of the logo, and its key. */
import * as THREE from 'three';
import { TAU, back, ease, flourish, lacquer, mesh, metal, rim, rounded, solid, tube, type Finish, type Piece } from './studio';

/** The heart surface, a³ = (x² + 9z²/80) y³, written with the cube root so its slope never vanishes. */
const F = (x: number, y: number, z: number): number => x * x + 2.25 * z * z + y * y - 1 - y * Math.cbrt(x * x + 0.1125 * z * z + 1e-6);
const solve = (at: (k: number) => number, hi: number): number => { let lo = 0; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (at(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
/** The front of the heart at x, y. */
const front = (x: number, y: number): number => (F(x, y, 0) >= 0 ? 0 : solve((z) => F(x, y, z), 1));

function heartGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 160, 110); g.rotateX(Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, e = 1e-3, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const r = solve((k) => F(v.x * k, v.y * k, v.z * k), 1.6), x = v.x * r, y = v.y * r, z = v.z * r; p.setXYZ(i, x, y, z);
    v.set(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)); if (v.lengthSq() < 1e-14) v.set(0, 1, 0); v.normalize(); n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export function key(m: THREE.Material, gem: THREE.Material): THREE.Group {
  const k = new THREE.Group(), ring = (x: number, y: number): void => { k.add(mesh(new THREE.TorusGeometry(0.15, 0.036, 14, 48), m, [x, y, 0])); };
  ring(-0.085, 0.56); ring(0.085, 0.5); k.add(mesh(new THREE.SphereGeometry(0.052, 24, 16).scale(1, 1.25, 0.8), gem, [0, 0.53, 0]));
  k.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.86, 20), m, [0, -0.06, 0]));
  for (const [y, r] of [[0.33, 0.064], [0.27, 0.05], [-0.18, 0.048]] as const) { const t = mesh(new THREE.TorusGeometry(r, 0.018, 10, 30), m, [0, y, 0]); t.rotation.x = Math.PI / 2; k.add(t); }
  k.add(mesh(solid(rounded(0.2, 0.075, 0.018), 0.055, 0.014), m, [0.1, -0.43, 0]), mesh(solid(rounded(0.14, 0.06, 0.018), 0.055, 0.014), m, [0.075, -0.31, 0]), mesh(new THREE.SphereGeometry(0.042, 16, 12), m, [0, -0.49, 0])); return k;
}

export function heart(f: Finish): Piece {
  const group = new THREE.Group(), beat = new THREE.Group(); beat.scale.setScalar(1.28); beat.position.y = -0.08; group.add(beat);
  const enamel = rim(lacquer(f.main, { roughness: 0.2, sheen: 0.35, sheenColor: new THREE.Color(f.glow), envMapIntensity: 1.1 }), f.glow, 0.85, 2.4), gold = metal(f.metal, 0.15);
  beat.add(mesh(heartGeometry(), enamel));

  // The gold that binds the two halves
  const band: THREE.Vector3[] = []; for (let i = 0; i < 150; i++) { const a = (i / 150) * TAU + Math.PI / 2, x = Math.cos(a), y = Math.sin(a), r = solve((k) => F(x * k, y * k, 0), 1.6); band.push(new THREE.Vector3(x * r * 1.004, y * r * 1.004, 0)); }
  beat.add(mesh(tube(band, 0.04, true, 340), gold));
  for (const z of [0.075, -0.075]) { const line = band.map((p) => { const k = 0.988; return new THREE.Vector3(p.x * k, p.y * k, z); }); beat.add(mesh(tube(line, 0.011, true, 340), gold)); }
  for (let i = 0; i < 44; i++) { const p = band[Math.round((i / 44) * 150) % 150]; if (p.y > 0.93 && Math.abs(p.x) < 0.12) continue; for (const z of [0.128, -0.128]) beat.add(mesh(new THREE.SphereGeometry(0.0165, 10, 8), gold, [p.x * 0.97, p.y * 0.97, z])); }

  // Flourishes laid on the enamel, front and back
  const on = (x: number, y: number, up: number): THREE.Vector3 => new THREE.Vector3(x, y, front(x, y) + up);
  const leaf = new THREE.SphereGeometry(0.05, 18, 12).scale(1, 0.42, 0.34);
  for (const side of [-1, 1]) for (const face of [1, -1]) {
    const lay = (line: readonly (readonly [number, number])[], thick: number, leaves: readonly number[]): void => {
      const pts = line.map(([x, y]) => { const q = on(side * x, y, 0.005); q.z *= face; return q; }); beat.add(mesh(tube(pts, thick, false, 180), gold)); const end = pts[pts.length - 1]; beat.add(mesh(new THREE.SphereGeometry(thick * 2.1, 14, 10), gold, [end.x, end.y, end.z]));
      for (const u of leaves) { const i = Math.round(u * (pts.length - 2)), d = pts[i + 1].clone().sub(pts[i]).normalize(), m = mesh(leaf, gold, [pts[i].x, pts[i].y, pts[i].z]); m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(d.x * 0.8 - d.y * 0.6 * side, d.y * 0.8 + d.x * 0.6 * side, d.z)); m.position.add(new THREE.Vector3(-d.y * 0.045 * side, d.x * 0.045 * side, 0)); beat.add(m); }
    };
    lay(flourish([0.3, 0.24], 1.02, 1.02, (u) => -0.5 - 21 * u ** 3), 0.0135, [0.2, 0.4, 0.6]); lay(flourish([0.36, 0.36], 1.95, 0.5, (u) => 1.6 + 25 * u ** 3), 0.0105, [0.34]);
    lay(flourish([0.32, -0.02], -0.62, 0.8, (u) => -0.3 - 23 * u ** 3), 0.0125, [0.25, 0.5]); lay(flourish([0.42, -0.02], 0.1, 0.52, (u) => 1.4 + 26 * u ** 3), 0.01, [0.35]);
  }

  // The keyhole plate
  const plate = new THREE.Group(); plate.position.set(0, 0.1, front(0, 0.1) + 0.012); beat.add(plate);
  const outer = new THREE.Shape(); for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, r = 0.285 + 0.016 * Math.cos(a * 8); if (i) outer.lineTo(Math.cos(a) * r, Math.sin(a) * r); else outer.moveTo(r, 0); }
  const hole = (k: number): THREE.Path => { const p = new THREE.Path(), r = 0.07 * k; p.absarc(0, 0.035, r, -Math.PI * 0.32, Math.PI * 1.32, false); p.lineTo(-0.062 * k, -0.13 * k); p.lineTo(0.062 * k, -0.13 * k); p.closePath(); return p; };
  outer.holes.push(hole(1)); plate.add(mesh(solid(outer, 0.075, 0.026, { segments: 6 }), gold)); const ring = mesh(new THREE.TorusGeometry(0.225, 0.014, 10, 64), gold, [0, 0, 0.04]); plate.add(ring);
  const dark = mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ color: '#120208' }), [0, 0, -0.018], false); plate.add(dark);
  const inner = new THREE.MeshBasicMaterial({ color: f.glow, transparent: true, opacity: 0, toneMapped: false }), light = mesh(new THREE.CircleGeometry(0.15, 32), inner, [0, 0, -0.012], false); plate.add(light);
  const gem = rim(lacquer(f.detail, { roughness: 0.04, envMapIntensity: 2 }), f.detail, 0.7, 2); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; plate.add(mesh(new THREE.OctahedronGeometry(0.021, 1), gem, [Math.cos(a) * 0.258, Math.sin(a) * 0.258, 0.042])); }
  // The loop it hangs from
  const top = solve((k) => F(0, k, 0), 1.6); beat.add(mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.13, 24), gold, [0, top + 0.03, 0])); const loop = mesh(new THREE.TorusGeometry(0.115, 0.03, 14, 48), gold, [0, top + 0.19, 0]); beat.add(loop);

  const k = key(gold, gem); k.scale.setScalar(0.92); group.add(k);
  const flash = new THREE.PointLight(f.glow, 0, 4); flash.position.set(0, 0.1, 1.4); group.add(flash);
  let since = -1; const rest = new THREE.Vector3(), into = new THREE.Vector3(0, 0.06, 1.62), qRest = new THREE.Quaternion(), qIn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  return {
    group,
    tick(t, dt) {
      const b = (t * 0.95) % 1, lub = Math.exp(-((b - 0.08) ** 2) / 0.0016) + 0.6 * Math.exp(-((b - 0.27) ** 2) / 0.0022); beat.scale.setScalar(1.28 * (1 + lub * 0.028)); group.position.y = Math.sin(t * 1.1) * 0.04;
      const a = t * 0.55; rest.set(1.28 + Math.sin(a) * 0.07, -0.72 + Math.sin(t * 1.4) * 0.06, 0.72 + Math.cos(a) * 0.1); qRest.setFromEuler(new THREE.Euler(0.15, Math.sin(t * 0.8) * 0.9 - 0.2, -0.5 + Math.sin(t * 1.1) * 0.06));
      if (since >= 0) since += dt; const go = since < 0 ? 0 : since < 0.9 ? ease(since / 0.9) : since < 3.4 ? 1 : 1 - ease((since - 3.4) / 0.9); const push = since < 0.9 ? 0 : since < 1.3 ? ease((since - 0.9) / 0.4) : since < 3.2 ? 1 : 1 - ease((since - 3.2) / 0.3), turn = since < 1.3 ? 0 : since < 1.9 ? back((since - 1.3) / 0.6) : since < 2.9 ? 1 : 1 - ease((since - 2.9) / 0.3);
      k.position.lerpVectors(rest, into, go); k.position.z -= push * 0.34; k.quaternion.slerpQuaternions(qRest, qIn, go); if (turn) k.rotateY(turn * Math.PI / 2);
      inner.opacity = Math.max(turn, 0.25 + lub * 0.5); flash.intensity = turn > 0.6 ? 9 * (turn - 0.6) : 0; if (since > 4.3) since = -1;
    },
    play() { if (since < 0) since = 0; },
  };
}
