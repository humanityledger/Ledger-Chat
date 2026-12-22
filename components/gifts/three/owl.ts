/** Night owl: it keeps the key while you sleep. It blinks, follows you with its eyes and sits on a gold moon. */
import * as THREE from 'three';
import { TAU, crescent, ease, lacquer, mat, mesh, metal, rim, solid, tube, type Finish, type Piece } from './studio';
import { key } from './heart';

export function owl(f: Finish): Piece {
  const group = new THREE.Group(), all = new THREE.Group(); group.add(all);
  const gold = metal(f.metal, 0.2), skin = rim(lacquer(f.main, { roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(f.glow) }), f.glow, 0.34, 2.6), belly = mat(f.second, { roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.3 }), wingM = rim(lacquer(f.detail, { roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }), f.glow, 0.3, 2.6);

  // The moon it sits on
  const R0 = 1.42, from = Math.PI * 0.86, to = Math.PI * 2.36, half = (u: number): number => 0.012 + 0.31 * Math.sin(Math.PI * u) ** 1.1;
  all.add(mesh(crescent(R0, from, to, half, 0.72), gold, [0, 0.02, -0.1])); for (const u of [0, 1]) { const a = from + (to - from) * u; all.add(mesh(new THREE.SphereGeometry(0.034, 16, 12), gold, [Math.cos(a) * R0, 0.02 + Math.sin(a) * R0, -0.1])); }

  const bird = new THREE.Group(); bird.position.set(-0.12, -0.23, 0.02); bird.scale.setScalar(0.86); all.add(bird);
  const egg = new THREE.SphereGeometry(1, 80, 60), ep = egg.attributes.position; for (let i = 0; i < ep.count; i++) { const y = ep.getY(i), k = 0.86 - 0.12 * y - 0.05 * y * y; ep.setXYZ(i, ep.getX(i) * k, y * 0.98, ep.getZ(i) * k * 0.92); } egg.computeVertexNormals(); bird.add(mesh(egg, skin));
  const at = (lon: number, lat: number, up = 0): THREE.Vector3 => { const y = Math.sin(lat), k = (0.86 - 0.12 * y - 0.05 * y * y) * Math.cos(lat); return new THREE.Vector3(Math.sin(lon) * k * (1 + up), y * 0.98 * (1 + up), Math.cos(lon) * k * 0.92 * (1 + up)); };
  // Feathers of the chest, row over row
  const feather = new THREE.SphereGeometry(0.128, 20, 14).scale(1, 1.2, 0.34), chest: THREE.Matrix4[] = [], o = new THREE.Object3D();
  for (let r = 0; r < 6; r++) { const lat = -0.86 + r * 0.17, n = 7 - Math.abs(r - 3), wide = 0.98 - Math.abs(r - 2.7) * 0.11; for (let i = 0; i < n; i++) { const lon = ((i - (n - 1) / 2) / n) * 2 * wide * 0.78; o.position.copy(at(lon, lat, 0.012 - r * 0.0015)); o.lookAt(at(lon, lat, 1)); o.rotateX(0.17); o.updateMatrix(); chest.push(o.matrix.clone()); } }
  const down = new THREE.InstancedMesh(feather, belly, chest.length); chest.forEach((m, i) => down.setMatrixAt(i, m)); down.castShadow = down.receiveShadow = true; bird.add(down);

  // Wings
  const wings: THREE.Group[] = []; for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.76, 0.2, -0.02); for (let i = 0; i < 4; i++) { const q = mesh(new THREE.SphereGeometry(0.42, 36, 24).scale(0.3, 1.1 - i * 0.16, 0.78 - i * 0.1), wingM, [s * (0.05 + i * 0.012), -0.34 - i * 0.085, -0.02 - i * 0.09]); q.rotation.set(0.22 + i * 0.12, 0, s * 0.2); w.add(q); } bird.add(w); wings.push(w); }
  // Tail and feet
  for (let i = -1; i <= 1; i++) { const q = mesh(new THREE.SphereGeometry(0.2, 20, 14).scale(0.6, 1.5, 0.3), wingM, [i * 0.16, -0.92, -0.52]); q.rotation.set(0.7, 0, i * 0.2); bird.add(q); }
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { const toe = mesh(new THREE.CapsuleGeometry(0.062, 0.13, 6, 14), gold, [s * 0.3 + i * 0.105, -0.99, 0.42 - Math.abs(i) * 0.03]); toe.rotation.set(1.15, 0, -i * 0.22); bird.add(toe); }

  // The head
  const head = new THREE.Group(); head.position.set(0, 0.66, 0.03); bird.add(head); head.add(mesh(new THREE.SphereGeometry(0.8, 72, 54).scale(1.05, 0.83, 0.95), skin));
  for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(0.2, 26, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = (p.getY(i) / 0.2 + 1) / 2; p.setXYZ(i, p.getX(i) * (1 - y * 0.78) + s * y * y * 0.13, y * 0.52, p.getZ(i) * (1 - y * 0.7) * 0.75); } g.computeVertexNormals(); const ear = mesh(g, skin, [s * 0.44, 0.42, 0.02]); ear.rotation.z = -s * 0.32; head.add(ear); const inner = mesh(g.clone().scale(0.58, 0.7, 0.55), belly, [s * 0.445, 0.45, 0.075]); inner.rotation.z = -s * 0.32; head.add(inner); }
  // Its face is the logo: two discs that cross in gold
  const D = 0.43, dx = 0.325, faceZ = 0.6, disc = (x: number, y: number): THREE.Shape => { const q = new THREE.Shape(); q.absarc(x, y, D, 0, TAU, false); return q; };
  const face = new THREE.Group(); face.position.set(0, 0.02, faceZ); head.add(face); const left = mesh(solid(disc(0, 0), 0.13, 0.06, { segments: 8, curve: 64 }), belly, [-dx, 0.02, 0.045]), right = mesh(solid(disc(0, 0), 0.13, 0.06, { segments: 8, curve: 64 }), belly, [dx, 0.02, 0.045]); left.rotation.y = -0.17; right.rotation.y = 0.17; face.add(left, right);
  const open = Math.acos(dx / D), lens = new THREE.Shape(); lens.absarc(-dx, 0.02, D, -open, open, false); lens.absarc(dx, 0.02, D, Math.PI - open, Math.PI + open, false); face.add(mesh(solid(lens, 0.2, 0.035, { segments: 6, curve: 40 }), gold, [0, 0, 0.075]));
  const beak = new THREE.SphereGeometry(0.115, 28, 20), bp = beak.attributes.position; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) / 0.115, z = bp.getZ(i); bp.setXYZ(i, bp.getX(i) * (y < 0 ? 1 + y * 0.62 : 1), y * (y < 0 ? 0.2 : 0.11), z * 1.25 + (y < 0 ? y * y * 0.035 : 0)); } beak.computeVertexNormals(); face.add(mesh(beak, gold, [0, -0.1, 0.17]));
  const eyes: { ball: THREE.Group; lid: THREE.Mesh }[] = []; const iris = lacquer(f.metal, { roughness: 0.16, metalness: 0.35, emissive: new THREE.Color(f.metal), emissiveIntensity: 0.22 }), black = lacquer('#07080c', { roughness: 0.03, envMapIntensity: 1.5 }), shine = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * dx, 0.035, 0.05); e.rotation.y = s * 0.17; face.add(e); const ball = new THREE.Group(); e.add(ball); ball.add(mesh(new THREE.SphereGeometry(0.262, 48, 36).scale(1, 1, 0.62), iris)); ball.add(mesh(new THREE.SphereGeometry(0.2, 40, 30).scale(1, 1, 0.58), black, [0, 0, 0.066]));
    ball.add(mesh(new THREE.SphereGeometry(0.05, 18, 14).scale(1, 1, 0.45), shine, [-0.068, 0.082, 0.161], false), mesh(new THREE.SphereGeometry(0.022, 12, 10).scale(1, 1, 0.45), shine, [0.075, -0.07, 0.165], false));
    const lid = mesh(new THREE.SphereGeometry(0.283, 44, 26, 0, TAU, 0, Math.PI / 2).scale(1, 1, 0.74), skin, [0, 0, 0]); e.add(lid); eyes.push({ ball, lid });
  }
  // The key it keeps
  const chain: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const a = -1.15 + (i / 24) * 2.3; chain.push(at(a, 0.24 - Math.cos(a) * 0.36, 0.07)); } bird.add(mesh(tube(chain, 0.017, false, 90), gold)); const k = key(gold, rim(lacquer(f.glow, { roughness: 0.05 }), f.glow, 0.8, 2)); k.scale.setScalar(0.5); k.position.copy(at(0, -0.13, 0.12)); k.position.y -= 0.24; k.rotation.set(-0.12, 0, 0); bird.add(k);
  // Stars
  const stars: THREE.Mesh[] = []; for (const [x, y, z, r] of [[-1.28, 1.02, 0.1, 0.13], [1.34, 0.98, -0.1, 0.1], [-1.5, 0.18, -0.2, 0.075], [1.02, 1.42, 0.12, 0.07]] as const) { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 2, q = i % 2 ? r * 0.36 : r * 1.35; if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const m = mesh(solid(s, r * 0.5, r * 0.16), gold, [x, y, z]); group.add(m); stars.push(m); }

  let since = -1, hx = 0, hy = 0;
  return {
    group,
    tick(t, dt, move) {
      all.rotation.z = Math.sin(t * 0.9) * 0.055; group.position.y = Math.sin(t * 1.2) * 0.04; bird.scale.set(0.86 * (1 + Math.sin(t * 2) * 0.007), 0.86 * (1 - Math.sin(t * 2) * 0.009), 0.86);
      if (since >= 0) since += dt; const fun = since >= 0 ? Math.min(1, since * 3) * (since > 2.2 ? Math.max(0, 1 - (since - 2.2) * 3) : 1) : 0; if (since > 2.6) since = -1;
      // Look, stop, look somewhere else; owls tilt the head a lot
      const beat = Math.floor(t / 2.6), u = ease((t / 2.6 - beat) * 4), pick = (n: number): number => [0, 0.42, -0.3, 0.12, -0.5, 0.26][((n % 6) + 6) % 6]; const want = pick(beat - 1) + (pick(beat) - pick(beat - 1)) * u; hx += (want * (1 - Math.min(1, move)) - hx) * Math.min(1, dt * 9); const roll = [0, 0, 0.26, 0, -0.2, 0][beat % 6] * Math.sin(Math.min(1, (t / 2.6 - beat) * 1.2) * Math.PI); hy += (roll - hy) * Math.min(1, dt * 7);
      head.rotation.set(0.03 + Math.sin(t * 1.3) * 0.02, hx + fun * Math.sin((since) * 5) * 0.5, hy + fun * Math.sin(since * 7) * 0.12);
      const w = t % 3.7, blink = w < 0.16 ? Math.sin((w / 0.16) * Math.PI) : w > 1.9 && w < 2.04 ? Math.sin(((w - 1.9) / 0.14) * Math.PI) : 0;
      for (const e of eyes) { e.ball.rotation.set(-0.02, hx * 0.35, 0); e.lid.rotation.x = -1.08 + blink * 2.3 - fun * 0.3; }
      wings.forEach((q, i) => { const s = i ? 1 : -1; q.rotation.z = s * (0.04 + Math.sin(t * 2) * 0.015 + fun * (0.75 + Math.sin(since * 26) * 0.35)); }); stars.forEach((q, i) => { q.rotation.y = Math.sin(t * (0.7 + i * 0.13) + i) * 0.7; q.position.y += Math.sin(t * 1.5 + i * 2) * 0.0009; });
    },
    play() { if (since < 0) since = 0; },
  };
}
