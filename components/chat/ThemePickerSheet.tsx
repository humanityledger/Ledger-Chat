"use client";

/**
 * The Appearance studio: colour theme, wallpaper and bubble style, with a live preview drawn by
 * the same classes, variables and wallpaper styles the conversation uses
 * (lib/chat/themes.ts, lib/chat/wallpapers.ts, lib/chat/bubbleStyles.ts,
 * app/ledger-chat-settings.css), so what you pick here is exactly what the chat shows.
 *
 * Opened from Settings → Chat appearance (all chats) and from a conversation (where the wallpaper
 * can be set for that chat only). A centred dialog on desktop, a bottom sheet on phones. Every
 * choice applies at once.
 *
 * Designs 225 (theme) and 231 (dark theme on desktop), 14 Dec 2026: ld title, meta and close
 * button, an ink ring and a 24 px check on the chosen tile, a line that says what the chosen theme
 * is, and a note under the dark themes. Nothing moves on hover.
 */

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { GlassTabs } from '@/components/ui/GlassTabs';
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { Check, CheckCheck, Lock, Moon, X } from "lucide-react";
import { CHAT_THEMES, CHAT_THEME_GROUPS, PLAY_THEMES, DARK_THEMES_NOTE, chatThemeHint, chatThemeVars, findChatTheme, type ChatTheme } from "@/lib/chat/themes";
import { BUBBLE_STYLES, bubbleClasses } from "@/lib/chat/bubbleStyles";
import { PLAY_WALLPAPERS, WALLPAPERS, WALLPAPER_GROUPS, canvasCss, resolveWallpaper, type Wallpaper } from "@/lib/chat/wallpapers";
import { STAGES } from '@/lib/play/engine';
import { SKIES, THEME_LEVELS, fresh, loadProgress, ownsSky, ownsTheme } from '@/lib/play/progress';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { LdRadioGroup } from '@/components/ledger-ds';
import { CHAT_DENSITIES, chatDensityOf, uiDensityFor, type UiDensity } from '@/lib/chat/density';

export type AppearanceTab = "theme" | "wallpaper" | "bubbles";

export interface ThemePickerSheetProps {
  open: boolean;
  initialTab?: AppearanceTab;
  currentThemeId: string;
  currentBubbleStyle: string;
  /** Stored wallpaper (id, or CSS from an older build). Absent: the wallpaper tab is hidden. */
  currentWallpaper?: string | null;
  onSelectTheme: (theme: ChatTheme) => void;
  onSelectBubbleStyle: (styleId: string) => void;
  onSelectWallpaper?: (wallpaper: Wallpaper) => void;
  /** Says where a wallpaper applies, e.g. "All chats" or "Chat with Ana". */
  wallpaperScope?: string;
  /** Design 228: the stored `ui_density`. With onSelectDensity, the Bubbles tab starts with Density. */
  currentDensity?: string;
  onSelectDensity?: (uiDensity: UiDensity) => void;
  onClose: () => void;
}

/** The variables a theme sets, as an inline style. */
export function chatThemeStyle(theme: ChatTheme): React.CSSProperties {
  return chatThemeVars(theme) as unknown as React.CSSProperties;
}

/** The canvas style for a theme and a wallpaper: the wallpaper wins unless it is "Theme". */
export function canvasStyle(theme: ChatTheme, wallpaper: Wallpaper | null): React.CSSProperties {
  return canvasCss(wallpaper, theme.canvas);
}

export function canvasTone(theme: ChatTheme, wallpaper: Wallpaper | null): "light" | "dark" {
  return wallpaper && wallpaper.id !== "default" ? wallpaper.tone : theme.dark ? "dark" : "light";
}

/** Arrow keys move the selection inside a radio group, as the ARIA pattern expects. */
function useRadioKeys<T extends { id: string }>(items: readonly T[], current: string, select: (item: T) => void, columns: number) {
  return useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(0, items.findIndex(x => x.id === current));
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
    let next: number | null = null;
    if (e.key in step) next = (i + step[e.key] + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next === null) return;
    e.preventDefault();
    select(items[next]);
    const el = e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next];
    el?.focus();
    el?.scrollIntoView({ block: "nearest" });
  }, [items, current, select, columns]);
}

/* ── Preview ────────────────────────────────────────────────────────────── */

