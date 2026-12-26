/**
 * Design 088 (26 Dec 2026, decided by the operator: form C of docs/plan/fichas/088-visor-de-pdf.md,
 * with a limit of 50 pages): a PDF opens inside the app, drawn on this device by pdf.js from the
 * bytes already decrypted. Pure, so the sheet and its tests agree.
 *
 *   opensInViewer   only a file whose decrypted bytes are a PDF (file-sniff.ts saw «%PDF»); a file
 *                   that only says it is a PDF stays a download
 *   pagesShown      at most PDF_MAX_PAGES are drawn; the rest is a download
 *   searchPages     which of the drawn pages hold the words typed (no case, no accents)
 *   pdfjsVersionOk  the reader must include the fix for CVE-2024-4367 (pdf.js 4.2.67)
 */
import type { SniffedType } from '@/lib/chat/file-sniff';

/** Decided by the operator on 26-12-2026: above this, the viewer offers the download for the rest. */
export const PDF_MAX_PAGES = 50;

/** The first pdf.js release with the fix for CVE-2024-4367 (code run from a crafted font). */
export const PDFJS_MIN_VERSION = '4.2.67';

export function opensInViewer(kind: string, type: SniffedType | string | null | undefined): boolean {
  return kind === 'file' && type === 'application/pdf';
}

export function pagesShown(total: number): { shown: number; overLimit: boolean } {
  const n = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  return { shown: Math.min(n, PDF_MAX_PAGES), overLimit: n > PDF_MAX_PAGES };
}

/** «2.4 MB», «36 KB», «900 B»: the size the message says (its contentLength). */
export function formatFileSize(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const fold = (s: string) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** The pages (1-based) whose text holds the query, with how many times. Empty query: none. */
export function searchPages(pageTexts: readonly string[], query: string): { page: number; count: number }[] {
  const q = fold(query);
  if (!q) return [];
  const out: { page: number; count: number }[] = [];
  pageTexts.forEach((text, i) => {
    const hay = fold(text);
    let count = 0;
    let at = hay.indexOf(q);
    while (at !== -1) { count++; at = hay.indexOf(q, at + q.length); }
    if (count > 0) out.push({ page: i + 1, count });
  });
  return out;
}

/** True when `version` is the same as or later than PDFJS_MIN_VERSION (numeric parts only). */
export function pdfjsVersionOk(version: string | null | undefined): boolean {
  const parts = (v: string) => v.split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) return false;
  const a = parts(version);
  const b = parts(PDFJS_MIN_VERSION);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

/** «Open with…»: only where the system can hand a file to another app. */
export function canShareFile(nav: { canShare?: (data: { files: File[] }) => boolean } | undefined, file: File | null): boolean {
  if (!nav || typeof nav.canShare !== 'function' || !file) return false;
  try { return nav.canShare({ files: [file] }); } catch { return false; }
}
