/**
 * Wave 48 (16 Dec 2026), plan wave 51 «Seguridad y servidor»: designs 213 (add a backup passkey) and
 * 220 (what our server sees) on the board structure, with every sentence backed by the code. 209 (own
 * relay) is a new function with its ficha; 219 (cookies) has no screen to dress yet.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { SERVER_CANNOT_READ, SERVER_CAN_READ, serverSeesKeys } from '@/lib/privacy/server-sees';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** Without comments: the notes on what was left out name the board's words on purpose. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
// The base file and its fragments (lib/i18n/messages/README.md): a new row has its words in a fragment.
const dicts = Object.fromEntries(LOCALES.map((l) => [l, Object.assign({}, ...[`${l}.json`, ...fs.readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => `${l}.d/${f}`)].map((f) => JSON.parse(read(`lib/i18n/messages/${f}`)))) as Record<string, string>]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
const translated = (k: string) => LOCALES.every((l) => typeof dicts[l][k] === 'string' && dicts[l][k].trim().length > 0);

const card = read('components/link/BackupPasskeyCard.tsx');
const panel = read('components/chat/settings/ServerSeesPanel.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');
const row = (n: string) => map.split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';

describe('220 what our server sees: the list comes from the code', () => {
  it('every row names files that exist', () => {
    for (const r of [...SERVER_CANNOT_READ, ...SERVER_CAN_READ]) {
      expect(r.evidence.length).toBeGreaterThan(0);
      for (const f of r.evidence) expect(fs.existsSync(f), `${r.label}: ${f}`).toBe(true);
    }
  });
  it('the fallback exception, the IP and Status are said; payments and a retention period are not claimed', () => {
    const text = serverSeesKeys().join('\n');
    expect(SERVER_CANNOT_READ.find((r) => r.label === 'Message text')?.note).toMatch(/not end to end encrypted/);
    expect(SERVER_CAN_READ.map((r) => r.label)).toEqual(expect.arrayContaining(['Your IP address', 'Status updates', 'Your contact list', 'Contact requests and who sends them']));
    expect(text).not.toMatch(/payment|amount/i);
    expect(text).not.toMatch(/\[PLAZO\]|days|months/i);
    expect(code(panel)).not.toMatch(/\bNever\b/);
  });
  it('the evidence still says what the rows say', () => {
    expect(read('app/api/chat/stories/route.ts')).toMatch(/not end-to-end encrypted/);
    expect(read('app/api/chat/attachments/route.ts')).toMatch(/never sees the key/);
    expect(read('lib/communities/legacy.ts')).toContain("LEGACY_CUTOFF_ISO = '2026-11-24'");
    expect(read('lib/security/rateLimiter.ts')).toMatch(/export (async )?function getClientIP/);
  });
  it('every word on the panel passes through t() and is in the four dictionaries', () => {
    const keys = [...serverSeesKeys(), ...keysIn(panel)];
    expect(keysIn(panel)).toEqual(expect.arrayContaining(['What our server sees', 'Full list', 'It cannot read', 'It can see', 'Encrypted', 'Yes']));
    for (const k of keys) expect(translated(k), k).toBe(true);
  });
  it('states are an icon and a word; the full list is a link, not a hover', () => {
    expect(panel).toContain('ld-status ld-status--ok');
    expect(panel).toContain('<Lock size={16} aria-hidden="true" />');
    expect(panel).toContain('<Eye size={16} aria-hidden="true" />');
    expect(panel).toContain('href="/docs/data-inventory"');
    expect(code(panel)).not.toMatch(/hover:|onMouseEnter|group-hover/);
    expect(code(panel)).not.toMatch(/animate-/);
  });
  it('Settings opens the panel instead of a new tab', () => {
    expect(settings).toContain("import { ServerSeesPanel } from '@/components/chat/settings/ServerSeesPanel';");
    expect(settings).toContain("onTap={() => setModal('server_sees')}");
    expect(settings).toContain("{modal === 'server_sees' && <ServerSeesPanel onClose={() => setModal(null)} />}");
    expect(settings).not.toContain("window.open('/docs/data-inventory'");
    expect(shots).toContain('harness-settings-server-sees-390x844.png');
  });
});

describe('213 backup passkey: the board structure, the same three steps', () => {
  it('nothing in the steps changed', () => {
    for (const s of [
      'const ROOT_TTL_MS = 3 * 60_000;',
      "const got = await g8.unlockPasskeyFor(api, pk.passkeyRpId(window.location.hostname), address);",
      "const c = await g8.createPasskeyCredential(api, domain,",
      'const saved = await bk.saveBackupRecord(rec);',
      "return () => { closed.current = true; wipe(); };",
    ]) expect(card).toContain(s);
  });
  it('design tokens, the step in words, the error with an icon, no spinning wheel', () => {
    const c = code(card);
    expect(c).toContain('ld-card ld-card--pad');
    expect(c).toContain('ld-btn ld-btn--primary');
    expect(c).toMatch(/role="alert" className="ld-warn/);
    expect(c).toContain('<AlertCircle size={16} aria-hidden="true" />');
    expect(c).not.toMatch(/Loader2|animate-spin|#0b0d12|#4a505c/);
    expect(c).toContain("t('Step {n} of 3', { n: stepNo })");
    expect(c).toContain("t('Waiting for your passkey…')");
    expect(c).toContain('data-testid="backup-passkey"');
  });
  it('the app does not pretend to choose where the passkey is kept', () => {
    expect(code(card)).not.toMatch(/USB|NFC|On this device/);
    for (const k of keysIn(card)) expect(translated(k), k).toBe(true);
  });
});

describe('209 and 219 were not dressed in this wave, and say why', () => {
  it('209 had only its ficha here; wave 89 rewrote it, approved it and integrated it (relay-board-209.test.ts)', () => {
    const ficha = read('docs/plan/fichas/209-relay-propio.md');
    expect(ficha).toContain('Estado: Aprobada por delegación del operador (16-12-2026)');
    expect(ficha).toContain('Pantallas: 209');
    expect(row('209')).toMatch(/\| Integrado \|$/);
    expect(row('209')).toContain('fichas/209-relay-propio.md');
  });
  it('219 has no notice to dress: the provider never draws one', () => {
    expect(row('219')).toMatch(/\| Diseñado \|$/);
    expect(row('219')).toContain('ningún componente lo dibuja');
    const layout = read('app/layout.tsx') + read('components/layout/AppShell.tsx');
    expect(layout).toContain('<CookieProvider>');
    expect(layout).not.toMatch(/CookieBanner|useCookieConsent/);
  });
  it('213 and 220 are Integrado on the map', () => {
    expect(row('213')).toMatch(/\| Integrado \|$/);
    expect(row('220')).toMatch(/\| Integrado \|$/);
  });
});