function Preview({ theme, bubbleStyle, wallpaper }: { theme: ChatTheme; bubbleStyle: string; wallpaper: Wallpaper | null }) {
  const tr = useT();
  const sent = bubbleClasses(bubbleStyle, true);
  const recv = bubbleClasses(bubbleStyle, false);
  const pad = "px-3.5 py-2";
  const tone = canvasTone(theme, wallpaper);
  return (
    <div
      data-chat-theme={theme.id}
      data-wallpaper-tone={tone}
      style={{ ...chatThemeStyle(theme), ...canvasStyle(theme, wallpaper) }}
      className="relative h-full w-full overflow-hidden flex flex-col justify-end gap-1 px-4 py-5 md:px-6 md:py-6 transition-[background] duration-300"
      aria-hidden="true"
    >
      <div className="flex justify-center mb-3">
        <span className={`px-3 py-1 rounded-full text-[12px] font-medium ${tone === "dark" ? "lg-smoke text-white/90" : "lg-pill text-[#626554]"}`}>{tr("Today")}</span>
      </div>
      <div className="flex flex-col items-start max-w-[78%]">
        <div className={`${recv} ${pad}`}>
          <p className="text-[14.5px] leading-[1.45] flow-root">{tr("Did the transfer land?")}<span className="msg-inmeta float-right inline-flex items-center gap-1 ml-3 mt-1.5 -mb-0.5 translate-y-[3px] text-[12px] leading-none tabular-nums opacity-[0.72]">09:41</span></p>
        </div>
      </div>
      <div className="flex flex-col items-end self-end max-w-[78%] mt-1">
        <div className={`${sent} ${pad}`}>
          <p className="text-[14.5px] leading-[1.45] flow-root">{tr("Yes, a minute ago. Thank you!")}<span className="msg-inmeta float-right inline-flex items-center gap-1 ml-3 mt-1.5 -mb-0.5 translate-y-[3px] text-[12px] leading-none tabular-nums opacity-[0.72]">09:42<span className="msg-tick msg-read inline-flex text-[#ecffa8]"><CheckCheck size={14} strokeWidth={2} /></span></span></p>
        </div>
      </div>
      <div className="hidden md:flex flex-col items-start max-w-[78%] mt-1">
        <div className={`${recv} ${pad}`}>
          <p className="text-[14.5px] leading-[1.45] flow-root">{tr("Perfect, see you tonight")}<span className="msg-inmeta float-right inline-flex items-center gap-1 ml-3 mt-1.5 -mb-0.5 translate-y-[3px] text-[12px] leading-none tabular-nums opacity-[0.72]">09:43</span></p>
        </div>
      </div>
    </div>
  );
}

/* ── Tiles ──────────────────────────────────────────────────────────────── */

// The chosen tile: an ink ring (design 225). The others: a hairline, the same on hover.
const RING_ON = "shadow-[0_0_0_2px_var(--ld-ink)]";
const RING_OFF = "shadow-[0_0_0_1px_var(--ld-line)]";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]";

function SelectedDot() {
  return (
    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full ring-2 ring-white flex items-center justify-center" style={{ background: 'var(--ld-ink)' }} aria-hidden="true" data-testid="appearance-chosen">
      <Check size={14} strokeWidth={3} className="text-white" />
    </span>
  );
}

function ThemeTile({ theme, selected, onSelect }: { theme: ChatTheme; selected: boolean; onSelect: () => void }) {
  const tr = useT();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={tr(theme.label)}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`group relative rounded-[14px] p-1.5 text-left bg-white transition-shadow ${selected ? RING_ON : RING_OFF} ${FOCUS}`}
    >
      <span
        className="relative block w-full aspect-[4/3] rounded-[10px] overflow-hidden"
        style={{ backgroundColor: theme.canvas, boxShadow: `inset 0 0 0 1px ${theme.dark ? "rgba(255,249,242,0.06)" : "rgba(20,25,0,0.06)"}` }}
        aria-hidden="true"
      >
        <span className="absolute left-[9%] top-[16%] h-[18%] w-[52%] rounded-full" style={{ backgroundColor: theme.received, boxShadow: `inset 0 0 0 1px ${theme.border}` }} />
        <span className="absolute left-[9%] top-[40%] h-[18%] w-[34%] rounded-full" style={{ backgroundColor: theme.received, boxShadow: `inset 0 0 0 1px ${theme.border}` }} />
        <span className="absolute right-[9%] bottom-[14%] h-[20%] w-[48%] rounded-full" style={{ backgroundColor: theme.accent }} />
        {selected && <SelectedDot />}
      </span>
      <span className="ld-small block !mt-1.5 px-0.5 truncate" style={{ color: 'var(--ld-ink)', fontWeight: selected ? 600 : 500 }}>{tr(theme.label)}</span>
    </button>
  );
}

