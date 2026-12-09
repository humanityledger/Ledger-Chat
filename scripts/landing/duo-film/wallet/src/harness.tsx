/**
 * The private wallet minute of the iPhone Duo film, with the app's real wallet components.
 *
 * The page is the Duo's inner display (951 x 669 CSS px). Behind: the chat, as on the renders. In front:
 * ZkWalletPanel, opened from the rail as LedgerChatV2 opens it (a 420 px panel on the right, a spring
 * from the right edge, closed when a payment is confirmed). The wallet's snapshot comes from the film's
 * script instead of the PXE (shims/useAztecWallet.tsx); everything drawn is the components' own markup,
 * CSS and animations. Time is the page's virtual clock: render.py advances it frame by frame.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { motion } from 'framer-motion';
import { ZkWalletPanel } from '@/components/zk/ZkWalletPanel';
import { setCusdcBetaVisibility } from '@/lib/aztec/wallet/config';
import { filmWallet } from '../shims/useAztecWallet';

const ADDR = '0x6a3c4e2b9f1d7a8c5e0b3f2a1d9c8e7b6a5f4e3d';
const ME = '0x1b9f3a6c2d8e4f7a0b5c9d3e6f1a2b8c4d7e0f3a6b9c2d5e8f1a4b7c0d3e6f92';
const JONAS = '0x2c4e6a8b0d1f3a5c7e9b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a1c3e5b7d9f1a3c';
const LENA = '0x0f8e7d6c5b4a39281706f5e4d3c2b1a0918273645546372819a0b1c2d3e4f5a6';
const U = (n: number) => BigInt(Math.round(n * 1e6));
const DAY = 86_400_000;

setCusdcBetaVisibility('send');
try {
  localStorage.setItem('hl.wallet.notice_dismissed', 'bn254-2026-12-06');
} catch { /* none */ }

const T0 = Date.now();
let S0 = T0; // the script's zero: set when the film starts
filmWallet.set({
  phase: 'ready',
  aztecAddress: ME,
  busy: false,
  balances: [{ key: 'CUSDC', symbol: 'cUSDC', decimals: 6, privateUnits: U(125), publicUnits: 0n }],
  feeJuice: { balance: 4_620_000_000_000_000_000n, claims: [], plan: 'balance', minForTx: 310_000_000_000_000_000n },
  activity: [
    { id: 'a3', kind: 'send', token: 'CUSDC', amount: String(U(25)), counterparty: JONAS, txHash: '0x' + '7c'.repeat(32), blockNumber: 84_102, status: 'settled', createdAt: T0 - 2 * 60_000 },
    { id: 'a2', kind: 'receive', token: 'CUSDC', amount: String(U(150)), counterparty: LENA, txHash: '0x' + '3e'.repeat(32), blockNumber: 83_911, status: 'settled', createdAt: T0 - DAY - 3 * 3600_000 },
  ],
});

// The clipboard holds Jonas's Aztec address (he shared it in the chat).
Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => JONAS, writeText: async () => {} }, configurable: true });

const Panel = React.forwardRef<HTMLDivElement, { onClose: () => void }>(function Panel({ onClose }, ref) {
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: '100%' }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="fixed inset-y-0 right-0 w-full sm:w-[420px] max-w-full z-[500] shadow-2xl"
    >
      <ZkWalletPanel address={ADDR} onClose={onClose} onPaymentSent={onClose} />
    </motion.div>
  );
});

function App() {
  const [open, setOpen] = React.useState(false);
  const panel = React.useRef<HTMLDivElement | null>(null);
  const closing = React.useRef(false);
  const close = React.useCallback(() => {
    // LedgerChatV2: AnimatePresence exit, the same spring back to the right edge.
    const el = panel.current;
    if (!el || closing.current) return;
    closing.current = true;
    const a = el.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(100%)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
    // The film pauses every animation and steps its currentTime, so a paused one never fires finish:
    // unmount on the (virtual) clock instead, as AnimatePresence does once the exit ends.
    setTimeout(() => { closing.current = false; setOpen(false); }, 540);
  }, []);
  (window as any).__film.setOpen = (v: boolean) => (v ? setOpen(true) : close());
  return (
    <>
      <img src="/film/chat.png" alt="" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }} />
      {open && <Panel ref={panel} onClose={close} />}
      <img src="/film/status-right.png" alt="" style={{ position: 'fixed', right: 0, top: 0, width: 160, zIndex: 100000, pointerEvents: 'none' }} />
      <div id="touch" style={{ position: 'fixed', left: 0, top: 0, width: 46, height: 46, margin: '-23px 0 0 -23px', borderRadius: 999, background: 'rgba(21,23,28,0.16)', boxShadow: '0 0 0 1.5px rgba(255,255,255,0.7) inset', opacity: 0, zIndex: 100001, pointerEvents: 'none' }} />
    </>
  );
}

/* ─── the script ───────────────────────────────────────────────────────────── */

