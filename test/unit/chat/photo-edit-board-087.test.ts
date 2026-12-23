/**
 * Design 087 (edit a photo before sending), wave 63, 23 Dec 2026. Ficha:
 * docs/plan/fichas/087-editar-una-foto.md (approved by the operator's delegation of 16-12-2026).
 *
 * A photo from the camera or the photo library opens an editor on this device: crop (with a quarter
 * turn), draw, cover and text. With changes, the file sent is a new JPEG drawn from the pixels, so a
 * covered part is paint in the file and the original is not sent. The geometry and the drawing order
 * are pure functions; the screen is checked by its markup and its source.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  COVER_COLOR, EDIT_TOOLS, MAX_EDIT_BYTES, MAX_OPS, MAX_STROKE_POINTS, MAX_TEXT_LENGTH, MIN_RECT_PX,
  cleanText, currentCrop, displayToOutput, editReducer, editedFilename, extendStroke, fullRect, hasEdits, marksOf,
  normRect, opensPhotoEditor, outputSize, outputToSource, quarterTurns, renderEdit, sourceToOutput, workingSize,
  type EditCtx, type EditOp, type Rect, type Turns,
} from '@/lib/chat/photo-edit';
import { PhotoEditorFrame, type EditorPhase } from '@/components/chat/conversation/PhotoEditorSheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments (a comment may name what the code avoids). */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));

const sheet = 'components/chat/conversation/PhotoEditorSheet.tsx';
const lib = 'lib/chat/photo-edit.ts';
const v2 = read('components/terminal/LedgerChatV2.tsx');
const SIZE = { w: 1200, h: 900 };

describe('which photos open the editor', () => {
  it('still photos a canvas decodes, up to 20 MB', () => {
    for (const m of ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'IMAGE/JPEG', 'image/jpeg; charset=binary']) {
      expect(opensPhotoEditor(m, 1000)).toBe(true);
    }
    expect(opensPhotoEditor('image/jpeg', MAX_EDIT_BYTES)).toBe(true);
    expect(opensPhotoEditor('image/jpeg', MAX_EDIT_BYTES + 1)).toBe(false);
    expect(opensPhotoEditor('image/jpeg', 0)).toBe(false);
  });
  it('not GIFs, SVGs, videos, documents or a missing type', () => {
    for (const m of ['image/gif', 'image/svg+xml', 'video/mp4', 'application/pdf', '', 'text/plain']) {
      expect(opensPhotoEditor(m, 1000)).toBe(false);
    }
  });
});

