/**
 * First snow: a glass globe with a lit cabin, a snowman and a present at the door. Turning it stirs the snow; touched,
 * it shakes, a storm rises and the northern lights come out.
 */
import * as THREE from 'three';
import { bake, dice, glints, halo, pave, stone } from './craft';
import { TAU, drawn, glass, lacquer, logoShapes, mat, mesh, metal, rounded, solid, tube, turned, type Finish, type Piece } from './studio';

export function globe(f: Finish, rank = 0): Piece {
  const group = new THREE.Group(), all = new THREE.Group(); all.position.y = 0.1; group.add(all);
  const R = 1.3, CY = 0.42, gold = metal(f.metal, 0.16), wood = lacquer(f.main);
  // The foot, turned as on a lathe
  all.add(mesh(turned([[0, -1.62], [1.2, -1.62], [1.27, -1.57], [1.27, -1.46], [1.2, -1.4], [1.16, -1.36], [1.12, -1.2], [1.08, -1.04], [1.06, -0.92], [1.0, -0.8], [0.9, -0.74], [0, -0.74]], 96), wood));
  for (const [r, y, t] of [[1.2, -1.385, 0.034], [1.075, -0.9, 0.03], [0.985, -0.775, 0.045]] as const) { const ring = mesh(new THREE.TorusGeometry(r, t, 14, 96), gold, [0, y, 0]); ring.rotation.x = Math.PI / 2; all.add(ring); }
  const trim = new THREE.Group(); all.add(trim); for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU; if (Math.abs(Math.atan2(Math.sin(a - TAU / 4), Math.cos(a - TAU / 4))) < 0.42) continue; trim.add(mesh(new THREE.SphereGeometry(0.026, 10, 8), gold, [Math.cos(a) * 1.115, -1.17, Math.sin(a) * 1.115])); }
  if (rank >= 3) { const row = Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos((i / 60) * TAU) * 1.03, Math.sin((i / 60) * TAU) * 1.03, 0)), small = pave(row, 0.1, 0.044, 0, stone('#ffffff', 0.95, 1), false); small.rotation.x = -Math.PI / 2; small.position.y = -0.752; all.add(small); const lip = mesh(new THREE.TorusGeometry(1.03, 0.055, 10, 96), gold, [0, -0.815, 0]); lip.rotation.x = Math.PI / 2; trim.add(lip); }
  // From the fifth finish, gold leaves hold the glass
  if (rank >= 4) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16, arc = Array.from({ length: 14 }, (_, k) => { const q = -1.02 + (k / 13) * 0.62, r = (R + 0.035) * Math.cos(q); return new THREE.Vector3(Math.cos(a) * r, CY + (R + 0.035) * Math.sin(q), Math.sin(a) * r); }); trim.add(mesh(tube(arc, 0.026, false, 30), gold)); const e = arc[13]; trim.add(mesh(new THREE.SphereGeometry(0.052, 14, 10), gold, [e.x, e.y, e.z])); for (const s of [-1, 1]) { const b = a + s * 0.14, g = mesh(new THREE.SphereGeometry(0.1, 14, 10).scale(0.32, 1, 0.2), gold, [Math.cos(b) * R * 0.77, CY - R * 0.63, Math.sin(b) * R * 0.77]); g.rotation.set(0, -b + Math.PI / 2, s * 0.5); trim.add(g); } }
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
  const forest = new THREE.Group(), green = mat(f.glow, { roughness: 0.75 }); world.add(forest);
  const pine = (x: number, z: number, s: number): void => {
    const p = new THREE.Group(); p.position.set(x, -0.62, z); p.scale.setScalar(s); p.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 8), dark, [0, 0.08, 0]));
    for (let i = 0; i < 4; i++) { const r = 0.3 - i * 0.062, y = 0.27 + i * 0.17; p.add(mesh(turned([[0, 0.26], [0.03, 0.22], [r * 0.6, 0.06], [r, -0.05], [r * 0.93, -0.075], [0, -0.02]], 20), green, [0, y, 0])); p.add(mesh(turned([[0, 0.285], [0.04, 0.24], [r * 0.52, 0.1], [r * 0.72, 0.045], [r * 0.6, 0.045], [0, 0.17]], 14), white, [0, y, 0])); }
    forest.add(p);
  };
  pine(-0.55, 0.12, 0.98); pine(-0.33, -0.42, 1.25); pine(0.66, -0.18, 1.08); pine(0.6, 0.42, 0.62); pine(-0.72, 0.5, 0.52); bake(forest);
  // The moon and its haze
  const moon = new THREE.Group(); moon.position.set(0.42, 0.66, -0.66); world.add(moon); const haze = drawn(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(255,246,222,.8)'); g.addColorStop(0.3, 'rgba(255,240,205,.28)'); g.addColorStop(1, 'rgba(255,240,205,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const face = drawn(128, 128, (c) => { const g = c.createRadialGradient(50, 46, 8, 64, 64, 64); g.addColorStop(0, '#fffdf4'); g.addColorStop(1, '#f1dfb4'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(196,170,120,.34)'; for (const [x, y, r] of [[44, 50, 11], [80, 40, 7], [76, 80, 13], [42, 88, 8], [98, 66, 6]] as const) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } });
  const glowMoon = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glowMoon.scale.setScalar(0.85); moon.add(glowMoon, mesh(new THREE.CircleGeometry(0.16, 48), new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), [0, 0, 0.01], false));
  // Northern lights, on the inside of the glass
  const north = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, a: { value: new THREE.Color('#5dffc3') }, b: { value: new THREE.Color(f.detail).lerp(new THREE.Color('#a06bff'), 0.55) } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t,k;uniform vec3 a,b;varying vec2 q;void main(){float x=q.x*26.,w=.52+.09*sin(x*.55+t*.5)+.05*sin(x*1.3-t*.8);float h=(q.y-w)/.3;float s=.55+.45*sin(x*5.+sin(x*1.7+t)*2.+t*1.2);float f=smoothstep(0.,.06,h)*exp(-h*3.2)*s*step(0.,h);gl_FragColor=vec4(mix(a,b,clamp(h*1.5,0.,1.))*f*k*1.25,1.);}' });
  world.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.975, 64, 40), north));

  // Who waits outside
  const man = new THREE.Group(); man.position.set(-0.3, -0.62, 0.72); man.rotation.y = 0.28; world.add(man); const coal = mat('#17181c', { roughness: 0.5 }), wool = mat(rank === 5 ? '#c4202f' : f.main, { roughness: 0.8, sheen: 1 });
  man.add(mesh(new THREE.SphereGeometry(0.15, 30, 22), white, [0, 0.13, 0]), mesh(new THREE.SphereGeometry(0.105, 28, 20), white, [0, 0.335, 0])); const scarf = mesh(new THREE.TorusGeometry(0.085, 0.028, 12, 30), wool, [0, 0.252, 0]); scarf.rotation.x = Math.PI / 2; const tail = mesh(solid(rounded(0.05, 0.13, 0.015), 0.025, 0.008), wool, [0.06, 0.18, 0.115]); tail.rotation.set(-0.2, 0, 0.2); man.add(scarf, tail);
  for (const [x, y, z, r] of [[-0.036, 0.36, 0.095, 0.013], [0.036, 0.36, 0.095, 0.013], [0, 0.18, 0.143, 0.014], [0, 0.115, 0.15, 0.014]] as const) man.add(mesh(new THREE.SphereGeometry(r, 10, 8), coal, [x, y, z])); const nose = mesh(new THREE.ConeGeometry(0.018, 0.085, 12), mat('#ff8a2b'), [0, 0.33, 0.14]); nose.rotation.x = Math.PI / 2; man.add(nose);
  man.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 28), coal, [0, 0.425, 0]), mesh(new THREE.CylinderGeometry(0.063, 0.069, 0.11, 28), coal, [0, 0.485, 0]), mesh(new THREE.CylinderGeometry(0.0705, 0.0705, 0.022, 28), wool, [0, 0.446, 0])); for (const k of [-1, 1]) { const arm = mesh(new THREE.CylinderGeometry(0.007, 0.01, 0.17, 6), dark, [k * 0.185, 0.2, 0.02]); arm.rotation.z = -k * 1.05; man.add(arm); } bake(man);
  const parcel = new THREE.Group(); parcel.position.set(0.36, -0.55, 0.66); parcel.rotation.y = 0.5; world.add(parcel); parcel.add(mesh(solid(rounded(0.17, 0.13, 0.012), 0.17, 0.01), wool, [0, 0.03, 0]), mesh(new THREE.BoxGeometry(0.034, 0.134, 0.174), gold, [0, 0.03, 0]), mesh(new THREE.BoxGeometry(0.174, 0.134, 0.034), gold, [0, 0.03, 0])); for (const k of [-1, 1]) { const q = mesh(new THREE.TorusGeometry(0.032, 0.011, 8, 20), gold, [k * 0.032, 0.118, 0]); q.rotation.z = k * 0.4; parcel.add(q); } bake(parcel);
  const still = [glow, side]; for (const q of still) q.removeFromParent(); bake(cabin); cabin.add(...still); bake(trim);
  const puffs = Array.from({ length: 6 }, () => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, color: '#dfe6f4', transparent: true, depthWrite: false, toneMapped: false })); world.add(q); return q; });

  // The snow
  const N = 460, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), lim = R * 0.93, rnd = dice(11);
  for (let i = 0; i < N; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.95, y = -0.5 + rnd() * 1.5; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flake = drawn(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const snow = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.082, map: flake, transparent: true, depthWrite: false, color: rank === 5 ? '#ffe9b0' : '#ffffff', toneMapped: false })); world.add(snow);
  let stir = 0.4;

  // The glass: what it reflects, a brighter edge, and the window of the studio
  const ball = new THREE.SphereGeometry(R, 96, 64), front = mesh(ball, glass(0.4), [0, CY, 0], false); front.renderOrder = 5; all.add(front);
  const edge = mesh(new THREE.SphereGeometry(R * 1.002, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#cfe4ff') } }, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;varying vec3 n,v;void main(){float k=pow(1.-max(0.,dot(normalize(n),normalize(v))),3.2);gl_FragColor=vec4(c*k*.5,1.);}' }), [0, CY, 0], false); edge.renderOrder = 6; all.add(edge);

  const shine = glints(all, [[0.72, -1.36, 0.98], [-0.95, -0.74, 0.52], [-0.62, CY + 0.95, 0.72]], 0.4), rays = rank >= 5 ? halo(f.metal, 6.4) : null; if (rays) { rays.mesh.position.set(0, 0.3, -1.7); group.add(rays.mesh); }
  let since = -1;
  return {
    group,
    tick(t, dt, move) {
      if (since >= 0) { since += dt; if (since > 7) since = -1; } const shake = since >= 0 ? Math.exp(-since * 2.4) * Math.min(1, since * 12) : 0, dusk = since < 0 ? 0 : Math.min(1, since * 1.4) * Math.min(1, (7 - since) / 1.8);
      all.rotation.z = Math.sin(since * 21) * 0.15 * shake; all.position.set(Math.sin(since * 21 + 0.6) * 0.09 * shake, 0.1 + Math.abs(Math.sin(since * 21)) * 0.07 * shake, 0); north.uniforms.t.value = t; north.uniforms.k.value = 0.16 + dusk * 0.95; lamp.intensity = 1.7 + dusk * 1.6; shine.tick(t, shake); rays?.tick(t, 0.75 + dusk * 0.4);
      puffs.forEach((q, i) => { const u = (t * 0.17 + i / puffs.length) % 1; q.position.set(0.3 + Math.sin(u * 5 + i) * 0.03 + u * 0.11, 0.46 + u * 0.5, 0.05 - u * 0.05); q.scale.setScalar(0.07 + u * 0.24); (q.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.42; });
      group.position.y = Math.sin(t * 1.1) * 0.035; (snow.material as THREE.PointsMaterial).size = 0.082 + dusk * 0.035; stir = Math.max(0.05, Math.min(1.6, stir + move * dt * 5 - stir * dt * 0.42)); glow.scale.setScalar(1 + Math.sin(t * 7) * 0.004);
      for (let i = 0; i < N; i++) {
        const k = i * 3, x = pos[k], y = pos[k + 1], z = pos[k + 2], w = i * 1.7;
        vel[k] += (-z * stir * 2.4 + Math.sin(t * 0.9 + w) * 0.12 - vel[k] * 1.6) * dt; vel[k + 2] += (x * stir * 2.4 + Math.cos(t * 0.8 + w) * 0.12 - vel[k + 2] * 1.6) * dt; vel[k + 1] += (-0.34 + stir * 1.15 * Math.sin(t * 1.7 + w * 3) - vel[k + 1] * 1.8) * dt;
        let nx = x + vel[k] * dt, ny = y + vel[k + 1] * dt, nz = z + vel[k + 2] * dt; const d = Math.hypot(nx, ny, nz); if (d > lim) { nx *= lim / d; ny *= lim / d; nz *= lim / d; }
        const floor = -0.5 - (nx * nx + nz * nz) * 0.24; if (ny < floor) { if (i % 3 || stir > 0.25) { const a = (w * 2.4 + t) % TAU, r = 0.25 + ((i * 7) % 60) / 100; nx = Math.cos(a) * r; nz = Math.sin(a) * r; ny = Math.sqrt(Math.max(0, lim * lim - r * r)) * 0.93; vel[k] = vel[k + 1] = vel[k + 2] = 0; } else ny = floor; }
        pos[k] = nx; pos[k + 1] = ny; pos[k + 2] = nz;
      }
      fg.attributes.position.needsUpdate = true;
    },
    play() { if (since < 0) since = 0; stir = 1.6; },
  };
}
