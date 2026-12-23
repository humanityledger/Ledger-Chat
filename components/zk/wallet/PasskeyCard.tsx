'use client';

/**
 * components/zk/wallet/PasskeyCard.tsx — passkeys of the private wallet (lib/aztec/wallet/passkey.ts).
 *
 *   PasskeyOpen        on the closed wallet, when this account has a passkey: open without the
 *                      Ethereum wallet.
 *   PasskeyCard        on the open wallet: the enrolled passkeys, Add (a short guided step),
 *                      Remove (confirmed inline), and what a passkey can and cannot do.
 *   usePasskeyRecords  the records of this account on this network (device first, then backup).
 */
import React, { useCallback, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { Fingerprint, KeyRound, Laptop, Smartphone, Trash2 } from 'lucide-react';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { humanError } from '@/lib/aztec/wallet/client';
import { MAX_PASSKEYS, type PasskeyRecord } from '@/lib/aztec/wallet/passkey';
import { Card, CardHead, FOCUS, INK, INK_2, INK_3, Notice, Pill, PrimaryButton, SecondaryButton, TextButton } from './WalletUI';
import { useT } from '@/lib/i18n/client';

const network = AZTEC_WALLET_CONFIG.network as 'testnet' | 'mainnet';

export function usePasskeyRecords(address: string) {
  const [records, setRecords] = useState<PasskeyRecord[] | null>(null);
  const reload = useCallback(async () => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return setRecords([]);
    try {
      const store = await import('@/lib/aztec/wallet/passkey-store');
      setRecords(await store.allRecords(address.toLowerCase(), network));
    } catch {
      setRecords([]);
    }
  }, [address]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { records, reload };
}

function passkeyMessage(err: unknown): string {
  const e = err as any;
  if (e?.name === 'PasskeyError') return e.code === 'CANCELLED' ? '' : String(e.message);
  return humanError(err);
}

function DeviceIcon({ label }: { label: string }) {
  const l = label.toLowerCase();
  const Icon = /iphone|android|phone|pixel|galaxy/.test(l) ? Smartphone : /mac|windows|laptop|pc|linux/.test(l) ? Laptop : /key|yubi|titan/.test(l) ? KeyRound : Fingerprint;
  return (
    <span className="w-10 h-10 rounded-full bg-[#f2ede4] border border-[#e8e8e6] grid place-items-center shrink-0" aria-hidden="true">
      <Icon size={18} strokeWidth={1.9} style={{ color: INK }} />
    </span>
  );
}

export function PasskeyOpen({ address, onOpen, disabled }: { address: string; onOpen: () => Promise<void>; disabled?: boolean }) {
  const t = useT();
  const { records } = usePasskeyRecords(address);
  const [busy, setBusy] = useState(false);
  if (!records?.length) return null;
  return (
    <div className="mt-3">
      <SecondaryButton
        disabled={disabled || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onOpen();
            toast.success(t("Private wallet open"));
          } catch (err) {
            const m = passkeyMessage(err);
            if (m) toast.error(t(m));
          } finally {
            setBusy(false);
          }
        }}
      >
        <span className="inline-flex items-center gap-2">
          <Fingerprint size={18} strokeWidth={2} aria-hidden="true" />
          {busy ? t("Waiting for your passkey") : t("Open with a passkey")}
        </span>
      </SecondaryButton>
      <p className="mt-2 text-center text-[12.5px]" style={{ color: INK_3 }}>
        {t("{value} can open this account without your Ethereum wallet.", { value: records.length === 1 ? t("One passkey") : t("{length} passkeys", { length: records.length }) })}</p>
    </div>
  );
}

