/** STRICT_START=1: a version without its secrets does not start, and says which names are missing, never a value (start.sh). */
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const ALL = { ENCLAVE_PIN_PEPPER: 'v-one', ENCLAVE_PIN_SECRET: 'v-two', NEXTAUTH_SECRET: 'v-three', JWT_SECRET: 'v-four', ENCRYPTION_KEY: 'v-five', DATABASE_URL: 'postgresql://u:v-six@db/x', REDIS_URL: 'redis://v-seven', PERSONHOOD_ID_SECRET: 'v-eight' };
/** The real script, stopped before the server: SERVE_CHILD is what scripts/serve.js runs instead of Next.js (test/unit/ops/serve-graceful.test.ts). */
const start = (env: Record<string, string>) => {
  const r = spawnSync('sh', ['start.sh'], { env: { PATH: process.env.PATH!, NODE_ENV: 'production', MIGRATIONS_IN_PREDEPLOY: '1', SERVE_CHILD: 'test/fixtures/ops/exit-0.cjs', ...env } as unknown as NodeJS.ProcessEnv, encoding: 'utf8', timeout: 20_000 });
  return { code: r.status, out: r.stdout + r.stderr };
};
describe('STRICT_START', () => {
  it('on: what is missing is named, all at once, and nothing starts', () => {
    const { JWT_SECRET: _a, REDIS_URL: _b, ...rest } = ALL; const r = start({ ...rest, STRICT_START: '1' });
    expect(r.code).toBe(1); expect(r.out).toContain('are not set: JWT_SECRET REDIS_URL.'); expect(r.out).not.toMatch(/v-(one|two|three|four|five|six|seven|eight)|Binding/);
  });
  it('on, with everything: it starts', () => { const r = start({ ...ALL, STRICT_START: '1' }); expect(r.out).toContain('Binding Next.js'); expect(r.out).not.toContain('FATAL'); });
  it('off: as before, a random value and a warning', () => { const { JWT_SECRET: _a, ...rest } = ALL; const r = start(rest); expect(r.out).toContain('JWT_SECRET is not set'); expect(r.out).toContain('Binding Next.js'); });
});
