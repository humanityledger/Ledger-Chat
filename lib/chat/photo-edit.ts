/**
 * lib/chat/photo-edit.ts — editing a photo on this device before it is sent (design 087).
 *
 * Ficha: docs/plan/fichas/087-editar-una-foto.md. Everything here runs in the browser: crop, a
 * quarter turn, drawing, covering a part and a line of text. Nothing is uploaded until the person
 * presses Send, and then only the new picture, encrypted like any other attachment
 * (lib/chat/send-attachment.ts).
 *
 * The edits are a list of operations in the coordinates of the working image (the photo, upright,
 * scaled to at most MAX_EDIT_SIDE). The picture that is sent is drawn again from the decoded pixels
 * and the operations, and encoded from scratch: a covered part is solid paint in the pixels of the
 * new file, the cropped-away part is not in it, and the camera's metadata (EXIF, with any GPS
 * position) does not carry over. The original file is not sent once there is an edit.
 */
import { textFace } from '@/lib/ui/canvasFont';

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
export type Turns = 0 | 1 | 2 | 3;

export type EditTool = 'crop' | 'draw' | 'cover' | 'text';
/** The tools in the order the board draws them. */
export const EDIT_TOOLS: readonly EditTool[] = ['crop', 'draw', 'cover', 'text'];

export type EditOp =
  /** The part of the photo that is sent. */
  | { kind: 'crop'; rect: Rect }
  /** A quarter turn clockwise. */
  | { kind: 'rotate' }
  | { kind: 'draw'; points: Pt[]; width: number }
  /** Solid paint over a part of the photo. */
  | { kind: 'cover'; rect: Rect }
  /** `turns` is the rotation when the text was placed, so it reads upright where it was put. */
  | { kind: 'text'; at: Pt; text: string; size: number; turns: Turns };

/** Longest side of the working image (the same as the first step of compress-image.ts). */
export const MAX_EDIT_SIDE = 2048;
/** The editor opens for photos up to this size; bigger files are sent as they are, as before. */
export const MAX_EDIT_BYTES = 20 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 80;
/** Bounded memory: an edit is a handful of operations, not thousands. */
export const MAX_OPS = 200;
export const MAX_STROKE_POINTS = 2000;
/** A crop or a cover smaller than this (in working pixels) is a tap, not a rectangle. */
export const MIN_RECT_PX = 8;
/** The paint of «Cover»: the ink of the design norm, fully opaque. */
export const COVER_COLOR = '#141900';
export const INK_COLOR = '#fff9f2';
/** JPEG quality of the edited picture. send-attachment.ts may shrink it further to fit. */
export const EDIT_JPEG_QUALITY = 0.92;

/** Still photos a browser canvas can decode. GIFs keep their animation, SVGs are not raster. */
const EDITABLE = /^image\/(jpeg|jpg|pjpeg|png|webp|heic|heif)$/;

/** Whether a photo picked from the camera or the photo library opens the editor first. */
export function opensPhotoEditor(mime: string, size: number): boolean {
  const m = (mime || '').split(';')[0].trim().toLowerCase();
  return EDITABLE.test(m) && size > 0 && size <= MAX_EDIT_BYTES;
}

/** The working size: upright, scaled down to MAX_EDIT_SIDE on the longest side, never up. */
export function workingSize(w: number, h: number, max = MAX_EDIT_SIDE): Size & { scale: number } {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const scale = Math.min(1, max / Math.max(width, height));
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)), scale };
}