describe('geometry', () => {
  it('the working size never enlarges and caps the long side at 2048', () => {
    expect(workingSize(4000, 3000)).toMatchObject({ w: 2048, h: 1536 });
    expect(workingSize(3000, 4000)).toMatchObject({ w: 1536, h: 2048 });
    expect(workingSize(800, 600)).toMatchObject({ w: 800, h: 600, scale: 1 });
    expect(workingSize(0, 0)).toMatchObject({ w: 1, h: 1 });
  });

  it('a rectangle from two corners in any order, clamped to the photo, at least 8 px', () => {
    expect(normRect({ x: 100, y: 50 }, { x: 10, y: 10 }, SIZE)).toEqual({ x: 10, y: 10, w: 90, h: 40 });
    expect(normRect({ x: -50, y: -50 }, { x: 5000, y: 5000 }, SIZE)).toEqual(fullRect(SIZE));
    expect(normRect({ x: 10, y: 10 }, { x: 10 + MIN_RECT_PX - 1, y: 100 }, SIZE)).toBeNull();
    expect(normRect({ x: Number.NaN, y: 0 }, { x: 100, y: 100 }, SIZE)).toBeNull();
    expect(normRect({ x: 0, y: 0 }, { x: Infinity, y: 100 }, SIZE)).toBeNull();
  });

  it('coordinates go out and back through every turn, with and without a crop', () => {
    const crops: Rect[] = [fullRect(SIZE), { x: 100, y: 200, w: 500, h: 300 }];
    const pts = [{ x: 100, y: 200 }, { x: 350, y: 260 }, { x: 600, y: 500 }, { x: 140, y: 470 }];
    for (const crop of crops) {
      for (const t of [0, 1, 2, 3] as Turns[]) {
        const out = outputSize(crop, t);
        for (const p of pts) {
          const o = sourceToOutput(p, crop, t);
          expect(o.x).toBeGreaterThanOrEqual(-1e-9);
          expect(o.y).toBeGreaterThanOrEqual(-1e-9);
          expect(o.x).toBeLessThanOrEqual(out.w + 1e-9);
          expect(o.y).toBeLessThanOrEqual(out.h + 1e-9);
          const back = outputToSource(o, crop, t);
          expect(back.x).toBeCloseTo(p.x, 9);
          expect(back.y).toBeCloseTo(p.y, 9);
        }
      }
    }
  });

  it('a quarter turn clockwise puts the top-left corner at the top right', () => {
    const crop = fullRect(SIZE);
    expect(outputSize(crop, 1)).toEqual({ w: 900, h: 1200 });
    expect(sourceToOutput({ x: 0, y: 0 }, crop, 1)).toEqual({ x: 900, y: 0 });
    expect(sourceToOutput({ x: 0, y: 0 }, crop, 2)).toEqual({ x: 1200, y: 900 });
    expect(sourceToOutput({ x: 0, y: 0 }, crop, 3)).toEqual({ x: 0, y: 1200 });
  });

  it('a touch on the scaled element lands on the picture pixels', () => {
    const box = { left: 20, top: 100, width: 300, height: 225 };
    expect(displayToOutput(20, 100, box, SIZE)).toEqual({ x: 0, y: 0 });
    expect(displayToOutput(320, 325, box, SIZE)).toEqual({ x: 1200, y: 900 });
    expect(displayToOutput(170, 212.5, box, SIZE)).toEqual({ x: 600, y: 450 });
    expect(Number.isFinite(displayToOutput(5, 5, { left: 0, top: 0, width: 0, height: 0 }, SIZE).x)).toBe(true);
  });
});

describe('the edits (editReducer, hasEdits)', () => {
  const add = (s: { ops: EditOp[] }, op: EditOp) => editReducer(s, { type: 'add', op });
  it('nothing changed: four turns, a crop of the whole photo, or undone to the start', () => {
    let s = { ops: [] as EditOp[] };
    expect(hasEdits(s.ops, SIZE)).toBe(false);
    for (let i = 0; i < 4; i++) s = add(s, { kind: 'rotate' });
    expect(quarterTurns(s.ops)).toBe(0);
    s = add(s, { kind: 'crop', rect: fullRect(SIZE) });
    expect(hasEdits(s.ops, SIZE)).toBe(false);
    s = add(s, { kind: 'cover', rect: { x: 1, y: 1, w: 50, h: 50 } });
    expect(hasEdits(s.ops, SIZE)).toBe(true);
    s = editReducer(s, { type: 'undo' });
    expect(hasEdits(s.ops, SIZE)).toBe(false);
    expect(editReducer({ ops: [] }, { type: 'undo' }).ops).toEqual([]);
  });
  it('a turn or a crop is a change; the last crop wins and undo brings back the one before', () => {
    let s = add({ ops: [] }, { kind: 'rotate' });
    expect(hasEdits(s.ops, SIZE)).toBe(true);
    s = add({ ops: [] }, { kind: 'crop', rect: { x: 10, y: 10, w: 100, h: 100 } });
    s = add(s, { kind: 'crop', rect: { x: 20, y: 20, w: 200, h: 200 } });
    expect(currentCrop(s.ops, SIZE)).toEqual({ x: 20, y: 20, w: 200, h: 200 });
    expect(currentCrop(editReducer(s, { type: 'undo' }).ops, SIZE)).toEqual({ x: 10, y: 10, w: 100, h: 100 });
    expect(editReducer(s, { type: 'reset' }).ops).toEqual([]);
  });
  it('empty text and empty strokes add nothing; text is one clean line', () => {
    const s = { ops: [] as EditOp[] };
    expect(add(s, { kind: 'text', at: { x: 1, y: 1 }, text: '  \n\t ', size: 20, turns: 0 })).toBe(s);
    expect(add(s, { kind: 'draw', points: [], width: 4 })).toBe(s);
    const t = add(s, { kind: 'text', at: { x: 1, y: 1 }, text: ' Hola\n  obra\u0007 ', size: 20, turns: 0 });
    expect(t.ops[0]).toMatchObject({ kind: 'text', text: 'Hola obra' });
    expect(Array.from(cleanText('é'.repeat(200)))).toHaveLength(MAX_TEXT_LENGTH);
    expect(cleanText('😀'.repeat(100))).toBe('😀'.repeat(MAX_TEXT_LENGTH));
  });
  it('bounded: at most MAX_OPS edits and MAX_STROKE_POINTS points, close points skipped', () => {
    let s = { ops: [] as EditOp[] };
    for (let i = 0; i < MAX_OPS + 10; i++) s = add(s, { kind: 'rotate' });
    expect(s.ops).toHaveLength(MAX_OPS);
    let pts = [{ x: 0, y: 0 }];
    pts = extendStroke(pts, { x: 1, y: 0 });
    expect(pts).toHaveLength(1);
    pts = extendStroke(pts, { x: 5, y: 0 });
    expect(pts).toHaveLength(2);
    const full = Array.from({ length: MAX_STROKE_POINTS }, (_, i) => ({ x: i * 2, y: 0 }));
    expect(extendStroke(full, { x: 99999, y: 0 })).toBe(full);
  });
  it('the new file is a .jpg with a safe name', () => {
    expect(editedFilename('IMG_0001.HEIC')).toBe('IMG_0001.jpg');
    expect(editedFilename('obra.png')).toBe('obra.jpg');
    expect(editedFilename('')).toBe('photo.jpg');
    expect(editedFilename('../a/b.jpeg')).toBe('..ab.jpg');
  });
});

