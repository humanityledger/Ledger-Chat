/**
 * components/gifts/three/craft.ts: the jeweller's part of the gifts (22 Dec 2026): cut stones that flash as they turn,
 * engraved enamel, glints on the metal, sparks, and joining still parts so a phone draws a gift in a few calls.
 */
import * as THREE from 'three';
import { TAU, drawn, ease, mat, type V2 } from './studio';

/** The same numbers every time, so a gift looks the same to everybody. */
export function dice(seed: number): () => number { let s = seed; return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; }; }

/** Joins the still parts of a group that share a material. Parts with something of their own to do stay as they are. */
export function bake<T extends THREE.Object3D>(root: T): T {
  root.updateMatrixWorld(true); const inverse = root.matrixWorld.clone().invert(), sets = new Map<string, THREE.Mesh[]>();
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && !m.children.length) { const k = `${m.material.uuid}|${m.castShadow}|${m.renderOrder}`; sets.set(k, [...(sets.get(k) ?? []), m]); } });
  const n = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const parts of sets.values()) {
    if (parts.length < 2) continue;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
    for (const m of parts) {
      const g = m.geometry, p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, at = pos.length / 3, w = inverse.clone().multiply(m.matrixWorld), flip = w.determinant() < 0; n.getNormalMatrix(w);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(w); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
      const count = g.index ? g.index.count : p.count, id = (i: number): number => at + (g.index ? g.index.getX(i) : i); for (let i = 0; i < count; i += 3) index.push(id(i), id(i + (flip ? 2 : 1)), id(i + (flip ? 1 : 2)));
      g.dispose(); m.removeFromParent();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const one = new THREE.Mesh(g, parts[0].material); one.castShadow = one.receiveShadow = parts[0].castShadow; one.renderOrder = parts[0].renderOrder; root.add(one);
  }
  return root;
}

