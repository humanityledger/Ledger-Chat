/**
 * components/gifts/three/stage.ts: one gift on its stage: the backdrop, the symbols that float behind it, the light,
 * and the finger that turns it. It loads only when somebody opens a gift.
 */
import * as THREE from 'three';
import { giftBox, type Box } from './box';
import { crossing } from './crossing';
import { FINISHES, type GiftKind } from './finishes';
import { globe } from './globe';
import { heart } from './heart';
import { letter } from './letter';
import { owl } from './owl';
import { back, drawn, studioLight, type Finish, type Piece } from './studio';

const MAKE: Readonly<Record<GiftKind, (f: Finish, rank: number, words?: string) => Piece>> = { letter, globe, heart, owl, crossing };
/** How far the camera is, and how the gift is turned at rest. */
const POSE: Readonly<Record<GiftKind, { z: number; y: number; yaw: number; pitch: number }>> = {
  letter: { z: 7.6, y: 0, yaw: -0.42, pitch: 0.2 }, globe: { z: 8.5, y: 0.1, yaw: -0.2, pitch: 0.12 }, heart: { z: 7.4, y: 0, yaw: -0.32, pitch: 0.06 }, owl: { z: 8.3, y: 0.05, yaw: -0.2, pitch: 0.04 }, crossing: { z: 8.6, y: 0.05, yaw: -0.36, pitch: 0.1 },
};
export interface Scene3D { kind: GiftKind; finish: number; center: string; edge: string; mark: string; symbol: string }
/** wrapped: it starts inside its box, until open() is called. lift: how much higher it stands, to leave room for its name. */
export interface StageOptions { bare?: boolean; wrapped?: boolean; lift?: number; /** What the letter says when it opens. */ words?: string; /** The person asked their device for less movement: no box thrown open, and it hardly sways. */ calm?: boolean }

