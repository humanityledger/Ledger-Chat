'use client';

/**
 * Designs 221 (Accessibility) and 232 (More contrast), 23 Dec 2026. Settings › Chat appearance ›
 * Accessibility. One card: text size (opens the existing text size panel, design 226), more contrast
 * (its own panel with the switch and an example drawn with the live tokens) and reduce motion.
 *
 * Truth of the code (lib/chat/contrast.ts):
 *   - More contrast is the synced setting `high_contrast`: darker borders and secondary text; the
 *     status colours and gold do not change; it reaches your other devices with your settings.
 *   - Reduce motion has no switch in the app: everything follows the device's own setting, so the
 *     row says whether the device has it on, as an icon and a word, and where to change it.
 * Not from the boards: "Captions for voice notes" (design 221, [FUNCIÓN PROPUESTA]: there is no
 * transcription) and the reduce-motion switch (there is no app-level setting to switch).
 */

import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Eye, HelpCircle, Minus, Pause, Sliders, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdSwitch } from '@/components/ledger-ds';
import { REDUCED_MOTION_QUERY, contrastOn, deviceReducesMotion } from '@/lib/chat/contrast';

export type AccessibilityView = 'accessibility' | 'contrast';

export function AccessibilityPanel({
  textSizeLabel,
  highContrast,
  onHighContrast,
  onOpenTextSize,
  onClose,
  initialView = 'accessibility',
}: {
  textSizeLabel: string;
  highContrast: unknown;
  onHighContrast: (next: boolean) => void;
  onOpenTextSize: () => void;
  onClose: () => void;
  initialView?: AccessibilityView;
}) {
  const tr = useT();
  const [view, setView] = useState<AccessibilityView>(initialView);
  const on = contrastOn(highContrast);

  // null until read on the device: the row never claims a state it has not read.
  const [motion, setMotion] = useState<boolean | null>(null);
  useEffect(() => {
    setMotion(deviceReducesMotion(typeof window === 'undefined' ? null : window));
    let mq: MediaQueryList | null = null;
    try { mq = window.matchMedia(REDUCED_MOTION_QUERY); } catch { mq = null; }
    if (!mq || typeof mq.addEventListener !== 'function') return;
    const onChange = () => setMotion(deviceReducesMotion(window));
    mq.addEventListener('change', onChange);
    return () => mq?.removeEventListener('change', onChange);
  }, []);

  if (view === 'contrast') {
    return (
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="settings-contrast">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView('accessibility')} aria-label={tr("Back")} className="ld-icon-btn"><ChevronLeft size={20} aria-hidden="true" /></button>
          <h3 className="ld-title flex-1 min-w-0">{tr("More contrast")}</h3>
          <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="ld-card">
          <div className="ld-row">
            <span className="ld-row__text">
              <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("More contrast")}</span>
              <span className="ld-small block">{tr("Darker borders and secondary text")}</span>
            </span>
            <LdSwitch checked={on} onChange={onHighContrast} label={tr("More contrast")} />
          </div>
        </div>
        {/* An example drawn with the same tokens the app uses, so it shows the real result. */}
        <div className="ld-card ld-card--pad" aria-hidden="true" data-testid="contrast-preview">
          <p className="ld-body">{tr("Main text")}</p>
          <p className="ld-meta" style={{ marginTop: 4 }}>{on ? tr("Secondary text with more contrast") : tr("Secondary text")}</p>
          <div style={{ marginTop: 10, height: 1, background: 'var(--ld-line)' }} />
        </div>
        <div className="ld-note">
          <span style={{ flex: 'none', marginTop: 2 }}><Eye size={16} aria-hidden="true" /></span>
          <span>{tr("Useful in bright light or with low vision. The status colours do not change, and the setting reaches your other devices.")}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="settings-accessibility">
      <div className="flex items-center justify-between gap-2">
        <h3 className="ld-title">{tr("Accessibility")}</h3>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="ld-card">
        <button type="button" className="ld-row" onClick={onOpenTextSize}>
          <span className="ld-row__icon"><Sliders size={18} aria-hidden="true" /></span>
          <span className="ld-row__text">
            <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("Text size")}</span>
            <span className="ld-small block">{textSizeLabel}</span>
          </span>
          <ChevronRight size={18} className="text-[var(--ld-text-3)]" aria-hidden="true" />
        </button>
        <button type="button" className="ld-row" onClick={() => setView('contrast')} data-testid="open-contrast">
          <span className="ld-row__icon"><Eye size={18} aria-hidden="true" /></span>
          <span className="ld-row__text">
            <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("More contrast")}</span>
            <span className="ld-small block">{on ? tr("On") : tr("Off")}</span>
          </span>
          <ChevronRight size={18} className="text-[var(--ld-text-3)]" aria-hidden="true" />
        </button>
        <div className="ld-row" data-testid="reduce-motion-row">
          <span className="ld-row__icon"><Pause size={18} aria-hidden="true" /></span>
          <span className="ld-row__text">
            <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("Reduce motion")}</span>
            <span className="ld-small block">{tr("Follows your device's setting.")}</span>
          </span>
          {motion === null ? null : (
            <span className="ld-meta inline-flex items-center gap-1 flex-none" role="status">
              {motion ? <Check size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}
              {motion ? tr("On") : tr("Off")}
            </span>
          )}
        </div>
      </div>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><HelpCircle size={16} aria-hidden="true" /></span>
        <span>
          {tr("If something does not work with a screen reader or the keyboard, tell us.")}{' '}
          <a href="/support" className="underline" style={{ color: 'var(--ld-ink)', fontWeight: 500 }}>{tr("Support and reports")}</a>
        </span>
      </div>
    </div>
  );
}
