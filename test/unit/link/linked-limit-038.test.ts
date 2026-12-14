/** Design 038 (14 Dec 2026): the limit of linked computers, as the server enforces it. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const panel = fs.readFileSync('components/link/LinkedDevicesPanel.tsx', 'utf8');
const server = fs.readFileSync('lib/auth/linkedDevices.ts', 'utf8');
const hydrate = fs.readFileSync('app/api/auth/qr-hydrate/route.ts', 'utf8');

describe('Linked computers limit (038)', () => {
  it('the panel limit equals the server MAX_DEVICES', () => {
    const shown = Number(panel.match(/export const LINKED_COMPUTERS_MAX = (\d+);/)?.[1]);
    const enforced = Number(server.match(/export const MAX_DEVICES = (\d+);/)?.[1]);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBe(enforced);
  });
  it('shows the count against the limit and, at the limit, what linking another does', () => {
    expect(panel).toContain('data-testid="linked-count"');
    expect(panel).toContain("t('{count} of {max}', { count: data.devices.length, max: LINKED_COMPUTERS_MAX })");
    expect(panel).toContain('data.devices.length >= LINKED_COMPUTERS_MAX');
    expect(panel).toContain("t('You have reached {max} linked computers. Linking another signs out the one linked longest ago; to choose which, unlink one first.'");
  });
  it('that sentence is what the server does: the oldest is dropped and its token revoked', () => {
    expect(server).toContain('list.splice(0, list.length - MAX_DEVICES)');
    expect(hydrate).toContain('dropped.map(d => revokeFingerprint(d.tokenFp');
  });
});
