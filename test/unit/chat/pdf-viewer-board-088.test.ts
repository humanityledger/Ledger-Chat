/**
 * Design 088 (26 Dec 2026, wave 95): a PDF opens inside the app. The operator chose form C of
 * docs/plan/fichas/088-visor-de-pdf.md (pdf.js on this device) with at most 50 pages drawn, in the
 * chat on 26-12-2026 (docs/plan/DECISIONES_2026-12-26.md). The CSP does not change; the reader is
 * loaded only when a PDF is opened; links in the PDF do nothing.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { fixturePdf } from '@/components/chat/e2e/pdfFixture';
import {
  PDF_MAX_PAGES, PDFJS_MIN_VERSION, canShareFile, formatFileSize, opensInViewer, pagesShown, pdfjsVersionOk, searchPages,
} from '@/lib/chat/pdf-viewer';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('what opens in the viewer (088)', () => {
  it('only a file whose bytes are a PDF', () => {
    expect(opensInViewer('file', 'application/pdf')).toBe(true);
    // A file that only says it is a PDF (its bytes are something else) stays a download.
    expect(opensInViewer('file', 'application/octet-stream')).toBe(false);
    expect(opensInViewer('file', null)).toBe(false);
    // A PDF sent as a photo is not opened as a document.
    expect(opensInViewer('image', 'application/pdf')).toBe(false);
  });
});

describe('the harness PDF (088)', () => {
  it('is a PDF by its bytes, with one page object per text', () => {
    const bytes = fixturePdf(['uno', 'dos (2)', 'tres']);
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text.match(/\/Type \/Page /g)).toHaveLength(3);
    expect(text).toContain('(dos \\(2\\))');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});

describe('the page limit the operator set (088)', () => {
  it('is 50', () => expect(PDF_MAX_PAGES).toBe(50));
  it('draws every page up to the limit, and says when there are more', () => {
    expect(pagesShown(14)).toEqual({ shown: 14, overLimit: false });
    expect(pagesShown(50)).toEqual({ shown: 50, overLimit: false });
    expect(pagesShown(51)).toEqual({ shown: 50, overLimit: true });
    expect(pagesShown(0)).toEqual({ shown: 0, overLimit: false });
    expect(pagesShown(Number.NaN)).toEqual({ shown: 0, overLimit: false });
  });
});

describe('Search in the PDF (088)', () => {
  const pages = ['Contrato de alquiler', 'El inquilino paga el 1 de cada mes.  El inquilino avisa.', '', 'CLÁUSULA final'];
  it('lists the pages that hold the words, with how many times, without case or accents', () => {
    expect(searchPages(pages, 'inquilino')).toEqual([{ page: 2, count: 2 }]);
    expect(searchPages(pages, 'clausula')).toEqual([{ page: 4, count: 1 }]);
    // Spaces in the PDF text are folded, so a phrase across a double space is found.
    expect(searchPages(pages, 'mes. el inquilino')).toEqual([{ page: 2, count: 1 }]);
  });
  it('finds nothing for an empty query or a word that is not there', () => {
    expect(searchPages(pages, '   ')).toEqual([]);
    expect(searchPages(pages, 'fianza')).toEqual([]);
    expect(searchPages([], 'x')).toEqual([]);
  });
});

describe('the reader version (CVE-2024-4367)', () => {
  it('accepts the fixed release and later ones, and refuses older or unknown ones', () => {
    expect(PDFJS_MIN_VERSION).toBe('4.2.67');
    expect(pdfjsVersionOk('4.2.67')).toBe(true);
    expect(pdfjsVersionOk('5.4.296')).toBe(true);
    expect(pdfjsVersionOk('4.2.66')).toBe(false);
    expect(pdfjsVersionOk('3.11.174')).toBe(false);
    expect(pdfjsVersionOk('')).toBe(false);
    expect(pdfjsVersionOk(undefined)).toBe(false);
  });
  it('the version the app declares is one of them', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pdfjsVersionOk(pkg.dependencies['pdfjs-dist'])).toBe(true);
    const lock = JSON.parse(read('package-lock.json'));
    expect(lock.packages['node_modules/pdfjs-dist'].version).toBe(pkg.dependencies['pdfjs-dist']);
    expect(lock.packages[''].dependencies['pdfjs-dist']).toBe(pkg.dependencies['pdfjs-dist']);
  });
});

describe('sizes and «Open with…»', () => {
  it('formats the size the message gives', () => {
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatFileSize(36 * 1024)).toBe('36 KB');
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe('2.4 MB');
    expect(formatFileSize(-1)).toBe('');
  });
  it('is offered only where the system can hand a file to another app', () => {
    const file = { name: 'a.pdf' } as unknown as File;
    expect(canShareFile(undefined, file)).toBe(false);
    expect(canShareFile({}, file)).toBe(false);
    expect(canShareFile({ canShare: () => true }, null)).toBe(false);
    expect(canShareFile({ canShare: () => true }, file)).toBe(true);
    expect(canShareFile({ canShare: () => { throw new Error('no'); } }, file)).toBe(false);
  });
});

describe('the viewer, the reader and the bubble (source)', () => {
  const loader = read('lib/chat/pdf-loader.ts');
  const sheet = read('components/chat/PdfViewerSheet.tsx');
  const bubble = read('components/chat/RemoteAttachmentBubble.tsx');

  it('the reader is pdf.js, imported only when a PDF opens, without eval, its worker from our own origin', () => {
    expect(loader).toMatch(/import\('pdfjs-dist\/legacy\/build\/pdf\.mjs'\)/);
    expect(loader).not.toMatch(/^import .* from 'pdfjs-dist/m);
    expect(loader).toMatch(/isEvalSupported: false/);
    expect(loader).toMatch(/enableXfa: false/);
    expect(loader).toMatch(/new Worker\(new URL\('pdfjs-dist\/legacy\/build\/pdf\.worker\.mjs', import\.meta\.url\), \{ type: 'module' \}\)/);
    expect(loader).not.toMatch(/https?:\/\//);
    expect(loader).toMatch(/pdfjsVersionOk\(pdfjs\.version\)/);
  });

  it('the sheet and the bubble reach the reader only through a dynamic import', () => {
    expect(sheet).not.toMatch(/^import (?!type )[^\n]*'@\/lib\/chat\/pdf-loader'/m);
    expect(sheet).toMatch(/import type \{ PdfDocument \} from '@\/lib\/chat\/pdf-loader';/);
    expect(sheet).toMatch(/await import\('@\/lib\/chat\/pdf-loader'\)/);
    expect(bubble).not.toMatch(/pdfjs|pdf-loader/);
  });

  it('the CSP does not change: no frames or objects of blob:', () => {
    const csp = read('middleware.ts');
    expect(csp).toMatch(/frame-src 'self' https:;/);
    expect(csp).toMatch(/object-src 'none'/);
    expect(sheet).not.toMatch(/<iframe|<object|<embed/);
  });

  it('pages are pictures: no link layer, so nothing in the PDF navigates', () => {
    expect(sheet).not.toMatch(/AnnotationLayer|annotationMode|TextLayer/);
    expect(sheet).toMatch(/<canvas/);
  });

  it('the sheet: Back, Escape, a confirmation before the file leaves unencrypted, and nothing on hover', () => {
    expect(sheet).toMatch(/<LdHeader/);
    expect(sheet).toMatch(/backLabel=\{tr\("Back"\)\}/);
    expect(sheet).toMatch(/useBackLayer\(true, onClose\)/);
    expect(sheet).toMatch(/e\.key === 'Escape'/);
    expect(sheet).toMatch(/<ConfirmDialog[\s\S]*The file leaves Ledger Chat unencrypted/);
    expect(sheet).toMatch(/navigator\.share\(\{ files: \[file\]/);
    expect(sheet).not.toMatch(/group-hover|onMouseEnter/);
    expect(sheet).toMatch(/PDF_MAX_PAGES/);
  });

  it('the bubble opens the viewer only for a PDF; any other file is still saved', () => {
    expect(bubble).toMatch(/if \(opensInViewer\(att\.kind, d\.type\)\) setViewing\(true\);\s*else save\(d\);/);
    expect(bubble).toMatch(/LOAD_ERRORS\.includes\(e\.message\) \? t\(e\.message\)/);
  });

  it('the harness draws it over a PDF built in the page, and the shots list has it', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toMatch(/HARNESS_SHEETS = \[[^\]]*'pdf'/);
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'pdf'");
  });

  it('every new sentence is in the four dictionaries', () => {
    const keys = [
      'Page {page}', 'Page {page} of {total} · {size}', 'Search in the PDF', 'Searching…', 'Pages with matches:',
      'Not found in this PDF.', 'Not found in the first {max} pages.', 'Opening the PDF on this device…',
      'This PDF cannot be opened. You can download it.',
      'This PDF is protected with a password, so it cannot be opened here. You can download it.',
      'This PDF has {total} pages. Only the first {max} are shown here; download it to read the rest.',
      'Open with…', 'Open with another app?', 'The file leaves Ledger Chat unencrypted and goes to the app you choose.',
      'This page could not be drawn.', 'PDF · {size}',
      'This attachment is no longer available', 'Could not download the attachment', 'The attachment does not match its digest',
    ];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
