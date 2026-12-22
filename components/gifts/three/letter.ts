/** Sealed letter: thick paper, a wax seal with the logo, and a flap that opens on the light inside. */
import * as THREE from 'three';
import { drawn, ease, grain, logoShapes, mat, mesh, metal, polygon, rim, rounded, solid, tube, type Finish, type Piece, type V2 } from './studio';

export function letter(f: Finish): Piece {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const W = 3.1, H = 2.1, w = W / 2, h = H / 2;
  const fibre = grain(); fibre.repeat.set(1.6, 1.6);
  const paper = (c: string): THREE.MeshPhysicalMaterial => mat(c, { roughness: 0.82, bumpMap: fibre, bumpScale: 1.6, envMapIntensity: 0.62 });
  const outside = paper(f.main), shade = paper(f.second), gold = metal(f.metal, 0.18);

  body.add(mesh(solid(rounded(W, H, 0.12), 0.1, 0.045, { segments: 7 }), outside, [0, 0, -0.09]));
  // The lining: small crossings printed in gold
  const lining = drawn(512, 352, (c) => {
    c.fillStyle = f.detail; c.fillRect(0, 0, 512, 352); c.lineWidth = 2.2;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) { const px = x * 46 + (y % 2) * 23, py = y * 42 + 8; c.strokeStyle = f.metal; c.globalAlpha = 0.8; c.beginPath(); c.arc(px - 5, py - 3, 9, 0, 7); c.moveTo(px + 14, py + 3); c.arc(px + 5, py + 3, 9, 0, 7); c.stroke(); }
  });
  const inside = new THREE.ShapeGeometry(rounded(W - 0.14, H - 0.1, 0.09)); const uv = inside.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + 0.5, uv.getY(i) / H + 0.5);
  body.add(mesh(inside, mat('#ffffff', { map: lining, roughness: 0.6 }), [0, 0, -0.035]));

  // The letter itself
  const page = drawn(640, 420, (c) => {
    c.fillStyle = '#fffdf7'; c.fillRect(0, 0, 640, 420); c.strokeStyle = f.metal; c.lineWidth = 3; c.strokeRect(22, 22, 596, 376);
    c.strokeStyle = 'rgba(30,32,40,.5)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) { c.beginPath(); const y = 78 + i * 44, end = i === 5 ? 300 : 560 - ((i * 53) % 70); for (let x = 66; x < end; x += 4) { const v = y + Math.sin(x * 0.19 + i) * 5 * Math.sin(x * 0.043 + i * 2); if (x === 66) c.moveTo(x, v); else c.lineTo(x, v); } c.stroke(); }
  });
  const sheetShape = solid(rounded(W - 0.3, H - 0.26, 0.05), 0.022, 0.008), su = sheetShape.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) / (W - 0.3) + 0.5, su.getY(i) / (H - 0.26) + 0.5);
  const sheet = mesh(sheetShape, mat('#ffffff', { map: page, roughness: 0.8 }), [0, -0.02, -0.008]); body.add(sheet);

  const flap = (p: V2[], r: number[], z: number, m: THREE.Material, edge: V2[]): THREE.Group => {
    const g = new THREE.Group(); g.add(mesh(solid(polygon(p, r), 0.05, 0.022, { segments: 6 }), m));
    g.add(mesh(tube(edge.map(([x, y]) => new THREE.Vector3(x, y, 0.026)), 0.011, false, 60), gold, [0, 0, 0], false)); g.position.z = z; return g;
  };
  const tip = 0.16;
  body.add(flap([[-w, h], [-0.04, -0.04], [-w, -h]], [0.12, 0.3, 0.12], 0.03, shade, [[-w + 0.06, h - 0.07], [-0.22, 0.13], [-0.14, -0.03], [-0.22, -0.2], [-w + 0.06, -h + 0.07]]));
  body.add(flap([[w, h], [0.04, -0.04], [w, -h]], [0.12, 0.3, 0.12], 0.034, shade, [[w - 0.06, h - 0.07], [0.22, 0.13], [0.14, -0.03], [0.22, -0.2], [w - 0.06, -h + 0.07]]));
  body.add(flap([[-w, -h], [0, 0.2], [w, -h]], [0.12, 0.34, 0.12], 0.088, outside, [[-w + 0.09, -h + 0.05], [-tip - 0.12, 0], [0, 0.085], [tip + 0.12, 0], [w - 0.09, -h + 0.05]]));

  // A satin ribbon around it, under the seal
  const satin = mat(f.glow, { roughness: 0.38, sheen: 1, sheenRoughness: 0.25, sheenColor: new THREE.Color('#ffffff'), envMapIntensity: 0.9 });
  const bandV = mesh(solid(rounded(0.26, H + 0.05, 0.02), 0.02, 0.008), satin, [0, 0, 0.19]); const ribbon = new THREE.Group(); ribbon.add(bandV); for (const x of [-0.105, 0.105]) ribbon.add(mesh(solid(rounded(0.012, H + 0.05, 0.004), 0.028, 0.004), gold, [x, 0, 0.19], false)); body.add(ribbon);

  // The flap that opens turns on the top edge
  const lid = new THREE.Group(); lid.position.set(0, h - 0.015, 0.15); body.add(lid);
  const lidBody = flap([[-w, 0], [0, -1.32], [w, 0]], [0.1, 0.36, 0.1], 0, outside, [[-w + 0.08, -0.05], [-tip - 0.16, -1.05], [0, -1.17], [tip + 0.16, -1.05], [w - 0.08, -0.05]]); lid.add(lidBody);
  const under = new THREE.ShapeGeometry(polygon([[-w + 0.1, -0.03], [0, -1.2], [w - 0.1, -0.03]], [0.1, 0.34, 0.1])); const uu = under.attributes.uv; for (let i = 0; i < uu.count; i++) uu.setXY(i, uu.getX(i) / W + 0.5, uu.getY(i) / H + 1);
  const underMesh = mesh(under, mat('#ffffff', { map: lining, roughness: 0.6, side: THREE.BackSide }), [0, 0, -0.028], false); lid.add(underMesh);

  // The seal
  const seal = new THREE.Group(); seal.position.set(0, -1.06, 0.045); lid.add(seal);
  const waxOf = (): THREE.MeshPhysicalMaterial => rim(mat(f.glow, { roughness: 0.34, clearcoat: 0.75, clearcoatRoughness: 0.22, sheen: 0.4, sheenColor: new THREE.Color(f.glow) }), f.glow, 0.5, 2.2);
  const wax = waxOf(), blob = new THREE.Shape(); const R = 0.5;
  for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 2, r = R * (1 + 0.055 * Math.sin(a * 3 + 0.6) + 0.04 * Math.sin(a * 5 + 2) + 0.022 * Math.sin(a * 9)); if (i) blob.lineTo(Math.cos(a) * r, Math.sin(a) * r); else blob.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  seal.add(mesh(solid(blob, 0.15, 0.068, { segments: 9 }), wax, [0, 0, 0.05]));
  const pressed = new THREE.Shape(); pressed.absarc(0, 0, 0.395, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, 0.35, 0, Math.PI * 2, true); pressed.holes.push(hole);
  seal.add(mesh(solid(pressed, 0.05, 0.02, { segments: 4, curve: 48 }), wax, [0, 0, 0.125]));
  const L = logoShapes(), mark = new THREE.Group(); mark.scale.setScalar(0.48); mark.position.set(0, 0, 0.125); seal.add(mark);
  mark.add(mesh(solid(L.second, 0.1, 0.035), wax, [0, 0, -0.005]), mesh(solid(L.first, 0.13, 0.035), wax), mesh(solid(L.crossing, 0.17, 0.03), gold));

  const light = new THREE.PointLight(f.metal, 0, 5, 1.6); light.position.set(0, 0.5, 0.35); body.add(light);
   let since = -1;
  return {
    group,
    tick(t) {
      group.position.y = Math.sin(t * 1.3) * 0.05; body.rotation.z = Math.sin(t * 0.9) * 0.025;
      let open = 0; if (since >= 0) { since += 1 / 60; open = since < 1.1 ? ease(since / 1.1) : since < 4 ? 1 : 1 - ease((since - 4) / 1); if (since > 5) since = -1; }
      lid.rotation.x = -open * 3.36; lid.position.z = 0.15 - open * 0.3; body.position.y = -open * 0.5; body.scale.setScalar(1 - open * 0.12); underMesh.visible = open > 0.25; ribbon.visible = open < 0.02; sheet.position.y = -0.02 + ease((open - 0.45) / 0.55) * 0.92; light.intensity = open * 7;
    },
    play() { if (since < 0) since = 0; else if (since > 1.1 && since < 4) since = 4; },
  };
}
