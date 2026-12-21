'use client';

/**
 * Ledger Chat's phone navigation: a floating Liquid Porcelain Glass dock.
 *
 * The dock carries the three pillars exactly as in the reference — Chats | Calls | Stories — with a
 * recessed pearl capsule under the active tab that glides between tabs (Framer layoutId, transform
 * and opacity only). Communities sits in a separate crystal orb to the right, the same optics as
 * the composer's "+" circle: one tap away, without changing the dock's three-tab proportions.
 * Unread counts appear on the tab (or the orb) they belong to. "Stories" is the 'updates' tab.
 *
 * The lens (17 Dec 2026, after the iOS 26 tab bar): the capsule is one drop of glass for the whole
 * dock. Held and dragged, it lifts out of the dock (a little larger, clearer, a brighter rim), follows
 * the finger, and the icon under it swells as it passes; let go, it springs into the nearest tab and
 * opens it. A tap still opens a tab, and the lens glides there. Arrow keys move between tabs. With
 * reduced motion the lens moves at once and never lifts. Everything that moves is transform or
 * opacity; the material change is a CSS transition on the lens alone.
 */

import React from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'framer-motion';
import { INSTANT, SPRING } from '@/lib/ui/springs';
import { useT } from '@/lib/i18n/client';

export type NavTab = 'updates' | 'calls' | 'communities' | 'chats';

interface CrystalNavBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  unreadCounts?: Partial<Record<NavTab, number>>;
}

type IconP = { className?: string };

/** Solid speech bubble, short tail at the bottom left. */
const ChatsSolid = ({ className }: IconP) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="currentColor" d="M12 2.6c5.3 0 9.4 3.86 9.4 8.65s-4.1 8.65-9.4 8.65c-1.2 0-2.35-.19-3.4-.55l-4.2 1.98c-.62.29-1.27-.32-1.01-.95l1.25-3.06C3.36 15.75 2.6 13.6 2.6 11.25 2.6 6.46 6.7 2.6 12 2.6Z" />
  </svg>
);
/** Solid handset, tilted 45°. */
const CallsSolid = ({ className }: IconP) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="currentColor" d="M6.62 2.9c.53-.53 1.4-.5 1.9.07l2.3 2.62c.43.5.45 1.23.04 1.75L9.6 8.9a.9.9 0 0 0-.06 1.03 13.6 13.6 0 0 0 4.53 4.53.9.9 0 0 0 1.03-.06l1.56-1.26c.52-.41 1.26-.39 1.75.04l2.62 2.3c.57.5.6 1.37.07 1.9l-1.5 1.5c-.86.86-2.13 1.2-3.3.8C10.4 17.67 6.33 13.6 4.32 7.7c-.4-1.17-.06-2.44.8-3.3l1.5-1.5Z" />
  </svg>
);
/** Two upright cards, the back one peeking out tilted to the left. */
const StoriesSolid = ({ className }: IconP) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="currentColor" opacity=".9" d="M5.06 5.62a1.6 1.6 0 0 1 1.9-1.23l1.2.25v14.9l-1.98.42a1.6 1.6 0 0 1-1.9-1.24L3.2 9.1a1.6 1.6 0 0 1 .05-.86l1.81-2.62Z" />
    <rect x="8.9" y="2.6" width="11.9" height="18.8" rx="2.6" fill="currentColor" />
  </svg>
);
/** Three people, solid. */
const CommunitiesSolid = ({ className }: IconP) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <circle cx="12" cy="7.6" r="3.3" fill="currentColor" />
    <circle cx="5.4" cy="9.4" r="2.3" fill="currentColor" opacity=".85" />
    <circle cx="18.6" cy="9.4" r="2.3" fill="currentColor" opacity=".85" />
    <path fill="currentColor" d="M12 12.4c3.4 0 6 2 6 4.6v.9c0 .7-.56 1.2-1.25 1.2H7.25C6.56 19.1 6 18.6 6 17.9v-.9c0-2.6 2.6-4.6 6-4.6Z" />
    <path fill="currentColor" opacity=".85" d="M4.9 13.1c-1.95.2-3.4 1.45-3.4 3v.6c0 .5.4.9.9.9h2.4v-.6c0-1.2.4-2.2 1.1-3.03-.3-.03-.6-.05-1-.07Zm14.2 0c.4.02.7.04 1 .07 1.95.2 3.4 1.45 3.4 3v.6c0 .5-.4.9-.9.9h-2.4v-.6c0-1.2-.4-2.2-1.1-3.03Z" />
  </svg>
);

