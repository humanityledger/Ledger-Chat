/**
 * Sealed letter: thick paper with gilded edges, a satin ribbon and a wax seal with the logo. Touched, the ribbon comes
 * undone, the flap opens and the letter rises to be read, with the words of whoever sent it.
 */
import * as THREE from 'three';
import { bake, glints, halo, hold, pave, puff, sparks, stone } from './craft';
import { TAU, drawn, grain, logoShapes, mat, mesh, metal, polygon, rim, rounded, solid, tube, type Finish, type Piece, type V2 } from './studio';

/** The page: the note, or a hand that writes when there is none. */
function page(f: Finish, words: string): THREE.CanvasTexture {
  return drawn(1024, 700, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 700); g.addColorStop(0, '#fffefa'); g.addColorStop(1, '#fbf3e2'); c.fillStyle = g; c.fillRect(0, 0, 1024, 700);
    c.strokeStyle = f.metal; c.lineWidth = 5; c.strokeRect(34, 34, 956, 632); c.lineWidth = 1.6; c.strokeRect(46, 46, 932, 608);
    for (const [x, y] of [[34, 34], [990, 34], [34, 666], [990, 666]]) { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = f.metal; c.fillRect(-11, -11, 22, 22); c.restore(); }
    // The two bubbles, small, at the head of the page
    c.save(); c.translate(512, 112); const box = (x: number, y: number, k: string): void => { c.fillStyle = k; c.beginPath(); c.roundRect(x, y, 46, 36, 11); c.fill(); }; box(-37, -26, f.metal); box(-9, -8, '#2b2a33'); c.beginPath(); c.roundRect(-9, -8, 18, 18, 5); c.fillStyle = '#fffaf0'; c.fill(); c.restore();
    const text = words.trim().replace(/\s+/g, ' ');
    if (text) {
      c.fillStyle = '#2a2530'; c.textAlign = 'center'; c.textBaseline = 'middle'; let size = 74, lines: string[] = [];
      const wrap = (): string[] => { c.font = `italic ${size}px ui-serif, "New York", Georgia, "Times New Roman", serif`; const out: string[] = []; let now = ''; for (const part of text.match(/[\u2E80-\u9FFF\uAC00-\uD7AF]|[^\s\u2E80-\u9FFF\uAC00-\uD7AF]+\s*/gu) ?? []) { if (now && c.measureText(now + part.trimEnd()).width > 820) { out.push(now.trimEnd()); now = part; } else now += part; while (c.measureText(now.trimEnd()).width > 820) { let k = now.length - 1; while (k > 1 && c.measureText(now.slice(0, k)).width > 820) k--; out.push(now.slice(0, k)); now = now.slice(k); } } if (now.trim()) out.push(now.trimEnd()); return out; };
      while ((lines = wrap()).length * size * 1.26 > 440 && size > 26) size -= 4; const y0 = 390 - ((lines.length - 1) * size * 1.26) / 2; lines.forEach((l, i) => c.fillText(l, 512, y0 + i * size * 1.26)); return;
    }
    c.strokeStyle = 'rgba(38,34,48,.62)'; c.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const y = 206 + i * 58, end = i === 6 ? 470 : 900 - ((i * 53) % 90); let px = 124, py = y; for (let x = 124; x < end; x += 5) { const v = y + Math.sin(x * 0.14 + i) * 8 * Math.sin(x * 0.031 + i * 2); if (Math.sin(x * 0.047 + i * 3) > 0.93) { px = x; py = v; continue; } c.lineWidth = 3.4 + Math.sin(x * 0.14 + i) * 1.5; c.beginPath(); c.moveTo(px, py); c.lineTo(x, v); c.stroke(); px = x; py = v; } }
  });
}

