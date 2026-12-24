'use client';

/**
 * components/chat/settings/NodeChoiceSheet.tsx — choose the Aztec node the private wallet talks to
 * (lib/aztec/wallet/node-choice.ts, alignment item R5).
 *
 * Design 218 (15 Dec 2026): two choices as a radio group (the public node, or your own with its
 * address), what the node sees, and one action. Saving does what it did before: setChosenNodeUrl or
 * clearing the choice. Not from the board: "Recommended" (the code only says the public node is the
 * default), "Check and save" (the address is checked when the wallet next opens, not on saving: the
 * action stays "Use this node") and "that IP never reaches us" (what the code guarantees is narrower:
 * with a chosen node there is no relay fallback). The rows for the network and the node in use stay
 * (NORMA §1.6). The reason a URL is refused is now translated (it was shown in English).
 */

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Eye, X } from 'lucide-react';
import { AZTEC_WALLET_CONFIG, networkLabel } from '@/lib/aztec/wallet/config';
import { chosenNodeUrl, nodeUrlProblem, setChosenNodeUrl } from '@/lib/aztec/wallet/node-choice';
import { LdRadioGroup } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

export type NodeChoice = 'public' | 'own';

/** What the one action of the sheet does for the choice and what is saved now. */
export function nodeChoiceAction(choice: NodeChoice, saved: string | null, typed: string): { label: 'Use this node' | 'Use the public node'; enabled: boolean } {
  if (choice === 'own') return { label: 'Use this node', enabled: !!typed.trim() && !nodeUrlProblem(typed) };
  return { label: 'Use the public node', enabled: saved !== null };
}

export function NodeChoiceSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [current, setCurrent] = useState<string | null>(() => chosenNodeUrl());
  const [choice, setChoice] = useState<NodeChoice>(() => (current ? 'own' : 'public'));
  const [value, setValue] = useState(current ?? '');
  const problem = value.trim() ? nodeUrlProblem(value) : null;
  const action = nodeChoiceAction(choice, current, value);

  const save = () => {
    try {
      const saved = setChosenNodeUrl(value);
      setCurrent(saved);
      toast.success(t("Saved. It is used the next time you open your private wallet."));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("Could not save."));
    }
  };
  const reset = () => {
    setChosenNodeUrl(null);
    setCurrent(null);
    setValue('');
    toast.success(t("Back to the public node."));
  };

  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="node-choice">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="ld-title">{t("Aztec node")}</h3>
          <p className="ld-meta !mt-1">{t("For the private wallet")}</p>
        </div>
        <button type="button" onClick={onClose} className="ld-icon-btn" aria-label={t("Close")} style={{ marginRight: -10, marginTop: -10 }}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <LdRadioGroup<NodeChoice>
        label={t("Node")}
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'public', label: t("Public node"), hint: t("The default") },
          { value: 'own', label: t("Your own node"), hint: t("Type its address") },
        ]}
      />
      {choice === 'own' && (
        <div>
          <label htmlFor="node-url" className="ld-label block !mb-1.5">{t("Node address")}</label>
          <input id="node-url" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={t("https://")} value={value} onChange={(e) => setValue(e.target.value)} className="w-full h-12 rounded-[10px] border px-4 font-mono text-[14px] outline-none" style={{ borderColor: 'var(--ld-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)' }} />
          {problem && <p role="alert" className="ld-meta !mt-2" style={{ color: 'var(--ld-danger)' }}>{t(problem)}</p>}
        </div>
      )}
      <dl className="ld-card m-0">
        <div className="ld-row" style={{ minHeight: 48 }}><dt className="ld-meta flex-1">{t("Network")}</dt><dd className="m-0 ld-body" style={{ fontWeight: 500 }}>{t(networkLabel())}</dd></div>
        <div className="ld-row" style={{ minHeight: 48 }}><dt className="ld-meta flex-1">{t("In use")}</dt><dd className="m-0 truncate font-mono text-[12.5px] min-w-0" style={{ color: 'var(--ld-ink)' }}>{current ?? t(AZTEC_WALLET_CONFIG.nodeUrl)}</dd></div>
      </dl>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Eye size={16} aria-hidden="true" /></span>
        <span>{t("The node your private wallet talks to sees your IP address and which notes your wallet looks for. It never sees your keys, amounts or recipients. If you run your own node, that stays with you.")}</span>
      </div>
      <p className="ld-small">{t("The wallet checks the node before using it: it must be on {networkLabel} and on the rollup this version of Ledger Chat supports, or the wallet refuses it. A node you choose is never replaced by our relay.", { networkLabel: t(networkLabel()) })}</p>
      <button type="button" className="ld-btn ld-btn--primary" disabled={!action.enabled} onClick={choice === 'own' ? save : reset}>
        {t(action.label)}
      </button>
    </div>
  );
}