/** A round brilliant: table, stars, kites, girdle and pavilion. Radius 1, the table looks at +z. */
export function brilliant(): THREE.BufferGeometry {
  const v: number[] = [], ring = (n: number, r: number, z: number, off = 0): THREE.Vector3[] => Array.from({ length: n }, (_, i) => { const a = ((i + off) / n) * TAU; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z); });
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => { v.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); };
  const T = ring(8, 0.56, 0.36), M = ring(8, 0.8, 0.22, 0.5), G = ring(16, 1, 0.03), D = ring(16, 1, -0.03), top = new THREE.Vector3(0, 0, 0.36), end = new THREE.Vector3(0, 0, -0.82);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, h = (i + 7) % 8; tri(top, T[i], T[j]); tri(T[i], M[i], T[j]); tri(T[i], M[h], G[i * 2]); tri(T[i], G[i * 2], M[i]); tri(M[i], G[i * 2], G[i * 2 + 1]); tri(M[i], G[i * 2 + 1], G[(i * 2 + 2) % 16]); }
  for (let i = 0; i < 16; i++) { const j = (i + 1) % 16; tri(G[i], D[i], D[j]); tri(G[i], D[j], G[j]); tri(D[i], end, D[j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}

/** A stone: what it reflects, and inside it the facets of its back, which light up one after another as it turns. */
export function stone(color: string, power = 1, clear = 0): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(color), m = mat(c.clone().multiplyScalar(clear ? 0.5 : 0.35), { roughness: 0.03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gem = { value: c }; sh.uniforms.fire = { value: power };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 gP;varying vec3 gV;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nmat4 gM=modelMatrix;\n#ifdef USE_INSTANCING\ngM=gM*instanceMatrix;\n#endif\ngP=position;gV=(inverse(gM)*vec4(cameraPosition,1.)).xyz-position;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform vec3 gem;uniform float fire;varying vec3 gP;varying vec3 gV;
float gH(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
void main() {`).replace('#include <opaque_fragment>', `vec3 gE=normalize(gV);float gZ=max(.25,abs(gE.z));vec2 gQ=gP.xy-gE.xy/gZ*(.55+gP.z*.5);float gA=atan(gQ.y,gQ.x)/6.28318+.5,gR=length(gQ);
float gK=gR<.3?8.:16.,gI=floor(gA*gK),gJ=floor(min(gR,1.4)*3.4+.25*step(.5,fract(gA*gK*.5)));float gT=(gI+.5)/gK*6.28318;float gN=gH(vec2(gI,gJ));
float gF=.5+.5*sin(gN*6.28318+dot(gE.xy,vec2(cos(gT),sin(gT)))*13.+gJ*1.9);float gS=pow(gF,3.);vec3 gC=mix(gem,vec3(1.),.35+.5*pow(gF,9.));
outgoingLight+=(gem*(.12+.3*gF)+gC*gS*.85+vec3(.5+.5*sin(gN*40.),.5+.5*sin(gN*40.+2.1),.5+.5*sin(gN*40.+4.2))*pow(gF,14.)*.5)*fire;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'stone'; return m;
}

/** Engine turning: the waves a jeweller cuts in the metal before the enamel goes over it. A height map. */
export function engraved(rays = 72, waves = 9, size = 1024): THREE.CanvasTexture {
  const t = drawn(size, size, (c) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, size, size); c.translate(size / 2, size / 2); const R = size * 0.72;
    for (let i = 0; i < rays; i++) for (const [off, tone, w] of [[0, '#f4f4f4', 0.36], [0.5, '#1c1c1c', 0.36]] as const) {
      c.strokeStyle = tone; c.beginPath(); let px = 0, py = 0;
      for (let k = 0; k <= 160; k++) { const r = (k / 160) * R, a = ((i + off) / rays) * TAU + Math.sin((r / R) * TAU * waves) * 0.034 * (1 + (R * 0.12) / (r + R * 0.12)), x = Math.cos(a) * r, y = Math.sin(a) * r; if (k) { c.lineWidth = Math.max(0.5, ((TAU * r) / rays) * w); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); } px = x; py = y; }
    }
  }, false); t.anisotropy = 8; return t;
}
/** Lays a drawing flat over x and y, as wide as `w`. */
export function flatUV(g: THREE.BufferGeometry, w: number, cx = 0, cy = 0): THREE.BufferGeometry { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - cx) / w + 0.5; uv[i * 2 + 1] = (p.getY(i) - cy) / w + 0.5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }

/* Light that is not on the objects: glints and sparks */
let star: THREE.CanvasTexture | null = null;
const starMap = (): THREE.CanvasTexture => (star ??= drawn(128, 128, (c) => {
  c.translate(64, 64); const g = c.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128);
  for (const [a, l, w] of [[0, 62, 3.4], [Math.PI / 2, 62, 3.4], [Math.PI / 4, 26, 2.2], [-Math.PI / 4, 26, 2.2]] as const) { c.save(); c.rotate(a); const q = c.createLinearGradient(-l, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -w * 0.25, 0, -w); c.quadraticCurveTo(0, -w * 0.25, l, 0); c.quadraticCurveTo(0, w * 0.25, 0, w); c.quadraticCurveTo(0, w * 0.25, -l, 0); c.fill(); c.restore(); }
}));
export interface Glints { tick: (t: number, more?: number) => void }
/** Points of light that come and go on the metal. Each hides behind the gift when it is behind it. */
export function glints(parent: THREE.Object3D, at: readonly (readonly [number, number, number])[], size = 0.42, color = '#fff6dc'): Glints {
  const all = at.map((p, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starMap(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.position.set(...p); s.renderOrder = 8; s.userData = { k: i * 2.399, w: 3.1 + ((i * 37) % 10) * 0.33 }; parent.add(s); return s; });
  return { tick(t, more = 0) { for (const s of all) { const { k, w } = s.userData as { k: number; w: number }, u = ((t + k * 1.7) % w) / w, on = Math.max(u < 0.24 ? Math.sin((u / 0.24) * Math.PI) ** 2 : 0, more * (0.55 + 0.45 * Math.sin(t * 9 + k))); s.visible = on > 0.02; s.scale.setScalar(size * on); s.material.rotation = k + t * 0.25; s.material.opacity = Math.min(1, on * 1.2); } } };
}
export interface Sparks { points: THREE.Points; fire: (n: number, from: (i: number, r: () => number) => { p: V2 | readonly [number, number, number]; v: readonly [number, number, number]; life: number }) => void; tick: (dt: number, pull?: number, drag?: number) => void }
/** Sparks thrown from a point: they fly, slow down and go out. */
export function sparks(count: number, color: string, size = 0.13, additive = true): Sparks {
  const pos = new Float32Array(count * 3), look = new Float32Array(count * 2), v = new Float32Array(count * 3), age = new Float32Array(count).fill(9), life = new Float32Array(count).fill(1), rnd = dice(23); let next = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 2)); for (let i = 0; i < count; i++) look[i * 2 + 1] = 0.5 + rnd();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: starMap() }, c: { value: new THREE.Color(color) }, size: { value: size } },
    vertexShader: 'attribute vec2 look;uniform float size;varying float k;void main(){k=look.x;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=k<=0.?0.:size*look.y*(.4+.6*k)*projectionMatrix[1][1]*viewport()/-p.z;}'.replace('viewport()', 'uH').replace('uniform float size;', 'uniform float size,uH;'),
    fragmentShader: 'uniform sampler2D map;uniform vec3 c;varying float k;void main(){float a=texture2D(map,gl_PointCoord).r;gl_FragColor=vec4(mix(c,vec3(1.),a*a*.7),a*min(1.,k*1.6));\n#include <colorspace_fragment>\n}' });
  m.uniforms.uH = { value: 600 }; const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 7; points.visible = false; const wh = new THREE.Vector2(); points.onBeforeRender = (r) => { r.getDrawingBufferSize(wh); m.uniforms.uH.value = wh.y / 2; };
  return {
    points,
    fire(n, from) { points.visible = true; for (let q = 0; q < n; q++) { const i = next; next = (next + 1) % count; const s = from(q, rnd); pos[i * 3] = s.p[0]; pos[i * 3 + 1] = s.p[1]; pos[i * 3 + 2] = s.p[2] ?? 0; v[i * 3] = s.v[0]; v[i * 3 + 1] = s.v[1]; v[i * 3 + 2] = s.v[2]; age[i] = 0; life[i] = s.life; } },
    tick(dt, pull = 0.9, drag = 1.5) { if (!points.visible) return; let some = false; const slow = Math.exp(-drag * dt); for (let i = 0; i < count; i++) { age[i] += dt; const k = 1 - age[i] / life[i]; look[i * 2] = Math.max(0, k); if (k <= 0) continue; some = true; for (let j = 0; j < 3; j++) { v[i * 3 + j] *= slow; if (j === 1) v[i * 3 + 1] -= pull * dt; pos[i * 3 + j] += v[i * 3 + j] * dt; } } g.attributes.position.needsUpdate = true; g.attributes.look.needsUpdate = true; points.visible = some; },
  };
}
/** Slow rays behind the rarest ones. */
export function halo(color: string, size = 5.4): { mesh: THREE.Mesh; tick: (t: number, k: number) => void } {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, t: { value: 0 }, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k,t;uniform vec3 c;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x);float w=.5+.5*sin(a*9.+t*.35)*sin(a*5.-t*.22);float f=(exp(-r*r*5.)*.42+w*w*exp(-r*2.4)*.75)*smoothstep(1.,.45,r);gl_FragColor=vec4(c*f*k,1.);}' });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m); o.renderOrder = -3; return { mesh: o, tick(t, k) { m.uniforms.t.value = t; m.uniforms.k.value = k; } };
}
/** From 0 to 1 between two moments, smoothly. */
export const step = (t: number, from: number, to: number): number => ease((t - from) / (to - from));
/** Up between a and b, still, and down between c and d. */
export const hold = (t: number, a: number, b: number, c: number, d: number): number => step(t, a, b) * (1 - step(t, c, d));