export function letter(f: Finish, rank = 0, words = ''): Piece {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const W = 3.1, H = 2.1, w = W / 2, h = H / 2, gilded = rank === 5;
  const fibre = grain(); fibre.repeat.set(1.6, 1.6);
  const paper = (c: string): THREE.MeshPhysicalMaterial => (gilded ? mat(c, { metalness: 0.85, roughness: 0.42, bumpMap: fibre, bumpScale: 1.1, envMapIntensity: 1.25, clearcoat: 0.35 }) : mat(c, { roughness: 0.82, bumpMap: fibre, bumpScale: 1.6, envMapIntensity: 1.12 }));
  const outside = paper(f.main), shade = paper(f.second), gold = metal(f.metal, 0.18), leaf = Object.assign(metal(f.metal, 0.34), { envMapIntensity: 2.2 }), front = new THREE.Group(); body.add(front);

  front.add(mesh(solid(rounded(W, H, 0.12), 0.1, 0.045, { segments: 7 }), outside, [0, 0, -0.09]));
  // The lining: small crossings printed in gold
  const lining = drawn(1024, 704, (c) => {
    c.scale(2, 2); c.fillStyle = f.detail; c.fillRect(0, 0, 512, 352); c.lineWidth = 2;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) { const px = x * 46 + (y % 2) * 23, py = y * 42 + 8; c.strokeStyle = f.metal; c.globalAlpha = 0.85; c.beginPath(); c.arc(px - 5, py - 3, 9, 0, 7); c.moveTo(px + 14, py + 3); c.arc(px + 5, py + 3, 9, 0, 7); c.stroke(); }
  });
  const inside = new THREE.ShapeGeometry(rounded(W - 0.14, H - 0.1, 0.09)); const uv = inside.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + 0.5, uv.getY(i) / H + 0.5);
  const lined = mat('#ffffff', { map: lining, roughness: 0.6, envMapIntensity: 1.1 }); body.add(mesh(inside, lined, [0, 0, -0.035]));

  // The letter itself
  const sheetShape = solid(rounded(W - 0.3, H - 0.26, 0.05), 0.022, 0.008), su = sheetShape.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) / (W - 0.3) + 0.5, su.getY(i) / (H - 0.26) + 0.5);
  const sheet = mesh(sheetShape, mat('#ffffff', { map: page(f, words), roughness: 0.8, envMapIntensity: 1.2 }), [0, -0.02, -0.008]); body.add(sheet);

  const flap = (p: V2[], r: number[], z: number, m: THREE.Material, edge: V2[], home: THREE.Group): void => {
    home.add(mesh(solid(polygon(p, r), 0.05, 0.022, { segments: 6 }), m, [0, 0, z]), mesh(tube(edge.map(([x, y]) => new THREE.Vector3(x, y, 0.026)), 0.012, false, 60), gold, [0, 0, z]));
  };
  const tip = 0.16;
  flap([[-w, h], [-0.04, -0.04], [-w, -h]], [0.12, 0.3, 0.12], 0.03, shade, [[-w + 0.06, h - 0.07], [-0.22, 0.13], [-0.14, -0.03], [-0.22, -0.2], [-w + 0.06, -h + 0.07]], front);
  flap([[w, h], [0.04, -0.04], [w, -h]], [0.12, 0.3, 0.12], 0.034, shade, [[w - 0.06, h - 0.07], [0.22, 0.13], [0.14, -0.03], [0.22, -0.2], [w - 0.06, -h + 0.07]], front);
  flap([[-w, -h], [0, 0.2], [w, -h]], [0.12, 0.34, 0.12], 0.088, outside, [[-w + 0.09, -h + 0.05], [-tip - 0.12, 0], [0, 0.085], [tip + 0.12, 0], [w - 0.09, -h + 0.05]], front);
  // From the fourth finish, corners of gold
  if (rank >= 3) for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const c = mesh(solid(polygon([[0, 0], [-sx * 0.42, 0], [0, -sy * 0.42]], [0.1, 0.03, 0.03]), 0.05, 0.022), leaf, [sx * (w - 0.015), sy * (h - 0.015), sy < 0 ? 0.13 : 0.075]); front.add(c); }
  bake(front);

  // A satin ribbon in two halves, each held by its end
  const satin = mat(f.glow, { roughness: 0.36, sheen: 1, sheenRoughness: 0.25, sheenColor: new THREE.Color('#ffffff'), envMapIntensity: 0.9 }), halves: THREE.Group[] = [];
  for (const s of [1, -1]) { const q = new THREE.Group(), L = h + 0.03; q.position.set(0, s * (h + 0.025), 0.19); q.add(mesh(solid(rounded(0.26, L, 0.02), 0.02, 0.008), satin, [0, (-s * L) / 2, 0])); for (const x of [-0.105, 0.105]) q.add(mesh(solid(rounded(0.012, L, 0.004), 0.028, 0.004), gold, [x, (-s * L) / 2, 0])); bake(q); body.add(q); halves.push(q); }

  // The flap that opens turns on the top edge
  const lid = new THREE.Group(), lidPaper = new THREE.Group(); lid.position.set(0, h - 0.015, 0.15); body.add(lid); lid.add(lidPaper);
  flap([[-w, 0], [0, -1.32], [w, 0]], [0.1, 0.36, 0.1], 0, outside, [[-w + 0.08, -0.05], [-tip - 0.16, -1.05], [0, -1.17], [tip + 0.16, -1.05], [w - 0.08, -0.05]], lidPaper); bake(lidPaper);
  const under = new THREE.ShapeGeometry(polygon([[-w + 0.1, -0.03], [0, -1.2], [w - 0.1, -0.03]], [0.1, 0.34, 0.1])); const uu = under.attributes.uv; for (let i = 0; i < uu.count; i++) uu.setXY(i, uu.getX(i) / W + 0.5, uu.getY(i) / H + 1);
  lid.add(mesh(under, Object.assign(lined.clone(), { side: THREE.BackSide }), [0, 0, -0.028], false));

  // The seal: wax, and the logo pressed in gold
  const seal = new THREE.Group(); seal.position.set(0, -1.0, 0.045); lid.add(seal);
  const wax = rim(mat(f.glow, { roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.16, sheen: 0.4, sheenColor: new THREE.Color(f.glow), envMapIntensity: 1.15 }), f.glow, 0.4, 2.2), blob = new THREE.Shape(), R = 0.5, press = new THREE.Group(); seal.add(press);
  for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, r = R * (1 + 0.055 * Math.sin(a * 3 + 0.6) + 0.04 * Math.sin(a * 5 + 2) + 0.022 * Math.sin(a * 9)); if (i) blob.lineTo(Math.cos(a) * r, Math.sin(a) * r); else blob.moveTo(Math.cos(a) * r, Math.sin(a) * r); } blob.closePath();
  press.add(mesh(solid(blob, 0.15, 0.068, { segments: 9 }), wax, [0, 0, 0.05])); press.add(mesh(new THREE.TorusGeometry(0.38, 0.026, 12, 80), wax, [0, 0, 0.128]));
  const L = logoShapes(); for (const [shape, d, z, m] of [[L.second, 0.07, 0.112, leaf], [L.first, 0.1, 0.118, leaf], [L.crossing, 0.15, 0.118, wax]] as const) { const q = mesh(puff(shape, (d * 1.9) / 0.52, 0.09, { n: 48 }), m, [0, 0, z]); q.scale.setScalar(0.52); press.add(q); } bake(press);
  if (rank >= 4) { const row = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * TAU) * 0.38, Math.sin((i / 48) * TAU) * 0.38, 0)); seal.add(pave(row, 0.094, 0.038, 0.16, stone('#ffffff', 0.95, 1), false)); }

  const light = new THREE.PointLight(f.metal, 0, 5, 1.6); light.position.set(0, 0.5, 0.35); body.add(light);
  const shine = [glints(front, [[-1.42, 0.92, 0.12], [1.4, -0.94, 0.16], [0.92, -0.55, 0.15]], 0.4), glints(seal, [[0.16, 0.18, 0.24], [-0.24, -0.02, 0.24]], 0.42)], fly = sparks(140, f.metal, 0.14); group.add(fly.points); const rays = rank >= 5 ? halo(f.metal, 6) : null; if (rays) { rays.mesh.position.z = -1.5; group.add(rays.mesh); }
  let since = -1, shed = 0; const READ = words ? 5.2 : 2.6, END = 2 + READ + 2.1;
  return {
    group,
    tick(t, dt) {
      if (since >= 0) { since += dt; if (since > END) since = -1; } const s = since < 0 ? 99 : since, z = 2 + READ;
      const undo = hold(s, 0, 0.32, z + 1.65, z + 2), open = hold(s, 0.26, 1.15, z + 0.7, z + 1.6), out = hold(s, 0.95, 1.75, z + 0.1, z + 0.75), near = hold(s, 1.4, 2.1, z - 0.3, z + 0.35);
      group.position.y = Math.sin(t * 1.3) * 0.05; body.rotation.z = Math.sin(t * 0.9) * 0.025 * (1 - near); halves.forEach((q) => { q.scale.y = Math.max(0.001, 1 - undo); q.visible = undo < 0.995; });
      lid.rotation.x = -open * 3.36; lid.position.z = 0.15 - open * 0.3; body.position.y = -open * 0.52; body.scale.setScalar(1 - open * 0.14);
      // Out of the envelope first, and only then in front of it
      sheet.position.set(0, -0.02 + out * 1.12 - near * 0.42, -0.008 + near * 1.25); sheet.rotation.x = near * -0.06 + Math.sin(out * Math.PI) * 0.05; sheet.scale.setScalar(1 + near * 0.06); light.intensity = open * 5.5 * (1 - near * 0.75);
      if (out > 0.02 && s < 3 && (shed += dt) > 0.02) { shed = 0; fly.fire(2, (_, r) => ({ p: [(r() - 0.5) * 2.4, 0.1 + r() * 0.2, 0.2], v: [(r() - 0.5) * 1.3, 1 + r() * 1.8, (r() - 0.2) * 1.1], life: 0.8 + r() * 0.9 })); }
      fly.tick(dt, 0.5, 1.3); shine[0].tick(t, 0); shine[1].tick(open > 0.3 ? 0 : t + 0.8, undo * (1 - open)); rays?.tick(t, 0.75 + open * 0.45);
    },
    play() { if (since < 0) since = 0; else if (since > 2.1 && since < 2 + READ - 0.3) since = 2 + READ - 0.3; },
  };
}
