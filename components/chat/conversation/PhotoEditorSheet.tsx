'use client';
/**
 * Edit a photo before sending it (design 087, wave 63). Ficha: docs/plan/fichas/087-editar-una-foto.md.
 *
 * Opens over the chat when a photo is picked from the camera or the photo library. Crop (with a
 * quarter turn), draw, cover and text, all on this device (lib/chat/photo-edit.ts). Send without
 * changes sends the photo as picked, through the same path as before; with changes it sends a new
 * JPEG drawn from the pixels, so a covered part cannot be recovered from the file and the camera's
 * metadata does not go with it. Closing with changes asks first (ConfirmDialog). Nothing is sent
 * until Send, and nothing here makes a request.
 *
 * The editor is dark like the board: `data-chat-theme="dark"` turns the --ld-* tokens to their
 * dark values inside it (app/ledger-ds.css). No caption: an attachment message carries no text.
 */
import React, { useCallback, useEffect, useId, useReducer, useRef, useState } from 'react';
import { Crop, ImageOff, Pencil, RotateCw, Send, SquareDashed, Type, Undo2, X } from 'lucide-react';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { useT } from '@/lib/i18n/client';
import {
  EDIT_JPEG_QUALITY, EDIT_TOOLS, clampPt, currentCrop, displayToOutput, editReducer, editedFilename, extendStroke,
  fullRect, hasEdits, normRect, outputSize, outputToSource, quarterTurns, renderEdit, sameRect, strokeWidthFor,
  textSizeFor, workingSize, MAX_TEXT_LENGTH,
  type EditCtx, type EditOp, type EditTool, type Pt, type Size,
} from '@/lib/chat/photo-edit';

export type EditorPhase = 'loading' | 'error' | 'ready' | 'sending';

/** The glass materials of app/glassmorphism.css are light: inside the dark editor the buttons take the dark tokens. */
const DARK_PRIMARY: React.CSSProperties = { background: 'var(--ld-ink)', color: 'var(--ld-on-ink)', boxShadow: 'none' };
const DARK_SECONDARY: React.CSSProperties = { background: 'var(--ld-surface)', borderColor: 'var(--ld-control-line)', color: 'var(--ld-ink)', boxShadow: 'none' };

const TOOL_LABEL: Record<EditTool, string> = { crop: 'Crop', draw: 'Draw', cover: 'Cover', text: 'Text' };
const TOOL_ICON: Record<EditTool, React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>> = {
  crop: Crop, draw: Pencil, cover: SquareDashed, text: Type,
};
const TOOL_HINT: Record<EditTool, string> = {
  crop: 'Drag over the photo to choose the part that is sent.',
  draw: 'Draw on the photo.',
  cover: 'Drag to cover a part. It is painted over in the photo that is sent and cannot be recovered.',
  text: 'Write the text, then touch the photo where it goes.',
};

