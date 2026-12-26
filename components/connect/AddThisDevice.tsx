'use client';
/**
 * "Add this device" (29 Nov 2026). A returning person passed ZKPassport on an iPhone, but the passkey
 * that opens the account was created on another device (Windows Hello on the computer, say), so Face ID
 * here found none and the sign-in stopped at "The passkey request was closed".
 *
 * Here the iPhone creates its own passkey with Face ID, shows a pairing code and waits; the other device
 * shows the same code, confirms with its passkey and seals the account root to this iPhone
 * (components/link/DeviceKeyApprover.tsx). The root is then wrapped under the new passkey, so from now
 * on Face ID on this iPhone opens the same account, with the same address and balances.
 * Protocol and threat notes: lib/g8/deviceKey.ts.
 *
 * With invite (29 Nov 2026): the same flow started from the code the computer shows in Settings →
 * Linked devices (components/link/PhoneLinkQr.tsx), scanned on /connect. No ZKPassport scan is needed:
 * the invite names the account and the computer confirms. The identity card comes along, sealed.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Fingerprint, HelpCircle, KeyRound, Laptop, RotateCcw, ScanLine, Smartphone, UserRound } from 'lucide-react';
import { LdCard, LdNote, LdRow } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { linkCodeSpent } from '@/lib/link/link-code';
import { identityMethod, saveLocalIdentity } from '@/lib/personhood/identity-local';
import type { DeviceKeyPair, DeviceRecord } from '@/lib/g8/deviceKey';
import './own-file.css';
import s from './PersonhoodVerify.module.css';

type Mods = {
  pk: typeof import('@/lib/aztec/wallet/passkey');
  g8: typeof import('@/lib/g8/passkeyAccount');
  dk: typeof import('@/lib/g8/deviceKey');
};
type Phase =
  | { k: 'intro' }
  | { k: 'touch' }
  | { k: 'sending' }
  | { k: 'waiting'; code: string; until: number }
  | { k: 'opening' }
  /** Design 029: the code from the other device no longer works (expired, used or unknown). */
  | { k: 'spent' }
  /** resend: the other device did not answer. reopen: this device is already added, only the sign-in failed. */
  | { k: 'error'; message: string; resend?: boolean; reopen?: boolean };

const POLL_MS = 2_000;
/** Same as DEVKEY_TTL_SEC on the server (lib/auth/deviceKeyRelay.ts). */
const WAIT_MS = 900_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** account: whose it was made for (its name in the phone's list says so), or '' when only the code knows it. */
type Made = { rawId: ArrayBuffer; credentialId: string; prf: Uint8Array | null; account: string };
/**
 * A passkey made here that does not open the account yet. The next try uses it: until 25 Dec 2026 "Try again" after a lost connection,
 * and a new code after an old one, made another passkey each time and left the first one in the phone's list, opening nothing.
 * In memory, for this page only.
 */
let spare: Made | null = null;

const codeStyle: React.CSSProperties = {
  fontFamily: 'var(--font-code)',
  fontSize: 30,
  fontWeight: 650,
  letterSpacing: '0.14em',
  color: '#141900',
  background: '#f2ede4',
  border: '1px solid #e8e8e6',
  borderRadius: 16,
  padding: '14px 20px',
  margin: '6px 0 4px',
};

/** The wrapped root, as ciphertext, on the server: it survives Safari clearing this site's data. */
async function backUp(rec: DeviceRecord): Promise<void> {
  await fetch('/api/auth/device-key/record', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credentialId: rec.credentialId, iv: rec.iv, ct: rec.ct }),
  });
}

