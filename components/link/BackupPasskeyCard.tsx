'use client';
/**
 * Settings → Linked devices: a backup passkey for this account, tied to a second domain
 * (lib/g8/backupPasskey.ts, docs/design/BACKUP_DOMAIN.md). Shown only when the build names that domain.
 *
 * Three taps, because Safari opens Face ID only from a tap: the current passkey gives the account root,
 * the new passkey is created, and the new passkey is asked once. Only then is anything saved. The root
 * stays in memory for at most three minutes and is wiped when the card closes, finishes or fails for good.
 * The new passkey is not added to the passkeys remembered on this device: those belong to this domain.
 *
 * Design 213 (16 Dec 2026): the board's structure with the design tokens — a title with the step in
 * words, the explanation, where the key can be kept, the error with an icon and one action. Busy is a
 * word on the button, not a spinning wheel (NORMA §7). Nothing in the three steps changed.
 * Not from the board: choosing "On this device · iCloud" or "A physical security key · USB or NFC"
 * in the app (the browser or phone asks where to keep a passkey; the app cannot choose), and "in case
 * you lose the other" (the card says what the code does: it opens the account on the backup domain).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Info, KeyRound } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

type Step = 'confirm' | 'create' | 'test' | 'done';
const ROOT_TTL_MS = 3 * 60_000;

const load = () => Promise.all([import('@/lib/aztec/wallet/passkey'), import('@/lib/g8/passkeyAccount'), import('@/lib/g8/backupPasskey')]);

export function BackupPasskeyCard({ address, domain }: { address: string; domain: string }) {
  const t = useT();
  const [step, setStep] = useState<Step>('confirm');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const root = useRef<Uint8Array | null>(null);
  const cred = useRef<{ rawId: ArrayBuffer; credentialId: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closed = useRef(false);

  const wipe = useCallback(() => {
    root.current?.fill(0);
    root.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  useEffect(() => {
    closed.current = false;
    // Loaded before the first tap, so Face ID follows the tap at once.
    load().then(async ([, g8, bk]) => {
      void g8.prfSalt();
      const ok = await bk.relatedOriginsSupported();
      if (!closed.current) setSupported(ok);
    }).catch(() => { if (!closed.current) setSupported(false); });
    return () => { closed.current = true; wipe(); };
  }, [wipe]);

  const run = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const [pk, g8, bk] = await load();
      const api = pk.browserWebAuthn();
      if (!api) { setError(t('This browser cannot use passkeys here.')); return; }
      if (step === 'confirm') {
        const got = await g8.unlockPasskeyFor(api, pk.passkeyRpId(window.location.hostname), address);
        if (closed.current) { got.fill(0); return; }
        root.current = got;
        timer.current = setTimeout(() => {
          wipe();
          if (!closed.current) { setStep('confirm'); setError(t('That took too long, so nothing was saved. Start again.')); }
        }, ROOT_TTL_MS);
        // A backup passkey made a moment ago and not finished is used again, never left behind with a second one.
        setStep(cred.current ? 'test' : 'create');
        return;
      }
      if (!root.current) { setStep('confirm'); return; }
      if (step === 'create') {
        const c = await g8.createPasskeyCredential(api, domain, `Ledger Chat backup ${address.slice(0, 6)}…${address.slice(-4)}`);
        c.prf?.fill(0);
        cred.current = { rawId: c.rawId, credentialId: c.credentialId };
        setStep('test');
        return;
      }
      const c = cred.current;
      if (!c) { setStep('create'); return; }
      const { prf } = await g8.unlockPasskeyPrf(api, domain, [c.rawId]);
      if (!root.current) { prf.fill(0); setStep('confirm'); return; }
      const rec = await bk.makeBackupRecord({
        root: root.current, prf, credentialId: c.credentialId, address,
        addressOf: async (r) => (await g8.accountFromPrf(r)).address,
      }).finally(() => prf.fill(0));
      const saved = await bk.saveBackupRecord(rec);
      if (saved !== 'saved') {
        setError(saved === 'too-many'
          ? t('This account already has the most passkeys it can have.')
          : t('The backup passkey could not be saved, so it does not open your account yet. Try again.'));
        return;
      }
      wipe();
      cred.current = null;
      setStep('done');
    } catch (e: unknown) {
      const m = `${(e as Error)?.name || ''} ${(e as Error)?.message || ''}`;
      setError(/NO_PRF/.test(m)
        ? t('This passkey cannot derive a secret. Use iCloud Keychain, Google Password Manager, 1Password or a security key with PRF.')
        : /NotAllowed|Abort|CANCELLED/.test(m)
          ? t('The passkey request was closed.')
          : t('The backup passkey could not be saved, so it does not open your account yet. Try again.'));
    } finally {
      setBusy(false);
    }
  }, [address, busy, domain, step, t, wipe]);

  const stepNo = step === 'confirm' ? 1 : step === 'create' ? 2 : 3;
  const label = busy
    ? t('Waiting for your passkey…')
    : step === 'confirm' ? t('1 of 3: confirm with your current passkey') : step === 'create' ? t('2 of 3: create the backup passkey') : t('3 of 3: test it and finish');

  return (
    <section className="ld-card ld-card--pad mt-4" aria-live="polite" data-testid="backup-passkey">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }} aria-hidden="true">
          {step === 'done' ? <Check size={20} /> : <KeyRound size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="ld-title">{step === 'done' ? t('Your backup passkey is ready') : t('Backup passkey')}</p>
          {step !== 'done' ? <p className="ld-meta">{t('Step {n} of 3', { n: stepNo })}</p> : null}
        </div>
      </div>
      <p className="ld-body !mt-3" style={{ color: 'var(--ld-text-2)' }}>
        {step === 'done'
          ? t('It was tested and opens this account. Your current passkey keeps working as before.')
          : t('A second passkey for this same account, tied to {domain}. If ledgerchat.org ever stops working, it is the key that can open your account there, with the same address and balances. Messages kept only in this browser do not move with it.', { domain })}
      </p>
      {step !== 'done' && supported !== false ? (
        <div className="ld-note mt-3">
          <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
          <span>{t('Your browser or phone asks where to keep it. Somewhere other than your current passkey is safer: another password manager, or a security key with PRF.')}</span>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="ld-warn mt-3" style={{ borderRadius: 12, borderBottom: 0 }}>
          <span style={{ flex: 'none', marginTop: 2 }}><AlertCircle size={16} aria-hidden="true" /></span>
          <span>{error}</span>
        </div>
      ) : null}
      {supported === false ? (
        <div className="ld-note mt-3">
          <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
          <span>{t('This browser cannot create a passkey for a second domain. Try an up-to-date Chrome or Safari.')}</span>
        </div>
      ) : step !== 'done' ? (
        <button type="button" onClick={() => void run()} disabled={busy || supported !== true} aria-busy={busy || supported === null} className="ld-btn ld-btn--primary mt-4" data-testid="backup-passkey-action">
          {label}
        </button>
      ) : null}
    </section>
  );
}
