// scripts/aztec/circuit-gates.mjs: how big every circuit of ours is, measured, and a budget that keeps it so.
//
//   node scripts/aztec/circuit-gates.mjs <artifact.json ...>            prints a Markdown table
//   node scripts/aztec/circuit-gates.mjs --check <artifact.json ...>    also fails over budget
//   node scripts/aztec/circuit-gates.mjs --write-budget <artifact ...>  records today's sizes as the budget
//
// Contract artifacts (aztec compile): every private function, with Barretenberg's Chonk statistics (the Mega
// builder the Aztec client prover uses). Program artifacts (nargo compile, e.g. circuits/g8_admission): the
// UltraHonk gate count. The client proves a private function inside the kernel, so these sizes are what a
// phone pays for the app part of a transaction; the kernel circuits come on top and are Aztec's.
//
// Budget: deployments/aztec-gate-budget.json, { "<Contract>.<function>": gates } plus an optional
// "provisional": { id: reason } list (reported, not failed, until measured). --check fails when a
// circuit grows past its budget by more than 1 %; it never fails because a circuit got smaller.
// Needs @aztec/bb.js (the repository's own, or one installed at $BBJS_DIR).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const check = args.includes('--check');
const write = args.includes('--write-budget');
const files = args.filter((a) => !a.startsWith('--'));
const BUDGET = path.join(process.cwd(), 'deployments', 'aztec-gate-budget.json');

async function loadBb() {
  if (process.env.BBJS_DIR) {
    const req = createRequire(path.join(path.resolve(process.env.BBJS_DIR), 'package.json'));
    return import(pathToFileURL(req.resolve('@aztec/bb.js')).href);
  }
  return import('@aztec/bb.js');
}
const acir = (b64) => {
  const raw = Buffer.from(b64, 'base64');
  return raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw;
};

const { Barretenberg } = await loadBb();
const api = await Barretenberg.new({ threads: 2 });
const rows = [];
for (const file of files) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(j.functions)) {
    const contract = j.name;
    for (const f of j.functions.filter((x) => x.custom_attributes?.includes('abi_private'))) {
      const s = await api.chonkStats({ circuit: { name: f.name, bytecode: acir(f.bytecode) }, includeGatesPerOpcode: false });
      rows.push({ id: `${contract}.${f.name}`, opcodes: s.acirOpcodes, gates: s.circuitSize, kind: 'private function' });
    }
  } else if (typeof j.bytecode === 'string') {
    const name = path.basename(file, '.json');
    const [gates] = await api.acirGetCircuitSizes(acir(j.bytecode), false, true);
    rows.push({ id: `${name}.main`, opcodes: null, gates, kind: 'program' });
  }
}
await api.destroy();

const budget = fs.existsSync(BUDGET) ? JSON.parse(fs.readFileSync(BUDGET, 'utf8')) : { circuits: {} };
const over = [];
console.log('| Circuit | Kind | ACIR opcodes | Gates | Budget | |');
console.log('|---|---|---:|---:|---:|---|');
for (const r of rows.sort((a, b) => b.gates - a.gates)) {
  const b = budget.circuits?.[r.id];
  const delta = b ? ((r.gates - b) / b) * 100 : null;
  // A function whose source changed in a commit that could not measure it (no Barretenberg in
  // that session) is listed under "provisional" with the reason: it is reported, not failed,
  // until the next --write-budget records its measured size and drops it from the list.
  const provisional = budget.provisional?.[r.id] != null;
  const mark = b == null ? 'new' : delta > 1 ? (provisional ? `provisional, ${delta.toFixed(1)} % over the old size` : `over by ${delta.toFixed(1)} %`) : delta < -1 ? `${delta.toFixed(1)} %` : 'ok';
  if (b != null && delta > 1 && !provisional) over.push(`${r.id}: ${r.gates} gates, budget ${b}`);
  console.log(`| \`${r.id}\` | ${r.kind} | ${r.opcodes ?? '—'} | ${r.gates.toLocaleString('en')} | ${b ? b.toLocaleString('en') : '—'} | ${mark} |`);
}
if (write) {
  const next = { ...budget, circuits: { ...(budget.circuits ?? {}) } };
  for (const r of rows) next.circuits[r.id] = r.gates;
  if (next.provisional) {
    next.provisional = Object.fromEntries(Object.entries(next.provisional).filter(([id]) => !rows.some((r) => r.id === id)));
    if (Object.keys(next.provisional).length === 0) delete next.provisional;
  }
  next.circuits = Object.fromEntries(Object.entries(next.circuits).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(BUDGET, JSON.stringify(next, null, 2) + '\n');
  console.error(`budget written: ${rows.length} circuits`);
}
if (check && over.length) {
  for (const o of over) console.error(`FAIL over budget: ${o}`);
  process.exit(1);
}
