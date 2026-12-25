'use client';
/**
 * "Link a computer" on the phone (29 Nov 2026). Replaces the generic scanner for session codes
 * (UniversalScanModal mode "session-only" renders this).
 *
 * Camera full screen with a framed viewfinder, then a confirmation sheet naming the computer, then
 * the link. No wallet anywhere: the phone's own session (opened with ZKPassport and a passkey) is the
 * account, and the server links a computer only for an account verified with ZKPassport
 * (app/api/auth/qr-mobile-link). Afterwards the computer asks this phone, with Face ID, for the
 * signatures it needs (components/link/LinkedDeviceApprover.tsx).
 *
 * 24 Dec 2026: the scanner stays open until that first signature, and says so. It used to close after
 * 1.6 s, back to Settings, with the last step still to come (lib/link/approval-flow.ts).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import { Check, ImageUp, Laptop, Loader2, RotateCcw, ScanFace, ShieldCheck, X } from 'lucide-react';
import { useSecureCamera } from '@/hooks/useSecureCamera';
import { parseScanPayload } from '@/lib/scan/parseScanPayload';
import { completeSessionHandshake, previewLink } from '@/lib/scan/sessionHandshake';
import { APPROVAL_WAIT_MS, approverReady, LINK_APPROVAL_EVENT, type LinkApprovalDetail } from '@/lib/link/approval-flow';
import { useT } from '@/lib/i18n/client';

type Phase =
  | { k: 'camera' }
  | { k: 'checking' }
  | { k: 'confirm'; data: string; label: string }
  | { k: 'linking'; label: string }
  | { k: 'approve'; label: string; deviceId?: string }
  | { k: 'done'; label: string; history?: boolean }
  | { k: 'error'; message: string; signIn?: boolean; verify?: boolean };

/** Decodes a QR from a photo of the code (when the camera is not available). */
async function decodeFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('image'));
      i.src = url;
    });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const code = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
    if (!code?.data) throw new Error('none');
    return code.data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LinkComputerScanner({
  isOpen,
  onClose,
  address,
  onLinked,
}: {
  isOpen: boolean;
  onClose: () => void;
  address?: string | null;
  onLinked?: (data: string) => void;
}) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ k: 'camera' });
  const [mounted, setMounted] = useState(false);
  const busyRef = useRef(false);
  const lastJsQr = useRef(0);
  const detectorRef = useRef<{ detect: (c: HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>> } | null | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onLinkedRef = useRef(onLinked);
  onLinkedRef.current = onLinked;

  useEffect(() => setMounted(true), []);

  const handleCode = useCallback(async (text: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    if (parseScanPayload(text).type !== 'session') {
      setPhase({ k: 'error', message: t('This is not a Ledger Chat code. On your computer, open ledgerchat.org/connect, choose "Use your phone" and scan the code shown there.') });
      return;
    }
    setPhase({ k: 'checking' });
    const preview = await previewLink(text);
    if (!preview.ok) {
      setPhase({ k: 'error', message: t(preview.message), signIn: !!preview.needsWallet, verify: !!preview.verify });
      return;
    }
    setPhase({ k: 'confirm', data: text, label: t(preview.label) });
  }, [t]);

  const handleRef = useRef(handleCode);
  handleRef.current = handleCode;

  const { videoRef, canvasRef, error: camError, startCamera, stopCamera } = useSecureCamera({
    facingMode: 'environment',
    onFrame: useCallback((canvas: HTMLCanvasElement) => {
      if (busyRef.current) return;
      if (detectorRef.current === undefined) {
        const Ctor = typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;
        try { detectorRef.current = Ctor ? new Ctor({ formats: ['qr_code'] }) : null; } catch { detectorRef.current = null; }
      }
      const det = detectorRef.current;
      if (det) {
        det.detect(canvas).then((codes) => {
          const v = codes?.[0]?.rawValue;
          if (v && !busyRef.current) void handleRef.current(v);
        }).catch(() => {});
      }
      // jsQR as well (Safari has no BarcodeDetector), a few times a second: it is the heavy one.
      const now = performance.now();
      if (now - lastJsQr.current < 140) return;
      lastJsQr.current = now;
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || !canvas.width) return;
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
        if (code?.data && !busyRef.current) void handleRef.current(code.data);
      } catch { /* next frame */ }
    }, []),
  });

  // Camera only while the viewfinder is on screen.
  const cameraOn = isOpen && phase.k === 'camera';
  useEffect(() => {
    if (!cameraOn) { stopCamera(); return; }
    busyRef.current = false;
    const id = setTimeout(() => { void startCamera(); }, 120);
    return () => { clearTimeout(id); stopCamera(); };
  }, [cameraOn, startCamera, stopCamera]);

  // Fresh state each time it opens; Esc closes.
  useEffect(() => {
    if (!isOpen) return;
    setPhase({ k: 'camera' });
    busyRef.current = false;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [isOpen]);

  const rescan = useCallback(() => { busyRef.current = false; setPhase({ k: 'camera' }); }, []);

  const link = useCallback(async () => {
    if (phase.k !== 'confirm') return;
    const { data, label } = phase;
    setPhase({ k: 'linking', label });
    try {
      // No signer is passed: the phone's session is the account, nothing is signed with a wallet.
      const r = await completeSessionHandshake(data, () => (address ? address.toLowerCase() : null));
      if (!r.ok) { setPhase({ k: 'error', message: t(r.message), signIn: !!r.needsWallet, verify: !!r.verify }); return; }
      const more = approverReady();
      setPhase(more ? { k: 'approve', label, deviceId: r.deviceId } : { k: 'done', label });
      try { navigator.vibrate?.(30); } catch { /* no vibration */ }
      onLinkedRef.current?.(data);
      if (!more) setTimeout(() => onCloseRef.current(), 1600);
    } catch {
      setPhase({ k: 'error', message: t('The computer could not be linked. Refresh the code on the computer and scan it again.') });
    }
  }, [phase, address, t]);

  // The last step: the computer asks, the person approves over this screen, and it closes by itself.
  const waitingFor = phase.k === 'approve' ? phase.deviceId : undefined;
  const waiting = isOpen && phase.k === 'approve';
  useEffect(() => {
    if (!waiting) return;
    const onApproval = (e: Event) => {
      const d = (e as CustomEvent<LinkApprovalDetail>).detail;
      if (!d || d.kind !== 'xmtp' || (waitingFor && d.deviceId !== waitingFor)) return;
      if (!d.ok) { onCloseRef.current(); return; }
      setPhase((p) => (p.k === 'approve' ? { k: 'done', label: p.label, history: d.history } : p));
    };
    // A computer that was linked before is already registered and asks nothing.
    const closing = setTimeout(() => onCloseRef.current(), APPROVAL_WAIT_MS);
    window.addEventListener(LINK_APPROVAL_EVENT, onApproval);
    return () => { clearTimeout(closing); window.removeEventListener(LINK_APPROVAL_EVENT, onApproval); };
  }, [waiting, waitingFor]);
  const approved = isOpen && phase.k === 'done' && phase.history !== undefined;
  useEffect(() => {
    if (!approved) return;
    const id = setTimeout(() => onCloseRef.current(), 4_000);
    return () => clearTimeout(id);
  }, [approved]);

  const onFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    busyRef.current = false;
    try { await handleCode(await decodeFile(f)); }
    catch { setPhase({ k: 'error', message: t('No code was found in that photo. Take it straight on, with the whole code in the picture.') }); }
  }, [handleCode, t]);

  if (!isOpen || !mounted) return null;

  const sheet = (() => {
    switch (phase.k) {
      case 'camera':
        return (
          <>
            <p className="text-[17px] font-semibold text-[#141900]">{t('Point your phone at the code')}</p>
            <ol className="mt-3 space-y-2 text-[14px] leading-[1.5] text-[#4b4f3b]">
              <li className="flex gap-3"><span className="lg-recessed mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2ede4] text-[12px] font-semibold text-[#141900]">1</span><span>{t('On your computer, open ledgerchat.org/connect.')}</span></li>
              <li className="flex gap-3"><span className="lg-recessed mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2ede4] text-[12px] font-semibold text-[#141900]">2</span><span>{t('Choose "Use your phone" and scan the code shown there.')}</span></li>
            </ol>
            {camError ? (
              <p className="mt-3 rounded-2xl bg-[#fdeeec] px-4 py-3 text-[13.5px] leading-[1.5] text-[#a82e25]">{t('The camera is not available. Allow camera access for ledgerchat.org in your browser settings, or choose a photo of the code.')}</p>
            ) : null}
            <div className="mt-4 flex gap-2">
              {camError ? (
                <button type="button" onClick={() => void startCamera()} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#141900] text-[15px] font-semibold text-white">
                  <RotateCcw size={16} aria-hidden="true" />{t('Try the camera again')}
                </button>
              ) : null}
              <button type="button" onClick={() => fileRef.current?.click()} className="lg-pill flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-[#e8e8e6] bg-white text-[15px] font-medium text-[#141900]">
                <ImageUp size={16} aria-hidden="true" />{t('Choose a photo of the code')}
              </button>
            </div>
          </>
        );
      case 'checking':
        return (
          <div className="flex items-center gap-3 py-2">
            <Loader2 size={20} className="animate-spin text-[#141900]" aria-hidden="true" />
            <p className="text-[15px] font-medium text-[#141900]">{t('Reading the code…')}</p>
          </div>
        );
      case 'confirm':
      case 'linking':
        return (
          <>
            <div className="flex items-center gap-3">
              <span className="lg-recessed flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f2ede4]"><Laptop size={22} className="text-[#141900]" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="text-[13px] text-[#626554]">{t('Link this computer?')}</p>
                <p className="truncate text-[17px] font-semibold text-[#141900]">{phase.label}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5 text-[13.5px] leading-[1.5] text-[#4b4f3b]">
              <li className="flex gap-2.5"><ShieldCheck size={17} className="mt-[1px] shrink-0 text-[#141900]" aria-hidden="true" /><span>{t('It opens your account, already verified with ZKPassport, on that computer. No new verification and no wallet.')}</span></li>
              <li className="flex gap-2.5"><ScanFace size={17} className="mt-[1px] shrink-0 text-[#141900]" aria-hidden="true" /><span>{t('Your keys stay on this phone. When the computer needs a signature, this phone asks you for Face ID.')}</span></li>
            </ul>
            <p className="mt-3 text-[12.5px] text-[#626554]">{t('Only link a computer you are using right now. You can unlink it at any time in Settings → Linked devices.')}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={rescan} disabled={phase.k === 'linking'} className="lg-pill h-12 flex-1 rounded-2xl border border-[#e8e8e6] bg-white text-[15px] font-medium text-[#141900] disabled:opacity-50">{t('Cancel')}</button>
              <button type="button" onClick={() => void link()} disabled={phase.k === 'linking'} className="flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-[#141900] text-[15px] font-semibold text-white disabled:opacity-80">
                {phase.k === 'linking' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
                {phase.k === 'linking' ? t('Linking…') : t('Link this computer')}
              </button>
            </div>
          </>
        );
      case 'approve':
        return (
          <div role="status" data-testid="link-approve-wait">
            <div className="flex items-center gap-3">
              <Loader2 size={20} className="shrink-0 animate-spin text-[#141900]" aria-hidden="true" />
              <p className="text-[17px] font-semibold text-[#141900]">{t('Computer linked. One step left')}</p>
            </div>
            <p className="mt-2 text-[14px] leading-[1.55] text-[#4b4f3b]">{t('In a few seconds {label} asks to turn on your chats. The question appears here, on this screen.', { label: phase.label })}</p>
            <button type="button" onClick={onClose} className="lg-pill mt-4 h-12 w-full rounded-2xl border border-[#e8e8e6] bg-white text-[15px] font-medium text-[#141900]">{t('Close')}</button>
          </div>
        );
      case 'done':
        return (
          <div className="flex flex-col items-center py-2 text-center" role="status">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#141900] text-white motion-safe:animate-[hl-pop_.35s_ease-out]"><Check size={26} strokeWidth={2.4} aria-hidden="true" /></span>
            <p className="mt-3 text-[17px] font-semibold text-[#141900]">{t('Computer linked')}</p>
            <p className="mt-1 text-[14px] text-[#4b4f3b]">{t('{label} is opening your chats.', { label: phase.label })}</p>
            {phase.history ? <p className="mt-1 text-[14px] leading-[1.5] text-[#4b4f3b]">{t('Keep Ledger Chat open on this phone for a moment while your earlier messages arrive there.')}</p> : null}
          </div>
        );
      case 'error':
        return (
          <>
            <p className="text-[17px] font-semibold text-[#141900]">{phase.signIn && !phase.verify ? t('Sign in on this phone first') : t('That did not work')}</p>
            <p className="mt-2 text-[14px] leading-[1.55] text-[#4b4f3b]">{phase.message}</p>
            <div className="mt-4 flex gap-2">
              {phase.signIn ? (
                <a href={phase.verify ? '/connect?verify=1' : '/connect'} className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-[#141900] text-[15px] font-semibold text-white">{phase.verify ? t('Verify with ZKPassport') : t('Sign in')}</a>
              ) : (
                <button type="button" onClick={rescan} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#141900] text-[15px] font-semibold text-white">
                  <RotateCcw size={16} aria-hidden="true" />{t('Scan again')}
                </button>
              )}
            </div>
          </>
        );
    }
  })();

  return createPortal(
    <div className="fixed inset-0 z-[700] flex flex-col bg-[#141900] text-white" role="dialog" aria-modal="true" aria-labelledby="link-scan-title">
      <style>{`
        @keyframes hl-scan-sweep { 0% { transform: translateY(0); opacity: 0 } 12% { opacity: 1 } 88% { opacity: 1 } 100% { transform: translateY(calc(var(--vf) - 2px)); opacity: 0 } }
        @keyframes hl-pop { 0% { transform: scale(.6); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .hl-scan-sweep { animation: none !important; opacity: .0 } }
      `}</style>

      {/* Camera */}
      <div className="absolute inset-0 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" autoPlay playsInline muted aria-hidden="true" />
        <canvas ref={canvasRef} className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0" aria-hidden="true" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-4" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-md">
          <X size={19} aria-hidden="true" />
        </button>
        <h2 id="link-scan-title" className="text-[16px] font-semibold tracking-[-0.01em]">{t('Link a computer')}</h2>
        <span className="h-10 w-10" aria-hidden="true" />
      </div>

      {/* Viewfinder */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-8">
        <div
          className="relative aspect-square w-full max-w-[300px] rounded-[30px]"
          style={{ boxShadow: '0 0 0 100vmax rgba(20,25,0,0.58)', ['--vf' as any]: 'min(300px, calc(100vw - 64px))' }}
        >
          {(['left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-[30px]', 'right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-[30px]', 'left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-[30px]', 'right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-[30px]'] as const).map((c) => (
            <span key={c} className={`absolute h-12 w-12 border-white ${c}`} aria-hidden="true" />
          ))}
          {phase.k === 'camera' && !camError ? (
            <span className="hl-scan-sweep absolute inset-x-5 top-0 h-[2px] rounded-full bg-white/90 shadow-[0_0_14px_rgba(255,249,242,0.8)]" style={{ animation: 'hl-scan-sweep 2.2s ease-in-out infinite' }} aria-hidden="true" />
          ) : null}
          {phase.k !== 'camera' ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-[30px] bg-[#141900]/40 backdrop-blur-[2px]" aria-hidden="true">
              {phase.k === 'done' ? <Check size={44} strokeWidth={2.4} /> : phase.k === 'error' ? null : <Loader2 size={30} className="animate-spin" />}
            </span>
          ) : null}
        </div>
      </div>

      {/* Sheet */}
      <div className="relative z-10 rounded-t-[28px] bg-white px-5 pt-5 text-[#141900] shadow-[0_-12px_40px_rgba(20,25,0,0.25)]" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }} aria-live="polite">
        <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-[#e8e8e6]" aria-hidden="true" />
        {sheet}
      </div>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
    </div>,
    document.body,
  );
}

export default LinkComputerScanner;