/** A shape filled out like a cushion, by how far each point is from its edge: flat on top, round at the rim, no folds. */
export function puff(shape: THREE.Shape, depth: number, rimWidth: number, o: { n?: number; soft?: number; uv?: number; center?: V2 } = {}): THREE.BufferGeometry {
  const edge = shape.getSpacedPoints(220).slice(0, 220), box = new THREE.Box2().setFromPoints(edge), n = o.n ?? 96, w = box.max.x - box.min.x, h = box.max.y - box.min.y, s = Math.max(w, h) / n, nx = Math.ceil(w / s) + 3, ny = Math.ceil(h / s) + 3;
  const X = new Float32Array(nx * ny), Y = new Float32Array(nx * ny), D = new Float32Array(nx * ny), inside = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = box.min.x + (i - 1) * s, y = box.min.y + (j - 1) * s; let best = 1e9, bx = x, by = y, odd = false;
    for (let a = 0, b = edge.length - 1; a < edge.length; b = a++) {
      const p = edge[a], q = edge[b]; if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) odd = !odd;
      const dx = q.x - p.x, dy = q.y - p.y, u = Math.min(1, Math.max(0, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1))), cx = p.x + dx * u, cy = p.y + dy * u, d = (x - cx) ** 2 + (y - cy) ** 2; if (d < best) { best = d; bx = cx; by = cy; }
    }
    inside[k] = odd ? 1 : 0; X[k] = odd ? x : bx; Y[k] = odd ? y : by; D[k] = odd ? Math.sqrt(best) : 0;
  }
  for (let r = 0; r < (o.soft ?? 7); r++) { const C = D.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (inside[k] && C[k] > s * 1.5) D[k] = (C[k] * 2 + C[k - 1] + C[k + 1] + C[k - nx] + C[k + nx]) / 6; } }
  const id = new Int32Array(nx * ny).fill(-1), v: number[] = [], uv: number[] = [], index: number[] = [], [cx, cy] = o.center ?? [0, 0], U = o.uv ?? 1; let m = 0;
  const put = (k: number): number => { if (id[k] < 0) { id[k] = m++; const q = 1 - Math.min(1, D[k] / rimWidth); v.push(X[k], Y[k], (depth / 2) * Math.sqrt(1 - q * q)); uv.push((X[k] - cx) / U + 0.5, (Y[k] - cy) / U + 0.5); } return id[k]; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (inside[a] + inside[b] + inside[c] + inside[d] === 0) continue; index.push(put(a), put(b), put(d), put(a), put(d), put(c)); }
  const half = index.length; for (let i = 0; i < m; i++) { v.push(v[i * 3], v[i * 3 + 1], -v[i * 3 + 2]); uv.push(uv[i * 2], uv[i * 2 + 1]); } for (let i = 0; i < half; i += 3) index.push(index[i] + m, index[i + 2] + m, index[i + 1] + m);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A closed line as two twisted gold wires. */
