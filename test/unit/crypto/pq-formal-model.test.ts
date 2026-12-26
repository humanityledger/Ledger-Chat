/**
 * The model that Tamarin proves (lib/crypto/pq-envelope/pq-session.spthy, FORMAL.md) has to be of the code that runs. Tamarin does
 * not run here: this says when a change of the format makes the model old, so that it is changed in the same pull request.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const model = readFileSync('lib/crypto/pq-envelope/pq-session.spthy', 'utf8');
const doc = readFileSync('lib/crypto/pq-envelope/FORMAL.md', 'utf8');
const session = readFileSync('lib/crypto/pq-envelope/session.ts', 'utf8');
const envelope = readFileSync('lib/crypto/pq-envelope/envelope.ts', 'utf8');

describe('the formal model of the post-quantum layer', () => {
  it('is of version 2 of the session and of the envelope', () => {
    expect(model).toContain('(lib/crypto/pq-envelope/session.ts, version 2)');
    expect(session).toContain("lp('hl.pq.session.v2')");
    expect(session).toContain("lp('hl.pq.wrap.v2')");
    expect(envelope).toContain("lp('hl.pq.v2')");
  });
  it('binds what the code binds', () => {
    // The session key: the secret and the session message with the inbox that MLS says sent it.
    expect(model).toContain("kdf(kdf(~S, h(<$A, msg>)), <'chain', $w>)");
    expect(model).toContain("kdf(kdf(snd(open), h(<$A, msg>)), <'chain', $w>)");
    expect(session).toMatch(/transcriptHash\(conversation: string, inbox: string[^)]*\)[^{]*\{\s*const parts: Uint8Array\[\] = \[lp\('hl\.pq\.session\.v2'\), lp\(conversation\), lp\(norm\(inbox\)\), lp\(norm\(m\.from\)\), lp\(String\(m\.epoch\)\), lp\(m\.check\)\]/);
    expect(session).toContain('this.keyOf(S, transcriptHash(this.conversation, m.senderInboxId, ses))');
    // Each wrap: who sends, from which device, to which, in which session.
    expect(model).toContain("<'wrap', $A, $w, $d1, ~epoch>");
    expect(session).toContain("concat(lp('hl.pq.wrap.v2'), lp(conversation), lp(norm(inbox)), lp(norm(from)), lp(norm(to)), lp(String(epoch)))");
    // One secret for everybody.
    expect(model).toContain("check = kdf(~S, 'check')");
    expect(session).toContain("utf8ToBytes('hl.pq.check')");
    // Each envelope: its session, its secret, its place, its writer.
    expect(model).toContain('senc(<<e, check, i, $w>, ~text>');
    expect(envelope).toContain("concat(lp('hl.pq.v2'), lp(ctx.conversation), lp(installationId), lp(String(index)), lp(String(ctx.epoch)), lp(ctx.check))");
    // X-Wing: the ML-KEM part and the X25519 part, joined by a hash with the ciphertext and the key of X25519.
    expect(model).toContain('h(<~m1, ~x1, xenc(~x1, pkX1), pkX1>)');
    expect(readFileSync('lib/crypto/pq-envelope/xwing.ts', 'utf8')).toContain('sha3_256(concat(ssM, ssX, ctX, pkX, LABEL))');
  });
  it('says what it proves, and the same lemmas are in the model', () => {
    const lemmas = [...model.matchAll(/^lemma (\w+)/gm)].map((m) => m[1]);
    expect(lemmas.length).toBeGreaterThanOrEqual(9);
    for (const l of lemmas) expect(doc, l).toContain(`\`${l}\``);
  });
});
