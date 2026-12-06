/**
 * Security review, 6 December 2026: while contract sources are ahead of their committed artifacts
 * (deployments/aztec-pending-recompile.json), every call is built for the artifact the app runs.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { takesParam } from '@/lib/aztec/abi-shape';

const artifact = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const code = (p: string) => fs.readFileSync(p, 'utf8');

describe('abi shape', () => {
  it('reads parameter names from an artifact, and is false for anything it cannot read', () => {
    const a = { functions: [{ name: 'claim', parameters: [{ name: 'escrow_id' }, { name: 'sender' }, { name: 'claim_secret' }] }] };
    expect(takesParam(a, 'claim', 'sender')).toBe(true);
    expect(takesParam(a, 'claim', 'unwrap')).toBe(false);
    expect(takesParam(a, 'refund', 'sender')).toBe(false);
    for (const bad of [null, undefined, {}, { functions: 'x' }, 7, { functions: [{ name: 'claim', abi: { parameters: 'x' } }] }]) expect(takesParam(bad, 'claim', 'sender')).toBe(false);
    // The raw JSON that aztec compile writes keeps the parameters under abi.
    const raw = { functions: [{ name: 'claim', abi: { parameters: [{ name: 'inputs' }, { name: 'escrow_id' }, { name: 'sender' }] } }] };
    expect(takesParam(raw, 'claim', 'sender')).toBe(true);
    expect(takesParam(raw, 'claim', 'unwrap')).toBe(false);
  });

  it('a committed artifact either already has the new argument or its source is pinned as pending', () => {
    const pending = JSON.parse(code('deployments/aztec-pending-recompile.json')).pending.map((p: { source: string }) => p.source);
    const cases: Array<[string, string, string, string]> = [
      ['contracts/aztec/escrow/target/private_escrow-PrivateEscrow.json', 'contracts/aztec/escrow/src/main.nr', 'claim', 'sender'],
      ['contracts/aztec/streams/target/payment_stream-PaymentStream.json', 'contracts/aztec/streams/src/main.nr', 'withdraw', 'sender'],
      ['contracts/aztec/portal_token/target/portal_token-PortalToken.json', 'contracts/aztec/portal_token/src/main.nr', 'withdraw_private', 'unwrap'],
    ];
    for (const [a, src, fn, param] of cases) {
      if (!takesParam(artifact(a), fn, param)) expect(pending, src).toContain(src);
    }
    // Nothing pending since the recompile of 6 December 2026: every committed artifact has the new argument.
    if (pending.length === 0) for (const [a, , fn, param] of cases) expect(takesParam(artifact(a), fn, param), `${a} ${fn}(${param})`).toBe(true);
  });

  it('agreement calls and portal withdrawals are built for the artifact in hand', () => {
    const chat = code('lib/aztec/chat-agreements.ts');
    for (const fn of ['escrow_view', 'stream_view', 'claim', 'withdraw']) expect(chat).toContain(`takesParam(artifact, '${fn}', 'sender')`);
    expect(code('lib/aztec/agreements.ts')).toContain("takesParam(accepted.artifact, 'escrow_view', 'sender')");
    // A portal token without the unwrap argument would send a message the portal cannot pay: refused.
    expect(code('lib/aztec/wallet/client.ts')).toContain("if (!takesParam(await this.portalArtifact(), 'withdraw_private', 'unwrap'))");
  });
});
