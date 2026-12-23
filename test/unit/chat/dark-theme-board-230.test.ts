/**
 * Wave 76 (23 Dec 2026), plan wave 55 / block B: design 230, the dark theme seen in a conversation.
 * Before, a dark chat theme only coloured the canvas and the bubbles: the conversation's bar and composer
 * stayed light glass, and the strips over the composer (reply, edit, link preview, scheduled) were a
 * light veil over the dark canvas, with ink text that could not be read. Now chromeTone (lib/chat/themes.ts)
 * puts data-ld-tone="dark" on those elements only, and the --ld-* tokens (app/ledger-ds.css) and the
 * --lg-* glass (app/glassmorphism.css) turn dark there. Light stays the default.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CHAT_THEMES, DEFAULT_CHAT_THEME_ID, PLAY_THEMES, chromeTone, findChatTheme } from '@/lib/chat/themes';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** Without comments: the notes name the old colours on purpose. */
const code = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const ds = read('app/ledger-ds.css');
const glass = read('app/glassmorphism.css');
const chat = read('components/terminal/LedgerChatV2.tsx');
const headerSrc = read('components/chat/conversation/ConversationHeader.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');
const pending = read('docs/design/PENDIENTE_2026-12-14.md');
const mapRow = (n: string) => map.split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';
const pendingRow = (n: string) => pending.split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';

type RGB = [number, number, number];
type RGBA = [number, number, number, number];
const hex = (h: string): RGB => { const v = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB; };
const lum = ([r, g, b]: RGB) => {
  const c = [r, g, b].map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: RGB, b: RGB) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const over = (top: RGBA, under: RGB): RGB => [0, 1, 2].map((i) => Math.round(top[i] * top[3] + under[i] * (1 - top[3]))) as RGB;

