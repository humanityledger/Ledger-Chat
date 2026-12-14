/**
 * Escudo antiestafas and Guardián de secretos (14 Dec 2026): lib/safety/scam-signals.ts,
 * lib/safety/secret-guard.ts, components/chat/safety/ScamShieldBanner.tsx, the send guard in
 * components/terminal/LedgerChatV2.tsx and the scam_shield setting.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assessConversation, isTrusted, setTrusted, signalsIn, SIGNAL_TEXT, CRITICAL, type ScamSignal } from '@/lib/safety/scam-signals';
import { detectSecret, PHRASE_LENGTHS, SECRET_TEXT } from '@/lib/safety/secret-guard';

const has = (text: string, s: ScamSignal) => expect(signalsIn(text)).toContain(s);
const none = (text: string) => expect(signalsIn(text)).toEqual([]);

describe('scam signals, five languages', () => {
  it('someone asking for a recovery phrase, a key or a code', () => {
    has('Hi, please send me your seed phrase so I can fix the wallet', 'secret_request');
    has('Pásame la frase de recuperación y te lo arreglo', 'secret_request');
    has('Dime el código que te ha llegado por SMS', 'secret_request');
    has('Скинь сид-фразу, я всё проверю', 'secret_request');
    has('Schick mir bitte deinen privaten Schlüssel', 'secret_request');
    has('请告诉我你的助记词', 'secret_request');
  });

  it('advice never to share a secret is not a request', () => {
    none('Never share your seed phrase with anyone.');
    none('Nunca compartas tu frase de recuperación.');
    none('Никогда не сообщай сид-фразу никому.');
  });

  it('wallet lures and guaranteed returns', () => {
    has('Connect your wallet to claim the airdrop', 'wallet_lure');
    has('Conecta tu wallet para reclamar el premio', 'wallet_lure');
    has('Guaranteed profit, 3% daily', 'guaranteed_returns');
    has('Rentabilidad garantizada del 2% diario', 'guaranteed_returns');
    has('Гарантированный доход 5% в день', 'guaranteed_returns');
    has('Garantierte Rendite, 4% täglich', 'guaranteed_returns');
    has('稳赚不赔，每天 5% 收益', 'guaranteed_returns');
  });

  it('moving to another app, gift cards, impersonation, urgency with money, pitches, hidden links', () => {
    has('Add me on Telegram, it is easier', 'off_platform');
    has('Escríbeme por WhatsApp mejor', 'off_platform');
    has('Напиши мне в телеграм', 'off_platform');
    has('加我微信', 'off_platform');
    has('Pay with an iTunes gift card', 'gift_cards');
    has('Soy del equipo de soporte de Ledger Chat', 'impersonation');
    has('Your account will be suspended today', 'impersonation');
    has('Urgente: envía 200 USDT ahora mismo', 'urgent_money');
    has('Срочно переведи деньги', 'urgent_money');
    has('Join our trading platform, my mentor showed me', 'investment_pitch');
    has('Mira esto: bit.ly/abc123', 'short_link');
    has('http://185.22.11.4/login', 'short_link');
  });

  it('ordinary messages carry no signal', () => {
    for (const t of [
      '¿Te va bien el jueves a las 10?', 'Te paso los planos esta noche', 'See you at the meetup on Thursday',
      'Перезвони, когда сможешь', 'Bis morgen!', '明天见', 'I paid the dinner, send me your half when you can',
      'The tx hash is 0x8c1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f7a',
      'Escribe un resumen de 12 palabras', 'Our support page has the answer',
    ]) none(t);
  });
});

describe('the verdict for a conversation', () => {
  it('one critical signal is likely a scam at any age of the chat', () => {
    expect(assessConversation({ incoming: ['hola', 'Pásame tu frase de recuperación'], sentByMe: 40 }).level).toBe('likely');
  });
  it('two different high signals are likely; one is caution only while the chat is new', () => {
    expect(assessConversation({ incoming: ['Add me on Telegram', 'Pay with gift cards'], sentByMe: 40 }).level).toBe('likely');
    expect(assessConversation({ incoming: ['Add me on Telegram'], sentByMe: 1 }).level).toBe('caution');
    expect(assessConversation({ incoming: ['Add me on Telegram'], sentByMe: 40 }).level).toBe('none');
    expect(assessConversation({ incoming: ['hola', '¿qué tal?'], sentByMe: 0 }).level).toBe('none');
  });
  it('every signal has words and the critical set is the three that ask for money or secrets', () => {
    for (const k of Object.keys(SIGNAL_TEXT)) expect(SIGNAL_TEXT[k as ScamSignal].length).toBeGreaterThan(20);
    expect([...CRITICAL].sort()).toEqual(['guaranteed_returns', 'secret_request', 'wallet_lure']);
  });
  it('trusting a chat is kept on this device, per chat', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(isTrusted('0xA', '0xB', store)).toBe(false);
    setTrusted('0xA', '0xB', true, store);
    expect(isTrusted('0xa', '0xb', store)).toBe(true);
    expect(isTrusted('0xa', '0xc', store)).toBe(false);
    setTrusted('0xA', '0xB', false, store);
    expect(isTrusted('0xA', '0xB', store)).toBe(false);
  });
});

describe('secret guard before sending', () => {
  const list = new Set(['abandon', 'ability', 'able', 'about', 'above', 'absent', 'absorb', 'abstract', 'absurd', 'abuse', 'access', 'accident', 'zoo']);
  const vector = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  it('a 12-word phrase from the list, plain or numbered', () => {
    expect(detectSecret(vector, list)).toBe('recovery_phrase');
    expect(detectSecret(vector.split(' ').map((w, i) => `${i + 1}. ${w}`).join('\n'), list)).toBe('recovery_phrase');
    expect(detectSecret(`mi frase: ${vector}`, list)).toBe('recovery_phrase');
  });
  it('not a phrase: 11 words, ordinary text, or no list loaded', () => {
    expect(detectSecret(vector.split(' ').slice(0, 11).join(' '), list)).toBeNull();
    expect(detectSecret('I will be able to come about noon if the zoo is not absent of people today', list)).toBeNull();
    expect(detectSecret(vector, null)).toBeNull();
    expect([...PHRASE_LENGTHS]).toEqual([12, 15, 18, 21, 24]);
  });
  it('a private key, but not a transaction hash', () => {
    const hex = '4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318';
    expect(detectSecret(hex)).toBe('private_key');
    expect(detectSecret(`0x${hex}`)).toBeNull();
    expect(detectSecret(`my private key is 0x${hex}`)).toBe('private_key');
    expect(detectSecret(`${hex}ff`)).toBeNull();
  });
  it('words for both cases', () => {
    expect(SECRET_TEXT.recovery_phrase.title).toMatch(/recovery phrase/);
    expect(SECRET_TEXT.private_key.title).toMatch(/private key/);
  });
});

describe('wiring', () => {
  const v2 = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  const banner = readFileSync('components/chat/safety/ScamShieldBanner.tsx', 'utf8');
  it('no lookbehind in the patterns (older Safari cannot parse it)', () => {
    for (const f of ['lib/safety/scam-signals.ts', 'lib/safety/secret-guard.ts']) expect(readFileSync(f, 'utf8')).not.toMatch(/\(\?<[=!]/);
  });
  it('the banner sits in the conversation header and the guard runs before a message is sent', () => {
    expect(v2).toMatch(/<ScamShieldBanner\b/);
    expect(v2).toMatch(/detectSecret\(/);
    const send = v2.slice(v2.indexOf('const handleSend = async'), v2.indexOf('const handleSend = async') + 2500);
    expect(send.indexOf('detectSecret(')).toBeGreaterThan(-1);
    expect(send.indexOf('detectSecret(')).toBeLessThan(send.indexOf('setInputText(\'\');\n    setLinkPreview(null);'));
  });
  it('the banner reads only this device and the setting, and offers block and report', () => {
    expect(banner).not.toMatch(/fetch\(/);
    expect(banner).toMatch(/scam_shield/);
    expect(banner).toMatch(/onBlock/);
  });
  it('the setting has a default (settings sync derives its allowlist from the schema)', () => {
    expect(readFileSync('lib/settings/schema.ts', 'utf8')).toMatch(/scam_shield: true,/);
  });
  it('every text is translated in the four dictionaries', () => {
    const keys = [...Object.values(SIGNAL_TEXT), SECRET_TEXT.recovery_phrase.title, SECRET_TEXT.recovery_phrase.body, SECRET_TEXT.private_key.title, SECRET_TEXT.private_key.body,
      'Possible scam', 'Be careful', 'This chat is fine', 'Block', 'Send anyway', 'Scam shield', 'Warns you on this device when a chat looks like a known scam. Nothing is sent anywhere.',
      'Checked on this device. Nothing was sent anywhere.'];
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