/** The screen without its logic: the harness and the tests draw it with fixed props. */
export function PhotoEditorFrame({
  phase, tool, canUndo, edited, failed, textDraft, picture,
  onTool, onUndo, onClose, onSend, onSendOriginal, onRotate, onWholePhoto, onTextDraft, onAddText, wholePhoto,
}: {
  phase: EditorPhase;
  tool: EditTool;
  canUndo: boolean;
  edited: boolean;
  failed: boolean;
  textDraft: string;
  wholePhoto: boolean;
  picture: React.ReactNode;
  onTool: (t: EditTool) => void;
  onUndo: () => void;
  onClose: () => void;
  onSend: () => void;
  onSendOriginal: () => void;
  onRotate: () => void;
  onWholePhoto: () => void;
  onTextDraft: (s: string) => void;
  onAddText: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const textId = useId();
  const ready = phase === 'ready' || phase === 'sending';
  return (
    <div
      data-chat-theme="dark"
      data-testid="photo-editor"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[260000] flex flex-col overflow-y-auto"
      style={{ background: 'var(--ld-canvas)', color: 'var(--ld-ink)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      <header className="flex items-center gap-1 px-2 h-16 flex-none" style={{ borderBottom: '1px solid var(--ld-line)' }}>
        <button type="button" className="ld-icon-btn" onClick={onClose} aria-label={t("Close")}>
          <X size={20} strokeWidth={2} aria-hidden />
        </button>
        <h1 id={titleId} className="ld-title flex-1 text-center m-0">{t("Edit")}</h1>
        <button type="button" className="ld-icon-btn" onClick={onUndo} disabled={!canUndo || phase === 'sending'} aria-label={t("Undo")} style={!canUndo ? { opacity: 0.4 } : undefined}>
          <Undo2 size={20} strokeWidth={2} aria-hidden />
        </button>
      </header>

      <div className="flex-1 min-h-[180px] flex items-center justify-center px-4 py-3">
        {phase === 'loading' && (
          <div className="w-full h-full rounded-xl flex items-center justify-center" style={{ background: 'var(--ld-subtle)' }}>
            <p className="ld-meta m-0" aria-live="polite">{t("Opening the photo…")}</p>
          </div>
        )}
        {phase === 'error' && (
          <div className="max-w-[320px] text-center flex flex-col items-center gap-3" role="alert">
            <ImageOff size={28} strokeWidth={1.8} aria-hidden />
            <p className="ld-body m-0">{t("This photo cannot be edited in this browser.")}</p>
            <p className="ld-meta m-0">{t("You can send it as it is. Nothing has been sent yet.")}</p>
          </div>
        )}
        {ready && picture}
      </div>

      {ready && (
        <>
          <p className="ld-small text-center m-0 px-4" style={{ color: 'var(--ld-text-3)' }} aria-live="polite">{t(TOOL_HINT[tool])}</p>
          {tool === 'crop' && (
            <div className="flex justify-center gap-2 px-4 pt-2">
              <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" style={DARK_SECONDARY} onClick={onRotate} disabled={phase === 'sending'}>
                <RotateCw size={16} strokeWidth={2} aria-hidden />{t("Rotate")}
              </button>
              <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" style={DARK_SECONDARY} onClick={onWholePhoto} disabled={wholePhoto || phase === 'sending'}>
                {t("Whole photo")}
              </button>
            </div>
          )}
          {tool === 'text' && (
            <form className="flex gap-2 w-full max-w-[560px] mx-auto px-4 pt-2" onSubmit={(e) => { e.preventDefault(); onAddText(); }}>
              <label htmlFor={textId} className="sr-only">{t("Text on the photo")}</label>
              <input
                id={textId}
                value={textDraft}
                maxLength={MAX_TEXT_LENGTH}
                onChange={(e) => onTextDraft(e.target.value)}
                placeholder={t("Text on the photo")}
                className="flex-1 min-w-0 h-11 px-4 rounded-[22px] ld-body"
                style={{ background: 'var(--ld-surface)', border: '1px solid var(--ld-control-line)', color: 'var(--ld-ink)' }}
                enterKeyHint="done"
              />
              <button type="submit" className="ld-btn ld-btn--secondary" disabled={!textDraft.trim() || phase === 'sending'} style={{ ...DARK_SECONDARY, height: 44 }}>{t("Add")}</button>
            </form>
          )}
          <div className="flex flex-wrap justify-around gap-y-1 w-full max-w-[560px] mx-auto px-2 pt-3 pb-1" role="group" aria-label={t("Tools")}>
            {EDIT_TOOLS.map((id) => {
              const Icon = TOOL_ICON[id];
              const on = id === tool;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onTool(id)}
                  className="flex flex-col items-center justify-center gap-1 min-w-[64px] min-h-[56px] rounded-xl border-0 ld-small"
                  style={{ color: on ? 'var(--ld-ink)' : 'var(--ld-text-2)', fontWeight: on ? 600 : 500, background: on ? 'var(--ld-subtle)' : 'transparent' }}
                >
                  <Icon size={22} strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                  {t(TOOL_LABEL[id])}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="ld-bar flex-none" style={{ background: 'var(--ld-surface)', borderTop: '1px solid var(--ld-line)', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        <div className="w-full max-w-[560px] mx-auto">
        {failed && <p className="ld-meta m-0 !mb-2" role="alert" style={{ color: 'var(--ld-ink)' }}>{t("The photo could not be prepared. Nothing was sent.")}</p>}
        {phase === 'error' ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="ld-btn ld-btn--secondary" style={{ ...DARK_SECONDARY, height: 48 }} onClick={onClose}>{t("Cancel")}</button>
            <button type="button" className="ld-btn ld-btn--primary" style={DARK_PRIMARY} onClick={onSendOriginal}>
              <Send size={18} strokeWidth={2} aria-hidden />{t("Send as it is")}
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="ld-btn ld-btn--primary" style={DARK_PRIMARY} onClick={onSend} disabled={phase !== 'ready'}>
              <Send size={18} strokeWidth={2} aria-hidden />{phase === 'sending' ? t("Preparing…") : t("Send")}
            </button>
            <p className="ld-small text-center m-0 !mt-2" style={{ color: 'var(--ld-text-3)' }}>
              {edited
                ? t("Encrypted on this device before it leaves. With changes, a new picture is sent, without the camera's data.")
                : t("Encrypted on this device before it leaves.")}
            </p>
          </>
        )}
        </div>
      </div>
    </div>
  );
}

type Drag = { tool: EditTool; start: Pt } | null;

/** The editor. `onSend` gets the file to send: the original when nothing changed, else the new JPEG. */
export function PhotoEditorSheet({ file, onSend, onClose, initialTool = 'crop' }: {
  file: File;
  onSend: (file: File) => void;
  onClose: () => void;
  initialTool?: EditTool;
}) {
  const t = useT();
  const [phase, setPhase] = useState<EditorPhase>('loading');
  const [size, setSize] = useState<Size>({ w: 1, h: 1 });
  const [tool, setTool] = useState<EditTool>(initialTool);
  const [state, dispatch] = useReducer(editReducer, { ops: [] });
  const [live, setLive] = useState<EditOp | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<Drag>(null);

  const ops = state.ops;
  const edited = phase !== 'loading' && phase !== 'error' && hasEdits(ops, size);
  const turns = quarterTurns(ops);
  const crop = currentCrop(ops, size);

  // Decode once, upright, into a working canvas no larger than MAX_EDIT_SIDE.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') { setPhase('error'); return; }
      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => createImageBitmap(file));
      } catch {
        if (!cancelled) setPhase('error');
        return;
      }
      try {
        if (cancelled) return;
        const ws = workingSize(bitmap.width, bitmap.height);
        const base = document.createElement('canvas');
        base.width = ws.w;
        base.height = ws.h;
        const ctx = base.getContext('2d');
        if (!ctx) { setPhase('error'); return; }
        ctx.drawImage(bitmap, 0, 0, ws.w, ws.h);
        baseRef.current = base;
        setSize({ w: ws.w, h: ws.h });
        setPhase('ready');
      } finally {
        bitmap.close?.();
      }
    })();
    return () => { cancelled = true; };
  }, [file]);

  // Redraw what is shown after every change. The crop tool shows the whole photo with its part outlined.
  useEffect(() => {
    const canvas = canvasRef.current;
    const base = baseRef.current;
    if (!canvas || !base || (phase !== 'ready' && phase !== 'sending')) return;
    const full = tool === 'crop';
    const chosen = currentCrop(ops, size);
    const out = outputSize(full ? fullRect(size) : chosen, quarterTurns(ops));
    if (canvas.width !== out.w) canvas.width = out.w;
    if (canvas.height !== out.h) canvas.height = out.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const outline = full && !sameRect(chosen, fullRect(size)) ? chosen : null;
    renderEdit(ctx as unknown as EditCtx, base, size, ops, { full, live, outline });
  }, [ops, live, tool, size, phase]);

  const toSource = useCallback((e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const canvas = e.currentTarget;
    const o = displayToOutput(e.clientX, e.clientY, canvas.getBoundingClientRect(), { w: canvas.width, h: canvas.height });
    const shown = tool === 'crop' ? fullRect(size) : crop;
    return clampPt(outputToSource(o, shown, turns), size);
  }, [tool, size, crop, turns]);

  const addTextAt = useCallback((at: Pt) => {
    if (!textDraft.trim()) return;
    dispatch({ type: 'add', op: { kind: 'text', at, text: textDraft, size: textSizeFor(size), turns } });
    setTextDraft('');
  }, [textDraft, size, turns]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'ready') return;
    e.preventDefault();
    const p = toSource(e);
    if (tool === 'text') { addTextAt(p); return; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not every browser */ }
    dragRef.current = { tool, start: p };
    setLive(tool === 'draw' ? { kind: 'draw', points: [p], width: strokeWidthFor(size) } : null);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = toSource(e);
    if (drag.tool === 'draw') {
      setLive((cur) => (cur && cur.kind === 'draw' ? { ...cur, points: extendStroke(cur.points, p) } : cur));
    } else {
      const rect = normRect(drag.start, p, size, 1);
      setLive(rect ? (drag.tool === 'crop' ? { kind: 'crop', rect } : { kind: 'cover', rect }) : null);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const p = toSource(e);
    if (drag.tool === 'draw') {
      if (live && live.kind === 'draw') dispatch({ type: 'add', op: { ...live, points: extendStroke(live.points, p) } });
    } else {
      const rect = normRect(drag.start, p, size);
      if (rect) dispatch({ type: 'add', op: drag.tool === 'crop' ? { kind: 'crop', rect } : { kind: 'cover', rect } });
    }
    setLive(null);
  };
  const onPointerCancel = () => { dragRef.current = null; setLive(null); };

  const requestClose = useCallback(() => {
    if (phase === 'sending') return;
    if (edited) setConfirmClose(true);
    else onClose();
  }, [edited, onClose, phase]);

  useBackLayer(true, requestClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !confirmClose) { e.preventDefault(); requestClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmClose, requestClose]);

  const send = async () => {
    if (phase !== 'ready') return;
    setFailed(false);
    const base = baseRef.current;
    if (!edited || !base) { onSend(file); return; }
    setPhase('sending');
    try {
      const out = outputSize(crop, turns);
      const canvas = document.createElement('canvas');
      canvas.width = out.w;
      canvas.height = out.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      renderEdit(ctx as unknown as EditCtx, base, size, ops);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', EDIT_JPEG_QUALITY));
      if (!blob || blob.size === 0) throw new Error('no picture');
      onSend(new File([blob], editedFilename(file.name), { type: 'image/jpeg', lastModified: Date.now() }));
    } catch {
      setFailed(true);
      setPhase('ready');
    }
  };

  const picture = (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={t("Photo you are about to send")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className="block rounded-xl"
      style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', touchAction: 'none' }}
    />
  );

  return (
    <BodyPortal>
      <PhotoEditorFrame
        phase={phase}
        tool={tool}
        canUndo={ops.length > 0}
        edited={edited}
        failed={failed}
        textDraft={textDraft}
        wholePhoto={sameRect(crop, fullRect(size))}
        picture={picture}
        onTool={setTool}
        onUndo={() => dispatch({ type: 'undo' })}
        onClose={requestClose}
        onSend={() => { void send(); }}
        onSendOriginal={() => onSend(file)}
        onRotate={() => dispatch({ type: 'add', op: { kind: 'rotate' } })}
        onWholePhoto={() => dispatch({ type: 'add', op: { kind: 'crop', rect: fullRect(size) } })}
        onTextDraft={setTextDraft}
        onAddText={() => addTextAt({ x: crop.x + crop.w / 2, y: crop.y + crop.h / 2 })}
      />
      <ConfirmDialog
        open={confirmClose}
        title={t("Discard the changes?")}
        text={t("The photo has not been sent.")}
        confirmLabel={t("Discard")}
        onConfirm={() => { setConfirmClose(false); onClose(); }}
        onCancel={() => setConfirmClose(false)}
      />
    </BodyPortal>
  );
}
