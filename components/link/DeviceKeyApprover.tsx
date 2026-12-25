'use client';
/**
 * On the device that holds the account's passkey (the computer where it was made with Windows Hello,
 * say): answers a new device of the same person (components/connect/AddThisDevice.tsx). The new device
 * already passed ZKPassport for this account; here the person checks the pairing code, confirms with
 * this device's passkey, and the account root is sealed to the new device (lib/g8/deviceKey.ts).
 * Mounted in the chat; it does nothing on a linked computer or on an account that signs with a wallet.
 *
 * Requests also come from a phone that scanned this computer's code (components/link/PhoneLinkQr.tsx):
 * that panel fires 'hl:devkey-poll' every second while its code is on screen, so the confirmation comes
 * up at once. The identity card on this device travels with the root, sealed, so the phone shows it too.
 */
export const DEVKEY_POLL_EVENT = 'hl:devkey-poll';
/** Fired after an answer: detail { ok, label }. The code card (PhoneLinkQr) shows the outcome. */
export const DEVKEY_DONE_EVENT = 'hl:devkey-done';
const announce = (ok: boolean, label?: string) => { try { window.dispatchEvent(new CustomEvent(DEVKEY_DONE_EVENT, { detail: { ok, label } })); } catch { /* old browser */ } };
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { getSelfLink } from '@/lib/link/channel';
import { isPasskeySession } from '@/lib/g8/passkeyAccount';
import { useLocale, useT } from '@/lib/i18n/client';
import { LdNote } from '@/components/ledger-ds';
import { requestedWhen } from '@/lib/link/request-time';
import { loadLocalIdentity } from '@/lib/personhood/identity-local';
import { userEvents } from '@/lib/events/client';
import { LIVE_FALLBACK_MS } from '@/lib/events/config';

interface Req { id: string; pub: string; label: string; at: number; via?: 'zkpassport' | 'invite' }

// 2 Dec 2026, scale (docs/SCALABILITY_PLAN.md §6): every signed-in tab asked every 6 s for an
// event that happens a few times in an account's life (≈33k requests/s at 200k open tabs). Now: every
// 8 s for the first 3 minutes (the moment a new device is being linked), then every 30 s in a visible
// tab and every 2 minutes in a hidden one; at once when the tab comes back or the new device pokes
// (DEVKEY_POLL_EVENT). A request lives 15 minutes, so none is missed.
const POLL_MS = 8_000;
export const POLL_FAST_FOR_MS = 3 * 60_000;
export const POLL_VISIBLE_MS = 30_000;
export const POLL_HIDDEN_MS = 120_000;
const TTL_MS = 900_000;

/**
 * A tab in the background: a system notification (when allowed) and a marked title until it is seen.
 * 15 Dec 2026 (design 028, NORMA \u00A72 and \u00A77): the title is marked once and stays still; it used to
 * blink every 1.2 s until the tab came back.
 */
function alertHidden(mark: string, body: string) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const n = new Notification('Ledger Chat', { body, tag: 'hl-devkey', requireInteraction: true } as NotificationOptions);
      n.onclick = () => { try { window.focus(); n.close(); } catch { /* fine */ } };
    }
  } catch { /* notifications unavailable */ }
  try {
    const original = document.title;
    document.title = `\u25CF ${mark}`;
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      document.title = original;
      document.removeEventListener('visibilitychange', back);
    };
    document.addEventListener('visibilitychange', back);
  } catch { /* no document */ }
}

