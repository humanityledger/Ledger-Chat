/**
 * lib/safety/scam-signals.ts — Escudo antiestafas (scam shield), on this device only.
 *
 * Why: in 2025, social media and messaging were the costliest way scams reached people (FTC, $2.1B
 * reported), and crypto investment fraud was the costliest kind of fraud reported to the FBI. These
 * scams follow a script: a promise of returns, a move to another app, a request for a code or a
 * recovery phrase, urgency around money. Ledger Chat carries money in the chat, so it should notice
 * the script before anyone pays (docs/research/INVESTIGACION_2026-12-14.md).
 *
 * How: plain patterns in English, Spanish, Russian, German and Chinese, run on messages this device
 * has already decrypted. Nothing is sent anywhere, nothing is stored but the person's own "trust this
 * chat" choice. It is a warning, never a block: it can be wrong both ways and says so.
 *
 * Levels:
 *  - 'likely'  : one critical signal (someone asks for a recovery phrase, a private key or a code; a
 *                "connect your wallet to claim" lure; guaranteed returns), or two different high ones.
 *  - 'caution' : one high signal in a conversation that is still new for you.
 */

export type ScamSignal =
  | 'secret_request'
  | 'wallet_lure'
  | 'guaranteed_returns'
  | 'off_platform'
  | 'gift_cards'
  | 'impersonation'
  | 'urgent_money'
  | 'investment_pitch'
  | 'short_link';

export type ScamLevel = 'none' | 'caution' | 'likely';

export const CRITICAL: ReadonlySet<ScamSignal> = new Set(['secret_request', 'wallet_lure', 'guaranteed_returns']);