const TABS: { id: NavTab; label: string; Icon: (p: IconP) => React.ReactElement }[] = [
  { id: 'chats', label: 'Chats', Icon: ChatsSolid },
  { id: 'calls', label: 'Calls', Icon: CallsSolid },
  { id: 'updates', label: 'Stories', Icon: StoriesSolid },
];

const Badge = ({ n }: { n: number }) => (
  <span className="lg-badge absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-white text-[12px] font-semibold tabular-nums flex items-center justify-center leading-none">
    {n > 99 ? '99+' : n}
  </span>
);

/** Pointer travel before a press on the dock becomes a drag of the lens (a tap stays a tap). */
export const LENS_DRAG_PX = 8;
/** How far the lens lifts when held, and how much an icon swells under it. */
export const LENS_LIFT = { scaleX: 1.1, scaleY: 1.16, swell: 0.16 } as const;
const PAD = 6;

/** The tab whose slot the lens centre is over, for a lens at x in a dock of n tabs of width w. */
export function nearestTab(x: number, w: number, n: number): number {
  if (!(w > 0)) return 0;
  return Math.max(0, Math.min(n - 1, Math.round(x / w)));
}

function TabButton({ id, label, Icon, active, unread, index, w, x, lift, onPick, onKey }: {
  id: NavTab; label: string; Icon: (p: IconP) => React.ReactElement; active: boolean; unread: number;
  index: number; w: number; x: MotionValue<number>; lift: MotionValue<number>;
  onPick: (id: NavTab) => void; onKey: (e: React.KeyboardEvent, index: number) => void;
}) {
  const t = useT();
  // The icon under the held lens swells; the others stay as they are.
  const swell = useTransform(() => {
    const near = w > 0 ? Math.max(0, 1 - Math.abs(x.get() - index * w) / w) : 0;
    return 1 + LENS_LIFT.swell * lift.get() * near;
  });
  return (
    <button
      type="button"
      role="tab"
      id={`hl-dock-tab-${id}`}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={() => onPick(id)}
      onKeyDown={(e) => onKey(e, index)}
      data-tab={id}
      className="relative z-[1] flex-1 min-w-0 rounded-full flex flex-col items-center justify-center gap-[3px] outline-none focus-visible:ring-2 focus-visible:ring-[#15171c]/30"
    >
      <motion.span className="relative text-[#17181c] flex flex-col items-center gap-[3px]" style={{ scale: swell }}>
        <span className="relative">
          <Icon />
          {unread > 0 && <Badge n={unread} />}
        </span>
        <span className={`truncate max-w-full text-[11.75px] tracking-[-0.015em] leading-none ${active ? 'font-semibold text-[#15171c]' : 'font-medium text-[#2c2e33]'}`}>
          {t(label)}
        </span>
      </motion.span>
    </button>
  );
}