export function fullRect(size: Size): Rect {
  return { x: 0, y: 0, w: size.w, h: size.h };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampPt(p: Pt, size: Size): Pt {
  return { x: clamp(p.x, 0, size.w), y: clamp(p.y, 0, size.h) };
}

/** The rectangle between two corners, inside the image; null when it is too small to mean anything. */
export function normRect(a: Pt, b: Pt, size: Size, min = MIN_RECT_PX): Rect | null {
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return null;
  const p = clampPt(a, size);
  const q = clampPt(b, size);
  const x = Math.min(p.x, q.x);
  const y = Math.min(p.y, q.y);
  const w = Math.abs(p.x - q.x);
  const h = Math.abs(p.y - q.y);
  if (w < min || h < min) return null;
  return { x, y, w, h };
}

export function sameRect(a: Rect, b: Rect): boolean {
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
}

export function quarterTurns(ops: readonly EditOp[]): Turns {
  return (ops.filter((o) => o.kind === 'rotate').length % 4) as Turns;
}

/** The last crop, or the whole image. */
export function currentCrop(ops: readonly EditOp[], size: Size): Rect {
  for (let i = ops.length - 1; i >= 0; i--) {
    const o = ops[i];
    if (o.kind === 'crop') return o.rect;
  }
  return fullRect(size);
}

/** Drawing, covers and text, in the order they were made. */
export function marksOf(ops: readonly EditOp[]): EditOp[] {
  return ops.filter((o) => o.kind === 'draw' || o.kind === 'cover' || o.kind === 'text');
}

/** True when the picture that would be sent differs from the photo as picked. */
export function hasEdits(ops: readonly EditOp[], size: Size): boolean {
  if (marksOf(ops).length > 0) return true;
  if (quarterTurns(ops) !== 0) return true;
  return !sameRect(currentCrop(ops, size), fullRect(size));
}

export function outputSize(crop: Rect, turns: Turns): Size {
  const w = Math.max(1, Math.round(crop.w));
  const h = Math.max(1, Math.round(crop.h));
  return turns % 2 === 1 ? { w: h, h: w } : { w, h };
}

/** From working-image pixels to the pixels of the picture shown or sent (crop, then turn). */
export function sourceToOutput(p: Pt, crop: Rect, turns: Turns): Pt {
  const qx = p.x - crop.x;
  const qy = p.y - crop.y;
  switch (turns) {
    case 1: return { x: crop.h - qy, y: qx };
    case 2: return { x: crop.w - qx, y: crop.h - qy };
    case 3: return { x: qy, y: crop.w - qx };
    default: return { x: qx, y: qy };
  }
}

/** The inverse: where a touch on the picture lands on the working image. */
export function outputToSource(o: Pt, crop: Rect, turns: Turns): Pt {
  let qx: number;
  let qy: number;
  switch (turns) {
    case 1: qx = o.y; qy = crop.h - o.x; break;
    case 2: qx = crop.w - o.x; qy = crop.h - o.y; break;
    case 3: qx = crop.w - o.y; qy = o.x; break;
    default: qx = o.x; qy = o.y;
  }
  return { x: qx + crop.x, y: qy + crop.y };
}

/** A touch on the element (CSS pixels) to picture pixels, given the element's box. */
export function displayToOutput(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }, out: Size): Pt {
  const w = box.width > 0 ? box.width : 1;
  const h = box.height > 0 ? box.height : 1;
  return { x: ((clientX - box.left) * out.w) / w, y: ((clientY - box.top) * out.h) / h };
}

export function strokeWidthFor(size: Size): number {
  return Math.max(3, Math.round(Math.min(size.w, size.h) / 120));
}

export function textSizeFor(size: Size): number {
  return Math.max(16, Math.round(Math.min(size.w, size.h) / 14));
}

/** One line of text: no control characters, spaces collapsed, at most MAX_TEXT_LENGTH characters. */
export function cleanText(s: string): string {
  const flat = Array.from(String(s ?? ''))
    .map((c) => { const n = c.codePointAt(0) ?? 0; return n < 32 || n === 127 ? ' ' : c; })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(flat).slice(0, MAX_TEXT_LENGTH).join('').trim();
}

/** Adds a point to a stroke unless it is under a pixel and a half from the last one, or the stroke is full. */
export function extendStroke(points: Pt[], p: Pt): Pt[] {
  if (points.length >= MAX_STROKE_POINTS) return points;
  const last = points[points.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1.5) return points;
  return [...points, p];
}

/** «photo.HEIC» → «photo.jpg»: the edited picture is always a new JPEG. */
export function editedFilename(name: string): string {
  const base = String(name || '').replace(/[\\/]/g, '').replace(/\.[A-Za-z0-9]{1,5}$/, '').trim();
  return `${base || 'photo'}.jpg`;
}

export type EditState = { ops: EditOp[] };
export type EditAction = { type: 'add'; op: EditOp } | { type: 'undo' } | { type: 'reset' };

