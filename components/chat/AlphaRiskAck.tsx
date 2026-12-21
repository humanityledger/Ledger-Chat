'use client';
/**
 * Explicit risk acknowledgement shown before any agreement on Aztec Alpha (G2, G4).
 * Both boxes start unchecked on every mount; the policy refuses without them.
 *
 * Design 295 (14 Dec 2026): the board structure. Each risk is a row with its icon, a short title
 * and one line, inside an ld card in ink and white (no orange panel), and the closing line about
 * amounts. The two boxes and what they record (RiskAcknowledgement) are unchanged.
 */
import React from 'react';
import { AlertTriangle, ShieldOff, Eye } from 'lucide-react';
import type { RiskAcknowledgement } from '@/lib/aztec/chat-agreements';
import { useT } from '@/lib/i18n/client';

export const NO_ACK: RiskAcknowledgement = { unaudited: false, publicFeePayer: false };

export function AlphaRiskAck({ value, onChange, disabled, kind = 'agreement' }: { value: RiskAcknowledgement; onChange: (v: RiskAcknowledgement) => void; disabled?: boolean; kind?: 'agreement' | 'payment' }) {
  const t = useT();
  const box = 'mt-[3px] h-[18px] w-[18px] shrink-0 accent-[var(--ld-ink)]';
  return (
    <fieldset className="ld-card m-0 p-0 min-w-0" disabled={disabled} data-testid="alpha-risk-ack">
      <legend className="sr-only">{t("Risks on Aztec Alpha")}</legend>
      <div className="ld-row" style={{ alignItems: 'flex-start' }}>
        <span className="ld-row__icon" aria-hidden="true"><AlertTriangle size={18} /></span>
        <span className="ld-row__text">
          <span className="ld-body" style={{ fontWeight: 600 }}>{t("Aztec is in alpha")}</span>
          <span className="ld-small">{t("It can have serious bugs.")}</span>
        </span>
      </div>
      <label className="ld-row cursor-pointer" style={{ alignItems: 'flex-start' }}>
        <span className="ld-row__icon" aria-hidden="true"><ShieldOff size={18} /></span>
        <span className="ld-row__text">
          <span className="ld-body" style={{ fontWeight: 600 }}>{t("No external audit yet")}</span>
          <span className="ld-small">{t("{value} Real funds can be lost. Use only an amount you can afford to lose.", { value: kind === 'payment' ? t("This app has no external security audit.") : t("These contracts have no external security audit.") })}</span>
        </span>
        <input type="checkbox" className={box} checked={value.unaudited} onChange={(e) => onChange({ ...value, unaudited: e.target.checked })} aria-label={t("No external audit yet")} />
      </label>
      <label className="ld-row cursor-pointer" style={{ alignItems: 'flex-start' }}>
        <span className="ld-row__icon" aria-hidden="true"><Eye size={18} /></span>
        <span className="ld-row__text">
          <span className="ld-body" style={{ fontWeight: 600 }}>{t("Public fee")}</span>
          <span className="ld-small">{t("My account pays the network fee publicly, so my transactions can be linked to each other. Amounts and recipients stay private.")}</span>
        </span>
        <input type="checkbox" className={box} checked={value.publicFeePayer} onChange={(e) => onChange({ ...value, publicFeePayer: e.target.checked })} aria-label={t("Public fee")} />
      </label>
      <p className="ld-small px-4 py-3 m-0">{t("Use amounts you can afford to lose while the beta lasts.")}</p>
    </fieldset>
  );
}

export const acked = (v: RiskAcknowledgement) => v.unaudited && v.publicFeePayer;
