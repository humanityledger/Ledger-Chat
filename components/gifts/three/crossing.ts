/**
 * The crossing: the logo of Ledger Chat as a jewel. Two bubbles of enamel over engraved metal, bound in gold, meet in
 * a gold setting that holds a cut stone. Touched, they part, travel around the stone and lock again.
 */
import * as THREE from 'three';
import { bake, brilliant, dice, engraved, glints, halo, hold, pave, puff, rope, sparks, stone } from './craft';
import { TAU, ease, lacquer, logoShapes, mesh, metal, rim, turned, drawn, type Finish, type Piece, type V2 } from './studio';

export function crossing(f: Finish, rank = 0): Piece {
  const group = new THREE.Group(), gold = metal(f.metal, 0.13), L = logoShapes(), rnd = dice(5), S = 2.55;
  // The plinth, in veined marble
  const veins = drawn(1024, 256, (c) => { c.fillStyle = f.detail; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 34; i++) { let x = rnd() * 1024, y = rnd() * 256, v = rnd() * 6; const w = 0.5 + rnd() * 2.4; for (let k = 0; k < 90; k++) { c.strokeStyle = i % 3 ? 'rgba(255,255,255,.2)' : f.metal; c.globalAlpha = (i % 3 ? 1 : 0.6) * Math.sin((k / 90) * Math.PI); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); v += (rnd() - 0.5) * 0.7; x += Math.cos(v) * 4 + 1.6; y += Math.sin(v) * 3; c.lineTo(x, y); c.stroke(); } } }); veins.wrapS = THREE.RepeatWrapping;
  const base = new THREE.Group(); base.position.y = -1.42; group.add(base); const marble = lacquer('#ffffff', { map: veins, roughness: 0.16 });
  base.add(mesh(turned([[0, -0.22], [1.04, -0.22], [1.08, -0.19], [1.08, -0.02], [1.04, 0.015], [0, 0.015]], 110), marble), mesh(turned([[0, 0.01], [0.8, 0.01], [0.83, 0.03], [0.83, 0.17], [0.8, 0.195], [0, 0.195]], 110), marble));
  for (const [r, y, w] of [[1.055, 0.02, 0.024], [0.81, 0.2, 0.024], [1.075, -0.2, 0.016]] as const) { const q = mesh(new THREE.TorusGeometry(r, w, 12, 110), gold, [0, y, 0]); q.rotation.x = Math.PI / 2; base.add(q); }
  bake(base);

  // The two bubbles
  const jewel = new THREE.Group(); jewel.position.y = 0.34; group.add(jewel); const waves = engraved(120, 5);
  const all = f.name === 'Solid gold', light = new THREE.Color(f.main).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6;
  const enamel = (color: string, pearl: boolean): THREE.MeshPhysicalMaterial => {
    if (all) return Object.assign(metal(color, 0.16), { bumpMap: waves, bumpScale: 0.55, clearcoat: 1, clearcoatRoughness: 0.03 });
    return pearl ? lacquer(color, { roughness: 0.24, metalness: 0.12, bumpMap: waves, bumpScale: 0.55, iridescence: 0.9, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 420], envMapIntensity: 1.05 })
      : rim(lacquer(new THREE.Color(color).lerp(new THREE.Color(f.glow), 0.16).getStyle(), { roughness: 0.3, metalness: 0.72, bumpMap: waves, bumpScale: 0.85, clearcoatRoughness: 0.02, envMapIntensity: 1.45 }), f.glow, 0.32, 2.6);
  };
  const A: V2 = [-11 / 70, 15.5 / 70], B: V2 = [11 / 70, -6.5 / 70], diamonds = stone('#ffffff', 0.95, 1), pivots: THREE.Group[] = [];
  const spots: [number, number, number][][] = [[], []];
  [L.first, L.second].forEach((shape, i) => {
    const p = new THREE.Group(), body = mesh(puff(shape, 0.24, 0.13, { center: i ? B : A, uv: 0.95 }), enamel(i ? f.second : f.main, !i && light)); body.scale.setScalar(S); p.add(body);
    const line = shape.getSpacedPoints(240).slice(0, 240).map((q) => new THREE.Vector3(q.x * S, q.y * S, 0)); spots[i] = [20, 90, 150].map((k) => [line[k].x, line[k].y, 0.12]);
    if (rank >= (i ? 4 : 3)) { p.add(bake(new THREE.Group().add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, true, 'centripetal'), 420, 0.062, 10, true), gold)))); p.add(pave(line, 0.112, 0.052, 0.046, diamonds)); } else p.add(bake(rope(line, 0.05, 78, gold)));
    jewel.add(p); pivots.push(p);
  });

  // The setting and its stone, the same on both faces
  const heart = new THREE.Group(); jewel.add(heart); const cut = metal(f.metal, 0.12);
  const lens = mesh(puff(L.crossing, 0.46, 0.115, { n: 60, center: [0, 4.5 / 70], uv: 0.42 }), cut); lens.scale.setScalar(S); heart.add(lens);
  const gemOf = stone(f.glow, 1.15), cutStone = brilliant(), gems: THREE.Mesh[] = [], Y = 0.165, claws = new THREE.Group(); heart.add(claws);
  for (const s of [1, -1]) {
    const g = mesh(cutStone, gemOf, [0, Y, s * 0.6]); g.scale.setScalar(0.215); if (s < 0) g.rotation.x = Math.PI; heart.add(g); gems.push(g);
    claws.add(mesh(new THREE.TorusGeometry(0.222, 0.02, 10, 60), gold, [0, Y, s * 0.585])); const seat = mesh(new THREE.CylinderGeometry(0.225, 0.17, 0.12, 48, 1, true), gold, [0, Y, s * 0.53]); seat.rotation.x = s * Math.PI / 2; claws.add(seat);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; claws.add(mesh(new THREE.SphereGeometry(0.034, 14, 10).scale(1, 1, 1.5), gold, [Math.cos(a) * 0.214, Y + Math.sin(a) * 0.214, s * 0.622])); }
    if (rank < 3) continue; const ring = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(Math.cos((i / 40) * TAU) * 0.285, Y + Math.sin((i / 40) * TAU) * 0.285, 0)); const small = pave(ring, 0.088, 0.04, 0, diamonds, false); small.position.z = s * 0.535; if (s < 0) { small.rotation.x = Math.PI; small.position.y = Y * 2; } heart.add(small);
  }
  bake(claws);

  // What only the rarest have: stones that circle it, and light behind
  const moons: THREE.Mesh[] = []; if (rank >= 4) for (let i = 0; i < (rank >= 5 ? 7 : 4); i++) { const m = mesh(cutStone, i % 2 ? gemOf : diamonds, [0, 0, 0], false); m.scale.setScalar(0.055 + (i % 3) * 0.014); group.add(m); moons.push(m); }
  const rays = rank >= 5 ? halo(f.metal, 6) : null; if (rays) { rays.mesh.position.set(0, 0.3, -1.5); group.add(rays.mesh); }
  const shine = [glints(pivots[0], spots[0], 0.5), glints(pivots[1], spots[1], 0.5), glints(heart, [[0.05, Y + 0.08, 0.72], [-0.3, 0.02, 0.5]], 0.62)], fly = sparks(170, f.metal, 0.15); group.add(fly.points);
  const N = 90, dust = new Float32Array(N * 3), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3)); const spark = drawn(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  group.add(new THREE.Points(dg, new THREE.PointsMaterial({ map: spark, size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: f.metal, toneMapped: false })));
  const glow = new THREE.PointLight(f.glow, 0, 5, 1.4); glow.position.set(0, 0.45, 0.9); group.add(glow);

  let since = -1, shed = 0, locked = false;
  return {
    group,
    tick(t, dt) {
      if (since >= 0) { since += dt; if (since > 4) since = -1; } const s = since < 0 ? 9 : since;
      const apart = hold(s, 0, 0.7, 2.15, 2.75), round = s < 9 ? ease((s - 0.35) / 2.1) * TAU : 0, hit = s > 2.75 && s < 4 ? Math.exp(-(s - 2.75) * 5) : 0;
      jewel.position.y = 0.32 + Math.sin(t * 1.2) * 0.05 + apart * 0.1; jewel.rotation.y = Math.sin(t * 0.6) * 0.14; jewel.scale.setScalar(1 - apart * 0.14 + hit * 0.06);
      pivots.forEach((p, i) => { const k = i ? -1 : 1; p.rotation.y = round; p.position.set(-k * apart * 0.52 * Math.cos(round), k * apart * 0.12, k * 0.13 + apart * 0.52 * Math.sin(round) * k + k * apart * 0.28 * Math.cos(round)); });
      heart.rotation.y = -round; heart.scale.setScalar(1 + apart * 0.42 + hit * 0.1); gems.forEach((g, i) => { g.rotation.z = (i ? -1 : 1) * (t * 0.5 + round); });
      if (apart > 0.5 && (shed += dt) > 0.03) { shed = 0; fly.fire(2, (_, r) => { const a = r() * TAU; return { p: [Math.cos(a) * 0.3, 0.75 + Math.sin(a) * 0.3, 0.5], v: [Math.cos(a) * 1.1, Math.sin(a) * 1.1 + 0.5, r() * 0.8], life: 0.7 + r() * 0.7 }; }); }
      if (s < 2.7) locked = false; else if (s < 4 && !locked) { locked = true; fly.fire(80, (i, r) => { const a = (i / 80) * TAU, q = 2.2 + r() * 2.2; return { p: [Math.cos(a) * 0.3, 0.7 + Math.sin(a) * 0.3, 0.3], v: [Math.cos(a) * q, Math.sin(a) * q, (r() - 0.3) * 1.6], life: 0.7 + r() * 0.7 }; }); }
      fly.tick(dt, 0.8, 1.9); glow.intensity = apart * 5 + hit * 16; shine[0].tick(t); shine[1].tick(t + 1.3); shine[2].tick(t + 2.1, Math.max(apart * 0.9, hit)); rays?.tick(t, 0.75 + apart * 0.4 + hit * 0.6);
      moons.forEach((m, i) => { const a = t * (0.42 + apart * 0.9) + (i / moons.length) * TAU, r = 1.72; m.position.set(Math.cos(a) * r, 0.34 + Math.sin(a * 2 + i) * 0.16 + Math.sin(a) * 0.42, Math.sin(a) * r); m.rotation.set(t * 0.8 + i, t * 0.6, 0); });
      for (let i = 0; i < N; i++) { const a = t * (0.16 + (i % 7) * 0.022) + i * 2.399, r = 1.35 + ((i * 37) % 60) / 100 + apart * 0.25, y = -1.1 + ((((i * 53) % 100) / 100 + t * 0.03 * (1 + (i % 3))) % 1) * 2.9; dust[i * 3] = Math.cos(a) * r; dust[i * 3 + 1] = y; dust[i * 3 + 2] = Math.sin(a) * r; } dg.attributes.position.needsUpdate = true;
    },
    play() { if (since < 0) since = 0; },
  };
}
