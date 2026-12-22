/**
 * components/gifts/three/studio.ts: the light, the materials and the shapes the five gifts share
 * (docs/gifts/README.md, 22 Dec 2026). Everything is modelled in code: no files are downloaded.
 */
import * as THREE from 'three';

export type V2 = readonly [number, number];
export interface Piece {
  group: THREE.Group;
  /** t: seconds; dt: since the last frame; move: how fast the person is turning it, 0 to 1. */
  tick: (t: number, dt: number, move: number) => void;
  /** What it does when it is touched. */
  play: () => void;
}
export interface Finish { name: string; main: string; second: string; detail: string; metal: string; glow: string }

export const TAU = Math.PI * 2;
export const ease = (x: number): number => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
export const back = (x: number): number => { const k = Math.min(1, Math.max(0, x)) - 1; return 1 + 2.2 * k * k * k + 1.2 * k * k; };

/** A photographer's studio as light: big soft boxes around a grey room. */
export function studioLight(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  const box = (w: number, h: number, x: number, y: number, z: number, power: number, color: string): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float k=p.y*.5+.5;gl_FragColor=vec4(mix(vec3(.2,.155,.13),vec3(.66,.7,.8),smoothstep(0.,1.,k)),1.);}',
  })));
  box(7, 5, -6, 6, 6, 9, '#fff3e2'); box(2.2, 9, 8, 2, 2, 11, '#e8f0ff'); box(8, 8, 0, 11, -1, 4.5, '#ffffff'); box(1.4, 7, -9, 0, -4, 7, '#ffd9b0');
  box(5, 1.2, 3, -3, 9, 1.6, '#ffe8c8'); box(3, 3, 5, 7, -8, 6, '#ffffff'); box(1, 1, 1.5, 4, 9, 26, '#ffffff'); box(9, 3.4, -1.5, 1.6, 13, 0.9, '#fff0d8');
  const pm = new THREE.PMREMGenerator(renderer); const t = pm.fromScene(s, 0.012).texture; pm.dispose();
  s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return t;
}

/* Materials */
type Phys = THREE.MeshPhysicalMaterialParameters;
export const mat = (color: THREE.ColorRepresentation, o: Phys = {}): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, metalness: 0, ...o });
export const metal = (color: string, rough = 0.2): THREE.MeshPhysicalMaterial => mat(new THREE.Color(color).lerp(new THREE.Color('#ffd98a'), 0.22).getStyle(), { metalness: 1, roughness: rough, envMapIntensity: 1.38, clearcoat: 0.3, clearcoatRoughness: 0.15 });
export const lacquer = (color: string, o: Phys = {}): THREE.MeshPhysicalMaterial => mat(color, { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, ...o });
/** Only the reflections of clean glass, added over what is behind. */
export const glass = (power = 1): THREE.MeshPhysicalMaterial => mat('#000000', { roughness: 0.015, envMapIntensity: power, clearcoat: 1, clearcoatRoughness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
/** Light that leaves the edges, as in a gem or through a thin wax. */
export function rim<T extends THREE.Material>(m: T, color: string, power = 0.6, edge = 2.6): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = { value: new THREE.Color(color).multiplyScalar(power) }; sh.uniforms.rimEdge = { value: edge };
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 rimColor;uniform float rimEdge;\nvoid main() {')
      .replace('#include <opaque_fragment>', 'outgoingLight += rimColor * pow(1. - saturate(dot(normalize(vViewPosition), normal)), rimEdge);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `rim`; return m;
}

/** A canvas as a texture. */
export function drawn(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, color = true): THREE.CanvasTexture {
  const el = document.createElement('canvas'); el.width = w; el.height = h; paint(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** The grain of good paper, as a height map. Always the same. */
export function grain(size = 256, soft = 1): THREE.CanvasTexture {
  const t = drawn(size, size, (c) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, size, size); let s = 7;
    const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
    for (let i = 0; i < size * 26; i++) { const v = rnd() > 0.5 ? 255 : 0; c.strokeStyle = `rgba(${v},${v},${v},${0.05 + rnd() * 0.06})`; c.lineWidth = 0.6 + rnd(); const x = rnd() * size, y = rnd() * size, a = rnd() * TAU, l = 2 + rnd() * 9 * soft; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* Shapes */
export function polygon(points: readonly V2[], radius: number | readonly number[]): THREE.Shape {
  const s = new THREE.Shape(), n = points.length;
  points.forEach((p, i) => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n], r = typeof radius === 'number' ? radius : radius[i];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]), ka = Math.min(r / da, 0.5), kb = Math.min(r / db, 0.5);
    const from: V2 = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka], to: V2 = [p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb];
    if (i) s.lineTo(...from); else s.moveTo(...from);
    s.quadraticCurveTo(p[0], p[1], to[0], to[1]);
  });
  s.closePath(); return s;
}
export function rounded(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape(), x = cx - w / 2, y = cy - h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s;
}
/** A solid with soft edges, centred in depth. */
export function solid(shape: THREE.Shape | THREE.Shape[], depth: number, bevel: number, o: { segments?: number; curve?: number } = {}): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: o.segments ?? 5, curveSegments: o.curve ?? 24 });
  g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
}
/** A profile turned around its axis. It must go up for its faces to look outwards. */
export const turned = (points: readonly V2[], segments = 72): THREE.LatheGeometry => new THREE.LatheGeometry((points[0][1] > points[points.length - 1][1] ? [...points].reverse() : points).map(([x, y]) => new THREE.Vector2(x, y)), segments);
/** A shape blown up like a cushion, front and back: light runs over it instead of lying flat. */
export function cushion(shape: THREE.Shape, depth: number, o: { center?: V2; round?: number; full?: number; n?: number } = {}): THREE.BufferGeometry {
  const n = o.n ?? 260, rings = 26, pts = shape.getSpacedPoints(n).slice(0, n), [cx, cy] = o.center ?? [0, 0], p = o.full ?? 3.2, q = o.round ?? 2.1;
  const v: number[] = [], index: number[] = [];
  for (const side of [1, -1]) { v.push(cx, cy, side * depth / 2); for (let k = 1; k <= rings; k++) { const u = Math.sin((k / rings) * Math.PI / 2), z = (side * depth * (1 - u ** p) ** (1 / q)) / 2; for (const a of pts) v.push(cx + (a.x - cx) * u, cy + (a.y - cy) * u, k === rings ? 0 : z); } }
  const at = (s: number, k: number, i: number): number => s * (1 + rings * n) + 1 + (k - 1) * n + (i % n); let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; });
  const face = (a: number, b: number, c: number, flip: boolean): void => { if (flip) index.push(a, c, b); else index.push(a, b, c); };
  for (const s of [0, 1]) { const flip = (area < 0) !== (s === 1), mid = s * (1 + rings * n); for (let i = 0; i < n; i++) { face(mid, at(s, 1, i), at(s, 1, i + 1), flip); for (let k = 1; k < rings; k++) { const own = (r: number, j: number): number => (r === rings ? at(0, r, j) : at(s, r, j)); face(own(k, i), own(k + 1, i), own(k + 1, i + 1), flip); face(own(k, i), own(k + 1, i + 1), own(k, i + 1), flip); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A body swept along an arc, with its own width and depth at each point: a crescent. */
export function crescent(r: number, from: number, to: number, half: (u: number) => number, deep: number, n = 150, sides = 32): THREE.BufferGeometry {
  const v: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = from + (to - from) * u, h = half(u); for (let j = 0; j < sides; j++) { const b = (j / sides) * TAU, k = Math.cos(b) * h, z = Math.sin(b) * h * deep; v.push(Math.cos(a) * (r + k), Math.sin(a) * (r + k), z); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides; index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.computeVertexNormals();
  // Outwards: if the first normal looks in, turn every face
  const p = g.attributes.position, q = g.attributes.normal, m = Math.floor(n / 2) * sides, d = Math.hypot(p.getX(m), p.getY(m)) - r; if (d * (q.getX(m) * p.getX(m) + q.getY(m) * p.getY(m)) < 0) { for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; g.setIndex(index); g.computeVertexNormals(); } return g;
}
/** A line that curls as it goes, as a pen would draw it: `bend` says how much it turns at each point. */
export function flourish(from: V2, heading: number, length: number, bend: (u: number) => number, n = 90): V2[] {
  const out: V2[] = [from]; let [x, y] = from, a = heading; for (let i = 0; i < n; i++) { a += bend((i + 0.5) / n) * (length / n); x += Math.cos(a) * (length / n); y += Math.sin(a) * (length / n); out.push([x, y]); } return out;
}
export const tube = (points: readonly THREE.Vector3[], r: number, closed = false, n = 80): THREE.TubeGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...points], closed, 'centripetal'), n, r, 10, closed);
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, p: readonly [number, number, number] = [0, 0, 0], shadow = true): THREE.Mesh { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = shadow; return o; }

