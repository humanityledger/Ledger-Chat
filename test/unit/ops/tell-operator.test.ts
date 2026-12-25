/** A notice that nobody receives says why (lib/ops/watch.ts). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const took = vi.hoisted(() => ({ push: false, configured: true, error: null as null | { name: string; message: string } }));
vi.mock('@/lib/push/notifyOwnDevices', () => ({ notifyOwnDevices: async () => took.push }));
vi.mock('@/lib/push/devices', () => ({ pushConfigured: () => took.configured }));
vi.mock('resend', () => ({ Resend: class { emails = { send: async () => ({ error: took.error }) }; } }));
import { hasChannel, tellOperator } from '@/lib/ops/watch';

const WALLET = '0x' + 'ab'.repeat(20), msg = { title: 'Fallan pagos', body: '3 de 5' };
beforeEach(() => { Object.assign(took, { push: false, configured: true, error: null }); });
afterEach(() => { vi.unstubAllEnvs(); });

it('push: says that no device took it, or that the keys are missing', async () => {
  vi.stubEnv('OPS_ALERT_WALLETS', WALLET); vi.stubEnv('OPS_ALERT_EMAIL', '');
  expect(await tellOperator(msg)).toEqual({ used: [], failed: [expect.stringMatching(/^push: no device .*turn notifications on/)] });
  took.configured = false;
  expect((await tellOperator(msg)).failed).toEqual(['push: the VAPID keys are missing']);
  took.push = true;
  expect(await tellOperator(msg)).toEqual({ used: ['push'], failed: [] });
});

it('email: the name of the failure, and never the address', async () => {
  vi.stubEnv('OPS_ALERT_WALLETS', ''); vi.stubEnv('OPS_ALERT_EMAIL', 'somebody@example.org'); vi.stubEnv('RESEND_API_KEY', 're_x');
  took.error = { name: 'validation_error', message: 'You can only send to somebody@example.org' };
  const r = await tellOperator(msg);
  expect(r).toEqual({ used: [], failed: ['email: Resend answered validation_error'] });
  expect(JSON.stringify(r)).not.toContain('@');
  took.error = null;
  expect(await tellOperator(msg)).toEqual({ used: ['email'], failed: [] });
  vi.stubEnv('RESEND_API_KEY', '');
  expect((await tellOperator(msg)).failed).toEqual(['email: RESEND_API_KEY is missing']);
});

it('one channel is enough, and none is said too', async () => {
  vi.stubEnv('OPS_ALERT_WALLETS', WALLET); vi.stubEnv('OPS_ALERT_EMAIL', 'somebody@example.org'); vi.stubEnv('RESEND_API_KEY', 're_x');
  expect(await tellOperator(msg)).toEqual({ used: ['email'], failed: [expect.stringMatching(/^push:/)] });
  vi.stubEnv('OPS_ALERT_WALLETS', ''); vi.stubEnv('OPS_ALERT_EMAIL', '');
  expect(hasChannel()).toBe(false);
  expect((await tellOperator(msg)).failed).toEqual([expect.stringMatching(/^no channel/)]);
});
