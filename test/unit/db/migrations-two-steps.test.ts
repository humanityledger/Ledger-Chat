/**
 * While a version is deployed two run at once, and going back to the previous one has to work: a migration may add, and only
 * a later one may take away (docs/runbooks/rollback.md). Migrations up to 23 Dec 2026 are as they are.
 *
 * To remove or change something that no version in use reads any more, write why in the file:  -- contract: <reason>
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LAST_FREE = '20261223090000_free_gifts';
const RULES: [string, RegExp][] = [
  ['takes away a table or a column', /\bDROP\s+(TABLE|COLUMN|TYPE)\b/i],
  ['renames', /\bRENAME\s+(TO|COLUMN|CONSTRAINT)\b/i],
  ['changes the type of a column', /\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/i],
  ['makes a column required', /\bALTER\s+COLUMN\s+\S+\s+SET\s+NOT\s+NULL\b/i],
];
/** What breaks the previous version, or locks a table in use. */
export function problems(sql: string): string[] {
  if (/^--\s*contract:\s*\S.{10,}/im.test(sql)) return [];
  const code = sql.replace(/--.*$/gm, ''); const out = RULES.filter(([, re]) => re.test(code)).map(([why]) => why);
  // ADD COLUMN … NOT NULL without a default fails with rows, and the previous version does not write it.
  for (const [add] of code.matchAll(/ADD\s+COLUMN\s+[^,;]+/gi)) if (/NOT\s+NULL/i.test(add) && !/DEFAULT/i.test(add)) out.push('adds a required column without a default');
  // An index on a table that already existed stops its writes while it is built.
  const born = new Set([...code.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"(\w+)"/gi)].map((m) => m[1]));
  for (const m of code.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(CONCURRENTLY\s+)?[^;]*?\bON\s+"(\w+)"/gi)) if (!m[1] && !born.has(m[2])) out.push(`builds an index on ${m[2]} without CONCURRENTLY`);
  return out;
}
describe('migrations in two steps', () => {
  it('no new one takes away what the previous version uses', () => {
    const bad = readdirSync('prisma/migrations').filter((d) => /^\d{14}_/.test(d) && d > LAST_FREE).map((d) => [d, problems(readFileSync(`prisma/migrations/${d}/migration.sql`, 'utf8'))]).filter(([, p]) => p.length);
    expect(bad).toEqual([]);
  });
  it('the rule sees each case, and lets additions through', () => {
    const one = (sql: string) => problems(sql).length;
    expect(['DROP TABLE "A";', 'ALTER TABLE "A" DROP COLUMN "b";', 'ALTER TABLE "A" RENAME COLUMN "b" TO "c";', 'ALTER TABLE "A" ALTER COLUMN "b" SET NOT NULL;', 'ALTER TABLE "A" ALTER COLUMN "b" TYPE BIGINT;', 'ALTER TABLE "A" ADD COLUMN "b" TEXT NOT NULL;', 'CREATE INDEX "i" ON "A"("b");'].map(one)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(['CREATE TABLE "N" ("id" TEXT NOT NULL); CREATE INDEX "i" ON "N"("id");', 'ALTER TABLE "A" ADD COLUMN "b" TEXT;', 'ALTER TABLE "A" ADD COLUMN "b" BOOLEAN NOT NULL DEFAULT false;', 'CREATE INDEX CONCURRENTLY "i" ON "A"("b");', '-- contract: nobody reads it since the version of 2 January\nDROP TABLE "A";'].map(one)).toEqual([0, 0, 0, 0, 0]);
  });
});
