/** Everything with an end has somebody who ends it, or a reason to stay (lib/ops/retention.ts). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KEPT, RULES } from '@/lib/ops/retention';

const models = new Map([...readFileSync('prisma/schema.prisma', 'utf8').matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => [m[1], m[2]]));
describe('retention', () => {
  it('every model with expiresAt is deleted or kept with its reason, and none is in both', () => {
    const withEnd = [...models].filter(([, body]) => /^\s+expiresAt\s+DateTime/m.test(body)).map(([name]) => name);
    const known = new Set([...RULES.map((r) => r.model), ...Object.keys(KEPT)]);
    expect(withEnd.filter((m) => !known.has(m))).toEqual([]);
    expect(RULES.filter((r) => KEPT[r.model])).toEqual([]);
  });
  it('each rule names a model and a column that exist: the route of November deleted from one that did not', () => {
    for (const r of RULES) { expect(models.get(r.model), r.model).toMatch(new RegExp(`^\\s+${r.column}\\s+DateTime`, 'm')); expect(r.after).toBeGreaterThanOrEqual(0); expect(r.why.length).toBeGreaterThan(10); }
    for (const m of Object.keys(KEPT)) expect(models.has(m), m).toBe(true);
  });
  it('the record of changed settings has an end, and nothing writes an IP address in it (C3-006)', () => {
    expect(RULES.find((r) => r.model === 'AuditLog')).toMatchObject({ column: 'timestamp', after: 90 * 86_400_000 });
    expect(readFileSync('app/api/user/settings/route.ts', 'utf8')).not.toMatch(/ipAddress|getClientIP/);
  });
  it('the model of each rule is its table: the cleaning writes the name in the SQL', () => { for (const r of RULES) expect(models.get(r.model)).not.toContain('@@map('); });
});
