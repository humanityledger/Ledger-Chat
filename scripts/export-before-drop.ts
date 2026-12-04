/**
 * scripts/export-before-drop.ts: exports the tables that the migration
 * 20261203230000_drop_community_apps_and_proposals drops, BEFORE it runs.
 *
 *   DATABASE_URL=... npx tsx scripts/export-before-drop.ts /secure/path/outside/the/repo
 *
 * Writes one JSON file per table into that folder (created if missing; refused if it is inside this
 * repository, so an export can never be committed by accident) and prints the row count of each.
 * Read-only: it runs SELECT only. Table names are fixed here, never taken from input.
 */
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';

const TABLES = ['CommunityApp', 'CommunityAppEntry', 'MarketProposal', 'ProposalVote'] as const;

async function main() {
  const out = process.argv[2];
  if (!out) throw new Error('Usage: npx tsx scripts/export-before-drop.ts <folder outside the repository>');
  const dir = path.resolve(out);
  const repo = path.resolve(__dirname, '..');
  if (dir === repo || dir.startsWith(repo + path.sep)) throw new Error('The export folder must be outside the repository.');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  const prisma = new PrismaClient();
  try {
    for (const table of TABLES) {
      const exists = await prisma.$queryRaw<Array<{ ok: boolean }>>`SELECT to_regclass(${`public."${table}"`}) IS NOT NULL AS ok`;
      if (!exists[0]?.ok) { console.log(`${table}: not present`); continue; }
      // The table name comes from the constant list above, never from input.
      const rows = await prisma.$queryRawUnsafe<unknown[]>(`SELECT * FROM "${table}"`);
      const file = path.join(dir, `${table}.json`);
      fs.writeFileSync(file, JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2), { mode: 0o600 });
      console.log(`${table}: ${rows.length} rows -> ${file}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
