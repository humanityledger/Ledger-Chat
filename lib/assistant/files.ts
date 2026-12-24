/**
 * lib/assistant/files.ts: photos and PDFs, made ready on this device.
 *
 * A photo is drawn again, smaller, as a new JPEG: what leaves has the pixels and nothing else. Where it was taken, when
 * and with what phone stay here. A PDF goes as it is, so its hidden data (author, dates) goes too, and the page says so.
 */
import { imageTokens } from './models';

export const MAX_FILES = 5;
export const MAX_PDF = 10 * 1024 * 1024;
const MAX_IMAGE_IN = 60 * 1024 * 1024;
/** Enough to read the small print of a letter. */
export const LONG_EDGE = 2_000;

export type FileProblem = 'kind' | 'pdf-large' | 'pdf-locked' | 'image' | 'many' | 'chat';
export class FileError extends Error { constructor(readonly problem: FileProblem) { super(problem); } }

export interface Ready { kind: 'image' | 'pdf'; name: string; mime: string; bytes: Uint8Array; tokens: number; width?: number; height?: number }

export function fitInside(w: number, h: number, edge = LONG_EDGE): { width: number; height: number } {
  const k = Math.min(1, edge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

const find = (bytes: Uint8Array, word: string): boolean => {
  const w = Array.from(word, (c) => c.charCodeAt(0));
  outer: for (let i = bytes.indexOf(w[0]); i >= 0 && i <= bytes.length - w.length; i = bytes.indexOf(w[0], i + 1)) {
    for (let j = 1; j < w.length; j++) if (bytes[i + j] !== w[j]) continue outer;
    return true;
  }
  return false;
};

export async function readyPdf(file: Blob & { name?: string }): Promise<Ready> {
  if (file.size > MAX_PDF) throw new FileError('pdf-large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The name and the type are what the sender says; the first bytes are what it is.
  if (!find(bytes.subarray(0, 1024), '%PDF-')) throw new FileError('kind');
  if (find(bytes, '/Encrypt')) throw new FileError('pdf-locked');
  // Its real length is asked before it is sent (countTokens): this figure is only for the first look.
  return { kind: 'pdf', name: file.name || 'document.pdf', mime: 'application/pdf', bytes, tokens: Math.min(30_000, Math.max(2_000, Math.ceil(bytes.length / 40))) };
}

export async function readyImage(file: Blob & { name?: string }): Promise<Ready> {
  if (file.size > MAX_IMAGE_IN) throw new FileError('image');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new FileError('image'); }
  try {
    const { width, height } = fitInside(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new FileError('image');
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, width, height); // a transparent drawing would come out black
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.86));
    if (!blob) throw new FileError('image');
    return { kind: 'image', name: file.name || 'photo.jpg', mime: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()), tokens: imageTokens(width, height), width, height };
  } finally { bitmap.close(); }
}

export async function readyFile(file: File): Promise<Ready> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return readyPdf(file);
  if (file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name)) return readyImage(file);
  throw new FileError('kind');
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