const film: any = ((window as any).__film = { log: [] as string[] });
const sleepUntil = (s: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, S0 + s * 1000 - Date.now())));
const byText = (sel: string, text: string, root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLElement>(sel)].find((e) => (e.getAttribute('aria-label') || e.textContent || '').trim() === text);
function pointAt(el: Element | { x: number; y: number }): { x: number; y: number } {
  if ('x' in el && !(el instanceof Element)) return el;
  const r = (el as Element).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
function touch(p: { x: number; y: number }) {
  const t = document.getElementById('touch')!;
  t.style.left = p.x + 'px';
  t.style.top = p.y + 'px';
  t.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 1, transform: 'scale(0.92)', offset: 0.6 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 620, easing: 'ease-out' });
}
async function tap(target: Element | { x: number; y: number } | undefined | null, label: string) {
  if (!target) { film.log.push('missing: ' + label); return; }
  const p = pointAt(target as any);
  touch(p);
  await new Promise((r) => setTimeout(r, 140));
  const el = target instanceof Element ? target : document.elementFromPoint(p.x, p.y);
  if (!el) { film.log.push('nothing at ' + label); return; }
  const o = { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  await new Promise((r) => setTimeout(r, 70));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  (el as HTMLElement).click();
  film.log.push('tap ' + label);
}
function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function scrollSmooth(el: Element | null, to: number, ms: number) {
  if (!el) return;
  const from = (el as HTMLElement).scrollTop;
  const start = Date.now();
  const step = () => {
    const u = Math.min(1, (Date.now() - start) / ms);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    (el as HTMLElement).scrollTop = from + (to - from) * e;
    if (u < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const panelEl = () => document.querySelector('[aria-label="Private wallet"]');
const inPanel = (sel: string, text: string) => byText(sel, text, panelEl() || document);
/** Inside the open sheet first: the overview behind it has buttons with the same names (Review, Close). */
const inSheet = (sel: string, text: string) => byText(sel, text, document.querySelector('[role="dialog"]') || panelEl() || document);

// The payment: the stages come from the wallet's own activity record, as in client.ts.
filmWallet.send = (token, amount, to) =>
  new Promise((resolve) => {
    const t = Date.now();
    const id = 'film-send';
    const put = (p: object) => filmWallet.set({ activity: [{ id, kind: 'send', token, amount: String(U(Number(amount))), counterparty: to, createdAt: t + 2000, ...p }, ...filmWallet.get().activity.filter((a: any) => a.id !== id)] });
    setTimeout(() => { filmWallet.set({ busy: true }); put({ status: 'proving' }); }, 2000);
    setTimeout(() => put({ status: 'pending', txHash: '0x' + '9b4f'.repeat(16) }), 11000);
    setTimeout(() => {
      put({ status: 'settled', txHash: '0x' + '9b4f'.repeat(16), blockNumber: 84_131 });
      const b = filmWallet.get().balances[0];
      filmWallet.set({ busy: false, balances: [{ ...b, privateUnits: b.privateUnits - U(Number(amount)) }] });
      resolve({ txHash: '0x' + '9b4f'.repeat(16) });
    }, 15000);
  });

async function script() {
  const RAIL_WALLET = { x: 38, y: 352 };
  await sleepUntil(0.0); await tap(RAIL_WALLET, 'rail wallet'); film.setOpen(true);
  await sleepUntil(3.2); await tap(document.querySelector('[data-wallet-card]'), 'card');
  await sleepUntil(5.6); await tap(inPanel('button', 'Send'), 'Send');
  await sleepUntil(6.7);
  const amount = document.querySelector<HTMLInputElement>('[role="dialog"] input');
  if (amount) { amount.focus(); setValue(amount, '4'); }
  await sleepUntil(7.05); if (amount) setValue(amount, '40');
  await sleepUntil(8.4); await tap(inSheet('button', 'Paste the address'), 'Paste');
  await sleepUntil(10.2); await tap(inSheet('button', 'Review'), 'Review');
  await sleepUntil(13.0);
  const sheetBody = document.querySelector('[role="dialog"] .overflow-y-auto');
  scrollSmooth(sheetBody, (sheetBody?.scrollHeight ?? 0) - (sheetBody?.clientHeight ?? 0), 1100);
  await sleepUntil(15.2); await tap(inSheet('button', 'Send privately'), 'Send privately');
  // Settled at 30.2: the chat closes the wallet (onPaymentSent) and the dust leaves with it.
  await sleepUntil(34.2); await tap(RAIL_WALLET, 'rail wallet again'); film.setOpen(true);
  // The sections sit under the card: scroll to them, open Activity, then back up to the card.
  const scroller = () => panelEl()?.querySelector('.overflow-y-auto') as HTMLElement | null;
  await sleepUntil(36.0);
  { const sc = scroller(); const tabs = sc?.querySelector('[role="tablist"]') as HTMLElement | null; if (sc && tabs) scrollSmooth(sc, tabs.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 6, 1000); }
  await sleepUntil(37.3); await tap(inPanel('button', 'Activity'), 'Activity');
  await sleepUntil(39.3); scrollSmooth(scroller(), 0, 1000);
  await sleepUntil(40.7);
  {
    const b = filmWallet.get().balances[0];
    filmWallet.set({
      balances: [{ ...b, privateUnits: b.privateUnits + U(15) }],
      activity: [{ id: 'film-in', kind: 'receive', token: 'CUSDC', amount: String(U(15)), counterparty: LENA, txHash: '0x' + '51ac'.repeat(16), blockNumber: 84_140, status: 'settled', createdAt: Date.now() }, ...filmWallet.get().activity],
    });
  }
  await sleepUntil(44.6); await tap(inPanel('button', 'Receive'), 'Receive');
  await sleepUntil(50.5); await tap(document.querySelector('[role="dialog"] button[aria-label="Close"]:not([tabindex="-1"])'), 'close sheet');
  await sleepUntil(52.5); await tap(panelEl()?.querySelector('button[aria-label="Close"]'), 'close wallet');
  film.done = true;
}

film.ready = (async () => {
  createRoot(document.getElementById('root')!).render(<App />);
  await document.fonts.ready;
  film.start = () => { S0 = Date.now(); void script(); };
  return true;
})();
