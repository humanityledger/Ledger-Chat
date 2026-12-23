'use client';
/**
 * /connect on a phone (29 Nov 2026): "Scan the code from your computer". Full-screen camera with a
 * framed window; it reads the single-use code the computer shows in Settings → Linked devices
 * (components/link/PhoneLinkQr.tsx) and hands the invite to the link screen. BarcodeDetector where the
 * browser has it, jsQR everywhere (Safari). A photo of the code works when the camera does not.
 * Only links to this site are accepted (lib/g8/deviceKey.ts inviteFrom).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import { AlertCircle, Check, ImageUp, RotateCcw, X } from 'lucide-react';
import { useSecureCamera } from '@/hooks/useSecureCamera';
import { inviteFrom } from '@/lib/g8/deviceKey';
import { LedgerChatIcon } from '@/components/shared/LedgerChatLogo';
import { useT } from '@/lib/i18n/client';
import s from './PhoneLink.module.css';

async function decodeFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const code = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
    if (!code?.data) throw new Error('none');
    return code.data;
  } finally { URL.revokeObjectURL(url); }
}

export function PhoneLinkScanner({ isOpen, onClose, onInvite }: { isOpen: boolean; onClose: () => void; onInvite: (invite: string) => void }) {
  const t = useT();
  const [mounted, setMounted] = useState(false);
  const [found, setFound] = useState(false);
  const [bad, setBad] = useState(false);
  const busy = useRef(false);
  const detector = useRef<any>(undefined);
  const lastJsQr = useRef(0);
  const badTimer = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cb = useRef({ onInvite, onClose });
  cb.current = { onInvite, onClose };
  useEffect(() => setMounted(true), []);

  const handle = useCallback((text: string) => {
    if (busy.current) return;
    const inv = inviteFrom(text);
    if (!inv) {
      setBad(true);
      if (badTimer.current) window.clearTimeout(badTimer.current);
      badTimer.current = window.setTimeout(() => setBad(false), 2200);
      return;
    }
    busy.current = true;
    setBad(false);
    setFound(true);
    try { navigator.vibrate?.(25); } catch { /* none */ }
    window.setTimeout(() => cb.current.onInvite(inv), 380);
  }, []);
  const handleRef = useRef(handle);
  handleRef.current = handle;

  const { videoRef, canvasRef, error: camError, startCamera, stopCamera } = useSecureCamera({
    facingMode: 'environment',
    onFrame: useCallback((canvas: HTMLCanvasElement) => {
      if (busy.current) return;
      if (detector.current === undefined) {
        const Ctor = typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;
        try { detector.current = Ctor ? new Ctor({ formats: ['qr_code'] }) : null; } catch { detector.current = null; }
      }
      if (detector.current) {
        detector.current.detect(canvas).then((codes: any[]) => { const v = codes?.[0]?.rawValue; if (v) handleRef.current(v); }).catch(() => {});
        return;
      }
      const now = performance.now();
      if (now - lastJsQr.current < 120) return;
      lastJsQr.current = now;
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || !canvas.width) return;
        // The centre square only: faster, and the code is framed there.
        const side = Math.floor(Math.min(canvas.width, canvas.height) * 0.8);
        const x = Math.floor((canvas.width - side) / 2), y = Math.floor((canvas.height - side) / 2);
        const d = ctx.getImageData(x, y, side, side);
        const code = jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
        if (code?.data) handleRef.current(code.data);
      } catch { /* next frame */ }
    }, []),
  });

  useEffect(() => {
    if (!isOpen) { stopCamera(); return; }
    busy.current = false; setFound(false); setBad(false);
    const id = window.setTimeout(() => { void startCamera(); }, 60);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cb.current.onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.clearTimeout(id); stopCamera(); window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [isOpen, startCamera, stopCamera]);

  const onFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    busy.current = false;
    try { handle(await decodeFile(f)); } catch { setBad(true); }
  }, [handle]);

  if (!isOpen || !mounted) return null;
  return createPortal(
    <div className={s.scan} role="dialog" aria-modal="true" aria-label={t('Scan the code from your other device')}>
      <video ref={videoRef} className={s.video} playsInline muted autoPlay />
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      {/* Dim everything but the window. */}
      <div className={s.cut} aria-hidden="true" />
      <div className={s.win} data-found={found ? 'true' : undefined} aria-hidden="true">
        <i className={s.bracket} data-c="tl" /><i className={s.bracket} data-c="tr" />
        <i className={s.bracket} data-c="bl" /><i className={s.bracket} data-c="br" />
      </div>
      <div className={s.topbar}>
        <span className={s.brand}><LedgerChatIcon size={26} />Ledger Chat</span>
        <button type="button" className={s.close} onClick={onClose} aria-label={t('Close')}><X size={19} /></button>
      </div>
      {camError ? (
        <div className={s.camErr}>
          {t('The camera is not available. Allow camera access for ledgerchat.org in your browser settings, or choose a photo of the code.')}
        </div>
      ) : (
        // Design 027 (15 Dec 2026): what this screen does, where the code is, and (below) what happens next.
        <div className={s.hint} data-testid="link-scan-hint">
          <b>{t('Link this device')}</b>
          <span>{t('On your other phone or computer: Settings → Linked devices → Show the code.')}</span>
          <span role="status" aria-live="polite">
            {found ? <span className={s.pill}><Check size={14} aria-hidden="true" />{t('Code found')}</span>
              : bad ? <span className={`${s.pill} ${s.pillBad}`}><AlertCircle size={14} aria-hidden="true" />{t('This is not a Ledger Chat link code')}</span> : null}
          </span>
        </div>
      )}
      <div className={s.dock}>
        <p className={s.dockNote}>{t('Your other device will ask you to confirm, and this device will create its own passkey with Face ID, your fingerprint or your screen lock.')}</p>
        {camError ? <button type="button" onClick={() => void startCamera()}><RotateCcw size={16} aria-hidden="true" />{t('Try the camera again')}</button> : null}
        <button type="button" onClick={() => fileRef.current?.click()}><ImageUp size={16} aria-hidden="true" />{t('Choose a photo of the code')}</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
    </div>,
    document.body,
  );
}