/** A context that records what is drawn, in order. */
function fakeCtx(w: number, h: number) {
  const calls: Array<[string, unknown[], Record<string, unknown>]> = [];
  const state: Record<string, unknown> = { fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '', textAlign: '', textBaseline: '' };
  const ctx = new Proxy({ canvas: { width: w, height: h } } as unknown as EditCtx, {
    get(target, prop: string) {
      if (prop === 'canvas') return (target as unknown as { canvas: unknown }).canvas;
      if (prop in state) return state[prop];
      return (...args: unknown[]) => { calls.push([prop, args, { ...state }]); };
    },
    set(_t, prop: string, value) { state[prop] = value; return true; },
  });
  return { ctx, calls, names: () => calls.map((c) => c[0]) };
}

describe('drawing the picture (renderEdit)', () => {
  const IMG = { tag: 'photo' };
  const cover: EditOp = { kind: 'cover', rect: { x: 100, y: 100, w: 300, h: 120 } };

  it('the photo is drawn once, before every mark; a cover is opaque ink painted after it', () => {
    const f = fakeCtx(1200, 900);
    renderEdit(f.ctx, IMG, SIZE, [{ kind: 'draw', points: [{ x: 1, y: 1 }, { x: 50, y: 50 }], width: 4 }, cover]);
    const n = f.names();
    expect(n.filter((x) => x === 'drawImage')).toHaveLength(1);
    const img = n.indexOf('drawImage');
    expect(n.indexOf('stroke')).toBeGreaterThan(img);
    const fills = f.calls.filter((c) => c[0] === 'fillRect');
    const last = fills[fills.length - 1];
    expect(last[1]).toEqual([100, 100, 300, 120]);
    expect(last[2].fillStyle).toBe(COVER_COLOR);
    expect(COVER_COLOR).toMatch(/^#[0-9a-f]{6}$/i);
    expect(f.calls.findIndex((c) => c === last)).toBeGreaterThan(img);
    expect(f.calls.find((c) => c[0] === 'drawImage')?.[1]).toEqual([IMG, 0, 0, 1200, 900]);
  });

  it('the crop clips to the chosen part and moves it to the origin; a turn rotates', () => {
    const crop: EditOp = { kind: 'crop', rect: { x: 100, y: 200, w: 500, h: 300 } };
    const f = fakeCtx(300, 500);
    renderEdit(f.ctx, IMG, SIZE, [crop, { kind: 'rotate' }]);
    expect(f.calls.find((c) => c[0] === 'rotate')?.[1]).toEqual([Math.PI / 2]);
    expect(f.calls.find((c) => c[0] === 'rect')?.[1]).toEqual([100, 200, 500, 300]);
    expect(f.names()).toContain('clip');
    expect(f.names().indexOf('clip')).toBeLessThan(f.names().indexOf('drawImage'));
    expect(f.calls.some((c) => c[0] === 'translate' && (c[1] as number[])[0] === -100 && (c[1] as number[])[1] === -200)).toBe(true);
  });

  it('the picture that is sent has no outline and nothing half-made; the crop tool shows the whole photo', () => {
    const sent = fakeCtx(1200, 900);
    renderEdit(sent.ctx, IMG, SIZE, [cover]);
    expect(sent.names()).not.toContain('strokeRect');
    const shown = fakeCtx(1200, 900);
    renderEdit(shown.ctx, IMG, SIZE, [{ kind: 'crop', rect: { x: 10, y: 10, w: 100, h: 100 } }], { full: true, outline: { x: 10, y: 10, w: 100, h: 100 } });
    expect(shown.calls.find((c) => c[0] === 'rect')?.[1]).toEqual([0, 0, 1200, 900]);
    expect(shown.names()).toContain('strokeRect');
  });

  it('text placed after a turn is turned back so it reads upright', () => {
    const f = fakeCtx(900, 1200);
    renderEdit(f.ctx, IMG, SIZE, [{ kind: 'rotate' }, { kind: 'text', at: { x: 600, y: 450 }, text: 'Hola', size: 40, turns: 1 }]);
    const rotations = f.calls.filter((c) => c[0] === 'rotate').map((c) => c[1][0]);
    expect(rotations).toEqual([Math.PI / 2, -Math.PI / 2]);
    expect(f.names()).toContain('strokeText');
    expect(f.names().indexOf('fillText')).toBeGreaterThan(f.names().indexOf('strokeText'));
  });

  it('marks keep their order; crops and turns are not marks', () => {
    const ops: EditOp[] = [{ kind: 'rotate' }, cover, { kind: 'crop', rect: fullRect(SIZE) }, { kind: 'draw', points: [{ x: 1, y: 1 }], width: 3 }];
    expect(marksOf(ops).map((o) => o.kind)).toEqual(['cover', 'draw']);
  });
});

describe('the screen (PhotoEditorFrame)', () => {
  const noop = () => undefined;
  const frame = (phase: EditorPhase, extra: Partial<React.ComponentProps<typeof PhotoEditorFrame>> = {}) => renderToStaticMarkup(
    React.createElement(PhotoEditorFrame, {
      phase, tool: 'cover', canUndo: false, edited: false, failed: false, textDraft: '', wholePhoto: true,
      picture: React.createElement('canvas', { 'data-testid': 'pic' }),
      onTool: noop, onUndo: noop, onClose: noop, onSend: noop, onSendOriginal: noop, onRotate: noop, onWholePhoto: noop, onTextDraft: noop, onAddText: noop,
      ...extra,
    }),
  );

  it('one h1, dark tokens, the four tools of the board with icon and word, the chosen one pressed', () => {
    const html = frame('ready');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('data-chat-theme="dark"');
    expect(html).toContain('role="dialog"');
    for (const w of ['Crop', 'Draw', 'Cover', 'Text']) expect(html).toContain(`${w}</button>`);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:<svg[\s\S]*?<\/svg>)Cover/);
    expect(EDIT_TOOLS).toEqual(['crop', 'draw', 'cover', 'text']);
    expect(html).toContain('data-testid="pic"');
    expect(html).toContain('It is painted over in the photo that is sent and cannot be recovered.');
  });

  it('the line under Send says what goes out, and only claims no camera data when there are changes', () => {
    expect(frame('ready')).toContain('Encrypted on this device before it leaves.</p>');
    expect(frame('ready')).not.toContain("camera's data");
    expect(frame('ready', { edited: true })).toContain("without the camera&#x27;s data");
  });

  it('loading, error, preparing and a failed preparation', () => {
    const loading = frame('loading');
    expect(loading).toContain('Opening the photo…');
    expect(loading).not.toContain('data-testid="pic"');
    const error = frame('error');
    expect(error).toContain('This photo cannot be edited in this browser.');
    expect(error).toContain('Send as it is');
    expect(error).toContain('Nothing has been sent yet.');
    const sending = frame('sending');
    expect(sending).toContain('Preparing…');
    expect(sending).toMatch(/<button type="button" class="ld-btn ld-btn--primary" style="[^"]*" disabled="">/);
    expect(frame('ready', { failed: true })).toContain('The photo could not be prepared. Nothing was sent.');
  });

  it('crop offers Rotate and Whole photo; text has its field and Add', () => {
    const crop = frame('ready', { tool: 'crop', wholePhoto: false });
    expect(crop).toContain('Rotate');
    expect(crop).toContain('Whole photo');
    const text = frame('ready', { tool: 'text', textDraft: 'Hola' });
    expect(text).toContain(`maxLength="${MAX_TEXT_LENGTH}"`);
    expect(text).toContain('Add</button>');
  });
});

