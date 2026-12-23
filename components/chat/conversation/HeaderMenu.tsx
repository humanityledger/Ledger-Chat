'use client';
/**
 * The More menu of a conversation, drawn on the page and not inside the header (23 Dec 2026). The header is glass, and
 * a fixed layer inside glass is confined to it: a touch outside did not close the menu, the attachments could open at
 * the same time, and the text behind showed through because glass inside glass does not blur.
 */
import React, { useLayoutEffect, useState } from 'react';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';

export function HeaderMenu({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    const place = (): void => { const b = document.querySelector('[data-conversation-header] [aria-haspopup="menu"]')?.getBoundingClientRect(); setAt(b && b.width ? { top: b.bottom + 6, right: Math.max(12, document.documentElement.clientWidth - b.right) } : { top: 78, right: 12 }); };
    place(); window.addEventListener('resize', place); return () => window.removeEventListener('resize', place);
  }, []);
  if (!at) return null;
  return (
    <BodyPortal>
      <div className="fixed inset-0 z-[240000]" onClick={onClose} aria-hidden="true" data-testid="header-menu-scrim" />
      <div role="menu" aria-label={label} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} style={{ background: 'rgba(255, 249, 242, 0.96)', top: at.top, right: at.right, maxHeight: `min(640px, calc(100dvh - ${Math.round(at.top)}px - 16px))` }} className="fixed z-[240001] w-[288px] max-w-[calc(100vw-24px)] lg-sheet rounded-[22px] shadow-[0_28px_60px_-16px_rgba(16,24,40,0.28)] p-1.5 overflow-y-auto overscroll-contain">{children}</div>
    </BodyPortal>
  );
}
