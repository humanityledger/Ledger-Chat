/**
 * K5 (26 Dec 2026): what is said in public about encryption says no more than there is, in the five languages. The English text comes from
 * lib/security/post-quantum.ts and has its own test (post-quantum-claims.test.ts); this one looks at the translations, sentence by
 * sentence, and at the sentences about the code that is ours.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readDictionary } from '@/lib/i18n/fragments';
import { cryptography } from '@/lib/docs/pages/protocol';
import { CRYPTO_FORMATS } from '@/lib/security/crypto-formats';
import { PQ_LAYERS } from '@/lib/security/post-quantum';

const LANGUAGES = ['es', 'de', 'ru', 'zh'] as const;
const json = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Record<string, string>;
const all = Object.fromEntries(LANGUAGES.map((l) => [l, { ...json(`lib/i18n/docs/${l}.json`), ...readDictionary(l) }]));
const page = JSON.stringify(cryptography.blocks);

describe('each translated sentence about encryption', () => {
  const NAMES = /ML-KEM-768|ML-KEM|X-Wing|X25519MLKEM768|X25519|BN254|P-256|secp256k1|Ed25519|Grumpkin|AES-256-GCM|AES-GCM|HKDF|PBKDF2|Argon2id|ML-DSA-\d+|SLH-DSA|MLS|RFC \d+|UltraHonk|Poseidon2|Oxide|Schnorr|ZKPassport|XMTP|\b(?:128|256)\b/g;
  // The name is written in the letters of the language, or the sentence before says it.
  const KNOWN = new Set(['ru Hybrid ML-KEM-768', 'ru Schnorr signature over Grumpkin', 'zh sent over XMTP']);
  it.each(LANGUAGES)('%s: names the same algorithms, and no other', (l) => {
    const about = Object.entries(all[l]).filter(([en]) => en.match(NAMES));
    expect(about.length).toBeGreaterThan(600);
    const names = (t: string) => [...new Set(t.match(NAMES) ?? [])].sort().join(' ');
    expect(about.filter(([en, here]) => names(en) !== names(here) && !KNOWN.has(`${l} ${en}`)).map(([en, here]) => `${en.slice(0, 90)} → ${here.slice(0, 90)}`)).toEqual([]);
  });
});

describe('nothing says that it cannot be broken', () => {
  const TOO_MUCH: Record<(typeof LANGUAGES)[number], RegExp[]> = {
    es: [/a prueba de (ordenadores )?cu[aá]ntic/i, /(totalmente|completamente|100 ?%) (post|pos)-?cu[aá]ntic/i, /seguro frente a (la )?cu[aá]ntic/i, /\b(imposible de (hackear|romper)|irrompible|inhackeable|invulnerable)\b/i],
    de: [/quantensicher/i, /(vollst[aä]ndig|komplett|100 ?%) (post-?)?quanten/i, /\b(unknackbar|unhackbar|unangreifbar)\b/i],
    ru: [/квантово-?(безопасн|устойчив|защищ)/i, /полностью (пост)?квантов/i, /(невозможно взломать|невзламываем|неуязвим)/i],
    zh: [/(完全|彻底)(后|抗)量子/, /量子安全/, /(无法|不可)(破解|攻破)/],
  };
  // Two that are not a claim: the rule not to make one, and «aims to be», which about Aztec, is a goal of somebody else, with its date next to it.
  const goal = /^Never claim\b|\b(aims|aim|target|targets|wants|goal|full post-quantum|fully post-quantum)\b/i;
  it.each(LANGUAGES)('%s', (l) => {
    const said = Object.entries(all[l]).filter(([en, here]) => TOO_MUCH[l].some((re) => re.test(here)) && !goal.test(en));
    expect(said.map(([en, here]) => `${en.slice(0, 90)} → ${here.slice(0, 120)}`)).toEqual([]);
  });
});

describe('the code that is ours', () => {
  const ours = 'ML-KEM-768 and X-Wing, used when you add a device or link a computer, are our own code';
  it('is said to be ours, and that nobody outside has reviewed it, for as long as it is so', () => {
    // docs/ADR/010-una-sola-ml-kem.md. If a reviewed library takes its place, this sentence and this test go together.
    expect(readFileSync('lib/crypto/pq-envelope/runtime.ts', 'utf8')).toMatch(/ml-kem-768/);
    expect(page).toContain(ours);
    expect(page).toContain('nobody outside has reviewed it');
    expect(page).not.toMatch(/(well[- ]reviewed|audited|battle[- ]tested) (libraries|code|cryptography)/i);
    for (const l of LANGUAGES) {
      const here = Object.entries(all[l]).find(([en]) => en.includes(ours))?.[1];
      expect(here, l).toMatch({ es: /código nuestro.*nadie de fuera lo ha revisado/, de: /unser eigener Code.*niemand von außen hat ihn geprüft/, ru: /наш собственный код.*никто со стороны его не проверял/, zh: /我们自己的代码.*尚未经过外部审查/ }[l]);
    }
  });
  it('the page counts the layers that are hybrid, and so does the inventory', () => {
    const words = ['no', 'one', 'two', 'three', 'four', 'five'], hybrid = PQ_LAYERS.filter((l) => l.status === 'hybrid').length;
    expect(page.toLowerCase()).toContain(`${words[hybrid]} layers already establish keys with hybrid ml-kem-768`);
    // And what is hybrid in the inventory is hybrid in the code that writes it.
    for (const id of ['device-add', 'link-computer']) expect(CRYPTO_FORMATS.find((f) => f.id === id)?.pq, id).toBe('hybrid (X-Wing and P-256)');
  });
  it('no page says that a library or our code has been audited', () => {
    for (const f of readdirSync('lib/docs/pages')) {
      const text = readFileSync(`lib/docs/pages/${f}`, 'utf8');
      expect(text.match(/[^."`]*\b(?:has|have) been (?:independently )?audited\b[^."`]*/g)?.filter((s) => !/\b(?:not|no|never|until|if|once|when)\b/i.test(s)) ?? [], f).toEqual([]);
    }
  });
});
