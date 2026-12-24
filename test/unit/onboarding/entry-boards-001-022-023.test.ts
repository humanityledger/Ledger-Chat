/**
 * Wave 32 (entry): designs 001 (welcome, no assistance), 022 (language at the start) and 023 (session ended).
 *
 * 001: the first onboarding step on the board structure — "Step n of N" in words, one h1, three facts
 *      in an ld-card, one primary action — without the legacy green, a looping spinner or claims the
 *      code does not back ("we always warn before sending money", "in step 3 you set up recovery").
 * 022: the language list opens in place on that step, says it can be changed later in Settings and
 *      marks the machine-translated languages.
 * 023: when the server answers 401 the PIN prompt becomes "Sign in again": no keypad, one action, no
 *      fixed session length (the cookie lasts 7 days but /api/auth/session-heal renews it up to 30).
 */
import fs from 'node:fs';
import { ENGLISH_NAME, MACHINE_TRANSLATED, languageHint } from '@/lib/i18n/languageHint';
import { LOCALES } from '@/lib/i18n/locales';
import { shownOnboardingStep } from '@/lib/onboarding/steps';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const echo = (s: string) => `«${s}»`;

const ONBOARDING = 'components/chat/LedgerChatOnboarding.tsx';
const PICKER = 'components/i18n/LanguagePicker.tsx';
const PIN = 'components/chat/pin/PinPrompt.tsx';

const NEW_KEYS = [
  'Machine translated',
  'You can change it later in Settings.',
  'Step {n} of {total}',
  'Private messages and payments in one app',
  'Three things worth knowing before you start.',
  'Only the people in the chat read it',
  'Messages are encrypted on your device and we cannot read them. If you turn on notification previews, their text passes through our server.',
  'Your account lives on your devices',
  'There is no password we could reset. You can add a backup passkey or another device in Settings → Linked devices.',
  'It is a beta',
  'Payments have limits during the beta, and the Aztec network is in its alpha.',
  'For your security, the session in this browser has ended. Your chats stay in your encrypted inbox.',
];

describe('step line (001)', () => {
  it('shows the position the person sees, never above the total', () => {
    expect(shownOnboardingStep(1, 5)).toBe(1);
    expect(shownOnboardingStep(4, 5)).toBe(4);
    expect(shownOnboardingStep(5, 5)).toBe(5);
    // Without a PIN lock step 4 is skipped: the last step is "4 of 4", not "5 of 4".
    expect(shownOnboardingStep(5, 4)).toBe(4);
  });

  it('a value that is not a step falls back to 1', () => {
    expect(shownOnboardingStep(0, 4)).toBe(1);
    expect(shownOnboardingStep(Number.NaN, 4)).toBe(1);
    expect(shownOnboardingStep(3, 0)).toBe(1);
    expect(shownOnboardingStep(2.7, 4)).toBe(2);
  });
});

describe('language hint (022)', () => {
  it('names the language in yours and marks the machine-translated ones', () => {
    expect(languageHint('de', 'es', echo)).toBe('«German» · «Machine translated»');
    expect(languageHint('zh', 'zh', echo)).toBe('«Machine translated»');
    expect(languageHint('en', 'es', echo)).toBe('«English»');
    expect(languageHint('es', 'es', echo)).toBeUndefined();
  });

  it('Spanish (the original) and English (the code) are never marked; every locale has a name', () => {
    expect(MACHINE_TRANSLATED.has('es')).toBe(false);
    expect(MACHINE_TRANSLATED.has('en')).toBe(false);
    for (const l of LOCALES) expect(ENGLISH_NAME[l]).toBeTruthy();
  });
});

