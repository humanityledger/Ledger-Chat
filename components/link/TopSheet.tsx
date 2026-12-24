'use client';
/**
 * A question that must be seen whatever is open (24 Dec 2026). Drawn on the page itself, not inside the
 * chat: Settings covers the whole phone (z 1000), so a question drawn in the chat waited behind it until
 * the person happened to leave Settings. Same level as DeviceKeyApprover (2000).
 */
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function TopSheet({ labelledBy, testId, children }: { labelledBy: string; testId?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => { try { before?.focus?.({ preventScroll: true }); } catch { /* it is gone */ } };
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[2000] bg-[#141900]/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" role="alertdialog" aria-modal="true" aria-labelledby={labelledBy} data-testid={testId}>
      <div ref={box} tabIndex={-1} className="w-full sm:max-w-sm max-h-[100dvh] overflow-y-auto bg-white text-[#141900] rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl outline-none" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