export function PasskeyCard({ address, onEnroll, disabled }: { address: string; onEnroll: (label: string) => Promise<{ backedUp: boolean }>; disabled?: boolean }) {
  const t = useT();
  const { records, reload } = usePasskeyRecords(address);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const inputId = useId();
  const count = records?.length ?? 0;
  const full = count >= MAX_PASSKEYS;

  const add = async () => {
    setBusy(true);
    try {
      const { backedUp } = await onEnroll(label.trim() || defaultLabel());
      setLabel('');
      setAdding(false);
      await reload();
      toast.success(backedUp ? t("Passkey added") : t("Passkey added on this device. The backup could not be saved; add it again later to use it elsewhere."));
    } catch (err) {
      const m = passkeyMessage(err);
      if (m) toast.error(t(m));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: PasskeyRecord) => {
    setBusy(true);
    try {
      const store = await import('@/lib/aztec/wallet/passkey-store');
      await store.removeRecord(r.evm, r.network, r.credentialId);
      await reload();
      toast.success(t("Passkey removed. You can also delete it from your password manager."));
    } catch (err) {
      toast.error(t(humanError(err)));
    } finally {
      setConfirming(null);
      setBusy(false);
    }
  };

  return (
    <Card label={t("Passkeys")}>
      <CardHead
        title={t("Passkeys")}
        sub={t("Open this wallet with Face ID, Touch ID, Windows Hello or a security key.")}
        action={records ? <Pill tone={count ? 'ok' : 'neutral'}>{t("{count} of {MAX_PASSKEYS}", { count, MAX_PASSKEYS })}</Pill> : undefined}
      />
      <div className="px-5 pb-5">
        {records === null ? (
          <div className="mt-2 h-[60px] rounded-2xl bg-[#f9f3ea] animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label={t("Loading passkeys")} />
        ) : count === 0 ? (
          <div className="mt-2 rounded-2xl border border-dashed border-[#d3d4ce] px-4 py-4 flex items-center gap-3">
            <DeviceIcon label={t("passkey")} />
            <p className="text-[14px] leading-snug" style={{ color: INK_2 }}>
              {t("No passkey yet. Only your Ethereum wallet opens this account. A passkey gives you a second way in.")}
            </p>
          </div>
        ) : (
          <ul className="mt-1 -mx-1" aria-label={t("Enrolled passkeys")}>
            {records.map((r) => (
              <li key={r.credentialId} className="px-1 py-3 border-t border-[#f2ede4] first:border-t-0">
                {confirming === r.credentialId ? (
                  <div className="flex items-center gap-3" role="group" aria-label={t("Remove {label}?", { label: r.label })}>
                    <span className="flex-1 min-w-0 text-[14px] leading-snug" style={{ color: INK }}>{t("Remove {0}? It will no longer open this wallet.", { 0: <span className="font-semibold">{r.label}</span> })}</span>
                    <TextButton onClick={() => setConfirming(null)} disabled={busy}>{t("Cancel")}</TextButton>
                    <button
                      type="button"
                      onClick={() => void remove(r)}
                      disabled={busy}
                      className={`min-h-[40px] px-3 rounded-full text-[14px] font-semibold text-white bg-[#b42318] hover:bg-[#962018] disabled:opacity-40 ${FOCUS}`}
                    >
                      {t("Remove")}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <DeviceIcon label={r.label} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold truncate" style={{ color: INK }}>{r.label}</span>
                      <span className="block text-[13px]" style={{ color: INK_3 }}>{t("Added {toLocaleDateString}", { toLocaleDateString: new Date(r.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) })}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirming(r.credentialId)}
                      aria-label={t("Remove {label}", { label: r.label })}
                      className={`w-11 h-11 rounded-full grid place-items-center hover:bg-[#f9f3ea] ${FOCUS}`}
                    >
                      <Trash2 size={17} strokeWidth={1.9} style={{ color: INK_2 }} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {adding ? (
          <div className="mt-4 rounded-2xl border border-[#e8e8e6] bg-[#f9f3ea] p-4">
            <label className="block text-[14px] font-medium" style={{ color: INK_3 }} htmlFor={inputId}>
              {t("Name")}
            </label>
            <input
              id={inputId}
              value={label}
              onChange={(e) => setLabel(e.target.value.slice(0, 60))}
              placeholder={t(defaultLabel())}
              autoComplete="off"
              className="mt-1.5 w-full h-12 px-4 rounded-2xl border border-[#e8e8e6] bg-white text-[16px] focus:outline-none focus:border-[#141900]"
              style={{ color: INK }}
            />
            <ol className="mt-3 space-y-1.5 text-[13.5px] leading-snug" style={{ color: INK_2 }}>
              <li className="flex gap-2">{t("{0}Your Ethereum wallet signs once more, to confirm it is this account.", { 0: <span className="font-semibold tabular-nums" style={{ color: INK }}>1</span> })}</li>
              <li className="flex gap-2">{t("{0}Your device asks for Face ID, Touch ID, your PIN or your security key.", { 0: <span className="font-semibold tabular-nums" style={{ color: INK }}>2</span> })}</li>
            </ol>
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                disabled={busy}
                className={`min-h-[52px] px-5 rounded-2xl text-[16px] font-semibold border border-[#e8e8e6] bg-white hover:bg-[#f2ede4] disabled:opacity-40 ${FOCUS}`}
                style={{ color: INK }}
              >
                {t("Cancel")}
              </button>
              <PrimaryButton onClick={() => void add()} busy={busy} disabled={disabled}>
                {busy ? t("Waiting for your wallet") : t("Add passkey")}
              </PrimaryButton>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <SecondaryButton disabled={disabled || busy || full || records === null} onClick={() => setAdding(true)}>
              {full ? t("At most {MAX_PASSKEYS} passkeys", { MAX_PASSKEYS }) : t("Add a passkey")}
            </SecondaryButton>
          </div>
        )}

        <div className="mt-4">
          <Notice tone="warn">
            {t("A passkey can open this wallet and spend from it, exactly like your Ethereum wallet. Add passkeys only on devices you control.")}
          </Notice>
        </div>
        <dl className="mt-3 grid grid-cols-1 gap-2 text-[13px] leading-snug" style={{ color: INK_3 }}>
          <div>
            <dt className="inline font-semibold" style={{ color: INK_2 }}>{t("Where it lives.")}{" "}</dt>
            <dd className="inline">{t("The passkey stays in your device or password manager. Ledger Chat keeps only the account key encrypted by it, and cannot open that.")}</dd>
          </div>
          <div>
            <dt className="inline font-semibold" style={{ color: INK_2 }}>{t("Recovery.")}{" "}</dt>
            <dd className="inline">{t("Lose your Ethereum wallet and a passkey still opens the account. Lose both and nobody can open it, Ledger Chat included.")}</dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}

function defaultLabel() {
  if (typeof navigator === 'undefined') return 'Passkey';
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return 'iPhone passkey';
  if (/Mac/.test(ua)) return 'Mac passkey';
  if (/Android/.test(ua)) return 'Android passkey';
  if (/Windows/.test(ua)) return 'Windows passkey';
  return 'Passkey';
}
