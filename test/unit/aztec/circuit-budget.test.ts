import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/** 6 December 2026: circuit sizes are measured and budgeted (docs/circuits/GATES.md). */
const budget = JSON.parse(fs.readFileSync('deployments/aztec-gate-budget.json', 'utf8')).circuits as Record<string, number>;
const base = 'contracts/aztec';
const artifacts = fs.readdirSync(base).flatMap((crate) => {
  const t = path.join(base, crate, 'target');
  return fs.existsSync(t) ? fs.readdirSync(t).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(t, f), 'utf8'))) : [];
});
const code = (p: string) => fs.readFileSync(p, 'utf8').replace(/\/\/.*$/gm, '');

describe('circuit budget', () => {
  it('every private function of every committed contract has a budget', () => {
    const missing: string[] = [];
    for (const a of artifacts) for (const f of a.functions.filter((x: any) => x.custom_attributes?.includes('abi_private'))) if (!budget[`${a.name}.${f.name}`]) missing.push(`${a.name}.${f.name}`);
    expect(missing).toEqual([]);
  });

  it('the workflows measure every compile against it', () => {
    expect(fs.readFileSync('.github/workflows/aztec-contracts.yml', 'utf8')).toContain('circuit-gates.mjs --check contracts/aztec/*/target/*.json');
    expect(fs.readFileSync('.github/workflows/g8-circuit.yml', 'utf8')).toContain('circuit-gates.mjs --check circuits/g8_admission/target/g8_admission.json');
  });

  it('only notes the prover sends to itself skip constrained delivery', () => {
    const escrow = code('contracts/aztec/escrow/src/main.nr');
    expect(escrow).toContain('self.storage.claims.at(recipient).insert(note).deliver(MessageDelivery::onchain_constrained());');
    expect(escrow).toContain('self.storage.refunds.at(sender).insert(note).deliver(MessageDelivery::onchain_unconstrained());');
    const streams = code('contracts/aztec/streams/src/main.nr').replace(/\s+/g, ' ');
    // create_stream: recipient constrained, the sender's own copy unconstrained
    expect(streams).toContain('self.storage.stream_notes.at(recipient).insert(note) .deliver(MessageDelivery::onchain_constrained());');
    expect(streams).toContain('self.storage.sender_copies.at(sender).insert(note) .deliver(MessageDelivery::onchain_unconstrained());');
    // withdraw: the recipient's own next state unconstrained, the sender's copy constrained
    expect(streams).toContain('self.storage.stream_notes.at(recipient).insert(updated_note) .deliver(MessageDelivery::onchain_unconstrained());');
    expect(streams).toContain('self.storage.sender_copies.at(note.sender).insert(updated_note) .deliver(MessageDelivery::onchain_constrained());');
  });
});