/** The body of the first rule whose selector list is exactly `selector`. */
const block = (css: string, selector: string): string => {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`missing rule ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};
const darkDs = block(ds, '[data-ld-tone="dark"],\n[data-chat-theme="dark"]');
const darkGlass = block(glass, '[data-ld-tone="dark"]');
const dsToken = (name: string): RGB => {
  const m = darkDs.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  if (!m) throw new Error(`missing dark token ${name}`);
  return hex(m[1]);
};
const rootToken = (name: string): RGB => {
  const m = ds.match(new RegExp(`:root \\{[\\s\\S]*?--${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  if (!m) throw new Error(`missing token ${name}`);
  return hex(m[1]);
};
const glassToken = (name: string): RGBA => {
  const m = darkGlass.match(new RegExp(`--${name}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([\\d.]+)\\)`));
  if (!m) throw new Error(`missing dark glass token ${name}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
};

describe('chromeTone (230)', () => {
  it('every dark theme darkens the chrome, every light one leaves it light', () => {
    for (const t of [...CHAT_THEMES, ...PLAY_THEMES]) expect(chromeTone(t), t.id).toBe(t.dark ? 'dark' : undefined);
    expect(CHAT_THEMES.filter((t) => t.dark).length).toBeGreaterThan(0);
  });
  it('light is still the default, and nothing turns dark by itself', () => {
    expect(findChatTheme(DEFAULT_CHAT_THEME_ID).dark).toBe(false);
    expect(chromeTone(findChatTheme(undefined))).toBeUndefined();
    expect(chromeTone(null)).toBeUndefined();
    expect(chromeTone(undefined)).toBeUndefined();
  });
  it('a secret chat keeps its light look, as its canvas does', () => {
    const ink = findChatTheme('ink');
    expect(ink.dark).toBe(true);
    expect(chromeTone(ink, true)).toBeUndefined();
    expect(chromeTone(ink, false)).toBe('dark');
  });
});

describe('the dark tokens and glass (230)', () => {
  it('data-ld-tone shares the dark token block of the sheets, and More contrast covers it too', () => {
    expect(darkDs).toContain('--ld-ink: #fff9f2');
    expect(ds).toMatch(/\.ld-contrast-more \[data-ld-tone="dark"\],\n\.ld-contrast-more \[data-chat-theme="dark"\] \{/);
    // The light values are not touched: the bar and composer look exactly as before under a light theme.
    expect(rootToken('ld-ink')).toEqual(hex('#141900'));
    expect(rootToken('ld-text-3')).toEqual(hex('#626554'));
    expect(rootToken('ld-subtle')).toEqual(hex('#f2ede4'));
  });
  it('text on the dark bar, composer and strips reads ≥ 7:1 (ink) and ≥ 4.5:1 (secondary), over white or black', () => {
    const white: RGB = [255, 255, 255], black: RGB = [0, 0, 0];
    const backs: RGB[] = [white, black, ...CHAT_THEMES.filter((t) => t.dark).map((t) => hex(t.canvas))];
    for (const name of ['lg-surface-1', 'lg-composer', 'lg-recessed']) {
      for (const under of backs) {
        const bg = over(glassToken(name), under);
        expect(ratio(dsToken('ld-ink'), bg), `${name} ink`).toBeGreaterThanOrEqual(7);
        expect(ratio(dsToken('ld-text-2'), bg), `${name} text-2`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(dsToken('ld-text-3'), bg), `${name} text-3`).toBeGreaterThanOrEqual(4.5);
        // The verified shield turns lit on dark: a graphic, at least 3:1.
        expect(ratio(rootToken('ld-lit'), bg), `${name} lit`).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('the obsidian ink turns to paper, with ink on it (Send, Pay, Save edit, open orbs)', () => {
    const paper = over(glassToken('lg-ink-glass'), over(glassToken('lg-composer'), [0, 0, 0]));
    expect(ratio(dsToken('ld-on-ink'), paper)).toBeGreaterThanOrEqual(7);
    expect(glass).toContain('[data-ld-tone="dark"] .lg-ink { color: var(--ld-on-ink);');
    expect(glass).toContain('[data-ld-tone="dark"] .lg-orb-active { color: var(--ld-on-ink) !important;');
    // Hover on paper keeps the ink readable (a tap leaves :hover on a phone).
    expect(glass).toMatch(/\[data-ld-tone="dark"\] \.lg-ink:hover \{ background: rgba\(255, 249, 242, 0\.8\d\); \}/);
    expect(glass).toMatch(/\[data-ld-tone="dark"\] \.lg-orb:hover \{ background-color: rgba\(75, 79, 59, 0\.9\d\); \}/);
  });
  it('the counter and the verified shield never fall under 3:1 on dark', () => {
    expect(ds).toContain('[data-ld-tone="dark"] .ld-mark-ok { color: var(--ld-lit); }');
    expect(ds).toMatch(/\[data-ld-tone="dark"\] \.ld-counter--near,\n\[data-ld-tone="dark"\] \.ld-counter--over \{ color: var\(--ld-ink\); \}/);
  });
  it('no backdrop-filter or reduced transparency: the dark chrome turns opaque dark, never light', () => {
    const fallbacks = glass.match(/\[data-ld-tone="dark"\]\.lg-bar, \[data-ld-tone="dark"\] \.lg-composer, \[data-ld-tone="dark"\] \.lg-orb \{ background: #1c220a; \}/g) ?? [];
    expect(fallbacks.length).toBe(2);
  });
  it('nothing animates: the dark rules add no transition or animation', () => {
    const dark = glass.slice(glass.indexOf('/* Dark chrome (design 230'), glass.indexOf('/* iOS / iPadOS WebKit'));
    expect(dark).not.toMatch(/transition|animation|@keyframes/);
  });
});

describe('where the tone goes (230)', () => {
  const header = (tone?: 'dark') => renderToStaticMarkup(React.createElement(ConversationHeader, {
    displayName: 'Sara Ruiz', avatar: null, verified: false, online: true, typing: false, idle: '',
    disappearing: false, secret: false, verifiedE2E: true, pay: null, menuOpen: false, menu: null,
    onBack: () => undefined, onOpenContactInfo: () => undefined, onVerify: () => undefined, onVoiceCall: () => undefined,
    onVideoCall: () => undefined, onToggleMenu: () => undefined, tone,
  }));
  it('the bar carries data-ld-tone only under a dark theme', () => {
    expect(header('dark')).toMatch(/data-conversation-header="" data-ld-tone="dark"/);
    expect(header()).not.toContain('data-ld-tone');
    expect(header('dark')).toMatch(/class="lucide lucide-shield-check ld-mark-ok"/);
  });
  it('the bar draws its colours from tokens (the secret flame and Pay follow their own rules)', () => {
    const hexes = [...code(headerSrc).matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0].toLowerCase());
    expect([...new Set(hexes)].sort()).toEqual(['#141900', '#292e17', '#c0362c']);
    expect(code(headerSrc)).toMatch(/bg-\[#141900\] lg-ink hover:bg-\[#292e17\] text-white/);
  });
  it('LedgerChatV2 derives the tone once and passes it to the bar, the strips and the composer row', () => {
    expect(chat).toContain('const chromeDark = chromeTone(chatTheme, isSecretChat);');
    expect(chat).toMatch(/secret=\{isSecretChat\}\s+tone=\{chromeDark\}/);
    const strips = code(chat.slice(chat.indexOf('{/* Hito 4: Link Preview Card */}'), chat.indexOf('{/* Disappearing messages indicator */}')));
    expect(strips.match(/lg-recessed border border-\[var\(--ld-line\)\][^>]*data-ld-tone=\{chromeDark\}/g)?.length).toBe(4);
    expect(strips).not.toMatch(/lg-recessed border border-\[#e8e8e6\]/);
    // The reply to a story is the fifth strip, drawn by its own component.
    expect(strips).toMatch(/<StoryReplyBanner[\s\S]{0,300}tone=\{chromeDark\}/);
    const banner = code(read('components/chat/status/StoryQuote.tsx').split('export function StoryReplyBanner')[1]);
    expect(banner).toContain('lg-recessed border border-[var(--ld-line)] rounded-xl flex items-start gap-2" data-ld-tone={tone}>');
    expect(banner).not.toMatch(/#[0-9a-fA-F]{6}/);
    const row = code(chat.slice(chat.indexOf('{/* ── Main input row ── */}'), chat.indexOf('</form>', chat.indexOf('{/* ── Main input row ── */}'))));
    expect(row).toMatch(/className="lg-composer-row [^"]*"\s+data-ld-tone=\{chromeDark\}/);
    expect(row).not.toMatch(/text-\[#141900\]|placeholder:text-\[#757869\]|'text-\[#c0362c\]'/);
    expect(row).toContain("'ld-counter--over'");
    // Behaviour stays: the same buttons, the same field, the same Pay rule.
    expect(row).toContain('showsComposerPay(');
    expect(row).toContain('<StickerIcon size={22} strokeWidth={1.9} />');
  });
  it('the list, the sheets and the menus are not toned: the More menu is drawn on the page, outside the bar', () => {
    expect(read('components/chat/conversation/HeaderMenu.tsx')).toContain('<BodyPortal>');
    expect(chat.match(/data-ld-tone=/g)?.length).toBe(5);
  });
  it('the harness shows it: /chat?e2e=conversation&theme=ink, with its shot', () => {
    expect(harness).toContain("const THEME = findChatTheme(isChatThemeId(themeParam) ? themeParam : DEFAULT_CHAT_THEME_ID);");
    expect(harness).toContain('tone={chromeTone(THEME)}');
    expect(shots).toContain("['harness-conversation-dark-theme', '/chat?e2e=conversation&theme=ink']");
  });
});

describe('map and PENDIENTE (230)', () => {
  it('230 is integrated; the status column holds one word', () => {
    expect(mapRow('230')).toMatch(/ \| Integrado \|$/);
    expect(pendingRow('230')).toContain('Integrado (ola 76)');
  });
});
