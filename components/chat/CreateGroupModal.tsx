'use client';

import React, { useState, useCallback } from 'react';
import { createSecureGroup } from '@/lib/xmtp/groups';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Lock, Globe, Check, X, UserPlus } from 'lucide-react';
import type { Client } from '@xmtp/browser-sdk';
import { useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import hs from './sheets/HumanSheet.module.css';

interface CreateGroupModalProps {
  client: Client;
  myAddress: string;
  onClose: () => void;
  onGroupCreated: (groupId: string, groupName: string) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  client,
  myAddress,
  onClose,
  onGroupCreated,
}) => {
  const t = useT();
  // ── Wizard state ──────────────────────────────────────────────────────────
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [memberInput, setMemberInput] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  const isValidEthAddress = (addr: string) => /^0x[a-fA-F0-9]{40}$/.test(addr);

  const [checking, setChecking] = useState(false);

  const handleAddMember = useCallback(async () => {
    const addr = memberInput.trim().toLowerCase();
    if (!isValidEthAddress(addr) && !isValidEthAddress(memberInput.trim())) {
      toast.error(t("Invalid Ethereum address format."));
      return;
    }
    if (addr === myAddress.toLowerCase()) {
      toast.error(t("You are already included as the group creator."));
      return;
    }
    if (members.map(m => m.toLowerCase()).includes(addr)) {
      toast.error(t("This address has already been added."));
      return;
    }
    if (members.length >= 99) {
      toast.error(t("Maximum group size is 100 members."));
      return;
    }
    // Settings → Privacy → Groups of that person: Everybody, My contacts or Nobody (6 Dec 2026).
    // The server answers for this caller only (app/api/user/privacy/invite).
    setChecking(true);
    try {
      const r = await fetch(`/api/user/privacy/invite?address=${encodeURIComponent(addr)}`, { credentials: 'include', cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j?.allowed === false) {
          toast.error(j.audience === 'nobody' ? t("This person does not accept group invites.") : t("This person accepts group invites only from their contacts."));
          return;
        }
      } else {
        // Unknown means no: never add someone whose choice could not be read.
        toast.error(t("Could not check this person's group privacy. Try again."));
        return;
      }
    } catch {
      toast.error(t("Could not check this person's group privacy. Try again."));
      return;
    } finally {
      setChecking(false);
    }
    setMembers(prev => [...prev, memberInput.trim()]);
    setMemberInput('');
  }, [memberInput, members, myAddress, t]);

  const handleRemoveMember = (addr: string) => {
    setMembers(prev => prev.filter(m => m !== addr));
  };

  const handleCreate = async () => {
    if (!groupName.trim()) { toast.error(t("Please enter a group name.")); return; }
    if (members.length < 1) { toast.error(t("Please add at least 1 member.")); return; }
    setIsCreating(true);
    try {
      const groupId = await createSecureGroup(client, members, groupName.trim(), description.trim());
      toast.success(t("Group \"{groupName}\" created successfully!", { groupName }));
      onGroupCreated(groupId, groupName.trim());
      onClose();
    } catch (err: any) {
      console.error('[CreateGroup] Error:', err);
      toast.error(err?.message || t("Failed to create group. Please try again."));
    } finally {
      setIsCreating(false);
    }
  };

  const canProceedStep1 = groupName.trim().length > 0;
  const canProceedStep3 = members.length >= 1;

  return (
    <div className={hs.scrim} onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ng-title"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        className={hs.sheet}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Header: same language as /connect and the ZKPassport verification ── */}
        <div className={hs.head}>
          <p className={hs.eyebrow}>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep(s => (s - 1) as 1 | 2 | 3)}
                aria-label={t("Go back to previous step")}
                style={{ display: 'inline-flex', alignItems: 'center', border: 0, background: 'none', padding: 0, marginRight: 2, color: 'inherit', cursor: 'pointer' }}
              >
                <ChevronLeft size={16} />
              </button>
            )}
            <span className={hs.eyebrowDot} aria-hidden="true" />
            {t("Step {step} of 3", { step })}
          </p>
          <h2 id="ng-title" className={hs.title}>{t("New Group")}</h2>
          <p className={hs.subtitle}>
            {step === 1 ? t("Name it so members know where they are.") : step === 2 ? t("Choose who can join.") : t("Add the people. Verified humans carry the gold tick.")}
          </p>
          <button type="button" onClick={onClose} className={hs.close} aria-label={t("Close")}>
            <X size={18} />
          </button>
          <div className={hs.steps} aria-hidden="true">
            {[1, 2, 3].map(n => <div key={n} className={`${hs.step} ${n <= step ? hs.stepOn : ''}`} />)}
          </div>
        </div>

        {/* ── Step content ── */}
        <div className={hs.body}>
          <AnimatePresence mode="wait">
            {/* ─── STEP 1: Name + Description ─────────────────────────────── */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                style={{ padding: '6px 8px 8px' }}
              >
                <div className={hs.glyph} aria-hidden="true">
                  <span style={{ fontFamily: 'var(--hl-font-display, Georgia, serif)', fontSize: 30, lineHeight: 1 }}>
                    {groupName.trim().slice(0, 1).toUpperCase() || '#'}
                  </span>
                </div>
                <label htmlFor="ng-name" className={hs.fieldLabel}>{t("Group name")}</label>
                <input
                  id="ng-name"
                  type="text"
                  autoFocus
                  maxLength={64}
                  placeholder={t("e.g. Executive Committee, Family, Core Team...")}
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && canProceedStep1 && setStep(2)}
                  className={hs.input}
                />
                <label htmlFor="ng-desc" className={hs.fieldLabel}>{t("Description (optional)")}</label>
                <textarea
                  id="ng-desc"
                  maxLength={128}
                  placeholder={t("What is this group about?")}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className={hs.textarea}
                />
              </motion.div>
            )}

            {/* ─── STEP 2: Privacy ─────────────────────────────────────────── */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="px-5 py-6 space-y-4"
              >
                <div className="text-center pb-2">
                  <h3 className="text-[18px] font-semibold text-[#15171c]">{t("Who can join?")}</h3>
                  <p className="text-[13px] text-[#727a88] mt-1">{t("You can change this anytime in group settings")}</p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      id: true,
                      title: t("Private"),
                      subtitle: t("Members must be invited by an admin or receive an invite link. Recommended for friends, family, and teams."),
                    },
                    {
                      id: false,
                      title: t("Public"),
                      subtitle: t("Anyone can discover and join this group without prior approval."),
                    },
                  ].map(option => (
                    <button
                      key={String(option.id)}
                      type="button"
                      onClick={() => setIsPrivate(option.id)}
                      className={`w-full flex items-start justify-between p-4 rounded-2xl border-2 text-left transition-all ${
                        isPrivate === option.id
                          ? 'border-[#15171c] bg-white shadow-sm'
                          : 'border-transparent bg-white hover:border-black/10'
                      }`}
                    >
                      <div className="flex-1 pr-3">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[15px] font-semibold text-[#15171c]">{t(option.title)}</p>
                          {isPrivate === option.id && <span className="text-[11px] font-bold text-[#15171c] tracking-wider uppercase">{t("Active")}</span>}
                        </div>
                        <p className="text-[13px] text-[#727a88] leading-snug">{t(option.subtitle)}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* ─── STEP 3: Members + Create ─────────────────────────────────── */}
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="px-5 py-6 space-y-5"
              >
                <div className="text-center pb-2">
                  <h3 className="text-[18px] font-semibold text-[#15171c]">{t("Add Members")}</h3>
                  <p className="text-[13px] text-[#727a88] mt-1">{t("Enter member wallet addresses or identifiers")}</p>
                </div>

                {/* Add member input */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#727a88] mb-1.5 px-1">{t("Wallet Address (0x...)")}</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="0x..."
                      value={memberInput}
                      onChange={e => setMemberInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !checking) void handleAddMember(); }}
                      className="flex-1 px-4 py-3.5 bg-white rounded-2xl border border-black/[0.08] text-[13px] tabular-nums text-[#15171c] outline-none focus:ring-2 focus:ring-black/20 transition-all placeholder:text-[#c0c5cf]"
                    />
                    <button
                      type="button"
                      onClick={handleAddMember}
                      disabled={checking}
                      aria-busy={checking || undefined}
                      className="px-5 py-3 bg-[#15171c] lg-ink text-white text-[13px] font-semibold rounded-2xl hover:bg-black transition-colors shrink-0 disabled:opacity-60"
                    >
                      {t("Add")}
                    </button>
                  </div>
                </div>

                {/* Members list */}
                {members.length > 0 && (
                  <div>
                    <p className="text-[12px] font-semibold text-[#727a88] mb-2 px-1">
                      {members.length} {members.length === 1 ? t("member added") : t("members added")}
                    </p>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {members.map(addr => (
                        <div key={addr} className="flex items-center justify-between px-4 py-3 bg-white rounded-2xl border border-black/[0.05]">
                          <span className="text-[13px] tabular-nums text-[#15171c] font-medium inline-flex items-center gap-1">{addr.slice(0, 10)}…{addr.slice(-6)}<GoldTickFor address={addr} size={13} /></span>
                          <button onClick={() => handleRemoveMember(addr)} className="text-[#d93036] hover:text-red-700 text-[12px] font-semibold transition-colors ml-3">
                            {t("Remove")}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Summary */}
                <div className="bg-white rounded-2xl p-4 border border-black/[0.05] space-y-2">
                  <p className="text-[11px] font-semibold text-[#727a88] uppercase tracking-wider">{t("Group Summary")}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] text-[#727a88]">{t("Name")}</span>
                    <span className="text-[14px] font-semibold text-[#15171c]">{groupName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] text-[#727a88]">{t("Visibility")}</span>
                    <span className="text-[14px] font-semibold text-[#15171c]">{isPrivate ? t("Private") : t("Public")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] text-[#727a88]">{t("Total Members")}</span>
                    <span className="text-[14px] font-semibold text-[#15171c]">{t("{value} (including you)", { value: members.length + 1 })}</span>
                  </div>
                </div>

                {/* Security notice (Pure Typography) */}
                <div className="px-4 py-3 bg-black/[0.03] rounded-2xl">
                  <p className="text-[12px] text-[#727a88] leading-relaxed">
                    {t("{0} Messages are protected with XMTP's MLS cryptographic protocol. Removed members immediately lose decryption capability.", { 0: <strong className="text-[#15171c]">{t("End-to-End Encrypted:")}</strong> })}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Footer CTA ── */}
        <div className={hs.foot}>
          {step < 3 ? (
            <button
              type="button"
              disabled={step === 1 && !canProceedStep1}
              onClick={() => setStep(s => (s + 1) as 1 | 2 | 3)}
              className={`${hs.primary} ${hs.block}`}
            >
              {t("Continue")}
            </button>
          ) : (
            <button
              type="button"
              disabled={isCreating || !canProceedStep3}
              onClick={handleCreate}
              className={`${hs.primary} ${hs.block}`}
            >
              {isCreating ? (
                <>
                  <span className={hs.spinner} aria-hidden="true" />
                  {t("Creating group…")}
                </>
              ) : (
                t("Create Group ({value} members)", { value: members.length + 1 })
              )}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
