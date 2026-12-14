/** Design 295 (14 Dec 2026): beta risks on the board structure; what the boxes record is unchanged. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const src = fs.readFileSync('components/chat/AlphaRiskAck.tsx', 'utf8');

describe('Beta risks (295)', () => {
  it('each risk is an ld row with icon, title and line, in ink (no orange panel)', () => {
    expect(src).toContain('data-testid="alpha-risk-ack"');
    expect(src).toContain('t("Aztec is in alpha")');
    expect(src).toContain('t("No external audit yet")');
    expect(src).toContain('t("Public fee")');
    expect(src).toContain('t("Use amounts you can afford to lose while the beta lasts.")');
    expect(src).not.toMatch(/#fdf0eb|#f5d3c4/);
  });
  it('still records both acknowledgements, both off on mount, and both are required', () => {
    expect(src).toContain('export const NO_ACK: RiskAcknowledgement = { unaudited: false, publicFeePayer: false };');
    expect(src).toContain('onChange({ ...value, unaudited: e.target.checked })');
    expect(src).toContain('onChange({ ...value, publicFeePayer: e.target.checked })');
    expect(src).toContain('export const acked = (v: RiskAcknowledgement) => v.unaudited && v.publicFeePayer;');
  });
  it('makes no claim the code does not back: no audit claim, no recovery promise', () => {
    expect(src).not.toMatch(/audited by|nadie puede recuperar|no one can recover/i);
  });
});
