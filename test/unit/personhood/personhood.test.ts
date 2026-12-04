/**
 * G8 Level 2, one person one account (docs/PERSONHOOD.md): the gate, the query both sides build,
 * the fingerprints, the pass and the order of checks in the verify route.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  applyPersonhoodQuery, isPersonhoodAppPage, isPersonhoodOpenPath, personhoodDomain, personhoodRequired, personhoodVerifyUrl,
  PERSONHOOD_DISCLOSED, PERSONHOOD_SCOPE, type PersonhoodQueryBuilder,
} from '@/lib/personhood/config';
import { docKey, maskWallet, normalizeBirthdate, normalizeNameTokens, personhoodSecret, personKey } from '@/lib/personhood/keys';
import { signPersonhoodPass, verifyPersonhoodPass } from '@/lib/personhood/pass';
import { disclosed } from '@/lib/personhood/verify';

const read = (p: string) => readFileSync(p, 'utf8');
const W = '0xAbCdEf0000000000000000000000000000000001';

function recorder() {
  const calls: string[] = [];
  const b: PersonhoodQueryBuilder = {
    disclose: (k) => { calls.push(`disclose:${k}`); return b; },
    facematch: (m) => { calls.push(`facematch:${m}`); return b; },
    bind: (k, v) => { calls.push(`bind:${k}=${v}`); return b; },
    done: () => calls,
  };
  return { b, calls };
}

describe('gate', () => {
  it('is on unless the operator writes off', () => {
    expect(personhoodRequired(undefined)).toBe(true);
    expect(personhoodRequired('on')).toBe(true);
    expect(personhoodRequired('off')).toBe(false);
    expect(personhoodRequired('false')).toBe(false);
  });

  it('scopes every proof to one domain', () => {
    expect(personhoodDomain(undefined)).toBe('ledgerchat.org');
    expect(personhoodDomain('https://LedgerChat.org/x')).toBe('ledgerchat.org');
    expect(personhoodDomain('not a domain')).toBe('ledgerchat.org');
  });

  it('covers the app pages and leaves verifying, signing in and out, and deleting open', () => {
    for (const p of ['/chat', '/chat/x', '/communities', '/settings', '/join/abc']) expect(isPersonhoodAppPage(p)).toBe(true);
    for (const p of ['/', '/connect', '/verify', '/security']) expect(isPersonhoodAppPage(p)).toBe(false);
    for (const p of ['/verify', '/connect', '/api/personhood/verify', '/api/siwe/verify', '/api/auth/logout', '/api/user/nuke']) expect(isPersonhoodOpenPath(p)).toBe(true);
    for (const p of ['/chat', '/api/chat/messages', '/connectx', '/api/personhoodx', '/api/user/profile2']) expect(isPersonhoodOpenPath(p)).toBe(false);
    expect(personhoodVerifyUrl('/chat', '?a=1')).toBe('/connect?verify=1&redirect=%2Fchat%3Fa%3D1');
    expect(personhoodVerifyUrl('/connect')).toBe('/connect?verify=1');
  });
});

describe('query', () => {
  it('browser and server make the same calls, bound to the wallet and the nonce, with a strict face match', () => {
    const a = recorder();
    const b = recorder();
    applyPersonhoodQuery(a.b, W, 'hlp1-' + 'a'.repeat(32));
    applyPersonhoodQuery(b.b, W, 'hlp1-' + 'a'.repeat(32));
    expect(a.calls).toEqual(b.calls);
    expect(a.calls).toEqual([
      ...PERSONHOOD_DISCLOSED.map((k) => `disclose:${k}`),
      'facematch:strict',
      `bind:user_address=${W.toLowerCase()}`,
      `bind:custom_data=hlp1-${'a'.repeat(32)}`,
    ]);
    expect(PERSONHOOD_SCOPE).toBe('ledgerchat-person-v1');
  });

  it('reads disclosed values however the SDK nests them', () => {
    expect(disclosed({ firstname: { disclose: { result: 'ANA' } } }, 'firstname')).toBe('ANA');
    expect(disclosed({ firstname: { result: 'ANA' } }, 'firstname')).toBe('ANA');
    expect(disclosed({}, 'firstname')).toBe(undefined);
  });
});

describe('fingerprints', () => {
  const secret = personhoodSecret('x'.repeat(40))!;

  it('needs a secret of at least 32 characters', () => {
    expect(personhoodSecret('short')).toBe(null);
    expect(personhoodSecret(undefined)).toBe(null);
  });

  it('ignores accents, case and order of the names', () => {
    expect(normalizeNameTokens('José María', 'García López')).toBe(normalizeNameTokens('GARCIA LOPEZ', 'JOSE  MARIA'));
    expect(normalizeNameTokens("O'Neil", 'Ana-Lucía')).toBe('ANA LUCIA NEIL O');
  });

  it('reads the birth date as YYYY-MM-DD and refuses nonsense', () => {
    expect(normalizeBirthdate('1990-05-04T00:00:00.000Z')).toBe('1990-05-04');
    expect(normalizeBirthdate(new Date(Date.UTC(1990, 4, 4)))).toBe('1990-05-04');
    expect(normalizeBirthdate('not a date')).toBe(null);
    expect(normalizeBirthdate('1800-01-01')).toBe(null);
  });

  it('gives the same person the same key from a passport and an ID card, and changes with the secret', () => {
    const n = normalizeNameTokens('José María', 'García López');
    const k1 = personKey(secret, n, '1990-05-04');
    expect(k1).toMatch(/^[0-9a-f]{64}$/);
    expect(personKey(secret, normalizeNameTokens('GARCIA LOPEZ', 'JOSE MARIA'), '1990-05-04')).toBe(k1);
    expect(personKey(personhoodSecret('y'.repeat(40))!, n, '1990-05-04')).not.toBe(k1);
    expect(personKey(secret, 'MONONYM', '1990-05-04')).toBe(null);
    expect(docKey(secret, 'ABC')).toBe(docKey(secret, 'abc'));
    expect(maskWallet(W)).toBe('0xabcd…0001');
  });
});

describe('pass', () => {
  const secret = new TextEncoder().encode('z'.repeat(48));

  it('holds for the same wallet only', async () => {
    const token = await signPersonhoodPass(W, secret);
    expect(await verifyPersonhoodPass(token, W.toLowerCase(), secret)).toBe(true);
    expect(await verifyPersonhoodPass(token, '0x' + '1'.repeat(40), secret)).toBe(false);
    expect(await verifyPersonhoodPass(token, W, new TextEncoder().encode('q'.repeat(48)))).toBe(false);
    expect(await verifyPersonhoodPass(undefined, W, secret)).toBe(false);
  });
});

describe('wiring', () => {
  it('the database refuses a second account', () => {
    const schema = read('prisma/schema.prisma');
    const model = schema.slice(schema.indexOf('model PersonhoodBinding'), schema.indexOf('model PersonhoodChallenge'));
    expect(model).toMatch(/wallet\s+String\s+@unique/);
    expect(model).toMatch(/docKey\s+String\s+@unique/);
    expect(model).toMatch(/personKey String\?\s+@unique/);
    const sql = read('prisma/migrations/20261128220000_personhood/migration.sql');
    for (const c of ['wallet', 'docKey', 'personKey']) expect(sql).toContain(`CREATE UNIQUE INDEX IF NOT EXISTS "PersonhoodBinding_${c}_key"`);
  });

  it('signed out, the proof binds only the request; sign-in claims it from the same browser', () => {
    const r = recorder();
    applyPersonhoodQuery(r.b, null, 'hlp1-' + 'b'.repeat(32));
    expect(r.calls.some((c) => c.startsWith('bind:user_address'))).toBe(false);
    expect(r.calls).toContain(`bind:custom_data=hlp1-${'b'.repeat(32)}`);
    const verify = read('app/api/personhood/verify/route.ts');
    expect(verify).toContain('req.cookies.get(PERSONHOOD_NONCE_COOKIE)?.value !== nonce');
    expect(verify).toMatch(/if \(!wallet\) \{[\s\S]{0,300}markVerified\(nonce, dKey, pKey, shown\)/);
    const claim = read('app/api/personhood/claim/route.ts');
    expect(claim).toContain('resolveVerifiedCaller');
    // 4 Dec 2026: the verified request is read, bound, and used up only when the bind succeeded.
    expect(claim).toMatch(/verifiedChallenge\(nonce\)[\s\S]{0,300}bindPerson\(wallet, keys\.docKey, keys\.personKey, keys\.displayName\)[\s\S]{0,300}await claimChallenge\(nonce\);/);
    const mw = read('middleware.ts');
    expect(mw).toContain("'/api/personhood/challenge',");
    expect(mw).toContain("'/api/personhood/verify',");
    expect(read('components/connect/ConnectView.tsx')).toContain('{p.verifyPanel}');
    expect(read('components/landing/ConnectPage.tsx')).toMatch(/fetch\("\/api\/personhood\/claim"/);
  });

  it('the verify route burns the nonce before verifying, and verifies before binding', () => {
    const src = read('app/api/personhood/verify/route.ts');
    const burn = src.indexOf('consumeChallenge(nonce)');
    const check = src.indexOf('checkPersonhoodProof(');
    const bind = src.indexOf('bindPerson(wallet');
    expect(burn).toBeGreaterThan(0);
    expect(check).toBeGreaterThan(burn);
    expect(bind).toBeGreaterThan(check);
    expect(src).toContain('resolveVerifiedCaller');
    expect(src).not.toMatch(/console\.(log|info)\(/);
  });

  it('the server rebuilds the query and pins domain and scope', () => {
    const src = read('lib/personhood/verify.ts');
    expect(src).toMatch(/applyPersonhoodQuery\(zk\.createQuery\(\), input\.wallet, input\.nonce\)/);
    expect(src).toContain('scope: PERSONHOOD_SCOPE');
    expect(src).toContain('new mod.ZKPassport(personhoodDomain())');
  });

  it('the middleware gates app pages and protected routes', () => {
    const mw = read('middleware.ts');
    expect(mw).toContain('isPersonhoodAppPage(pathname)');
    expect(mw).toMatch(/personhoodRequired\(\) && !isPersonhoodOpenPath\(pathname\) && !\(await personhoodPassOk\(req, sessionAddress\)\)/);
    expect(mw).toContain("code: 'PERSONHOOD_REQUIRED'");
  });

  it('sign-in goes to /verify for an account that has not verified', () => {
    expect(read('components/landing/ConnectPage.tsx')).toContain('personhoodVerifyUrl(target)');
  });
});

describe('identity card, welcome, wallet and landing (28 Nov 2026)', () => {
  it('keeps the identity card encrypted on the device with a non-extractable key', () => {
    const src = read('lib/personhood/identity-local.ts');
    expect(src).toMatch(/generateKey\(\{ name: 'AES-GCM', length: 256 \}, false,/);
    expect(src).not.toMatch(/fetch\(/);
  });

  it('shows the welcome in the chat and the card in Settings', () => {
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('<IdentityWelcome wallet={address} />');
    const st = read('components/chat/LedgerSettingsFull.tsx');
    expect(st).toContain("id: 'identity'");
    expect(st).toContain('<IdentitySummary wallet={walletAddrForDevices} />');
    expect(read('components/personhood/IdentityCard.tsx')).toContain('Not an identity document');
  });

  it('lets a passkey account open its private wallet, after any browser wallet', () => {
    const src = read('lib/aztec/wallet/useAztecWallet.ts');
    const wagmi = src.indexOf('// Priority 1: External Wagmi wallet');
    const pk = src.indexOf('// Priority 2b: a G8 passkey account');
    expect(wagmi).toBeGreaterThan(0);
    expect(pk).toBeGreaterThan(wagmi);
    // 3 Dec 2026: a wallet connected only to add AZTEC no longer hides the passkey (lib/g8/passkeySession.ts);
    // a browser wallet with the account's own address still signs first (Priority 1).
    expect(src).toMatch(/if \(!activeAddress && sessionAddress && isPasskeySession\(sessionAddress\)\)/);
  });

  it('the landing has no blue accent and no dark section, and explains sign-up with ZKPassport', () => {
    const css = read('components/landing/site/site.module.css');
    expect(css).toContain('--violet: #15171c;');
    expect(css).not.toMatch(/#2754d6/i);
    const page = read('components/landing/site/SiteLanding.tsx');
    expect(page).not.toContain('tone="ink"');
    expect(page).toContain('<Section id="sign-up">');
    expect(read('lib/landing/claims.ts')).toMatch(/id: 'personhood'[\s\S]{0,200}label: personhoodRequired\(\) \? 'Live' : 'Not enabled yet'/);
  });
});

describe('back from the ZKPassport app (29 Nov 2026)', () => {
  it('returns to the same /connect step and picks the request up again, never the chat', () => {
    const src = read('components/connect/PersonhoodVerify.tsx');
    expect(src).toContain('/connect?verify=1&zkresume=1');
    expect(src).toMatch(/phoneRef\.current \? \{ returnDeepLink: returnTo \}/);
    expect(src).toMatch(/keyPairOverride: resumeKp, replayMissedMessages: true/);
    expect(src).toContain('getRequestKeyPair');
    expect(read('components/landing/ConnectPage.tsx')).toContain('q.get("zkresume") === "1"');
  });
});
