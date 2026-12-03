/**
 * /docs/zkpassport (3 Dec 2026) describes what the code does. Each statement about Ledger Chat's own
 * use of ZKPassport is checked here against the source, so changing the code without the page (or
 * the page without the code) fails.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { zkpassportPage } from '@/lib/docs/pages/zkpassport';
import { NAV } from '@/lib/docs/registry';
import { PERSONHOOD_DISCLOSED, PERSONHOOD_SCOPE } from '@/lib/personhood/config';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const text = JSON.stringify(zkpassportPage.blocks);
const config = read('lib/personhood/config.ts');
const verify = read('lib/personhood/verify.ts');
const keys = read('lib/personhood/keys.ts');
const store = read('lib/personhood/store.ts');
const route = read('app/api/personhood/verify/route.ts');

describe('/docs/zkpassport', () => {
  it('is listed under Protocol', () => {
    const protocol = NAV.find((g) => g.title === 'Protocol')!;
    expect(protocol.pages.map((p) => p.slug)).toContain('zkpassport');
  });

  it('names the scope, the disclosed fields and the strict face match the code uses', () => {
    expect(text).toContain(PERSONHOOD_SCOPE);
    for (const k of PERSONHOOD_DISCLOSED) expect(text).toContain(`\`${k}\``);
    expect(config).toMatch(/q = q\.facematch\('strict'\);/);
    expect(config).toMatch(/q\.bind\('user_address', wallet\.toLowerCase\(\)\)/);
    expect(config).toMatch(/q\.bind\('custom_data', nonce\)/);
  });

  it('describes the server checks that exist', () => {
    expect(verify).toMatch(/type !== NON_SALTED && !\(devMode && type === NON_SALTED_MOCK\)/);
    expect(verify).toMatch(/r\.facematch\?\.passed !== true/);
    expect(verify).toMatch(/verifierMode: 'api'/);
    expect(text).toContain("ZKPassport's verifier API");
    // The nonce is burnt before the proof is checked.
    expect(route.indexOf('consumeChallenge(nonce)')).toBeLessThan(route.indexOf('checkPersonhoodProof('));
  });

  it('gives the fingerprint labels exactly as keys.ts builds them', () => {
    expect(keys).toContain('`hl/personhood/doc/v1|${PERSONHOOD_SCOPE}|${uniqueIdentifier.trim().toLowerCase()}`');
    expect(keys).toContain('`hl/personhood/person/v1|${names}|${birthdate}`');
    expect(text).toContain('hl/personhood/doc/v1|');
    expect(text).toContain('hl/personhood/person/v1|');
    expect(store).toMatch(/P2002/);
  });

  it('claims nothing it cannot back', () => {
    for (const bad of [/\banonymous\b(?! to Ledger Chat)/i, /\baudited\b/i, /end-to-end/i, /\bguarantee/i, /\bofficial\b/i, /\bpartner\b/i])
      expect(text, String(bad)).not.toMatch(bad);
  });
});