function WallpaperTile({ wallpaper, theme, selected, onSelect }: { wallpaper: Wallpaper; theme: ChatTheme; selected: boolean; onSelect: () => void }) {
  const tr = useT();
  const isTheme = wallpaper.id === "default";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={isTheme ? tr("Theme background ({label})", { label: theme.label }) : tr( wallpaper.label)}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`group relative rounded-[14px] p-1.5 text-left bg-white transition-shadow ${selected ? RING_ON : RING_OFF} ${FOCUS}`}
    >
      <span className="relative block w-full aspect-[3/4] rounded-[10px] overflow-hidden" style={canvasStyle(theme, isTheme ? null : wallpaper)} aria-hidden="true">
        <span className="absolute left-[10%] top-[22%] h-[9%] w-[54%] rounded-full shadow-sm" style={{ backgroundColor: theme.received }} />
        <span className="absolute right-[10%] top-[38%] h-[9%] w-[46%] rounded-full shadow-sm" style={{ backgroundColor: theme.accent }} />
        <span className="absolute left-[10%] top-[54%] h-[9%] w-[38%] rounded-full shadow-sm" style={{ backgroundColor: theme.received }} />
        {selected && <SelectedDot />}
      </span>
      <span className="block mt-1.5 px-0.5 text-[12.5px] font-medium text-[#141900] truncate">{isTheme ? tr("Theme") : tr( wallpaper.label)}</span>
    </button>
  );
}

/** The game is a page without the app around it, so it is a full load, in this window: an installed app keeps its own storage. */
export const PLAY_HREF = "/play?from=chat";

/** One more to win: what it looks like and what it takes. It leads to the game. */
function LockedTile({ label, how, preview, tall }: { label: string; how: string; preview: React.CSSProperties; tall?: boolean }) {
  return (
    <a href={PLAY_HREF} className={`relative block rounded-[14px] p-1.5 text-left bg-white ${RING_OFF} ${FOCUS}`} data-testid="play-locked">
      <span className={`relative flex items-center justify-center w-full rounded-[10px] overflow-hidden ${tall ? "aspect-[3/4]" : "aspect-[4/3]"}`} style={preview} aria-hidden="true">
        <span className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--ld-ink)" }}><Lock size={16} strokeWidth={2.4} className="text-white" /></span>
      </span>
      <span className="ld-small block !mt-1.5 px-0.5 truncate" style={{ color: "var(--ld-ink)", fontWeight: 500 }}>{label}</span>
      <span className="block px-0.5 text-[12px] text-[#626554] truncate">{how}</span>
    </a>
  );
}

function BubbleTile({ id, label, description, theme, wallpaper, selected, onSelect }: {
  id: string; label: string; description: string; theme: ChatTheme; wallpaper: Wallpaper | null; selected: boolean; onSelect: () => void;
}) {
  const tr = useT();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`relative rounded-[14px] p-1.5 text-left bg-white transition-shadow ${selected ? RING_ON : RING_OFF} ${FOCUS}`}
    >
      <span
        data-chat-theme={theme.id}
        data-wallpaper-tone={canvasTone(theme, wallpaper)}
        className="relative flex flex-col gap-1.5 w-full rounded-[10px] overflow-hidden px-3 py-3"
        style={{ ...chatThemeStyle(theme), ...canvasStyle(theme, wallpaper) }}
        aria-hidden="true"
      >
        <span className={`${bubbleClasses(id, false)} self-start px-2.5 py-1 text-[12px] leading-tight`}>{tr("Hey there")}</span>
        <span className={`${bubbleClasses(id, true)} self-end px-2.5 py-1 text-[12px] leading-tight`}>{tr("Hi!")}</span>
        {selected && <SelectedDot />}
      </span>
      <span className="block mt-1.5 px-0.5 text-[12.5px] font-semibold text-[#141900] truncate">{label}</span>
      <span className="block px-0.5 text-[12px] text-[#626554] leading-snug line-clamp-2">{description}</span>
    </button>
  );
}