/* The two bubbles of the logo, 1 unit = its box; y up, centred. */
const L = (x: number, y: number): V2 => [(x - 50) / 70, (49 - y) / 70];
function bubble(x0: number, y0: number, x1: number, y1: number, tail: readonly [V2, V2, V2]): THREE.Shape {
  const s = new THREE.Shape(), r = 12 / 70, [ax, ay] = L(x0, y0), [bx, by] = L(x1, y1);
  s.moveTo(ax + r, ay); s.lineTo(bx - r, ay); s.absarc(bx - r, ay - r, r, Math.PI / 2, 0, true); s.lineTo(bx, by + r); s.absarc(bx - r, by + r, r, 0, -Math.PI / 2, true);
  const [p, tip, q] = tail.map(([x, y]) => L(x, y)); s.lineTo(...p);
  const near = (a: V2, k: number): V2 => [tip[0] + (a[0] - tip[0]) * k, tip[1] + (a[1] - tip[1]) * k], a1 = near(p, 0.2), a2 = near(q, 0.2);
  s.quadraticCurveTo((p[0] + a1[0]) / 2 - 0.012, (p[1] + a1[1]) / 2 + 0.012, ...a1); s.quadraticCurveTo(...tip, ...a2); s.lineTo(...q);
  s.lineTo(ax + r, by); s.absarc(ax + r, by + r, r, -Math.PI / 2, -Math.PI, true); s.lineTo(ax, ay - r); s.absarc(ax + r, ay - r, r, Math.PI, Math.PI / 2, true); return s;
}
export const logoShapes = (): { first: THREE.Shape; second: THREE.Shape; crossing: THREE.Shape } => {
  const cross = new THREE.Shape(), r = 12 / 70, [ax, ay] = L(37, 36.5), [bx, by] = L(63, 52.5);
  cross.moveTo(ax + r, ay); cross.lineTo(bx, ay); cross.lineTo(bx, by + r); cross.absarc(bx - r, by + r, r, 0, -Math.PI / 2, true); cross.lineTo(ax, by); cross.lineTo(ax, ay - r); cross.absarc(ax + r, ay - r, r, Math.PI, Math.PI / 2, true);
  return { first: bubble(15, 14.5, 63, 52.5, [[42, 52.5], [23.6, 64.6], [27.6, 52.5]]), second: bubble(37, 36.5, 85, 74.5, [[72.4, 74.5], [76.4, 86.6], [58, 74.5]]), crossing: cross };
};