export function AddThisDevice({ expectedWallet, busy = false, onRoot, onRetry, invite, onScanAgain }: {
  /** The account this person already has (from /api/personhood/verify), to name the new passkey. */
  expectedWallet?: string | null;
  busy?: boolean;
  /** Signs in with the account root; afterSession runs once the session exists (backs up the record). */
  /** credentialId: the passkey made here, which opens this account on this device from now on. */
  onRoot: (root: Uint8Array, afterSession: () => Promise<void>, credentialId: string) => Promise<boolean>;
  /** The passkey is kept in another app (a password manager): ask Safari again. */
  onRetry?: () => void;
  /** The code from the computer's screen (lib/g8/deviceKey.ts INVITE_RE), instead of a ZKPassport proof. */
  invite?: string | null;
  /** The invite no longer works: open the scanner for a new code (design 029). */
  onScanAgain?: () => void;
}) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ k: 'intro' });
  const [help, setHelp] = useState(false);
  const mods = useRef<Mods | null>(null);
  const pair = useRef<DeviceKeyPair | null>(null);
  const cred = useRef<Made | null>(null);
  const alive = useRef(true);
  // Minutes left on the request, shown while waiting.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (phase.k !== 'waiting') return;
    const iv = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [phase.k]);

  const load = useCallback(async (): Promise<Mods> => {
    if (mods.current) return mods.current;
    const [pk, g8, dk] = await Promise.all([import('@/lib/aztec/wallet/passkey'), import('@/lib/g8/passkeyAccount'), import('@/lib/g8/deviceKey')]);
    mods.current = { pk, g8, dk };
    return mods.current;
  }, []);

  // Everything the tap needs is ready before it: Safari opens Face ID only right after a tap.
  useEffect(() => {
    alive.current = true;
    (async () => {
      const m = await load();
      void m.g8.prfSalt();
      pair.current = await m.dk.newDeviceKeyPair();
    })().catch(() => {});
    return () => { alive.current = false; };
  }, [load]);

  const failWith = useCallback((e: unknown) => {
    const m = String((e as any)?.name || '') + ' ' + String((e as any)?.message || '');
    // A passkey that gives no secret is of no use here: the next try makes another, somewhere else.
    if (/NO_PRF/.test(m)) cred.current = spare = null;
    setPhase({
      k: 'error',
      message: /NotAllowed|Abort|CANCELLED/.test(m)
        ? t('Face ID was closed before the passkey was saved. Try again.')
        : /NO_PRF/.test(m)
          ? t('This passkey cannot derive a secret. Use iCloud Keychain, Google Password Manager, 1Password or a security key with PRF.')
          : t('Something went wrong while adding this device. Try again.'),
    });
  }, [t]);

  const wait = useCallback(async (m: Mods, kp: DeviceKeyPair, id: string, wallet: string) => {
    const until = Date.now() + WAIT_MS;
    while (alive.current && Date.now() < until) {
      await sleep(POLL_MS);
      const r = await fetch('/api/auth/device-key/poll', { credentials: 'include', cache: 'no-store' })
        .then((x) => (x.ok ? x.json() : { status: 'waiting' }))
        .catch(() => ({ status: 'waiting' }));
      if (!alive.current) return;
      if (r?.status === 'waiting') continue;
      if (r?.status === 'denied') { setPhase({ k: 'error', message: t('The request was declined on your other device.') }); return; }
      if (r?.status !== 'ready') break;
      setPhase({ k: 'opening' });
      try {
        const sealed = { v: r.v, enc: r.enc, iv: r.iv, ct: r.ct, xiv: r.xiv, xct: r.xct };
        const root = await m.dk.openRoot(kp, sealed, { id, wallet });
        if ((await m.g8.accountFromPrf(root)).address.toLowerCase() !== wallet) throw new Error('WRONG_ACCOUNT');
        // The identity card, if the other device sent it: kept encrypted on this device only.
        const extra = await m.dk.openExtra(kp, sealed, { id, wallet });
        if (extra) {
          try {
            const c = JSON.parse(new TextDecoder().decode(extra));
            if (c && typeof c.firstname === 'string' && typeof c.verifiedAt === 'string') {
              await saveLocalIdentity({
                wallet, firstname: c.firstname, lastname: String(c.lastname || ''),
                birthdate: typeof c.birthdate === 'string' ? c.birthdate : null,
                nationality: typeof c.nationality === 'string' ? c.nationality : null,
                verifiedAt: c.verifiedAt, method: identityMethod(c.method),
              });
            }
          } catch { /* the account still opens; the card stays on the other device */ }
        }
        const c = cred.current;
        if (!c?.prf) throw new Error('NO_PRF');
        const rec = await m.dk.wrapRoot(c.prf, root, c.credentialId, wallet);
        m.dk.saveLocalDeviceRecord(rec);
        spare = null;
        const ok = await onRoot(root, () => backUp(rec), rec.credentialId);
        root.fill(0);
        if (!ok && alive.current) setPhase({ k: 'error', reopen: true, message: t('This device was added, but signing in failed. Tap Try again and confirm with Face ID.') });
      } catch (e) {
        setPhase({ k: 'error', message: String((e as any)?.message) === 'WRONG_ACCOUNT'
          ? t('Your other device answered with a different account. Nothing was changed.')
          : t('The answer from your other device could not be opened. Start again.') });
      }
      return;
    }
    // 29 Nov 2026: the passkey made on this phone is kept, so asking again needs no new Face ID.
    if (alive.current) setPhase({ k: 'error', resend: !!cred.current?.prf, message: t('Your other device did not answer in time. Open Ledger Chat there, signed in, and ask again: it takes one tap.') });
  }, [onRoot, t]);

  const send = useCallback(async (m: Mods) => {
    setPhase({ k: 'sending' });
    const kp = pair.current ?? (await m.dk.newDeviceKeyPair());
    pair.current = kp;
    const res = await fetch('/api/auth/device-key/request', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pub: m.dk.b64u(kp.pub), label: m.dk.deviceLabel(), ...(invite ? { invite } : {}) }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { id?: string; wallet?: string; code?: string } | null;
    if (!res?.ok || !body?.id || !body.wallet) {
      const code = body?.code;
      // Design 029: a spent code gets its own screen, whose way on is a new code (trying again with
      // the same one can only fail again).
      if (linkCodeSpent(code, invite)) { setPhase({ k: 'spent' }); return; }
      setPhase({
        k: 'error',
        message: code === 'VERIFY_FIRST' ? t('Your ZKPassport check on this device has expired. Start again from the beginning.')
          : code === 'SAME_DOCUMENT' ? t('Scan the same passport or ID card you used when you created your account.')
          : code === 'NO_ACCOUNT' ? t('This person has no Ledger Chat account yet. Go back and create one.')
          : code === 'INVITE_INVALID' ? t('This code has expired or was already used. Show a new one on your computer and scan it again.')
          : code === 'RATE_LIMITED' ? t('Too many attempts. Try again in a few minutes.')
          : t('Ledger Chat could not be reached. Check your connection and try again.'),
      });
      return;
    }
    setPhase({ k: 'waiting', code: await m.dk.pairingCode(kp.pub), until: Date.now() + WAIT_MS });
    void wait(m, kp, body.id, body.wallet.toLowerCase());
  }, [t, wait, invite]);

  const create = useCallback(async () => {
    const m = mods.current ?? (await load());
    const api = m.pk.browserWebAuthn();
    if (!api) { setPhase({ k: 'error', message: t('This browser cannot use passkeys here.') }); return; }
    const rpId = m.pk.passkeyRpId(window.location.hostname);
    const w = expectedWallet || '';
    const label = /^0x[0-9a-f]{40}$/.test(w) ? `Ledger Chat ${w.slice(0, 6)}…${w.slice(-4)}` : 'Ledger Chat';
    // The one-time key first (ready long before the tap, as a rule): if its code does not download, no passkey has been made yet.
    try { pair.current ??= await m.dk.newDeviceKeyPair(); } catch {
      setPhase({ k: 'error', message: t('Ledger Chat could not be reached. Check your connection and try again.') });
      return;
    }
    try {
      const c: Made = spare?.account === w ? spare : { ...await m.g8.createPasskeyCredential(api, rpId, label), account: w };
      cred.current = spare = c;
      if (!c.prf) { setPhase({ k: 'touch' }); return; }
      await send(m);
    } catch (e) { failWith(e); }
  }, [expectedWallet, failWith, load, send, t]);

  const touch = useCallback(async () => {
    const m = mods.current ?? (await load());
    const api = m.pk.browserWebAuthn();
    const c = cred.current;
    if (!api || !c) { setPhase({ k: 'intro' }); return; }
    try {
      const r = await m.g8.unlockPasskeyPrf(api, m.pk.passkeyRpId(window.location.hostname), [c.rawId]);
      cred.current = spare = { ...c, prf: r.prf };
      await send(m);
    } catch (e) { failWith(e); }
  }, [failWith, load, send]);

  /** Ask the other device again with the passkey already made here (no Face ID), or start over. */
  const resend = useCallback(async () => {
    const m = mods.current ?? (await load());
    if (!cred.current?.prf) { setPhase({ k: 'intro' }); return; }
    try {
      pair.current = await m.dk.newDeviceKeyPair();
      await send(m);
    } catch (e) { failWith(e); }
  }, [failWith, load, send]);

  const restart = useCallback(() => {
    pair.current = null;
    setPhase({ k: 'intro' });
    void load().then(async (m) => { pair.current = await m.dk.newDeviceKeyPair(); }).catch(() => {});
  }, [load]);

  /** This device is added and only the sign-in failed: its passkey opens the account now. */
  const reopen = useCallback(async () => {
    const m = mods.current ?? (await load());
    const api = m.pk.browserWebAuthn(), c = cred.current;
    if (!api || !c) { restart(); return; }
    setPhase({ k: 'opening' });
    try {
      const { root, credentialId } = await m.g8.unlockPasskeyAccountWithId(api, m.pk.passkeyRpId(window.location.hostname), [c.rawId]);
      const rec = m.dk.localDeviceRecord(credentialId);
      const ok = await onRoot(root, async () => { if (rec) await backUp(rec); }, credentialId);
      root.fill(0);
      if (ok || !alive.current) return;
    } catch { /* said below */ }
    setPhase({ k: 'error', reopen: true, message: t('This device was added, but signing in failed. Tap Try again and confirm with Face ID.') });
  }, [load, onRoot, restart, t]);

  /** "Try again": from where it stopped, with the passkey already made here if there is one. */
  const retry = useCallback(() => {
    if (phase.k === 'error' && phase.reopen) { void reopen(); return; }
    if (cred.current?.prf) { void resend(); return; }
    if (cred.current) { setPhase({ k: 'touch' }); return; }
    restart();
  }, [phase, reopen, resend, restart]);

  return (
    <div className={s.center}>
      {phase.k === 'intro' && !invite ? (
        // Design 014 (14 Dec 2026): what happened in one line, then the three ways on from here.
        <div data-testid="passkey-not-found" style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <span className={s.badge} aria-hidden="true"><KeyRound size={28} strokeWidth={1.9} /></span>
          <h2 className={s.cardTitle}>{t('We could not find your passkey')}</h2>
          <p className={s.muted}>{t('This device has no Ledger Chat passkey of your account. You may have created it on another device or in another Apple or Google account.')}</p>
          <LdCard style={{ width: '100%', textAlign: 'left' }}>
            {onRetry ? (
              <LdRow leading={<UserRound size={18} aria-hidden="true" />} title={t('Try another Apple or Google account')} subtitle={t('Or a password manager')} onClick={busy ? undefined : onRetry} />
            ) : null}
            <LdRow leading={<Laptop size={18} aria-hidden="true" />} title={t('Sign in from another linked device')} subtitle={t('Create a passkey here with Face ID and confirm it there')} onClick={busy ? undefined : () => void create()} />
            <LdRow leading={<HelpCircle size={18} aria-hidden="true" />} title={t('What to do if you have none')} onClick={() => setHelp((v) => !v)} />
          </LdCard>
          {/* Design 002 (15 Dec 2026): "If something went wrong", what the code can and cannot do. The
              board's stolen-phone row is left out: unlinking applies to linked computers only
              (LinkedDevicesPanel), a phone with its own passkey cannot be signed out from here. */}
          {help ? (
            <div data-testid="recovery-help" style={{ width: '100%', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p className="ld-label" style={{ margin: '4px 0 0' }}>{t('If something went wrong')}</p>
              <LdNote icon="alert">
                <strong style={{ display: 'block', color: 'var(--ld-ink)', fontWeight: 600 }}>{t('You have neither')}</strong>
                {t('Your account opens only with one of its passkeys or from a device where it is open. There is no password we could reset.')}{' '}
                {t('Nobody can open it for you, not even us. Each person may hold only one account, so a new one is refused too.')}
              </LdNote>
              <a className="ld-btn ld-btn--text" href="/docs/security-model" target="_blank" rel="noopener noreferrer" style={{ alignSelf: 'flex-start', minHeight: 44 }}>{t('How recovery works')}</a>
            </div>
          ) : null}
        </div>
      ) : phase.k === 'intro' ? (
        <>
          <span className={s.badge} aria-hidden="true">{invite ? <Smartphone size={28} strokeWidth={1.9} /> : <KeyRound size={28} strokeWidth={1.9} />}</span>
          <h2 className={s.cardTitle}>{invite ? t('Open your account on this phone') : t('Your passkey is on another device')}</h2>
          <p className={s.muted}>{invite
            ? t('You scanned the code from your other device. Create a passkey here with Face ID, then confirm once on that device. Same account, same address, same balances.')
            : t('Your identity is confirmed, but the passkey that opens your account was created on another device, such as your computer. Create a passkey on this device with Face ID, then confirm it once on that device. Your account, address and balances stay the same.')}</p>
          <button type="button" className={s.primary} disabled={busy} onClick={() => void create()}>
            <Fingerprint size={17} strokeWidth={1.9} aria-hidden="true" />{t('Create a passkey with Face ID')}
          </button>
          {onRetry ? <button type="button" className={s.ghost} disabled={busy} onClick={onRetry}>{t('Use my passkey from another device or a password manager')}</button> : null}
        </>
      ) : phase.k === 'touch' ? (
        <>
          <span className={`${s.badge} ${s.badgeOk}`} aria-hidden="true"><KeyRound size={28} strokeWidth={1.9} /></span>
          <h2 className={s.cardTitle}>{t('Passkey created')}</h2>
          <p className={s.muted}>{t('Safari asks for Face ID once more to finish setting it up.')}</p>
          <button type="button" className={s.primary} disabled={busy} onClick={() => void touch()}>
            <Fingerprint size={17} strokeWidth={1.9} aria-hidden="true" />{t('One more touch: confirm with Face ID')}
          </button>
        </>
      ) : phase.k === 'sending' || phase.k === 'opening' ? (
        <>
          <span className={s.spinner} aria-hidden="true" />
          <h2 className={s.cardTitle}>{phase.k === 'sending' ? t('Preparing the request…') : t('Opening your account…')}</h2>
        </>
      ) : phase.k === 'waiting' ? (
        <>
          <span className={s.badge} aria-hidden="true"><Laptop size={28} strokeWidth={1.9} /></span>
          <h2 className={s.cardTitle}>{t('Confirm on your other device')}</h2>
          <p className={s.muted}>{invite
            ? t('Your other device now shows a request. Check that it shows this code, then confirm with your passkey there.')
            : t('On the device where you created your passkey (your computer, say), open ledgerchat.org and sign in. A request appears there: check that it shows this code, then confirm with that device\'s passkey.')}</p>
          <div style={codeStyle} aria-label={t('Pairing code')}>{phase.code}</div>
          <p className={s.muted}><span className={s.spinner} aria-hidden="true" style={{ width: 12, height: 12, verticalAlign: '-1px', marginRight: 8, display: 'inline-block' }} />{t('Waiting for your other device… {minutes} min left', { minutes: Math.max(1, Math.ceil((phase.until - now) / 60_000)) })}</p>
          {invite ? null : <p className={s.muted}>{t('Signed out on that device? Sign in there again first. Keep this screen open: the request stays open for fifteen minutes.')}</p>}
          <p className={s.muted}>{t('Nothing secret leaves your other device until you confirm there, and Ledger Chat never sees your key.')}</p>
        </>
      ) : phase.k === 'spent' ? (
        // Design 029 (16 Dec 2026): what happened, how long a code lasts (LINK_CODE_TTL_SEC, two
        // minutes, single use: lib/link/link-code.ts), where a new one is, and one action.
        <div data-testid="link-code-spent" style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <span className={s.badge} aria-hidden="true"><Clock size={28} strokeWidth={1.9} /></span>
          <h2 className={s.cardTitle} role="alert">{t('This code no longer works')}</h2>
          <p className={s.muted}>{t('Link codes last two minutes and work only once. Show a new one on your other device: Settings → Linked devices → Show the code.')}</p>
          {onScanAgain ? (
            <button type="button" className={s.primary} disabled={busy} onClick={onScanAgain}>
              <ScanLine size={16} strokeWidth={1.9} aria-hidden="true" />{t('Scan another code')}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <p className={s.error} role="alert">{phase.message}</p>
          {phase.resend ? (
            <>
              <button type="button" className={s.primary} disabled={busy} onClick={() => void resend()}>
                <Laptop size={16} strokeWidth={1.9} aria-hidden="true" />{t('Ask my other device again')}
              </button>
              <button type="button" className={s.ghost} disabled={busy} onClick={restart}>{t('Start over')}</button>
            </>
          ) : (
            <button type="button" className={s.primary} disabled={busy} onClick={retry}>
              <RotateCcw size={16} strokeWidth={1.9} aria-hidden="true" />{t('Try again')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
