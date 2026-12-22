/** The box every gift arrives in, and what flies out of it when it is opened. */
import * as THREE from 'three';
import { TAU, ease, lacquer, mat, mesh, metal, solid, rounded, type V2 } from './studio';

/** A ribbon that follows a line drawn from the side. */
function strip(line: readonly V2[], width: number): THREE.BufferGeometry {
  const v: number[] = [], index: number[] = [], thick = 0.012, m = 7;
  line.forEach(([x, y], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, taper = Math.min(1, 0.45 + 2.2 * Math.min(i, line.length - 1 - i) / line.length);
    for (const s of [1, -1]) for (let j = 0; j < m; j++) { const u = j / (m - 1) - 0.5, dip = (0.25 - u * u) * 0.09; v.push(x + nx * (s * thick + dip), y + ny * (s * thick + dip), u * width * taper); }
  });
  for (let i = 0; i < line.length - 1; i++) for (const s of [0, 1]) for (let j = 0; j < m - 1; j++) { const a = (i * 2 + s) * m + j, b = a + 1, c = ((i + 1) * 2 + s) * m + j, d = c + 1; if (s) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

export interface Box { group: THREE.Group; /** It stays still while the gift turns. */ glow: THREE.Mesh; /** since: seconds from the touch that opens it, or -1 while it waits. */ tick: (t: number, dt: number, since: number) => void }

export function giftBox(o: { paper: string; ribbon: string; metal: string; symbol: THREE.Texture }): Box {
  const group = new THREE.Group(), all = new THREE.Group(); group.add(all); const S = 1.12;
  const print = o.symbol.clone(); print.wrapS = print.wrapT = THREE.RepeatWrapping; print.needsUpdate = true;
  const paper = lacquer(o.paper, { roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.2 }), gold = metal(o.metal, 0.2), satin = mat(o.ribbon, { roughness: 0.34, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide });
  const cube = (w: number, h: number, d: number): THREE.BufferGeometry => { const g = solid(rounded(w, d, 0.07), h, 0.045, { segments: 6 }); g.rotateX(Math.PI / 2); return g; };
  const body = new THREE.Group(); all.add(body); body.add(mesh(cube(S * 2, 1.62, S * 2), paper, [0, -0.52, 0]));
  // The pattern printed on the sides
  const ink = new THREE.MeshBasicMaterial({ map: print, color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false }); print.repeat.set(4, 3);
  for (let i = 0; i < 4; i++) { const q = mesh(new THREE.PlaneGeometry(S * 2 - 0.16, 1.4), ink, [0, 0, 0], false), a = (i * Math.PI) / 2; q.position.set(Math.sin(a) * (S + 0.003), -0.55, Math.cos(a) * (S + 0.003)); q.rotation.y = a; body.add(q); }
  for (const w of [[0.34, S * 2 + 0.03], [S * 2 + 0.03, 0.34]] as const) body.add(mesh(cube(w[0], 1.63, w[1]), satin, [0, -0.515, 0]));
  const lid = new THREE.Group(); lid.position.y = 0.42; group.add(lid); lid.add(mesh(cube(S * 2 + 0.18, 0.4, S * 2 + 0.18), paper)); for (const w of [[0.36, S * 2 + 0.21], [S * 2 + 0.21, 0.36]] as const) lid.add(mesh(cube(w[0], 0.42, w[1]), satin));
  // The bow
  const loop = (r: number, w: number): THREE.BufferGeometry => { const p: V2[] = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * TAU, k = Math.sin(u * Math.PI); p.push([r * (0.02 + k * 0.98) * (0.55 + 0.45 * Math.sin(u * Math.PI)), Math.sin(a) * -r * 0.36 * k + k * r * 0.34]); } return strip(p, w); };
  const bow = new THREE.Group(); bow.position.y = 0.23; lid.add(bow); for (let i = 0; i < 4; i++) { const q = mesh(loop(0.98 - (i % 2) * 0.14, 0.34), satin); q.rotation.y = (i * Math.PI) / 2 + Math.PI / 4; bow.add(q); } for (let i = 0; i < 4; i++) { const q = mesh(loop(0.62, 0.3), satin, [0, 0.07, 0]); q.rotation.y = (i * Math.PI) / 2; q.rotation.z = 0.35; bow.add(q); }
  for (const a of [0.5, 2.75]) { const q = mesh(strip(Array.from({ length: 24 }, (_, i): V2 => { const u = i / 23; return [u * 1.12, 0.05 + Math.sin(u * 5.2) * 0.07 - u * u * 0.04]; }), 0.24), satin); q.rotation.y = a; bow.add(q); }
  bow.add(mesh(new THREE.SphereGeometry(0.15, 28, 20).scale(1.15, 0.8, 1.15), gold, [0, 0.13, 0]));

  // Light and confetti
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ /* Not marked transparent, so it is drawn before the gift and never over it. */ depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(o.metal) } }, vertexShader: 'varying vec2 q;void main(){q=position.xy/4.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k,t;uniform vec3 c;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x);float rays=.55+.45*sin(a*11.+t*.9)*sin(a*7.-t*.6);float f=(exp(-r*r*7.)*1.15+rays*exp(-r*2.6)*.75)*smoothstep(1.,.55,r);gl_FragColor=vec4(mix(c,vec3(1.),.45)*f*k,1.);}' })); glow.position.z = -1.4; glow.renderOrder = -3;
  const N = 110, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35, metalness: 0.4, alphaMap: o.symbol, alphaTest: 0.5 }), N), at = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() })), d = new THREE.Object3D(); bits.frustumCulled = false; bits.visible = false; group.add(bits); let s = 3; const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
  const tones = [o.metal, o.ribbon, '#ffffff', o.paper].map((c) => new THREE.Color(c)); for (let i = 0; i < N; i++) bits.setColorAt(i, tones[i % 4]);
  let burst = false;
  return {
    group, glow,
    tick(t, dt, since) {
      if (since < 0) { // waiting: it breathes, and now and then something moves inside
        const w = t % 2.6, hop = w < 0.62 ? Math.sin((w / 0.62) * Math.PI) : 0; all.position.y = 0.12 + hop * 0.11; all.rotation.z = w < 0.62 ? Math.sin(w * 32) * 0.055 * hop : 0; lid.position.set(-all.rotation.z * 0.42, all.position.y + 0.42 + hop * 0.055, 0); lid.rotation.z = all.rotation.z + Math.sin(w * 26) * 0.03 * hop; return;
      }
      const wind = Math.min(1, since / 0.34), fly = Math.max(0, since - 0.34), gone = ease((since - 0.62) / 0.55); all.rotation.z = Math.sin(since * 50) * 0.04 * (1 - Math.min(1, fly * 6)); const squash = Math.sin(wind * Math.PI) * 0.16; body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5); all.position.y = 0.12 - squash * 0.4 - gone * 3.2; all.scale.setScalar(Math.max(0.001, 1 - gone)); all.visible = gone < 1;
      lid.position.set(fly * 1.9, 0.54 - squash * 1.5 + fly * 8.5, fly * 1.2); lid.visible = fly < 1.1; lid.rotation.set(fly * 2.4, fly * 1.5, -fly * 3.2);
      if (fly > 0 && !burst) { burst = true; bits.visible = true; for (const q of at) { const a = rnd() * TAU, r = 0.4 + rnd() * 2.7; q.p.set(Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3); q.v.set(Math.cos(a) * r, 3.4 + rnd() * 3.6, Math.sin(a) * r * 0.8 + 0.5); q.r.set(rnd() * 6, rnd() * 6, rnd() * 6); q.w.set(rnd() * 9 - 4.5, rnd() * 9 - 4.5, rnd() * 6 - 3); } }
      if (burst) at.forEach((q, i) => { q.v.y -= 5.4 * dt; q.v.multiplyScalar(1 - 1.15 * dt); q.p.addScaledVector(q.v, dt); q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt; d.position.copy(q.p); d.rotation.copy(q.r); d.scale.setScalar(Math.max(0, 1 - Math.max(0, since - 2.4) / 1.2) * (0.6 + (i % 5) * 0.17)); d.updateMatrix(); bits.setMatrixAt(i, d.matrix); }); bits.instanceMatrix.needsUpdate = true; if (since > 3.7) bits.visible = false;
      const u = glow.material.uniforms; u.t.value = t; u.k.value = fly <= 0 ? 0 : Math.min(1, fly * 5) * (since < 1.3 ? 1 : Math.max(0.0, 1 - (since - 1.3) / 2.2));
    },
  };
}