export function rope(line: readonly THREE.Vector3[], r: number, turns: number, m: THREE.Material): THREE.Group {
  const g = new THREE.Group(), path = new THREE.CatmullRomCurve3([...line], true, 'centripetal'), n = Math.min(1100, turns * 9), pts = path.getSpacedPoints(n), z = new THREE.Vector3(0, 0, 1), side = new THREE.Vector3();
  for (const off of [0, Math.PI]) { const p: THREE.Vector3[] = []; for (let i = 0; i < n; i++) { side.subVectors(pts[(i + 1) % n], pts[(i + n - 1) % n]).normalize().cross(z); const a = (i / n) * TAU * turns + off; p.push(pts[i].clone().addScaledVector(side, Math.cos(a) * r * 0.52).addScaledVector(z, Math.sin(a) * r * 0.52)); } const q = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'centripetal'), n, r * 0.58, 6, true), m); q.castShadow = q.receiveShadow = true; g.add(q); }
  return g;
}
/** Small stones in a row, front and back. */
export function pave(line: readonly THREE.Vector3[], gap: number, r: number, lift: number, m: THREE.Material, back = true): THREE.InstancedMesh {
  const path = new THREE.CatmullRomCurve3([...line], true, 'centripetal'), n = Math.floor(path.getLength() / gap), pts = path.getSpacedPoints(n).slice(0, n), all = new THREE.InstancedMesh(brilliant(), m, n * (back ? 2 : 1)), o = new THREE.Object3D(); o.scale.setScalar(r);
  pts.forEach((p, i) => { o.position.set(p.x, p.y, p.z + lift); o.rotation.set(0, 0, i * 1.3); o.updateMatrix(); all.setMatrixAt(i, o.matrix); if (back) { o.position.z = p.z - lift; o.rotation.set(Math.PI, 0, i * 1.3); o.updateMatrix(); all.setMatrixAt(n + i, o.matrix); } }); all.frustumCulled = false; return all;
}
