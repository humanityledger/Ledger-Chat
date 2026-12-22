/** The crossing: the logo of Ledger Chat as a jewel. Two bubbles, one of porcelain and one of dark glass, joined by gold. */
import * as THREE from 'three';
import { back, cushion, drawn, lacquer, logoShapes, mesh, metal, rim, turned, type Finish, type Piece, type V2 } from './studio';

export function crossing(f: Finish): Piece {
  const group = new THREE.Group(), gold = metal(f.metal, 0.13), L = logoShapes();
  const stone = drawn(1024, 256, (c) => { c.fillStyle = f.detail; c.fillRect(0, 0, 1024, 256); let s = 5; const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; }; for (let i = 0; i < 26; i++) { let x = rnd() * 1024, y = rnd() * 256; c.strokeStyle = i % 4 ? 'rgba(255,255,255,.16)' : f.metal; c.globalAlpha = i % 4 ? 1 : 0.55; c.lineWidth = 0.6 + rnd() * 2.2; c.beginPath(); c.moveTo(x, y); let v = rnd() * 6; for (let k = 0; k < 90; k++) { v += (rnd() - 0.5) * 0.7; x += Math.cos(v) * 4 + 1.6; y += Math.sin(v) * 3; c.lineTo(x, y); } c.stroke(); } }); stone.wrapS = THREE.RepeatWrapping;
  // The plinth
  const base = new THREE.Group(); base.position.y = -1.42; group.add(base); const marble = lacquer('#ffffff', { map: stone, roughness: 0.18 });
  base.add(mesh(turned([[0, -0.2], [1.02, -0.2], [1.06, -0.17], [1.06, 0.04], [1.02, 0.075], [0, 0.075]], 96), marble), mesh(turned([[0, 0.07], [0.76, 0.07], [0.79, 0.09], [0.79, 0.2], [0.76, 0.225], [0, 0.225]], 96), marble)); for (const [r, y] of [[1.03, 0.078], [0.77, 0.23]] as const) { const q = mesh(new THREE.TorusGeometry(r, 0.02, 12, 96), gold, [0, y, 0]); q.rotation.x = Math.PI / 2; base.add(q); }

  const jewel = new THREE.Group(); jewel.position.y = 0.34; group.add(jewel); const S = 2.55;
  const solidGold = f.name === 'Solid gold', white = solidGold ? metal(f.main, 0.17) : rim(lacquer(f.main, { roughness: 0.16 }), '#ffffff', 0.1, 3), dark = solidGold ? metal(f.second, 0.24) : rim(lacquer(f.second, { roughness: 0.1, envMapIntensity: 1.25 }), f.glow, 0.75, 2.4);
  const A: V2 = [-11 / 70, 15.5 / 70], B: V2 = [11 / 70, -6.5 / 70];
  const one = mesh(cushion(L.first, 0.27, { center: A }), white), two = mesh(cushion(L.second, 0.27, { center: B }), dark), heart = mesh(cushion(L.crossing, 0.52, { center: [0, 4.5 / 70], full: 3.6, round: 2.4 }), gold); for (const m of [one, two, heart]) m.scale.setScalar(S); jewel.add(one, two, heart);
  // Each bubble is bound in gold
  const bind = (shape: THREE.Shape): THREE.Mesh => { const p = shape.getSpacedPoints(260).slice(0, 260).map((q) => new THREE.Vector3(q.x * S, q.y * S, 0)); const t = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'centripetal'), 520, 0.026, 10, true), gold); jewel.add(t); return t; }; const bindOne = bind(L.first), bindTwo = bind(L.second);
  // The stone set in the gold, on both faces
  const gem = new THREE.OctahedronGeometry(0.155, 0).scale(1, 1, 0.62), gemM = rim(lacquer(f.glow, { roughness: 0.02, envMapIntensity: 2.4, flatShading: true }), f.glow, 0.9, 1.8), stones: THREE.Mesh[] = []; for (const z of [0.68, -0.68]) { const m = mesh(gem, gemM, [0, 0.165, z]); jewel.add(m); stones.push(m); const claw = mesh(new THREE.TorusGeometry(0.15, 0.02, 10, 40), gold, [0, 0.165, z * 0.93]); jewel.add(claw); }

  // Gold dust turning around it
  const N = 120, dust = new Float32Array(N * 3); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3)); const spark = drawn(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  group.add(new THREE.Points(dg, new THREE.PointsMaterial({ map: spark, size: 0.075, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: f.metal, toneMapped: false })));
  let since = -1;
  return {
    group,
    tick(t, dt) {
      if (since >= 0) since += dt; if (since > 3) since = -1; const k = since < 0 ? 0 : since < 0.8 ? back(since / 0.8) : since < 1.9 ? 1 : 1 - back((since - 1.9) / 1.1);
      jewel.position.y = 0.3 + Math.sin(t * 1.2) * 0.05; jewel.rotation.y = Math.sin(t * 0.6) * 0.12; one.position.z = bindOne.position.z = 0.14 + k * 0.5; two.position.z = bindTwo.position.z = -0.14 - k * 0.5; heart.scale.set(S, S, S * (1 + k * 0.75)); stones.forEach((m, i) => { m.rotation.z = t * 0.6; m.position.z = (i ? -1 : 1) * (0.68 + k * 0.5); });
      for (let i = 0; i < N; i++) { const a = t * (0.16 + (i % 7) * 0.022) + i * 2.399, r = 1.35 + ((i * 37) % 60) / 100 + k * 0.25, y = -1.1 + (((i * 53) % 100) / 100 + t * 0.03 * (1 + (i % 3))) % 1 * 2.9; dust[i * 3] = Math.cos(a) * r; dust[i * 3 + 1] = y; dust[i * 3 + 2] = Math.sin(a) * r; } dg.attributes.position.needsUpdate = true;
    },
    play() { if (since < 0) since = 0; },
  };
}