describe('welcome on the board structure (001)', () => {
  const src = code(ONBOARDING);

  it('one h1, the step line in words, three facts in a card and one primary action', () => {
    expect(src.match(/<h1\b/g)?.length).toBe(1);
    expect(src).toContain('<h1 className="ld-display">{inPlayApp ? t("Private messages and calls") : t("Private messages and payments in one app")}</h1>');
    expect(src).toContain('t("Step {n} of {total}", { n: shownStep, total: totalSteps })');
    expect(src).toContain('const shownStep = shownOnboardingStep(step, totalSteps);');
    const welcome = src.slice(src.indexOf('data-testid="onboarding-welcome"'), src.indexOf('STEP 2'));
    expect(welcome).toContain('<div className="ld-card">');
    expect(welcome.match(/className="ld-row"/g)?.length).toBe(3);
    expect(welcome).toContain('className="ld-btn ld-btn--primary"');
    expect(welcome).toContain('<LanguagePicker variant="start" account={address} />');
  });

  it('no legacy green, nothing loops, motion within 200 ms', () => {
    expect(src).not.toMatch(/#20bd5a|#25D366|repeat: Infinity|Sparkles/i);
    expect(src).not.toMatch(/duration: 0\.4/);
    expect(src).toContain('animate={{ scaleX: i + 1 <= step ? 1 : 0 }}');
  });

  it('says nothing the code does not do', () => {
    expect(src).not.toMatch(/We always warn|In step 3|Your wallet is your account/);
  });
});

describe('language at the start (022)', () => {
  const src = code(PICKER);

  it('opens the list in place on the first step, with the machine-translated mark', () => {
    expect(src).toContain("if (variant === 'start') return <LanguageStart locale={locale} onPick={handleSelect} />;");
    expect(src).toContain('aria-expanded={open}');
    expect(src).toContain("t('You can change it later in Settings.')");
    expect(src.match(/languageHint\(l, locale, t\)/g)?.length).toBe(2);
  });

  it('Settings and the compact picker keep working as before', () => {
    expect(src).toContain('return <LanguageRow locale={locale} onPick={handleSelect} />;');
    expect(src).toContain("if (variant === 'compact') return <LanguageSelect onPick={handleSelect} />;");
    expect(src).toContain("pxeEngine.mutate(acct, 'language', next)");
    expect(src).not.toMatch(/onMouseEnter|group-hover/);
  });
});

describe('session ended (023)', () => {
  const src = code(PIN);

  it('becomes "Sign in again": no keypad, no typing, one primary action to /connect', () => {
    expect(src).toContain('const keypad = !noPin && !noSession;');
    expect(src).toContain('{keypad && <div className={s.pad}>');
    expect(src).toContain('{keypad && <input');
    expect(src).toContain("if (busy || phase === 'blocked' || phase === 'nopin' || phase === 'nosession') return;");
    expect(src).toContain('{noSession ? t("Sign in again") : title}');
    expect(src).toMatch(/className=\{`ld-btn ld-btn--primary \$\{s\.primaryLink\}`\} href="\/connect\?redirect=%2Fchat"/);
  });

  it('an ended session is not shown as the person\'s error, and no fixed length is promised', () => {
    expect(src).toMatch(/const isError = phase === 'wrong' \|\| phase === 'blocked' \|\| phase === 'error';/);
    expect(src).toContain('t("For your security, the session in this browser has ended. Your chats stay in your encrypted inbox.")');
    expect(read(PIN)).not.toMatch(/7 days|seven days/i);
  });

  it('the other phases keep their behaviour', () => {
    expect(src).toContain('onNeedsSetup?.();');
    expect(src).toContain("setPhase('blocked');");
    expect(src).toContain('{t("Create PIN")}');
  });
});

describe('boards follow the code', () => {
  it('the generator no longer promises what the code does not do', () => {
    const gen = read('docs/design/canvas/gen/batch1.py') + read('docs/design/canvas/gen/s1.py');
    expect(gen).not.toContain('Siempre avisamos antes de enviar dinero');
    expect(gen).not.toContain('En el paso 3 dejas lista la recuperación');
    expect(gen).not.toContain('Las sesiones caducan a los 7 días');
  });
});

describe('texts (001, 022, 023)', () => {
  it('every new sentence is in es, de, ru and zh', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of NEW_KEYS) {
        expect(m[k], `${lang}: ${k}`).toBeTruthy();
        expect(m[k], `${lang}: ${k}`).not.toBe(k);
      }
      if (lang !== 'zh') expect(m['Step {n} of {total}']).toMatch(/\{n\}[^{]*\{total\}/);
      expect(m['Step {n} of {total}']).toContain('{n}');
      expect(m['Step {n} of {total}']).toContain('{total}');
    }
  });
});