/** Asking for something: send, share, give, type, tell… (en, es, ru, de, zh). */
const ASK = String.raw`(?:send|share|give|type|enter|tell|paste|provide|confirm|dime|d[ée]me|env[ií]a(?:me)?|p[áa]sa(?:me)?|comparte|escribe|introduce|facil[ií]ta(?:me)?|confirma|скинь|пришли|отправь|дай|напиши|сообщи|введи|продиктуй|schick|sende|gib|nenn|teil|tipp|发|告诉|提供|输入|给我)`;
/** The secrets nobody should ever be asked for. */
const SECRET = String.raw`(?:seed\s*phrase|recovery\s*phrase|secret\s*phrase|mnemonic|private\s*key|(?:your|the|my)\s+(?:12|24)\s*words|verification\s*code|one[- ]time\s*code|2fa\s*code|otp|pin\s*code|frase\s*(?:semilla|de\s*recuperaci[óo]n|secreta)|clave\s*privada|(?:las|tus)\s+(?:12|24)\s*palabras|c[óo]digo\s*(?:de\s*verificaci[óo]n|que\s*te\s*(?:ha\s*)?llegado|del\s*sms)|сид[- ]?фраз\S*|секретн\S*\s*фраз\S*|фраз\S*\s*восстановлен\S*|приватн\S*\s*ключ\S*|код\S*\s*(?:подтверждения|из\s*смс)|seed[- ]?phrase|wiederherstellungsphrase|privat\S*\s*schl[üu]ssel|best[äa]tigungscode|verifizierungscode|助记词|私钥|验证码|恢复短语)`;
const NEVER = /\b(?:never|don'?t|do not|nunca|jam[áa]s|no\s+(?:la\s+|lo\s+)?(?:compartas|env[ií]es|des)|niemals|nie|keinesfalls)\b|никогда|не\s+(?:сообщай|отправляй|давай|пересылай)|不要|绝不|切勿/iu;

type Rule = { signal: ScamSignal; re: RegExp };

const RULES: Rule[] = [
  { signal: 'secret_request', re: new RegExp(`${ASK}[^.!?\\n]{0,40}?${SECRET}`, 'iu') },
  { signal: 'secret_request', re: new RegExp(`${SECRET}[^.!?\\n]{0,25}?(?:please|por favor|пожалуйста|bitte|请)`, 'iu') },
  {
    signal: 'wallet_lure',
    re: /(?:connect|link|sync|validate|verify)\s+(?:your\s+)?wallet\s+(?:to|and)\s+(?:claim|receive|get|verify|unlock)|claim\s+(?:your\s+)?(?:airdrop|reward|tokens)|conecta(?:r)?\s+tu\s+(?:wallet|cartera|billetera)\s+para|reclama(?:r)?\s+(?:tu|el)\s+(?:airdrop|premio|recompensa)|valida(?:r)?\s+tu\s+(?:wallet|cartera|billetera)|подключи\S*\s+кош[её]л[её]?к\S*|получи\S*\s+(?:аирдроп|airdrop|награду)|wallet\s+verbinden,?\s+um|airdrop\s+(?:beanspruchen|abholen)|连接钱包|领取空投/iu,
  },
  {
    signal: 'guaranteed_returns',
    re: /guaranteed\s+(?:profit|returns?|income)|\d+(?:[.,]\d+)?\s?%\s*(?:daily|per\s+day|a\s+day|every\s+day|weekly|per\s+week)|double\s+your\s+(?:money|crypto|btc|eth|investment)|risk[- ]free\s+(?:profit|investment|returns?)|(?:beneficio|rentabilidad|ganancia|retorno)s?\s+garantizad\S*|\d+(?:[.,]\d+)?\s?%\s*(?:diario|al\s+d[ií]a|cada\s+d[ií]a|semanal)|duplica(?:r)?\s+tu\s+(?:dinero|inversi[óo]n)|inversi[óo]n\s+sin\s+riesgo|гарантированн\S*\s+(?:доход|прибыль)\S*|\d+(?:[.,]\d+)?\s?%\s*в\s+(?:день|сутки|неделю)|удвои\S*\s+(?:деньги|депозит|вложени)\S*|garantierte\S*\s+(?:rendite|gewinn|einnahmen)|\d+(?:[.,]\d+)?\s?%\s*(?:t[äa]glich|pro\s+tag|w[öo]chentlich)|verdopp\S*\s+(?:dein|ihr|sein)\S*\s+geld|保证收益|稳赚|日收益|每天\s*\d+\s*%|收益翻倍/iu,
  },
  {
    signal: 'off_platform',
    re: /(?:add|message|text|write|contact|dm|reach)\s+me\s+(?:on|at|via)\s+(?:telegram|whatsapp|wechat|signal|line|kakao)|(?:let'?s|we\s+can)\s+(?:continue|talk|chat)\s+on\s+(?:telegram|whatsapp|wechat|signal)|escr[ií]beme\s+(?:por|en|a)\s+(?:telegram|whatsapp|wechat|signal)|agr[ée]game\s+(?:en|a)\s+(?:telegram|whatsapp|wechat)|pasemos\s+a\s+(?:telegram|whatsapp|wechat|signal)|(?:пиши|напиши|добавь)\s+(?:мне\s+|меня\s+)?в\s+(?:телеграм\S*|ватсап\S*|whatsapp|telegram|вичат)|schreib\s+mir\s+(?:auf|bei|über|per)\s+(?:telegram|whatsapp|wechat|signal)|加我\s*(?:微信|电报|whatsapp|telegram)|微信联系|电报联系/iu,
  },
  {
    signal: 'gift_cards',
    re: /gift\s*cards?|(?:itunes|steam|google\s*play|amazon|apple)\s+(?:gift\s+)?cards?|tarjetas?\s+(?:de\s+)?regalo|tarjetas?\s+de\s+(?:itunes|steam|google\s*play|amazon|apple)|подарочн\S*\s+карт\S*|geschenkkarten?|gutscheinkarten?|礼品卡|充值卡/iu,
  },
  {
    signal: 'impersonation',
    re: /(?:i\s+am|i'?m|this\s+is|we\s+are)\s+(?:from\s+)?(?:the\s+)?(?:ledger\s*chat\s+)?(?:support|admin(?:istrator)?|customer\s+service|security\s+team|help\s*desk)|your\s+account\s+(?:will\s+be|has\s+been|is\s+being)\s+(?:suspended|locked|closed|deleted|frozen)|soy\s+del?\s+(?:equipo\s+de\s+)?(?:soporte|seguridad|servicio\s+t[ée]cnico|administraci[óo]n)|(?:soporte|administraci[óo]n)\s+de\s+ledger\s*chat|tu\s+cuenta\s+(?:ser[áa]|ha\s+sido|va\s+a\s+ser|est[áa]\s+siendo)\s+(?:suspendida|bloqueada|cerrada|eliminada|congelada)|(?:я\s+из|это|мы\s+из)\s+служб\S*\s+поддержк\S*|ваш\S*\s+(?:аккаунт|счет|счёт)\s+(?:будет|был)\s+(?:заблокирован|удал[её]н|заморожен)|ihr\s+konto\s+(?:wird|wurde)\s+(?:gesperrt|geschlossen|gel[öo]scht)|(?:ich\s+bin|wir\s+sind)\s+(?:vom|der)\s+(?:support|kundendienst|sicherheitsteam)|官方客服|你的账户(?:将被|已被)(?:冻结|封|关闭)/iu,
  },
  {
    signal: 'investment_pitch',
    re: /investment\s+(?:platform|opportunity|plan)|trading\s+(?:platform|signals|bot)|(?:mining|liquidity)\s+pool|plataforma\s+de\s+(?:inversi[óo]n|trading)|oportunidad\s+de\s+inversi[óo]n|se[ñn]ales\s+de\s+trading|bot\s+de\s+(?:inversi[óo]n|trading)|инвестиционн\S*\s+платформ\S*|сигнал\S*\s+(?:для\s+)?трейдинг\S*|investment-?plattform|anlagem[öo]glichkeit|trading-?signale|投资平台|带你赚钱|交易信号|理财平台/iu,
  },
  {
    signal: 'short_link',
    re: /\b(?:bit\.ly|tinyurl\.com|t\.ly|cutt\.ly|is\.gd|rb\.gy|shorturl\.at|ow\.ly|s\.id|tiny\.cc)\/\S+|https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\//iu,
  },
];

const URGENT = /\b(?:urgent(?:ly)?|right\s+now|immediately|today\s+only|asap|last\s+chance|before\s+it'?s\s+too\s+late|urgente|ahora\s+mismo|inmediatamente|solo\s+hoy|[úu]ltima\s+oportunidad|cuanto\s+antes|dringend|sofort|nur\s+heute|letzte\s+chance)\b|срочно|немедленно|прямо\s+сейчас|紧急|马上|立刻|立即/iu;
const MONEY = /\b(?:send|transfer|wire|pay|deposit|bitcoin|btc|usdt|usdc|eth|crypto|money|env[ií]a|transfiere|paga|ingresa|deposita|dinero|cripto|[üu]berweis\S*|zahl\S*|geld|krypto)\b|переведи|отправь|оплати|деньг\S*|крипт\S*|转账|汇款|付款|比特币|打款/iu;

/** The signals one message carries. A message that warns against sharing a secret is not a request. */
export function signalsIn(text: string): ScamSignal[] {
  if (!text || typeof text !== 'string') return [];
  const s = text.slice(0, 4000);
  const out = new Set<ScamSignal>();
  for (const r of RULES) {
    const m = r.re.exec(s);
    if (!m) continue;
    if (r.signal === 'secret_request') {
      const before = s.slice(Math.max(0, m.index - 30), m.index + m[0].length);
      if (NEVER.test(before)) continue;
    }
    out.add(r.signal);
  }
  if (URGENT.test(s) && MONEY.test(s)) out.add('urgent_money');
  return [...out];
}

export interface ShieldInput {
  /** Texts the other person sent in this conversation, oldest first (already decrypted here). */
  incoming: string[];
  /** How many messages you have sent in this conversation. Under NEW_CHAT_MAX_SENT it is new for you. */
  sentByMe: number;
}

export const NEW_CHAT_MAX_SENT = 5;
/** Only the latest messages are read: a long, old conversation is not rescanned forever. */
export const SCAN_LAST = 60;

export interface ShieldVerdict { level: ScamLevel; signals: ScamSignal[] }

export function assessConversation({ incoming, sentByMe }: ShieldInput): ShieldVerdict {
  const seen = new Set<ScamSignal>();
  for (const t of incoming.slice(-SCAN_LAST)) for (const sig of signalsIn(t)) seen.add(sig);
  const signals = [...seen];
  if (signals.length === 0) return { level: 'none', signals };
  const critical = signals.some((x) => CRITICAL.has(x));
  const high = signals.filter((x) => !CRITICAL.has(x));
  if (critical || high.length >= 2) return { level: 'likely', signals };
  if (sentByMe < NEW_CHAT_MAX_SENT) return { level: 'caution', signals };
  return { level: 'none', signals };
}

/** Plain words for each signal, as English keys for t() (lib/i18n/messages/*.json). */
export const SIGNAL_TEXT: Record<ScamSignal, string> = {
  secret_request: 'Asks for a recovery phrase, a private key or a code. Nobody legitimate ever needs them.',
  wallet_lure: 'Asks you to connect your wallet to claim something. That is how wallets get emptied.',
  guaranteed_returns: 'Promises guaranteed or daily returns. Real investments never guarantee them.',
  off_platform: 'Wants to move the conversation to another app, where this warning cannot follow.',
  gift_cards: 'Mentions paying with gift cards. Real companies and people do not ask for them.',
  impersonation: 'Claims to be support or says your account will be closed. Ledger Chat never writes to you like that.',
  urgent_money: 'Pushes you to send money in a hurry.',
  investment_pitch: 'Pitches an investment or trading platform.',
  short_link: 'Sends a shortened or bare-IP link that hides where it goes.',
};

/* ── "This chat is fine": kept on this device only ─────────────────────── */

const TRUST_PREFIX = 'hl.scamshield.trusted:';
const key = (owner: string, peer: string) => `${TRUST_PREFIX}${owner.toLowerCase()}:${peer.toLowerCase()}`;

/** Trusting a chat hides 'caution' for it; 'likely' (someone asking for a secret, guaranteed returns…) still shows. */
export function isTrusted(owner: string, peer: string, store: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try { return !!store && store.getItem(key(owner, peer)) === '1'; } catch { return false; }
}

export function setTrusted(owner: string, peer: string, on: boolean, store: Pick<Storage, 'setItem' | 'removeItem'> | null = safeStorage()): void {
  try {
    if (!store) return;
    if (on) store.setItem(key(owner, peer), '1'); else store.removeItem(key(owner, peer));
  } catch { /* storage unavailable: the warning simply shows again */ }
}

function safeStorage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}
