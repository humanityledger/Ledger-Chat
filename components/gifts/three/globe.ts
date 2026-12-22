/** First snow: a glass globe with a lit cabin. Turning it stirs the snow. */
import * as THREE from 'three';
import { TAU, drawn, glass, lacquer, logoShapes, mat, mesh, metal, rounded, solid, turned, type Finish, type Piece } from './studio';

export function globe(f: Finish): Piece {
  const group = new THREE.Group(), all = new THREE.Group(); all.position.y = 0.1; group.add(all);
  const R = 1.3, CY = 0.42, gold = metal(f.metal, 0.16), wood = lacquer(f.main);
  // The foot, turned as on a lathe
  all.add(mesh(turned([[0, -1.62], [1.2, -1.62], [1.27, -1.57], [1.27, -1.46], [1.2, -1.4], [1.16, -1.36], [1.12, -1.2], [1.08, -1.04], [1.06, -0.92], [1.0, -0.8], [0.9, -0.74], [0, -0.74]], 96), wood));
  for (const [r, y, t] of [[1.2, -1.385, 0.034], [1.075, -0.9, 0.03], [0.985, -0.775, 0.045]] as const) { const ring = mesh(new THREE.TorusGeometry(r, t, 14, 96), gold, [0, y, 0]); ring.rotation.x = Math.PI / 2; all.add(ring); }
  const plate = new THREE.Group(); plate.position.set(0, -1.17, 1.115); plate.rotation.x = -0.24; all.add(plate);
  plate.add(mesh(solid(rounded(0.78, 0.3, 0.1), 0.05, 0.018), gold)); const L = logoShapes(), mark = new THREE.Group(); mark.scale.setScalar(0.2); mark.position.z = 0.03; plate.add(mark);
  mark.add(mesh(solid(L.second, 0.16, 0.04), wood), mesh(solid(L.first, 0.22, 0.04), wood));

  const world = new THREE.Group(); world.position.y = CY; all.add(world);
  const white = mat('#ffffff', { roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#dbe8ff'), sheenRoughness: 0.4 });
  const ground = turned([[0, -0.52], [0.25, -0.525], [0.5, -0.56], [0.75, -0.64], [0.95, -0.76], [1.0, -0.8], [0.86, -0.95], [0.6, -1.13], [0.3, -1.24], [0, -1.27]], 64); world.add(mesh(ground, white));
  // The night behind the cabin, on the inside of the glass
  const night = drawn(512, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, f.second); g.addColorStop(0.72, f.detail); g.addColorStop(1, '#ffffff'); c.fillStyle = g; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 70; i++) { c.globalAlpha = 0.35 + (i % 4) * 0.18; c.fillStyle = '#fff'; c.beginPath(); c.arc((i * 197) % 512, (i * 67) % 130, 0.7 + (i % 3) * 0.6, 0, 7); c.fill(); } });
  const sky = mesh(new THREE.SphereGeometry(R * 0.985, 64, 40), new THREE.MeshBasicMaterial({ map: night, side: THREE.BackSide, toneMapped: false }), [0, 0, 0], false); sky.rotation.y = 0.6; world.add(sky);

  // The cabin
  const cabin = new THREE.Group(); cabin.position.set(0.1, -0.5, 0.06); cabin.rotation.y = -0.42; world.add(cabin);
  const planks = mat('#8a4f2d', { roughness: 0.7 }), dark = mat('#5d3119', { roughness: 0.75 }), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc861').multiplyScalar(1.7), toneMapped: false });
  for (let i = 0; i < 5; i++) { const y = 0.05 + i * 0.085; for (const z of [-0.26, 0.26]) { const log = mesh(new THREE.CapsuleGeometry(0.046, 0.72, 4, 10), i % 2 ? planks : dark, [0, y, z]); log.rotation.z = Math.PI / 2; cabin.add(log); } for (const x of [-0.33, 0.33]) { const log = mesh(new THREE.CapsuleGeometry(0.046, 0.6, 4, 10), i % 2 ? planks : dark, [x, y, 0]); log.rotation.x = Math.PI / 2; cabin.add(log); } }
  cabin.add(mesh(new THREE.BoxGeometry(0.62, 0.42, 0.5), dark, [0, 0.23, 0]));
  const gable = new THREE.Shape(); gable.moveTo(-0.31, 0); gable.lineTo(0, 0.28); gable.lineTo(0.31, 0); for (const x of [-0.33, 0.33]) { const g = mesh(solid(gable, 0.06, 0.01), planks, [x, 0.44, 0]); g.rotation.y = Math.PI / 2; cabin.add(g); }
  for (const k of [-1, 1]) { const roof = new THREE.Group(); roof.position.set(0, 0.61, k * 0.165); roof.rotation.x = k * 0.735; roof.add(mesh(solid(rounded(0.94, 0.52, 0.05), 0.035, 0.012), dark)); roof.children[0].rotation.x = Math.PI / 2; const snow = mesh(solid(rounded(0.96, 0.53, 0.12), 0.1, 0.048), white, [0, 0.055, 0]); snow.rotation.x = Math.PI / 2; roof.add(snow); cabin.add(roof); }
  cabin.add(mesh(new THREE.BoxGeometry(0.11, 0.3, 0.11), mat('#7b7f8a', { roughness: 0.9 }), [0.2, 0.78, -0.08]), mesh(new THREE.SphereGeometry(0.085, 16, 10).scale(1, 0.55, 1), white, [0.2, 0.94, -0.08]));
  cabin.add(mesh(solid(rounded(0.17, 0.27, 0.05), 0.03, 0.008), mat('#3b1e10'), [-0.11, 0.16, 0.315])); const glow = mesh(solid(rounded(0.15, 0.15, 0.03), 0.02, 0.005), lit, [0.15, 0.24, 0.318], false); cabin.add(glow);
  const side = mesh(solid(rounded(0.17, 0.15, 0.03), 0.02, 0.005), lit, [-0.392, 0.24, 0.02], false); side.rotation.y = Math.PI / 2; cabin.add(side);
  for (const [w, h] of [[0.012, 0.15], [0.15, 0.012]]) cabin.add(mesh(new THREE.BoxGeometry(w, h, 0.03), dark, [0.15, 0.24, 0.32]));
  const lamp = new THREE.PointLight('#ffb648', 1.7, 1.7, 1.5); lamp.position.set(0.1, 0.25, 0.62); cabin.add(lamp);

  // Pines with snow on every tier
  const pine = (x: number, z: number, s: number): void => {
    const p = new THREE.Group(); p.position.set(x, -0.62, z); p.scale.setScalar(s); p.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 8), dark, [0, 0.08, 0]));
    const green = mat(f.glow, { roughness: 0.75 }); for (let i = 0; i < 4; i++) { const r = 0.3 - i * 0.062, y = 0.27 + i * 0.17; p.add(mesh(turned([[0, 0.26], [0.03, 0.22], [r * 0.6, 0.06], [r, -0.05], [r * 0.93, -0.075], [0, -0.02]], 20), green, [0, y, 0])); p.add(mesh(turned([[0, 0.285], [0.04, 0.24], [r * 0.52, 0.1], [r * 0.72, 0.045], [r * 0.6, 0.045], [0, 0.17]], 14), white, [0, y, 0])); }
    world.add(p);
  };
  pine(-0.55, 0.12, 0.98); pine(-0.33, -0.42, 1.25); pine(0.66, -0.18, 1.08); pine(0.6, 0.42, 0.62); pine(-0.72, 0.5, 0.52);
  // The moon: the two discs of the logo, crossing in gold
  const moon = new THREE.Group(); moon.position.set(0.36, 0.72, -0.62); moon.rotation.y = -0.3; world.add(moon); const disc = (c: string, k = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
  const circle = (x: number, y: number): THREE.Shape => { const s = new THREE.Shape(); s.absarc(x, y, 0.15, 0, TAU, false); return s; };
  moon.add(mesh(new THREE.ShapeGeometry(circle(-0.075, 0.04), 40), disc('#ffffff'), [0, 0, 0], false), mesh(new THREE.ShapeGeometry(circle(0.075, -0.04), 40), disc('#dfe7f7'), [0, 0, 0.004], false));
  const lens = new THREE.Shape(), a0 = Math.atan2(-0.04, 0.075), half = Math.acos(0.085 / 0.15); lens.absarc(-0.075, 0.04, 0.15, a0 - half, a0 + half, false); lens.absarc(0.075, -0.04, 0.15, a0 + Math.PI - half, a0 + Math.PI + half, false); moon.add(mesh(new THREE.ShapeGeometry(lens, 30), disc('#e8a21f'), [0, 0, 0.008], false));

  // The snow
  const N = 340, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), lim = R * 0.93; let s = 11; const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
  for (let i = 0; i < N; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.95, y = -0.5 + rnd() * 1.5; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flake = drawn(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const snow = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.07, map: flake, transparent: true, depthWrite: false, color: '#ffffff', toneMapped: false })); world.add(snow);
  let stir = 0.4;

  // The glass: what it reflects, a brighter edge, and the window of the studio
  const ball = new THREE.SphereGeometry(R, 96, 64), front = mesh(ball, glass(1.05), [0, CY, 0], false); front.renderOrder = 5; all.add(front);
  const edge = mesh(new THREE.SphereGeometry(R * 1.002, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#cfe4ff') } }, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;varying vec3 n,v;void main(){float k=pow(1.-max(0.,dot(normalize(n),normalize(v))),3.2);gl_FragColor=vec4(c*k*.75,1.);}' }), [0, CY, 0], false); edge.renderOrder = 6; all.add(edge);

  return {
    group,
    tick(t, dt, move) {
      group.position.y = Math.sin(t * 1.1) * 0.035; stir = Math.max(0.05, Math.min(1.6, stir + move * dt * 5 - stir * dt * 0.42)); glow.scale.setScalar(1 + Math.sin(t * 7) * 0.004);
      for (let i = 0; i < N; i++) {
        const k = i * 3, x = pos[k], y = pos[k + 1], z = pos[k + 2], w = i * 1.7;
        vel[k] += (-z * stir * 2.4 + Math.sin(t * 0.9 + w) * 0.12 - vel[k] * 1.6) * dt; vel[k + 2] += (x * stir * 2.4 + Math.cos(t * 0.8 + w) * 0.12 - vel[k + 2] * 1.6) * dt; vel[k + 1] += (-0.34 + stir * 1.15 * Math.sin(t * 1.7 + w * 3) - vel[k + 1] * 1.8) * dt;
        let nx = x + vel[k] * dt, ny = y + vel[k + 1] * dt, nz = z + vel[k + 2] * dt; const d = Math.hypot(nx, ny, nz); if (d > lim) { nx *= lim / d; ny *= lim / d; nz *= lim / d; }
        const floor = -0.5 - (nx * nx + nz * nz) * 0.24; if (ny < floor) { if (i % 3 || stir > 0.25) { const a = (w * 2.4 + t) % TAU, r = 0.25 + ((i * 7) % 60) / 100; nx = Math.cos(a) * r; nz = Math.sin(a) * r; ny = Math.sqrt(Math.max(0, lim * lim - r * r)) * 0.93; vel[k] = vel[k + 1] = vel[k + 2] = 0; } else ny = floor; }
        pos[k] = nx; pos[k + 1] = ny; pos[k + 2] = nz;
      }
      fg.attributes.position.needsUpdate = true;
    },
    play() { stir = 1.6; },
  };
}
