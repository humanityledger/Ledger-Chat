'use client';

/**
 * components/zk/wallet/SecurityCenter.tsx — the Security view of the private wallet.
 *
 * One list of facts about this account and this build, each with its real state. Nothing here is
 * a promise: a row is green only when the property holds right now in this browser (keys made
 * here, a second way in enrolled, address checks bound to this network, new value allowed by the
 * operator switch). What does not hold yet (no external audit, the fee payer is public) is said as
 * plainly, in the same list.
 */
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { networkLabel } from '@/lib/aztec/wallet/config';
import { currentValueMode, type ValueMode } from '@/lib/aztec/value-mode';
import { Card, CardHead, INK, INK_2, INK_3, OK } from './WalletUI';
import { usePasskeyRecords } from './PasskeyCard';
import { useT } from '@/lib/i18n/client';
import { oxideIsLive } from '@/lib/security/bn254';

type Tone = 'ok' | 'warn' | 'neutral';

function Row({ tone, title, value, detail }: { tone: Tone; title: string; value: string; detail: string }) {
  const t = useT();
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'warn' ? AlertTriangle : Circle;
  const color = tone === 'ok' ? OK : tone === 'warn' ? '#8f5b00' : '#93958a';
  return (
    <li className="flex gap-3 py-3.5 border-t border-[#f2ede4] first:border-t-0">
      <Icon size={19} strokeWidth={2} className="shrink-0 mt-[1px]" style={{ color }} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-semibold" style={{ color: INK }}>{title}</span>
          <span className="text-[13px] font-semibold text-right shrink-0" style={{ color: tone === 'warn' ? '#8f5b00' : INK_2 }}>
            <span className="sr-only">{tone === 'ok' ? t("In place: ") : tone === 'warn' ? t("Attention: ") : ''}</span>
            {value}
          </span>
        </div>
        <p className="mt-0.5 text-[13px] leading-snug" style={{ color: INK_3 }}>{detail}</p>
      </div>
    </li>
  );
}

export function SecurityCenter({ address, alpha, linkedComputer }: { address: string; alpha: boolean; linkedComputer?: boolean }) {
  const t = useT();
  const { records } = usePasskeyRecords(address);
  const [mode, setMode] = useState<{ mode: ValueMode; unconfirmed?: boolean; stale?: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    currentValueMode().then((m) => live && setMode(m), () => live && setMode({ mode: 'exits-only', unconfirmed: true }));
    return () => {
      live = false;
    };
  }, []);
  const passkeys = records?.length ?? 0;

  return (
    <Card label={t("Security")}>
      <CardHead title={t("Security")} sub={t("What protects this account right now, and what does not yet.")} />
      <ul className="px-5 pb-3" aria-label={t("Security of this account")}>
        <Row
          tone="ok"
          title={t("Keys")}
          value={t("Made on this device")}
          detail="Derived from your wallet signature in this browser. They never reach our server, and proofs are made here."
        />
        <Row
          tone={passkeys > 0 ? 'ok' : 'neutral'}
          title={t("Ways to open")}
          value={records === null ? '…' : passkeys > 0 ? t("Wallet + {passkeys} passkey{value}", { passkeys, value: passkeys === 1 ? '' : 's' }) : t("Ethereum wallet only")}
          detail={passkeys > 0 ? 'Any of them opens the same account. Remove a passkey you no longer control.' : 'Add a passkey below so losing your Ethereum wallet does not lose the account.'}
        />
        {linkedComputer && (
          <Row tone="ok" title={t("Signing")} value={t("Approved on your phone")} detail="This computer asks your phone for each signature; the phone shows what it signs." />
        )}
        <Row
          tone="ok"
          title={t("Address checks")}
          value={t("Bound to {value}", { value: alpha ? 'Aztec Alpha' : networkLabel() })}
          detail="A payment address verified in a chat is valid only on this network. A test-network proof cannot direct a real payment."
        />
        <Row
          tone={mode === null ? 'neutral' : mode.mode === 'open' ? 'ok' : 'warn'}
          title={t("New payments")}
          value={mode === null ? '…' : mode.mode === 'open' ? t("Allowed") : mode.stale ? t("Reload needed") : mode.unconfirmed ? t("Not confirmed") : t("Paused")}
          detail={
            mode?.stale
              ? 'This page runs an older version of Ledger Chat. Reload it to make new payments. Claims, refunds and withdrawals still work.'
              : mode?.mode === 'exits-only'
              ? 'Nothing new can go in right now. Claims, refunds and withdrawals of your own money still work.'
              : 'Checked again immediately before every new payment. If the check fails, nothing is sent.'
          }
        />
        <Row
          tone="warn"
          title={t("Network fee")}
          value={t("Paid publicly")}
          detail="Your account pays each fee in Fee Juice, which the network can see. Private fee payment comes next."
        />
        <Row
          tone="warn"
          title={t("Proofs (BN254)")}
          value={oxideIsLive() ? t("Proof + Oxide enclave") : t("Weakened")}
          detail={
            oxideIsLive()
              ? "Aztec's proofs use BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as insecure. Assets that Oxide supports also need its hardware enclave to agree. Details: ledgerchat.org/docs/bn254"
              : "Aztec's proofs use BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as insecure. Ledger Chat does not use Oxide, Aztec Labs' second check by a hardware enclave, yet. What it means for you: ledgerchat.org/docs/bn254"
          }
        />
        <Row
          tone="warn"
          title={t("External audit")}
          value={t("Not yet")}
          detail="Ledger Chat's own contracts (agreements, escrow, portal) are open source and tested in CI on every change. No independent firm has audited them yet. Use amounts you can afford to lose."
        />
      </ul>
    </Card>
  );
}
