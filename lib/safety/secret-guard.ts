/**
 * lib/safety/secret-guard.ts — Guardián de secretos: before you send, notice that the message looks
 * like a recovery phrase or a private key, and ask once. On this device only; nothing is sent or
 * stored. Scammers' first goal is exactly this (lib/safety/scam-signals.ts, 'secret_request').
 *
 *  - Recovery phrase: 12 or more words in a row from the BIP-39 English list (phrases have 12 to 24),
 *    with or without numbering ("1. abandon 2. ability"), also after a few words of your own. The list is loaded lazily
 *    (@scure/bip39); without it only private keys are checked.
 *  - Private key: 64 hex characters without "0x" (how wallets export it), or with "0x" when the text
 *    also says it is a private key. A bare "0x" + 64 hex is a transaction hash, which this app shares
 *    on purpose, so it is not flagged.
 */

export type SecretKind = 'recovery_phrase' | 'private_key';

export const PHRASE_LENGTHS: ReadonlySet<number> = new Set([12, 15, 18, 21, 24]);

const KEY_CONTEXT = /private\s*key|clave\s*privada|приватн\S*\s*ключ|privat\S*\s*schl[üu]ssel|私钥/iu;
/** 64 hex characters standing alone, with or without "0x". No lookbehind: older Safari cannot parse it. */
const HEX64 = /(?:^|[^0-9a-z])(0x)?([0-9a-f]{64})(?![0-9a-z])/gi;

export function detectSecret(text: string, wordlist?: ReadonlySet<string> | null): SecretKind | null {
  if (!text || typeof text !== 'string') return null;
  const s = text.slice(0, 2000);

  for (const m of s.matchAll(HEX64)) {
    if (!m[1]) return 'private_key';
    if (KEY_CONTEXT.test(s)) return 'private_key';
  }

  if (wordlist && wordlist.size > 0) {
    // The longest run of consecutive list words: a phrase pasted after "my seed:" still counts.
    // Ordinary prose never has 12 list words in a row (the list has no "the", "and", "is", "to"…).
    const words = s.toLowerCase().replace(/\b\d{1,2}[.)]/g, ' ').match(/[a-z]+/g) ?? [];
    let run = 0, best = 0;
    for (const w of words) { run = wordlist.has(w) ? run + 1 : 0; if (run > best) best = run; }
    if (best >= 12) return 'recovery_phrase';
  }
  return null;
}

let listPromise: Promise<ReadonlySet<string> | null> | null = null;

/** The BIP-39 English list, loaded once and only when needed. Null if it cannot be loaded. */
export function loadWordlist(): Promise<ReadonlySet<string> | null> {
  if (!listPromise) {
    listPromise = import('@scure/bip39/wordlists/english.js')
      .then((m: { wordlist?: string[] }) => (Array.isArray(m.wordlist) && m.wordlist.length === 2048 ? new Set(m.wordlist) : null))
      .catch(() => null);
  }
  return listPromise;
}

/** English keys for t(). */
export const SECRET_TEXT: Record<SecretKind, { title: string; body: string }> = {
  recovery_phrase: {
    title: 'This looks like a recovery phrase',
    body: 'Whoever has these words controls your money. Nobody legitimate, including Ledger Chat, ever asks for them. Send it only if you are completely sure.',
  },
  private_key: {
    title: 'This looks like a private key',
    body: 'Whoever has this key controls the wallet. Nobody legitimate, including Ledger Chat, ever asks for it. Send it only if you are completely sure.',
  },
};