export function DeviceKeyApprover({ wallet }: { wallet?: string | null }) {
  const tr = useT();
  const locale = useLocale();
  const me = (wallet || '').toLowerCase();
  const active = /^0x[0-9a-f]{40}$/.test(me) && isPasskeySession(me) && !getSelfLink();
  const [current, setCurrent] = useState<{ req: Req; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const done = useRef(new Set<string>());
  const trRef = useRef(tr);
  trRef.current = tr;

  useEffect(() => {
    if (!active || current) return;
    let stop = false;
    // 29 Nov 2026: hidden tabs ask too (the browser slows their timers to about once a minute, well inside
    // the fifteen minutes a request lives), so a request is no longer missed because this tab was behind
    // another one. A request found while hidden raises a notification and marks the tab title.
    const tick = async () => {
      if (stop) return;
      try {
        const r = await fetch('/api/auth/device-key/pending', { credentials: 'include', cache: 'no-store' });
        if (!r.ok) return;
        const { request } = (await r.json()) as { request: Req | null };
        if (!request || done.current.has(request.id) || Date.now() - request.at > TTL_MS) return;
        const { pairingCode, fromB64u } = await import('@/lib/g8/deviceKey');
        const code = await pairingCode(fromB64u(request.pub));
        if (stop) return;
        setCurrent({ req: request, code });
        if (document.visibilityState !== 'visible') alertHidden(trRef.current('Confirm the new device'), trRef.current('{device} asks to open your account. Open Ledger Chat to check the code and confirm.', { device: request.label }));
      } catch { /* offline: next tick */ }
    };
    const started = Date.now();
    let last = 0;
    const paced = () => {
      const since = Date.now() - last;
      // Phase 3: with the event stream live, a new request arrives as an event; this is the safety net.
      const want = userEvents.isLive() ? LIVE_FALLBACK_MS.devkey : Date.now() - started < POLL_FAST_FOR_MS ? POLL_MS : document.visibilityState === 'visible' ? POLL_VISIBLE_MS : POLL_HIDDEN_MS;
      if (since + 50 < want) return;
      last = Date.now();
      void tick();
    };
    last = Date.now();
    void tick();
    const iv = setInterval(paced, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') { last = Date.now(); void tick(); } };
    const onPoke = () => { last = Date.now(); void tick(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener(DEVKEY_POLL_EVENT, onPoke);
    const offEvent = userEvents.on('devkey', onPoke);
    return () => { stop = true; clearInterval(iv); offEvent(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener(DEVKEY_POLL_EVENT, onPoke); };
  }, [active, current]);

  const post = (body: unknown) => fetch('/api/auth/device-key/approve', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  const deny = useCallback(async () => {
    if (!current) return;
    done.current.add(current.req.id);
    setCurrent(null);
    announce(false);
    await post({ id: current.req.id, deny: true }).catch(() => {});
  }, [current]);

  const approve = useCallback(async () => {
    if (!current || busy) return;
    const { req } = current;
    setBusy(true);
    try {
      const [{ browserWebAuthn, passkeyRpId }, g8, dk] = await Promise.all([
        import('@/lib/aztec/wallet/passkey'), import('@/lib/g8/passkeyAccount'), import('@/lib/g8/deviceKey'),
      ]);
      const api = browserWebAuthn();
      if (!api) throw new Error(tr('This browser cannot use passkeys here.'));
      // Only this account's own passkey is asked for when this device knows it (a phone two people share).
      const root = await g8.unlockPasskeyFor(api, passkeyRpId(window.location.hostname), me).catch((e: unknown) => {
        if (/different Ledger Chat account/.test(String((e as Error)?.message || ''))) throw new Error(tr('That passkey belongs to a different Ledger Chat account.'));
        throw e;
      });
      const card = await loadLocalIdentity(me).catch(() => null);
      const extra = card ? new TextEncoder().encode(JSON.stringify({
        firstname: card.firstname, lastname: card.lastname, birthdate: card.birthdate, nationality: card.nationality, verifiedAt: card.verifiedAt, method: card.method,
      })) : undefined;
      const sealed = await dk.sealRoot(root, dk.fromB64u(req.pub), { id: req.id, wallet: me }, extra);
      root.fill(0);
      const r = await post({ id: req.id, ...sealed });
      if (!r.ok) throw new Error(r.status === 404 || r.status === 409 ? tr('The request expired. Ask again from the new device.') : tr('The answer could not be sent.'));
      done.current.add(req.id);
      setCurrent(null);
      announce(true, req.label);
      toast.success(tr('{device} can now open your account with its own passkey.', { device: req.label }));
    } catch (e: any) {
      const m = String(e?.name || '') + ' ' + String(e?.message || '');
      toast.error(/NotAllowed|Abort|CANCELLED/.test(m) ? tr('The passkey request was closed. Tap Confirm to try again.') : String(e?.message || '') || tr('Could not confirm.'));
    } finally {
      setBusy(false);
    }
  }, [current, busy, me, tr]);

  if (!current) return null;
  const when = requestedWhen(current.req.at, Date.now(), locale);
  // Design 028 (15 Dec 2026): which device and when, the code to compare under "Check that it matches",
  // what approving gives, and the two answers. Same actions as before: X and "Not me" refuse, the
  // primary button asks for this account's passkey.
  return (
    <div className="fixed inset-0 z-[2000] bg-[#141900]/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" role="alertdialog" aria-modal="true" aria-labelledby="devkey-title" data-testid="devkey-approve">
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl" style={{ background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '100dvh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 id="devkey-title" className="ld-title" style={{ flex: 1 }}>{tr('Approve a device')}</h2>
          <button type="button" className="ld-icon-btn" aria-label={tr('Not me')} onClick={deny}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="ld-card ld-card--pad" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6 }}>
          <span className="ld-row__icon" aria-hidden="true"><Smartphone size={20} /></span>
          <p className="ld-title" style={{ overflowWrap: 'anywhere' }}>{current.req.label}</p>
          <p className="ld-meta">{when.key === 'Requested at {time}' ? tr(when.key, when.params) : tr(when.key)}</p>
        </div>
        <p className="ld-meta">{current.req.via === 'invite'
          ? tr('{device} scanned the code on this screen and asks to open your account. Confirm only if it is your phone and it shows this code:', { device: current.req.label })
          : tr('{device} passed ZKPassport as you and asks to open your account. Confirm only if you are holding it now and it shows this code:', { device: current.req.label })}</p>
        <p className="ld-label">{tr('Check that it matches')}</p>
        <div className="ld-card ld-card--pad" style={{ textAlign: 'center' }}>
          <p aria-label={tr('Pairing code')} style={{ margin: 0, fontSize: 28, lineHeight: '34px', fontWeight: 600, letterSpacing: '0.14em', fontVariantNumeric: 'tabular-nums', color: 'var(--ld-ink)' }}>{current.code}</p>
          <p className="ld-small" style={{ marginTop: 6 }}>{tr('The same code appears on the other device')}</p>
        </div>
        <LdNote icon="alert">{tr('Whoever has that device will open your account, your messages and your balances. Different code, or not you? Tap Not me.')}</LdNote>
        {/* One primary action on top and the refusal under it, full width: side by side, the longer
            labels (German, 200 % text) wrapped at 390 px. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" onClick={approve} disabled={busy} className="ld-btn ld-btn--primary">
            {busy ? tr('Waiting for your passkey…') : tr('Confirm with your passkey')}
          </button>
          <button type="button" onClick={deny} disabled={busy} className="ld-btn ld-btn--secondary" style={{ width: '100%', height: 48 }}>{tr('Not me')}</button>
        </div>
      </div>
    </div>
  );
}
