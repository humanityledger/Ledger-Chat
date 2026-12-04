import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const read = (p: string) => readFileSync(p, 'utf8');

describe('ZKPassport flow fixes (29 Nov 2026)', () => {
  it('QR boxes compensate the 0.67 zoom of /connect', () => {
    const a = read('components/connect/ConnectView.module.css').match(/\.qrBox\s*\{[^}]*width:\s*min\((\d+)px/);
    const b = read('components/connect/PersonhoodVerify.module.css').match(/\.qr\s*\{[^}]*width:\s*min\((\d+)px/);
    expect(Number(a?.[1])).toBeGreaterThanOrEqual(360);
    expect(Number(b?.[1])).toBeGreaterThanOrEqual(360);
  });

  it('/dashboard needs ZKPassport, on the server and in the page', () => {
    expect(read('lib/personhood/config.ts')).toMatch(/APP_PAGES = \[[^\]]*'\/dashboard'/);
    // The page itself makes no network call (test/unit/dashboard/privacy.test.ts): the middleware gates it.
    expect(read('middleware.ts')).toContain('isPersonhoodAppPage(pathname)');
  });

  it('the unlock screen has a way out when the wallet never answers', () => {
    const src = read('components/terminal/PadlockLoader.tsx');
    expect(src).toContain('SignatureEscapeHatch');
    expect(src).toContain('setSecs');
    expect(src).toContain("tr('Cancel and try again')");
  });

  it('the identity card shows given name, surname and method, large in Settings', () => {
    const src = read('components/personhood/IdentityCard.tsx');
    expect(src).toContain('identity.firstname');
    expect(src).toContain('identity.lastname');
    expect(src).toContain("t('Method')");
    expect(read('components/personhood/IdentitySettingsPanel.tsx')).toContain('<IdentityCard large');
  });

  it('a page back from the ZKPassport app resumes the request and never shows Start again by mistake', () => {
    const src = read('components/connect/PersonhoodVerify.tsx');
    // 4 Dec 2026: only the app's own return link (?zkresume=1) resumes; a saved request alone no longer
    // does, so a failed app run cannot leave the page waiting (test/unit/personhood/signin-no-loops.test.ts).
    expect(src).toContain("get('zkresume') === '1'");
    expect(src).toMatch(/if \(doneFor\(st\)\) \{ window\.clearInterval\(id\); void enter\(st\.wallet\); \}/);
    expect(src).toContain("t('Opening Ledger Chat in {n} s.'");
  });
});

describe('ZKPassport code and server check (29 Nov 2026, second pass)', () => {
  it('draws a square-module code with ZKPassport\'s own mark from this site, sized by a wider form', () => {
    const qr = read('components/connect/ZkPassportQr.tsx');
    expect(qr).toContain('level="Q"');
    expect(qr).toContain('/brand/zkpassport-logo.png');
    expect(read('components/connect/PersonhoodVerify.tsx')).not.toContain('zkpassport.id/logo.png');
    expect(read('components/connect/ConnectView.module.css')).toContain('.form:has([data-zk-qr]) { max-width: 880px; }');
  });

  it('verifies with a writable folder, falls back to the ZKPassport verifier and logs only the error text', () => {
    const v = read('lib/personhood/verify.ts');
    expect(v).toContain('writingDirectory: tmpdir()');
    expect(v).toContain("verifierMode: 'api'");
    expect(v).not.toMatch(/console\.\w+\([^)]*(queryResult|proofs|firstname|birthdate)/);
  });
});

describe('the server loads the ZKPassport SDK (29 Nov 2026: every check ended in 503)', () => {
  it('requires the CommonJS build at run time instead of import(), whose ESM build Node cannot load', () => {
    const v = read('lib/personhood/verify.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(v).not.toMatch(/import\(\s*['"]@zkpassport\/sdk['"]\s*\)/);
    expect(v).toContain("createRequire(`${process.cwd()}/package.json`)('@zkpassport/sdk')");
  });

  it('the CommonJS build loads in plain Node and builds the query', () => {
    const m = createRequire(`${process.cwd()}/package.json`)('@zkpassport/sdk');
    expect(typeof m.ZKPassport).toBe('function');
    const { query } = new m.ZKPassport('ledgerchat.org').createQuery().disclose('firstname').facematch('strict').bind('custom_data', 'n').done();
    expect(query).toBeTruthy();
  });
});

describe('/connect, 29 Nov 2026 (third pass)', () => {
  it('the code takes the whole card and can go full screen', () => {
    const css = read('components/connect/ConnectView.module.css');
    expect(css).toContain('.root:has([data-zk-qr]) .about { display: none; }');
    expect(read('components/connect/PersonhoodVerify.module.css')).toContain('.qr { width: min(800px, 100%);');
    expect(read('components/connect/PersonhoodVerify.tsx')).toContain('createPortal(');
  });
  it('the phone-link step offers ZKPassport, not a wallet, and the facts describe ZKPassport sign-in', () => {
    const v = read('components/connect/ConnectView.tsx');
    expect(v).not.toContain('Sign in with a wallet on this computer instead');
    expect(v).not.toContain("Keep your wallet's recovery phrase");
    expect(v).toContain('className={s.zkSignin}');
    expect(v).toContain('"One person, one account"');
  });
});