function SectionTitle({ id, children, count }: { id: string; children: React.ReactNode; count?: number }) {
  return (
    <h3 id={id} className="ld-label flex items-baseline gap-2 !mb-2.5">
      {children}
      {typeof count === "number" && <span className="font-medium normal-case tracking-normal">{count}</span>}
    </h3>
  );
}

/* ── Studio ─────────────────────────────────────────────────────────────── */

export function ThemePickerSheet({
  open,
  initialTab = "theme",
  currentThemeId,
  currentBubbleStyle,
  currentWallpaper,
  onSelectTheme,
  onSelectBubbleStyle,
  onSelectWallpaper,
  wallpaperScope,
  currentDensity,
  onSelectDensity,
  onClose,
}: ThemePickerSheetProps) {
  const tr = useT();
  const theme = findChatTheme(currentThemeId);
  const style = BUBBLE_STYLES.some(s => s.id === currentBubbleStyle) ? currentBubbleStyle : "default";
  const wallpaper = resolveWallpaper(currentWallpaper ?? "default") ?? WALLPAPERS[0];
  const showWallpaper = typeof onSelectWallpaper === "function";
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [tab, setTab] = useState<AppearanceTab>(initialTab);
  useEffect(() => { if (open) setTab(initialTab === "wallpaper" && !showWallpaper ? "theme" : initialTab); }, [open, initialTab, showWallpaper]);

  // What was won in Overlap (/play) on this device, read each time the studio opens. The one in use
  // stays in the list even if it was won on another device.
  const [won, setWon] = useState(fresh);
  useEffect(() => { if (open) setWon(loadProgress()); }, [open]);
  const wonThemes = useMemo(() => PLAY_THEMES.filter(t => ownsTheme(won, t.id) || t.id === theme.id), [won, theme.id]);
  const wonWalls = useMemo(() => PLAY_WALLPAPERS.filter(w => ownsSky(won, w.id) || w.id === wallpaper.id), [won, wallpaper.id]);
  // Same order as on the screen, for the arrow keys: what you won comes first.
  const pickThemes = useMemo(() => [...wonThemes, ...CHAT_THEMES], [wonThemes]);
  const pickWalls = useMemo(() => [...wonWalls, ...WALLPAPERS], [wonWalls]);
  const onThemeKeys = useRadioKeys(pickThemes, theme.id, onSelectTheme, 3);
  const onWallKeys = useRadioKeys(pickWalls, wallpaper.id, (w) => onSelectWallpaper?.(w), 3);
  const onStyleKeys = useRadioKeys(BUBBLE_STYLES, style, (s) => onSelectBubbleStyle(s.id), 2);

  const themesByGroup = useMemo(() => CHAT_THEME_GROUPS.map(g => [g, CHAT_THEMES.filter(t => t.group === g)] as const), []);
  const wallsByGroup = useMemo(() => WALLPAPER_GROUPS.map(g => [g, WALLPAPERS.filter(w => w.group === g)] as const), []);

  // Escape closes; focus goes into the dialog and back to where it came from.
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = (document.activeElement as HTMLElement) ?? null;
    const t = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onCloseRef.current(); }
      if (e.key === "Tab" && dialogRef.current) {
        const f = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]), [role="radio"][tabindex="0"]'));
        if (f.length === 0) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
      returnFocusRef.current?.focus?.();
    };
  }, [open]);

  // Overlap, the game: first when there is something won, last while there is not.
  const playSection = (id: string, have: number, of: number, tiles: React.ReactNode) => (
    <section key={id} aria-labelledby={`${titleId}-${id}`} data-testid={id}>
      <h3 id={`${titleId}-${id}`} className="ld-label flex items-baseline gap-2 !mb-1">{tr("Won in Overlap")}<span className="font-medium normal-case tracking-normal">{have}/{of}</span></h3>
      <p className="ld-meta !mb-2.5">{tr("The game of Ledger Chat. What you win there, you use here.")}{" "}<a href={PLAY_HREF} className={`py-1.5 font-semibold underline underline-offset-2 ${FOCUS}`} style={{ color: "var(--ld-ink)" }}>{tr("Play")}</a></p>
      <div className="grid grid-cols-3 gap-2.5 items-start">{tiles}</div>
    </section>
  );
  const playThemes = (here: boolean) => here && playSection("play-themes", wonThemes.length, PLAY_THEMES.length, <>
    {wonThemes.map(t => <ThemeTile key={t.id} theme={t} selected={t.id === theme.id} onSelect={() => onSelectTheme(t)} />)}
    {PLAY_THEMES.filter(t => !wonThemes.includes(t)).map(t => <LockedTile key={t.id} label={tr(t.label)} how={tr("Level {n}", { n: THEME_LEVELS[t.id] })} preview={{ background: `linear-gradient(135deg, ${t.canvas} 0 34%, ${t.received} 34% 58%, ${t.accent} 58%)` }} />)}
  </>);
  const playWalls = (here: boolean) => here && playSection("play-wallpapers", wonWalls.length, PLAY_WALLPAPERS.length, <>
    {wonWalls.map(w => <WallpaperTile key={w.id} wallpaper={w} theme={theme} selected={w.id === wallpaper.id} onSelect={() => onSelectWallpaper?.(w)} />)}
    {PLAY_WALLPAPERS.filter(w => !wonWalls.includes(w)).map(w => <LockedTile key={w.id} label={tr(w.label)} how={tr("{n} points", { n: STAGES[(SKIES as readonly string[]).indexOf(w.id)].toLocaleString("en-US") })} preview={canvasStyle(theme, w)} tall />)}
  </>);

  const tabs: { id: AppearanceTab; label: string; count: number }[] = [
    { id: "theme", label: tr("Theme"), count: CHAT_THEMES.length },
    ...(showWallpaper ? [{ id: "wallpaper" as const, label: tr("Wallpaper"), count: WALLPAPERS.length - 1 }] : []),
    { id: "bubbles", label: tr("Bubbles"), count: BUBBLE_STYLES.length },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <BodyPortal><AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[260000] flex items-end md:items-center justify-center md:p-6">
            <motion.div
              className="lg-scrim absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              aria-hidden="true"
            />
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="relative w-full md:w-[min(1040px,100%)] h-[min(94dvh,820px)] md:h-[min(720px,calc(100dvh-48px))] lg-sheet rounded-t-[26px] md:rounded-[26px] overflow-hidden flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_minmax(420px,480px)]"
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 36 }}
              style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
            >
              {/* Preview: top on phones, left on desktop */}
              <div className="h-[34%] min-h-[190px] md:h-auto md:min-h-0 border-b md:border-b-0 md:border-r border-[#e8e8e6] shrink-0">
                <Preview theme={theme} bubbleStyle={style} wallpaper={wallpaper} />
              </div>

              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
                  <div className="min-w-0">
                    <h2 id={titleId} className="ld-title">{tr("Appearance")}</h2>
                    <p className="ld-meta truncate" style={{ marginTop: 2 }}>
                      {tab === "wallpaper" && wallpaperScope ? tr("Wallpaper for: {wallpaperScope}", { wallpaperScope }) : tr("Changes apply right away.")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className={`ld-icon-btn ${FOCUS}`}
                    aria-label={tr("Close")}
                  >
                    <X size={17} strokeWidth={2} />
                  </button>
                </div>

                <div className="px-5 pb-3">
                  {/* Layout by inline style: when the utility classes were missing the three tabs ran
                      together ("Theme 40Wallpaper 59Bubbles 14", 18 November 2026). */}
                  <GlassTabs role="tablist" aria-label={tr("Appearance")} className="rounded-full lg-recessed" style={{ display: 'grid', gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`, gap: 6, padding: 4, borderRadius: 999 }}>
                    {tabs.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                        className={`relative rounded-full text-[13.5px] font-medium transition-colors ${FOCUS} ${tab === t.id ? "text-[#141900]" : "text-[#626554] hover:text-[#141900]"}`}
                        style={{ height: 38, minWidth: 0, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 10px' }}
                      >
                        <span className="relative" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                          <span>{tr(t.label)}</span>
                          <span aria-label={tr("{count} options", { count: t.count })} style={{ fontSize: 12, fontWeight: 600, lineHeight: '18px', minWidth: 22, padding: '0 6px', borderRadius: 999, background: tab === t.id ? '#f2ede4' : 'rgba(255,249,242,0.7)', color: 'var(--ld-text-3)', fontVariantNumeric: 'tabular-nums', textAlign: 'center' }}>{t.count}</span>
                        </span>
                      </button>
                    ))}
                  </GlassTabs>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-1 pb-6 overscroll-contain">
                  {tab === "theme" && (
                    <>
                      {/* Design 225: what the chosen theme is, in words. */}
                      <p className="ld-meta !mb-4" role="status" data-testid="theme-hint">
                        <span style={{ color: 'var(--ld-ink)', fontWeight: 600 }}>{tr(theme.label)}</span>
                        {" · "}{tr(chatThemeHint(theme))}
                      </p>
                      <div role="radiogroup" aria-label={tr("Colour theme")} onKeyDown={onThemeKeys} className="flex flex-col gap-6">
                        {playThemes(wonThemes.length > 0)}
                        {themesByGroup.map(([group, items]) => (
                          <section key={group} aria-labelledby={`${titleId}-t-${group}`}>
                            <SectionTitle id={`${titleId}-t-${group}`} count={items.length}>{tr(group)}</SectionTitle>
                            <div className="grid grid-cols-3 gap-2.5">
                              {items.map(t => <ThemeTile key={t.id} theme={t} selected={t.id === theme.id} onSelect={() => onSelectTheme(t)} />)}
                            </div>
                            {/* Design 231: the dark themes are optional and keep the same contrast floor. */}
                            {group === "Dark" && (
                              <div className="ld-note mt-3" data-testid="dark-themes-note">
                                <span style={{ flex: 'none', marginTop: 2 }}><Moon size={16} aria-hidden="true" /></span>
                                <span>{tr(DARK_THEMES_NOTE)}</span>
                              </div>
                            )}
                          </section>
                        ))}
                        {playThemes(wonThemes.length === 0)}
                      </div>
                    </>
                  )}

                  {tab === "wallpaper" && showWallpaper && (
                    <div role="radiogroup" aria-label={tr("Wallpaper")} onKeyDown={onWallKeys} className="flex flex-col gap-6">
                      {playWalls(wonWalls.length > 0)}
                      {wallsByGroup.map(([group, items]) => (
                        <section key={group} aria-labelledby={`${titleId}-w-${group}`}>
                          <SectionTitle id={`${titleId}-w-${group}`} count={items.length}>{tr(group)}</SectionTitle>
                          <div className="grid grid-cols-3 gap-2.5">
                            {items.map(w => <WallpaperTile key={w.id} wallpaper={w} theme={theme} selected={w.id === wallpaper.id} onSelect={() => onSelectWallpaper?.(w)} />)}
                          </div>
                        </section>
                      ))}
                      {playWalls(wonWalls.length === 0)}
                      <p className="text-[12px] text-[#626554] leading-relaxed">
                        {tr("Drawn on your device; nothing is downloaded. On dark wallpapers the time under each message turns light so it stays readable.")}
                      </p>
                    </div>
                  )}

                  {tab === "bubbles" && (
                    <div className="flex flex-col gap-6">
                      {/* Design 228: how much room each message takes (lib/chat/density.ts). */}
                      {onSelectDensity && (
                        <section aria-labelledby={`${titleId}-density`} data-testid="density-picker">
                          <SectionTitle id={`${titleId}-density`}>{tr("Density")}</SectionTitle>
                          <LdRadioGroup
                            label={tr("Density")}
                            value={chatDensityOf(currentDensity)}
                            onChange={(d) => onSelectDensity(uiDensityFor(d))}
                            options={CHAT_DENSITIES.map((d) => ({ value: d.value, label: tr(d.label), hint: tr(d.hint) }))}
                          />
                        </section>
                      )}
                      <section aria-labelledby={onSelectDensity ? `${titleId}-bubble-style` : undefined}>
                        {onSelectDensity && <SectionTitle id={`${titleId}-bubble-style`} count={BUBBLE_STYLES.length}>{tr("Bubble style")}</SectionTitle>}
                        <div role="radiogroup" aria-label={tr("Bubble style")} onKeyDown={onStyleKeys} className="grid grid-cols-2 gap-2.5">
                          {BUBBLE_STYLES.map(b => (
                            <BubbleTile key={b.id} id={b.id} label={tr(b.label)} description={tr(b.description)} theme={theme} wallpaper={wallpaper} selected={b.id === style} onSelect={() => onSelectBubbleStyle(b.id)} />
                          ))}
                        </div>
                      </section>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence></BodyPortal>
    </MotionConfig>
  );
}