export function editReducer(state: EditState, action: EditAction): EditState {
  switch (action.type) {
    case 'add': {
      const op = action.op;
      if (op.kind === 'text' && !cleanText(op.text)) return state;
      if (op.kind === 'draw' && op.points.length === 0) return state;
      if (state.ops.length >= MAX_OPS) return state;
      const next = op.kind === 'text' ? { ...op, text: cleanText(op.text) } : op;
      return { ops: [...state.ops, next] };
    }
    case 'undo':
      return state.ops.length ? { ops: state.ops.slice(0, -1) } : state;
    case 'reset':
      return state.ops.length ? { ops: [] } : state;
  }
}

/** The part of CanvasRenderingContext2D the editor draws with (a fake one in the tests). */
export interface EditCtx {
  canvas: { width: number; height: number };
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  beginPath(): void;
  rect(x: number, y: number, w: number, h: number): void;
  clip(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  drawImage(image: unknown, dx: number, dy: number, dw: number, dh: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
}

function drawMark(ctx: EditCtx, op: EditOp): void {
  if (op.kind === 'cover') {
    ctx.fillStyle = COVER_COLOR;
    ctx.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h);
  } else if (op.kind === 'draw') {
    if (!op.points.length) return;
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = op.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(op.points[0].x, op.points[0].y);
    // A single tap is a dot: a line to the same point with round caps.
    if (op.points.length === 1) ctx.lineTo(op.points[0].x + 0.01, op.points[0].y);
    for (let i = 1; i < op.points.length; i++) ctx.lineTo(op.points[i].x, op.points[i].y);
    ctx.stroke();
  } else if (op.kind === 'text') {
    ctx.save();
    ctx.translate(op.at.x, op.at.y);
    if (op.turns) ctx.rotate((-op.turns * Math.PI) / 2);
    ctx.font = `600 ${op.size}px ${textFace()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, op.size / 6);
    ctx.strokeStyle = COVER_COLOR;
    ctx.strokeText(op.text, 0, 0);
    ctx.fillStyle = INK_COLOR;
    ctx.fillText(op.text, 0, 0);
    ctx.restore();
  }
}

/**
 * Draws the picture: the photo, then every mark in order, cropped and turned. The canvas must be
 * outputSize(crop, turns). `full` shows the whole photo (the crop tool), with the chosen part
 * outlined; `live` is the stroke or rectangle being made. The picture that is sent is drawn with
 * neither, on a canvas of its own.
 */
export function renderEdit(
  ctx: EditCtx,
  image: unknown,
  size: Size,
  ops: readonly EditOp[],
  opts: { full?: boolean; live?: EditOp | null; outline?: Rect | null } = {},
): void {
  const turns = quarterTurns(ops);
  const crop = opts.full ? fullRect(size) : currentCrop(ops, size);
  const out = outputSize(crop, turns);
  ctx.save();
  // JPEG has no transparency: white under a transparent PNG, as compress-image.ts does.
  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, out.w, out.h);
  if (turns === 1) { ctx.translate(out.w, 0); ctx.rotate(Math.PI / 2); }
  else if (turns === 2) { ctx.translate(out.w, out.h); ctx.rotate(Math.PI); }
  else if (turns === 3) { ctx.translate(0, out.h); ctx.rotate(-Math.PI / 2); }
  ctx.translate(-crop.x, -crop.y);
  ctx.beginPath();
  ctx.rect(crop.x, crop.y, crop.w, crop.h);
  ctx.clip();
  ctx.drawImage(image, 0, 0, size.w, size.h);
  for (const op of marksOf(ops)) drawMark(ctx, op);
  if (opts.live) {
    if (opts.live.kind === 'cover' || opts.live.kind === 'draw' || opts.live.kind === 'text') drawMark(ctx, opts.live);
    else if (opts.live.kind === 'crop') {
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = strokeWidthFor(size);
      ctx.strokeRect(opts.live.rect.x, opts.live.rect.y, opts.live.rect.w, opts.live.rect.h);
    }
  }
  if (opts.outline) {
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = strokeWidthFor(size);
    ctx.strokeRect(opts.outline.x, opts.outline.y, opts.outline.w, opts.outline.h);
  }
  ctx.restore();
}
