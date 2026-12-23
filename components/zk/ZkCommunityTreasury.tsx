'use client';

import { isZkEnabled, isZkMainnet } from '@/lib/features/zk';

import React, { useEffect, useState } from 'react';
import { Landmark, Link2 } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { AztecFeeBadge } from '@/components/zk/AztecFeeBadge';

// ─── Props ───────────────────────────────────────────────────────────────────

interface ZkCommunityTreasuryProps {
  communityId: string;
  communityName: string;
  isAdmin?: boolean;
  currentUserAddress?: string;
  /** Opens Governance with a treasury proposal drafted (Manage passes it through Analytics). */
}

const AZTEC_ADDRESS = /^0x[0-9a-fA-F]{64}$/;
const linkKey = (communityId: string) => `hl_community_treasury_link_v1_${communityId}`;

// ─── Main Component ──────────────────────────────────────────────────────────

/**
 * The community treasury has no contract on any network yet, so this panel says so and shows no
 * balance and no placeholder figure. What it does offer:
 * - the fee rail and network this build uses (AztecFeeBadge);
 * - the cUSDC limitation that matters for a treasury (audit item A-02);
 * - linking, on this device only, the address of a treasury or multisig contract the community
 *   deployed itself, to inspect on a node; Ledger Chat reads no balance from it;
 * - drafting a treasury proposal in Governance, so spending is decided by a member vote first.
 */
function ZkCommunityTreasuryInner({ communityId, communityName, isAdmin }: ZkCommunityTreasuryProps) {
  const t = useT();
  const [linked, setLinked] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    try { setLinked(window.localStorage.getItem(linkKey(communityId))); } catch { setLinked(null); }
  }, [communityId]);
  const valid = AZTEC_ADDRESS.test(draft.trim());
  const save = () => {
    if (!valid) return;
    try { window.localStorage.setItem(linkKey(communityId), draft.trim().toLowerCase()); } catch { /* this device only */ }
    setLinked(draft.trim().toLowerCase()); setEditing(false); setDraft('');
  };
  const unlink = () => {
    try { window.localStorage.removeItem(linkKey(communityId)); } catch { /* this device only */ }
    setLinked(null);
  };

  return (
    <section className="bg-white rounded-2xl border border-[#E8E8E6]">
      <header className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-[#E8E8E6]">
        <Landmark size={18} strokeWidth={1.5} className="text-[#141900] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#141900]">{t("Treasury")}</h2>
          <p className="text-[13px] text-[#626554] truncate">{communityName} · {isZkMainnet ? t('Aztec Alpha') : t('Aztec test network')}</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] font-medium text-[#4b4f3b]">
          {t("{0}Not deployed", { 0: <span className="w-1.5 h-1.5 rounded-full bg-[#93958A]" aria-hidden /> })}</span>
      </header>
      <div className="px-5 py-5 space-y-4">
        <p className="text-[13px] leading-relaxed text-[#4b4f3b] max-w-prose">
          {t("No community treasury contract is deployed on Aztec Alpha or on the test network. This community holds no funds through Ledger Chat. Balances will appear here only after a treasury contract is deployed and recorded with its transaction hash.")}
        </p>
        <AztecFeeBadge explain />
        <p className="text-[12.5px] leading-snug text-[#4b4f3b] border-l-2 border-[#d3d4ce] pl-3 max-w-prose">
          {t('cUSDC uses the AIP-20 token, which moves private funds with transfer_private_to_private. Escrows and payment streams need transfer_in_private, so they cannot hold cUSDC until their contracts are updated for it.')}
        </p>

        <div className="rounded-xl border border-[#E8E8E6] p-4 space-y-2">
          <p className="text-[13px] font-semibold text-[#141900] flex items-center gap-1.5"><Link2 size={14} aria-hidden="true" />{t('Treasury contract')}</p>
          {linked && !editing ? (
            <>
              <p className="font-mono text-[12px] break-all text-[#141900]">{linked}</p>
              <p className="text-[12.5px] text-[#4b4f3b]">{t('Contract linked on this device. Ledger Chat does not read its balance: inspect it on an Aztec node or explorer.')}</p>
              {isAdmin && <button type="button" onClick={unlink} className="min-h-[44px] px-3 rounded-xl text-[13px] font-medium text-[#c0362c] hover:bg-[#fdeeec]">{t('Unlink')}</button>}
            </>
          ) : isAdmin ? (
            <>
              <p className="text-[12.5px] text-[#4b4f3b]">{t('If the community deployed its own treasury or multisig contract, link its Aztec address to keep it at hand. Only this device remembers it.')}</p>
              <div className="flex flex-wrap gap-2">
                <input value={draft} onChange={(e) => { setDraft(e.target.value); setEditing(true); }} placeholder={t('Aztec contract address')} aria-label={t('Aztec contract address')} spellCheck={false}
                  className="flex-1 min-w-[220px] min-h-[44px] rounded-xl border border-[#d3d4ce] px-3 font-mono text-[12.5px] outline-none focus:border-[#141900]" />
                <button type="button" disabled={!valid} onClick={save} className="lg-ink min-h-[44px] px-4 rounded-xl bg-[#141900] text-white text-[13px] font-medium disabled:opacity-40">{t('Link')}</button>
              </div>
              {draft && !valid && <p className="text-[12px] text-[#c0362c]" role="alert">{t('An Aztec address is 0x followed by 64 hexadecimal characters.')}</p>}
            </>
          ) : (
            <p className="text-[12.5px] text-[#4b4f3b]">{t('No treasury contract linked.')}</p>
          )}
        </div>

        <p className="text-[12px] text-[#626554]">{t('Private swaps (Nemi) are in your wallet: open the private wallet from your profile.')}</p>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
          <dt className="text-[#626554]">{t("Community ID")}</dt>
          <dd className="font-mono text-[12px] text-[#141900] break-all">{communityId}</dd>
        </dl>
      </div>
    </section>
  );
}

// The flag check lives here, not inside ZkCommunityTreasuryInner: an early return before
// hooks breaks the rules of hooks (react-hooks/rules-of-hooks).
export function ZkCommunityTreasury(props: Parameters<typeof ZkCommunityTreasuryInner>[0]) {
  if (!isZkEnabled) return null;
  return <ZkCommunityTreasuryInner {...props} />;
}
