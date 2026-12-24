/**
 * Reads a master list and proposes entries for deployments/document-roots.json. It writes nothing.
 *
 *   npx tsx scripts/document/read-master-list.ts <list.ml> <sha256 of its signer or root> [ES RO DE …]
 *
 * With no countries it prints a table. With countries it prints the JSON entries, for a person to compare
 * with a second source and paste in a pull request (docs/design/DOCUMENT_ROOTS.md).
 */
import { readFileSync } from 'node:fs';
import { readMasterList } from '../../lib/document/master-list';

const [file, anchor, ...countries] = process.argv.slice(2);
if (!file || !anchor) {
  console.error('npx tsx scripts/document/read-master-list.ts <list.ml> <sha256 of its signer or root> [ES RO DE …]');
  process.exit(2);
}
const { signedBy, candidates } = readMasterList(readFileSync(file), anchor.toLowerCase().replace(/[^0-9a-f]/g, ''));
const today = new Date().toISOString().slice(0, 10);
if (!countries.length) {
  console.log(`signed by ${signedBy}: ${candidates.length} certificates`);
  for (const c of [...candidates].sort((a, b) => a.country.localeCompare(b.country))) console.log([c.country || '??', c.level ?? '-', c.from, c.to, c.problem ?? 'ok', c.sha256].join('\t'));
} else {
  const want = new Set(countries.map((c) => c.toUpperCase()));
  const chosen = candidates.filter((c) => want.has(c.country) && !c.problem);
  console.log(JSON.stringify(chosen.map((c) => ({ country: c.country, sha256: c.sha256, der: c.der, source: `master list signed by ${signedBy}`, added: today })), null, 2));
  for (const c of want) if (!chosen.some((x) => x.country === c)) console.error(`${c}: nothing usable`);
}
