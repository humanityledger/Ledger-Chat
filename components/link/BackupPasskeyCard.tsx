'use client';
/**
 * Settings → Linked devices: a backup passkey for this account, tied to a second domain
 * (lib/g8/backupPasskey.ts, docs/design/BACKUP_DOMAIN.md). Shown only when the build names that domain.
 *
 * Three taps, because Safari opens Face ID only from a tap: the current passkey gives the account root,
 * the new passkey is created, and the new passkey is asked once. Only then is anything saved. The root
 * stays in memory for at most three minutes and is wiped when the card closes, finishes or fails for good.
 * The new passkey is not added to the passkeys remembered on this device: those belong to this domain.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, KeyRound, Loader2 } from 'lucide-react';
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

  return (
    <section className="mt-4 rounded-[24px] border border-[#eceef2] bg-white p-5" aria-live="polite" data-testid="backup-passkey">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0b0d12] text-white" aria-hidden="true">
          {step === 'done' ? <Check size={20} /> : <KeyRound size={20} />}
        </span>
        <p className="text-[16px] font-semibold text-[#0b0d12]">{step === 'done' ? t('Your backup passkey is ready') : t('Backup passkey')}</p>
      </div>
      <p className="mt-3 text-[14px] leading-[1.5] text-[#4a505c]">
        {step === 'done'
          ? t('It was tested and opens this account. Your current passkey keeps working as before.')
          : t('A second passkey for this same account, tied to {domain}. If ledgerchat.org ever stops working, it is the key that can open your account there, with the same address and balances. Messages kept only in this browser do not move with it.', { domain })}
      </p>
      {error ? <p role="alert" className="mt-3 rounded-2xl bg-[#fff4f2] px-4 py-3 text-[13px] text-[#8a2a17]">{error}</p> : null}
      {supported === false ? (
        <p className="mt-3 rounded-2xl bg-[#f6f7f9] px-4 py-3 text-[13px] leading-[1.5] text-[#4a505c]">{t('This browser cannot create a passkey for a second domain. Try an up-to-date Chrome or Safari.')}</p>
      ) : step !== 'done' ? (
        <button type="button" onClick={() => void run()} disabled={busy || supported !== true} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0b0d12] text-[15px] font-semibold text-white active:scale-[0.99] disabled:opacity-60">
          {busy || supported === null ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : null}
          {step === 'confirm' ? t('1 of 3: confirm with your current passkey') : step === 'create' ? t('2 of 3: create the backup passkey') : t('3 of 3: test it and finish')}
        </button>
      ) : null}
    </section>
  );
}