export const CrystalNavBar: React.FC<CrystalNavBarProps> = ({ activeTab, onTabChange, unreadCounts = {} }) => {
  const t = useT();
  const still = useReducedMotion();
  const commUnread = unreadCounts.communities ?? 0;
  const commActive = activeTab === 'communities';
  const index = TABS.findIndex((tab) => tab.id === activeTab);

  const bar = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(0);
  const x = useMotionValue(0);
  const lift = useMotionValue(0);
  const [held, setHeld] = React.useState(false);
  const drag = React.useRef<{ id: number; x0: number; px: number; on: boolean } | null>(null);
  const skipClick = React.useRef(false);

  // One tab's width, kept up to date (rotation, a narrower window).
  React.useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => setW(Math.max(0, (el.clientWidth - 2 * PAD) / TABS.length));
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  // The lens rests on the open tab: at once the first time, gliding after (a tap, the app switching tab).
  const placed = React.useRef(false);
  React.useEffect(() => {
    if (!(w > 0) || index < 0 || drag.current?.on) return;
    const to = index * w;
    if (!placed.current || still) { x.set(to); placed.current = true; return; }
    const a = animate(x, to, still ? INSTANT : SPRING.glide);
    return () => a.stop();
  }, [index, w, still, x]);

  const setLift = (on: boolean) => {
    setHeld(on);
    if (still) { lift.set(0); return; }
    animate(lift, on ? 1 : 0, on ? { type: 'spring', stiffness: 520, damping: 30, mass: 1 } : SPRING.bounce);
  };

  const pick = (id: NavTab) => {
    if (skipClick.current) { skipClick.current = false; return; }
    onTabChange(id);
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const n = (next + TABS.length) % TABS.length;
    onTabChange(TABS[n].id);
    document.getElementById(`hl-dock-tab-${TABS[n].id}`)?.focus();
  };

  const local = (clientX: number) => {
    const r = bar.current?.getBoundingClientRect();
    return r ? clientX - r.left - PAD : 0;
  };
  const clampX = (v: number) => Math.max(0, Math.min((TABS.length - 1) * w, v));

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !(w > 0)) return;
    drag.current = { id: e.pointerId, x0: x.get(), px: e.clientX, on: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.px) < LENS_DRAG_PX) return;
      d.on = true;
      // Captured only once it is a drag, so a tap still reaches its tab as a click.
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* already released */ }
      setLift(true);
    }
    // The lens centre follows the finger.
    x.set(clampX(local(e.clientX) - w / 2));
  };
  const end = (e: React.PointerEvent, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    skipClick.current = !cancelled;
    setTimeout(() => { skipClick.current = false; }, 0);
    setLift(false);
    const i = cancelled ? Math.max(0, index) : nearestTab(x.get(), w, TABS.length);
    animate(x, i * w, still ? INSTANT : SPRING.glide);
    if (!cancelled && TABS[i].id !== activeTab) onTabChange(TABS[i].id);
  };

  const scaleX = useTransform(lift, [0, 1], [1, LENS_LIFT.scaleX]);
  const scaleY = useTransform(lift, [0, 1], [1, LENS_LIFT.scaleY]);

  return (
    <nav
      aria-label={t('Sections')}
      data-hl-dock=""
      className="fixed inset-x-0 bottom-0 z-[60] flex justify-center pointer-events-none px-3.5"
      style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-2.5 w-[min(calc(100vw-28px),432px)] pointer-events-auto">
        <div
          ref={bar}
          className="lg-dock relative flex-1 min-w-0 h-[64px] rounded-full p-1.5 flex touch-pan-y select-none"
          role="tablist"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => end(e, false)}
          onPointerCancel={(e) => end(e, true)}
          onLostPointerCapture={(e) => end(e, false)}
        >
          {/* The lens: one drop of glass that rests on the open tab, and lifts and follows a drag. */}
          <motion.span
            aria-hidden="true"
            data-held={held ? '' : undefined}
            className="lg-dock-capsule lg-dock-lens absolute rounded-full pointer-events-none"
            style={{ left: PAD, top: PAD, bottom: PAD, width: w, x, scaleX, scaleY, opacity: index < 0 && !held ? 0 : 1 }}
            transition={still ? INSTANT : SPRING.glide}
          />
          {TABS.map(({ id, label, Icon }, i) => (
            <TabButton
              key={id}
              id={id}
              label={label}
              Icon={Icon}
              active={activeTab === id}
              unread={unreadCounts[id] ?? 0}
              index={i}
              w={w}
              x={x}
              lift={lift}
              onPick={pick}
              onKey={onKey}
            />
          ))}
        </div>
        <button
          type="button"
          role="tab"
          aria-selected={commActive}
          aria-label={t('Communities')}
          title={t('Communities')}
          onClick={() => onTabChange('communities')}
          className={`lg-orb relative w-[64px] h-[64px] shrink-0 rounded-full flex items-center justify-center text-[#17181c] active:scale-95 transition-transform ${commActive ? 'lg-orb-active' : ''}`}
        >
          <CommunitiesSolid />
          {commUnread > 0 && <span className="absolute top-2 right-2"><Badge n={commUnread} /></span>}
        </button>
      </div>
    </nav>
  );
};
