/**
 * Chat typefaces: one list for the Settings picker, the chat thread
 * (LedgerChatV2) and the CSS variables (lib/hooks/useSettingsEffect.ts).
 * Every entry renders for real: Geist, Geist Mono and Martel are served from our
 * own site (app/fonts.ts); the rest are native system stacks. Each stack carries the --font-emoji slot (design 234, lib/chat/emoji-style.ts):
 * the token stacks through app/ledger-tokens.css, the device stacks before their generic family. Ids from older builds map to the closest real face.
 */
export interface ChatFont {
  id: 'geist' | 'martel' | 'system' | 'mono' | 'serif' | 'rounded' | 'dyslexic';
  label: string;
  desc: string;
  stack: string;
  letterSpacing?: string;
}

export const CHAT_FONTS: readonly ChatFont[] = [
  { id: 'geist', label: 'Geist', desc: 'The typeface of Ledger Chat, clear at any size', stack: 'var(--font-text)' },
  { id: 'martel', label: 'Martel', desc: 'The serif of our headlines, for slow reading', stack: 'var(--font-display)' },
  { id: 'system', label: 'System', desc: 'Your device font (San Francisco, Segoe UI, Roboto)', stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, var(--font-emoji), sans-serif' },
  { id: 'mono', label: 'Geist Mono', desc: 'Fixed-width, good for addresses and code', stack: 'var(--font-code)' },
  { id: 'serif', label: 'Serif', desc: 'Classic book serif from your device', stack: 'ui-serif, "Iowan Old Style", Charter, Georgia, "Times New Roman", var(--font-emoji), serif' },
  { id: 'rounded', label: 'Rounded', desc: 'Soft rounded letters where your device has them', stack: 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, var(--font-emoji), sans-serif' },
  { id: 'dyslexic', label: 'Easy reading', desc: 'Wide letters and extra spacing for easier reading', stack: 'Verdana, Tahoma, "Segoe UI", var(--font-emoji), sans-serif', letterSpacing: '0.04em' },
];

const ALIASES: Record<string, ChatFont['id']> = {
  'space-mono': 'mono', satoshi: 'geist', inter: 'geist', // Inter was the default until 23 Dec 2026
  humanist: 'rounded', comic: 'rounded',
};

export function resolveChatFont(id: unknown): ChatFont {
  const raw = typeof id === 'string' ? id : '';
  const key = (ALIASES[raw] ?? raw) as ChatFont['id'];
  return CHAT_FONTS.find(f => f.id === key) ?? CHAT_FONTS[0];
}