describe('source rules', () => {
  const src = code(sheet);
  it('every text goes through t() and is in es, de, ru and zh', () => {
    const keys = [...src.matchAll(/\bt\(\s*"((?:\\.|[^"])*)"/g)].map((m) => m[1]);
    const maps = [...src.matchAll(/(?:crop|draw|cover|text): '((?:\\'|[^'])+)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
    const all = [...new Set([...keys, ...maps])];
    expect(all.length).toBeGreaterThan(25);
    for (const l of LOCALES) for (const k of all) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
    expect(dicts.es['Cover']).toBe('Tapar');
    expect(dicts.es['Crop']).toBe('Recortar');
  });
  it('confirms with ConfirmDialog, no window.confirm, nothing only on hover, nothing that pulses', () => {
    expect(src).toContain('<ConfirmDialog');
    expect(src).not.toMatch(/window\.confirm|confirm\(/);
    expect(src).not.toMatch(/hover:|onMouseEnter|onMouseOver|group-hover/);
    expect(src).not.toMatch(/animate-pulse|animate-spin|animate-ping/);
    expect(src).toContain('useBackLayer(');
  });
  it('makes no request, and with changes sends the canvas, not the original', () => {
    expect(src + code(lib)).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage/);
    const send = src.slice(src.indexOf('const send = async'), src.indexOf('const picture ='));
    expect(send).toMatch(/if \(!edited \|\| !base\) \{ onSend\(file\); return; \}/);
    expect(send).toMatch(/canvas\.toBlob\([\s\S]*'image\/jpeg'/);
    expect(send).toMatch(/onSend\(new File\(\[blob\], editedFilename\(file\.name\)/);
  });
  it('in the chat, only the camera and the photo library open the editor, and Send uses the usual path', () => {
    const body = v2.slice(v2.indexOf('const handleFileUpload = async'), v2.indexOf('const sealDraftAsRecord'));
    expect(body).toMatch(/const fromPhotos = e\.target === cameraRef\.current \|\| e\.target === galleryRef\.current;/);
    expect(body).toMatch(/if \(fromPhotos && opensPhotoEditor\(file\.type, file\.size\)\)/);
    expect(body).toContain('prepareAttachmentMessage(');
    expect(body.indexOf('isOffline')).toBeLessThan(body.indexOf('fromPhotos'));
    expect(v2).toMatch(/<PhotoEditorSheet[\s\S]{0,400}void sendPickedFile\(edited, peer\)/);
    expect(v2).toContain('useEffect(() => { setPhotoEdit(null); }, [activePeer]);');
  });
  it('has its harness sheet and shot', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toMatch(/HARNESS_SHEETS = \[[^\]]*'photo-edit'/);
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'photo-edit'");
  });
});