export function createRenderer(canvas: HTMLCanvasElement, keep = false): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: keep, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.86; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; return r;
}
export function dispose(o: THREE.Object3D): void {
  o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); for (const q of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { for (const v of Object.values(q)) if (v instanceof THREE.Texture && v !== o.userData.env) v.dispose(); q.dispose(); } });
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  readonly holder = new THREE.Group();
  piece: Piece;
  yaw = 0; pitch = 0; private vy = 0; private vp = 0; private held = false; private lx = 0; private ly = 0; private calm = 1; private marks: THREE.Group; private back: THREE.Mesh; private time = 0; private box: Box | null = null; private since = 99; private spread = 0; private shade: THREE.Mesh; private began = false; private quiet: boolean;
  constructor(private renderer: THREE.WebGLRenderer, readonly what: Scene3D, o: StageOptions = {}) {
    const bare = !!o.bare; this.quiet = !!o.calm;
    const p = POSE[what.kind]; const lift = o.lift ?? 0; this.camera.position.set(0, p.y - lift, p.z * (1 + lift * 0.42)); this.yaw = p.yaw; this.pitch = p.pitch;
    this.scene.environment = studioLight(renderer); this.scene.userData.env = this.scene.environment;
    const sun = new THREE.DirectionalLight('#fff2df', 1.9); sun.position.set(-3.4, 5.4, 5.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 2, far: 14 }); this.scene.add(sun);
    const kick = new THREE.DirectionalLight('#cfe0ff', 0.8); kick.position.set(4, 1.5, -4); this.scene.add(kick);
    // The backdrop is part of the scene, so glass has something behind it
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShaderMaterial({ depthWrite: false, toneMapped: false, uniforms: { a: { value: new THREE.Color(what.center) }, b: { value: new THREE.Color(what.edge) } }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b;varying vec2 q;void main(){float d=length(q*vec2(1.,.92))/6.4;gl_FragColor=vec4(mix(a,b,smoothstep(0.,1.,d)),1.);\n#include <colorspace_fragment>\n}' }));
    this.back.position.set(0, -lift, -9); this.back.renderOrder = -10; this.back.visible = !bare; this.scene.add(this.back);
    this.marks = new THREE.Group(); this.marks.position.set(0, -lift, -4); this.marks.visible = !bare; this.scene.add(this.marks);
    const tex = drawn(128, 128, (c) => { c.scale(128 / 24, 128 / 24); c.fillStyle = '#fff'; c.fill(new Path2D(what.symbol), 'evenodd'); }, false);
    for (const [n, r, size, alpha, turn] of [[8, 2.5, 0.42, 0.15, 0.2], [11, 3.4, 0.38, 0.1, 0], [14, 4.4, 0.34, 0.065, 0.26]] as const) for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2, m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, alphaMap: null, color: what.mark, transparent: true, opacity: alpha, depthWrite: false, toneMapped: false })); m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); m.userData = { a, r }; m.renderOrder = -5; this.marks.add(m); }
    // The shadow it leaves under it
    const shade = this.shade = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: drawn(256, 128, (c) => { const g = c.createRadialGradient(128, 64, 4, 128, 64, 62); g.addColorStop(0, 'rgba(0,0,0,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(128, 64); c.scale(2, 1); c.translate(-128, -64); c.fillStyle = g; c.fillRect(0, 0, 256, 128); c.restore(); }), transparent: true, depthWrite: false, toneMapped: false })); shade.position.set(0, -1.86, -0.9); shade.renderOrder = -4; shade.visible = !bare; this.scene.add(shade);
    this.scene.add(this.holder); this.piece = MAKE[what.kind](FINISHES[what.kind][what.finish], what.finish, o.words); this.holder.add(this.piece.group);
    if (o.wrapped) { const f = FINISHES[what.kind][what.finish], dark = new THREE.Color(what.edge).lerp(new THREE.Color(what.center), 0.35); this.box = giftBox({ paper: `#${dark.getHexString()}`, ribbon: f.glow, metal: f.metal, symbol: tex }); this.holder.add(this.box.group); this.scene.add(this.box.glow); this.piece.group.scale.setScalar(0); this.since = -1; }
    // Each material says how much of the studio it reflects; three only listens to that when the material has its own map
    this.holder.traverse((x) => { const m = (x as THREE.Mesh).material; if (m instanceof THREE.MeshStandardMaterial) m.envMap = this.scene.environment; });
  }
  get wrapped(): boolean { return this.since < 0; }
  open(): void { if (this.since >= 0) return; this.calm = 1; this.since = this.quiet ? 99 : 0; if (this.quiet) { this.piece.group.scale.setScalar(1); this.unbox(); } }
  private unbox(): void { if (!this.box) return; this.holder.remove(this.box.group); this.scene.remove(this.box.glow); dispose(this.box.group); dispose(this.box.glow); this.box = null; this.spread = 0; }
  size(w: number, h: number, ratio: number): void { this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w >= h ? 30 : Math.min(58, (2 * Math.atan(Math.tan((30 * Math.PI) / 360) * (h / w)) * 180) / Math.PI); this.camera.updateProjectionMatrix(); }
  /** What a touch does: opens the box, or wakes the gift. */
  touch(): void { if (this.wrapped) this.open(); else if (this.since > 2.5) this.piece.play(); }
  down(x: number, y: number): void { this.held = true; this.lx = x; this.ly = y; this.vy = this.vp = 0; }
  move(x: number, y: number): void { if (!this.held) return; this.vy = (x - this.lx) * 0.011; this.vp = (y - this.ly) * 0.008; this.yaw += this.vy; this.pitch = Math.max(-0.7, Math.min(0.8, this.pitch + this.vp)); this.lx = x; this.ly = y; this.calm = 0; }
  up(): void { this.held = false; }
  tick(dt: number): void {
    this.time += this.quiet ? dt * 0.2 : dt; const p = POSE[this.what.kind];
    if (!this.held) { const f = dt * 60; this.yaw += this.vy * f; this.pitch += this.vp * f; this.vy *= 0.94 ** f; this.vp *= 0.9 ** f; this.calm = Math.min(1, this.calm + dt * 0.35); const near = Math.round((this.yaw - p.yaw) / (Math.PI * 2)) * Math.PI * 2 + p.yaw + Math.sin(this.time * 0.55) * 0.3; const k = this.calm * this.calm * dt * 1.5; this.yaw += (near - this.yaw) * k; this.pitch += (p.pitch - this.pitch) * Math.max(k, dt * 0.6); }
    let spin = 0;
    if (this.box) {
      if (this.since >= 0) this.since += dt; this.box.tick(this.time, dt, this.since);
      if (this.since >= 0) { const k = Math.min(1, Math.max(0, (this.since - 0.46) / 1)); this.piece.group.scale.setScalar(k <= 0 ? 0 : Math.max(0, back(k))); spin = (1 - k) ** 3 * -9; this.spread = this.since > 0.34 ? Math.exp(-(this.since - 0.34) * 1.5) * Math.min(1, (this.since - 0.34) * 9) : 0; }
      (this.shade.material as THREE.MeshBasicMaterial).opacity = this.since < 0 ? 1 : Math.min(1, 0.25 + Math.max(0, this.since - 1.6) * 0.5);
      if (this.since > 4) this.unbox();
    }
    // Once it is out of its box, it shows what it does
    if (this.since > 2.5 && this.since < 90 && !this.began) { this.began = true; this.piece.play(); }
    this.holder.rotation.set(this.pitch, this.yaw + spin, 0); this.piece.tick(this.time, dt, Math.min(1, Math.abs(this.vy) * 9));
    for (const m of this.marks.children) { const { a, r } = m.userData as { a: number; r: number }; const q = a + this.time * 0.018, R = r * (1 + this.spread * 0.45); m.scale.setScalar(1 + this.spread * 0.5); m.position.set(Math.cos(q) * R - this.yaw * 0.05, Math.sin(q) * R + Math.sin(this.time + a * 3) * 0.03, 0); }
  }
  /** For a phone that cannot keep up even with fewer pixels: no shadows. */
  plain(): void { if (!this.renderer.shadowMap.enabled) return; this.renderer.shadowMap.enabled = false; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const q of Array.isArray(m) ? m : m ? [m] : []) q.needsUpdate = true; }); }
  render(): void { this.renderer.render(this.scene, this.camera); }
  dispose(): void { dispose(this.scene); this.scene.environment?.dispose(); }
}
