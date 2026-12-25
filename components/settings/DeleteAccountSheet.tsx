'use client';
/**
 * Delete account (design 020). Says what goes, what stays and why, then asks the person to type
 * DELETE. The server deletes first (DELETE /api/user/account, lib/account/deletion.ts); only if it
 * succeeds does this device wipe its own copy and sign out, so a failure never leaves a half-deleted
 * account. Used in Settings and on the public page /account/delete.
 */
import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { DELETE_CONFIRMATION } from '@/lib/account/deletion';
import { requestAccountDeletion } from '@/lib/account/request-deletion';

/** What goes and what stays. The public page shows it before anybody presses anything: Google Play asks for that. */
export const DeletedAndKept: React.FC = () => {
  const tr = useT();
  return (
    <ul className="text-[14px] text-[#626554] mb-4 leading-relaxed list-disc pl-5 space-y-1.5">
      <li>{tr("We delete your profile, settings, contacts, the people you blocked, your stories, your community posts, the messages our server holds for you and your key backups.")}</li>
      <li>{tr("A community you own passes to its longest-serving admin or member. If you are alone in it, it is deleted.")}</li>
      <li>{tr("We keep two keyed fingerprints of your passport check, so the same person cannot open a second account. They hold no name or document number.")}</li>
      <li>{tr("We also keep, without your address, the reports you filed and your support tickets about abuse or a child at risk. A suspension is kept too.")}</li>
      <li>{tr("We cannot delete messages already on other people's devices or on the XMTP network, or transactions on a blockchain.")}</li>
      <li>{tr("Move any funds out of your private wallet first. We also delete the key backups that let another device open it.")}</li>
    </ul>
  );
};

export const DeleteAccountSheet: React.FC<{
  onClose: () => void;
  /** Runs only after the server deleted the account: wipe this device and sign out. */
  onDeleted: () => Promise<void>;
  /** False where the page already shows the list. */
  showList?: boolean;
}> = ({ onClose, onDeleted, showList = true }) => {
  const tr = useT();
  const [typed, setTyped] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toUpperCase() === DELETE_CONFIRMATION && !working;

  const confirm = async () => {
    setWorking(true);
    setError(null);
    const outcome = await requestAccountDeletion();
    if (outcome === 'deleted') {
      await onDeleted();
      return;
    }
    setWorking(false);
    setError(
      outcome === 'signed_out' ? tr("Sign in again to delete your account.")
        : outcome === 'rate_limited' ? tr("Too many attempts. Try again in an hour.")
          : tr("Your account could not be deleted. Nothing was changed. Try again."),
    );
  };

  return (
    <div className="px-6 pb-6" data-testid="delete-account-sheet">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center">
          <AlertTriangle size={22} className="text-[#c0362c]" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-[18px] font-semibold text-[#141900]">{tr("Delete account")}</h3>
          <p className="text-[13px] text-[#c0362c] font-semibold">{tr("This cannot be undone")}</p>
        </div>
      </div>
      {showList && <DeletedAndKept />}
      <label className="block text-[13px] text-[#292E17] mb-2 font-semibold" htmlFor="delete-account-confirm">
        {tr("Type {0} to confirm:", { 0: <span className="font-semibold text-red-600">{tr("DELETE")}</span> })}
      </label>
      <input
        id="delete-account-confirm"
        type="text"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder={tr("DELETE")}
        className="w-full lg-card rounded-2xl px-4 py-3 text-[15px] font-semibold text-[#141900] outline-none focus:ring-2 focus:ring-red-400 mb-3"
        autoCapitalize="characters"
        autoComplete="off"
      />
      {error && <p className="text-[13px] text-[#c0362c] mb-3" role="alert">{error}</p>}
      <button
        type="button"
        disabled={!ready}
        onClick={confirm}
        className={`w-full min-h-[48px] py-4 rounded-2xl text-white font-semibold text-[16px] bg-[#c0362c] ${ready ? '' : 'opacity-30 cursor-not-allowed'}`}
      >
        {working ? tr("Deleting…") : tr("Delete my account")}
      </button>
      <button type="button" onClick={onClose} disabled={working} className="w-full min-h-[44px] py-3 mt-2 text-[#626554] font-semibold text-[16px]">
        {tr("Cancel")}
      </button>
    </div>
  );
};
