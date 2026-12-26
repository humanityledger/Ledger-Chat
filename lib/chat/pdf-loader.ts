/**
 * Design 088: the PDF reader, loaded only when a person opens a PDF (never in the chat bundle).
 *
 * pdf.js (pdfjs-dist, Apache-2.0) draws the pages on this device from the decrypted bytes. Its worker
 * is bundled and served from our own origin, which `worker-src 'self' blob:` allows; nothing is
 * fetched from anyone else. `isEvalSupported: false` keeps the reader from turning font programs into
 * code, and the version must include the fix for CVE-2024-4367 (checked here and in a test).
 * The legacy build is the one that still runs on the older Safari versions we support.
 */
import { pdfjsVersionOk } from '@/lib/chat/pdf-viewer';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
export type PdfDocument = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;

let lib: Promise<PdfJs> | null = null;

function loadLib(): Promise<PdfJs> {
  if (!lib) {
    lib = import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
      if (!pdfjsVersionOk(pdfjs.version)) throw new Error('This PDF reader is out of date.');
      if (!pdfjs.GlobalWorkerOptions.workerPort) {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url), { type: 'module' });
      }
      return pdfjs;
    });
    // A failed load can be tried again later.
    lib.catch(() => { lib = null; });
  }
  return lib;
}

/** Thrown for a PDF that needs a password: the sheet says it cannot open it and offers the download. */
export class PdfLockedError extends Error {}

export async function openPdf(bytes: Uint8Array): Promise<PdfDocument> {
  const pdfjs = await loadLib();
  const task = pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    enableXfa: false,
    disableAutoFetch: true,
    disableStream: true,
  });
  // No password prompt (task.onPassword is left unset): a locked PDF is offered as a download.
  try {
    return await task.promise;
  } catch (e) {
    if (e && typeof e === 'object' && (e as { name?: string }).name === 'PasswordException') throw new PdfLockedError('locked');
    throw e;
  }
}

/** The text of one page, for «Search in the PDF». */
export async function pageText(doc: PdfDocument, pageNumber: number): Promise<string> {
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  return content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
}
