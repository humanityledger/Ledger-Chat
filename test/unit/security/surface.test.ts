/**
 * The API surface does not get looser without somebody saying so (audit prompt, G-A). scripts/audit/surface.mjs
 * reads every route; this compares its leads with the ones reviewed in surface-leads.json. A new route that
 * writes with no limit of its own, writes on GET, reads no identity or answers with an internal error fails here.
 * Fix it, or add it to the list with its reason in docs/audit/AUDITORIA_TOTAL/SUPERFICIE.md.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leads, rowsFor, surface } from '../../../scripts/audit/surface.mjs';

const known: string[] = JSON.parse(readFileSync('test/unit/security/surface-leads.json', 'utf8'));
const now = [...new Set(leads(surface()).map((l) => `${l.key}: ${l.why}`))].sort();

describe('the API surface', () => {
  it('has no new lead', () => { expect(now.filter((l) => !known.includes(l))).toEqual([]); });
  it('keeps no leftovers in the list', () => { expect(known.filter((l) => !now.includes(l))).toEqual([]); });
  it('notices the four things it looks for', () => {
    const loose = "export async function GET(req) { await prisma.x.update({ where: {} }); return NextResponse.json({ error: err.message }); }\nexport async function POST(req) { const b = await req.json(); await prisma.x.create({ data: b }); }";
    expect(leads(rowsFor('app/api/new/route.ts', loose)).map((l) => l.why).sort()).toEqual(['GET que escribe', 'devuelve el texto del error', 'escritura sin extractor de identidad', 'sin límite propio'].sort());
    const tight = "export async function POST(req) { const a = await requireWallet(req); if (!(await checkRateLimit(a.walletAddress, L)).allowed) return no(); await prisma.x.create({ data: {} }); }";
    expect(leads(rowsFor('app/api/new/route.ts', tight))).toEqual([]);
  });
});
