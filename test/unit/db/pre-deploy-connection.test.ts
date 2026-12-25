/**
 * The address that Prisma's CLI really gets from scripts/railway-pre-deploy.js. The script is run whole, with a false `pg` (an empty
 * database that answers in some hosts) and a false `npx` that writes down its environment.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'pre-deploy-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
writeFileSync(path.join(dir, 'npx'), '#!/bin/sh\nprintf "%s\\n%s\\n%s\\n" "$*" "$DATABASE_URL_UNPOOLED" "$PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK" > "$NPX_SAW"\n');
chmodSync(path.join(dir, 'npx'), 0o755);
writeFileSync(path.join(dir, 'false-pg.js'), `
const Module = require('node:module'), load = Module._load;
class Client {
  constructor(o) { this.host = new URL(o.connectionString).hostname; }
  async connect() { if (!process.env.ANSWERS.split(',').includes(this.host)) throw new Error('no answer'); }
  async query() { return { rows: [] }; }
  async end() {}
}
Module._load = function (name, ...rest) { return name === 'pg' ? { Client } : load.call(this, name, ...rest); };
`);

const POOLED = 'postgresql://u:p@pgbouncer.railway.internal:5432/railway?pgbouncer=true';
function run(answers: string) {
  const saw = path.join(dir, 'saw');
  rmSync(saw, { force: true });
  const p = spawnSync(process.execPath, ['--require', path.join(dir, 'false-pg.js'), 'scripts/railway-pre-deploy.js'], {
    encoding: 'utf8',
    env: { PATH: `${dir}:${process.env.PATH}`, NPX_SAW: saw, ANSWERS: answers, DATABASE_URL: POOLED, DATABASE_URL_UNPOOLED: POOLED } as unknown as NodeJS.ProcessEnv,
  });
  const [args, url, noLock] = readFileSync(saw, 'utf8').split('\n');
  return { code: p.status, log: p.stdout + p.stderr, args, url, noLock };
}

it('with PgBouncer in the variables, the CLI gets the address of the database itself, as the log says', () => {
  const r = run('pgbouncer.railway.internal,postgres.railway.internal');
  expect(r.log).toMatch(/Migrations use the database directly \(postgres\.railway\.internal\)/);
  expect(r).toMatchObject({ code: 0, args: 'prisma migrate deploy', url: 'postgresql://u:p@postgres.railway.internal:5432/railway', noLock: '' });
});

it('when the database does not answer directly, the CLI is told to go without the lock', () => {
  const r = run('pgbouncer.railway.internal');
  expect(r.log).toMatch(/migrating without the advisory lock/);
  expect(r).toMatchObject({ code: 0, args: 'prisma migrate deploy', url: POOLED, noLock: '1' });
});
