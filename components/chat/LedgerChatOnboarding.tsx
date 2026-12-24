'use client';

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, Camera, ChevronRight, Check, MapPin, AtSign, User, Shield, Bell, Lock, Globe, Key } from 'lucide-react';
import { useLedgerSettings } from '@/lib/hooks/useLedgerSettings';
import { pinLockEnabled } from '@/lib/auth/pin-lock';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';
import { AVATAR_RADIUS } from '@/components/chat/UserAvatar';
import { downscaleAvatar } from '@/lib/chat/profileSync';
import { LanguagePicker } from '@/components/i18n/LanguagePicker';
import { shownOnboardingStep } from '@/lib/onboarding/steps';

interface OnboardingProps {
  address: string;
  onComplete: () => void;
}

const COUNTRIES = [
  "Global (Earth)", "United States", "United Kingdom", "Spain", "Mexico",
  "Argentina", "Colombia", "Brazil", "France", "Germany", "Japan", "South Korea",
  "Canada", "Australia", "India", "China", "Italy", "Netherlands", "Switzerland",
  "Sweden", "Norway", "Denmark", "Finland", "Russia", "South Africa", "Nigeria",
  "Egypt", "Kenya", "Saudi Arabia", "United Arab Emirates", "Turkey", "Israel",
  "Singapore", "Malaysia", "Indonesia", "Vietnam", "Thailand", "Philippines",
  "New Zealand", "Chile", "Peru", "Venezuela", "Ecuador", "Bolivia", "Paraguay",
  "Uruguay", "Poland", "Ukraine", "Romania", "Greece", "Portugal", "Ireland"
];

export function LedgerChatOnboarding({ address, onComplete }: OnboardingProps) {
  const t = useT();
  const inPlayApp = usePlayEdition();
  const { updateBatch, isLoaded } = useLedgerSettings(address);
  const [step, setStep] = useState(1);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState('');
  const [country, setCountry] = useState('Global (Earth)');
  const [bio, setBio] = useState('');
  const [pin, setPin] = useState('');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [privacyLastSeen, setPrivacyLastSeen] = useState<'everybody' | 'contacts' | 'nobody'>('everybody');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isLoaded) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await downscaleAvatar(file, 256);
      setAvatar(dataUrl);
    } catch {}
  };

  const handleNext = () => {
    if (step === 1) {
      setStep(2);
    } else if (step === 2 && username.trim().length >= 3) {
      let finalUsername = username.trim();
      if (!finalUsername.startsWith('@')) finalUsername = '@' + finalUsername;
      setUsername(finalUsername);
      setStep(3);
    } else if (step === 3) {
      // If PIN is already configured in storage / TuringShieldGate, advance directly to final confirmation
      if (!pinLockEnabled() || (typeof window !== 'undefined' && (localStorage.getItem('ledger_pin_configured') === 'true' || sessionStorage.getItem('__enclave_clearance_v2__') === 'granted'))) {
        setStep(5);
      } else {
        setStep(4);
      }
    } else if (step === 4 && pin.length === 6) {
      setStep(5);
    }
  };

  const handleFinish = async () => {
    setIsSubmitting(true);
    let finalUsername = username.trim();
    if (!finalUsername.startsWith('@')) finalUsername = '@' + finalUsername;

    await updateBatch({
      displayName: displayName.trim() || finalUsername,
      username: finalUsername,
      avatar_url: avatar,
      bio: bio.trim() || `From ${country}`,
      privacy_last_seen: privacyLastSeen,
      notification_sound: notificationsEnabled,
    });

    if (pin.length === 6) {
      try {
        const pinRes = await fetch('/api/auth/enclave-pin', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newPin: pin }),
          credentials: 'include',
        });
        if (pinRes.ok) {
          const pinData = await pinRes.json().catch(() => ({}));
          if (pinData.clearanceToken && pinData.clearanceTs && typeof window !== 'undefined') {
            const token = pinData.clearanceToken as string;
            const ts = pinData.clearanceTs as number;
            const combined = `${token}:${ts}:ledger_enclave`;
            const enc = new TextEncoder();
            const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(combined));
            const hashArr = Array.from(new Uint8Array(hashBuf));
            const fingerprint = hashArr.map(b => b.toString(16).padStart(2, '0')).join('');
            sessionStorage.setItem('enclave_clearance_token', token);
            sessionStorage.setItem('enclave_clearance_ts', String(ts));
            sessionStorage.setItem('enclave_clearance_fp', fingerprint);
          }
        }
      } catch {}
    }

    try {
      await fetch('/api/user/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          walletAddress: address,
          displayName: displayName.trim(),
          chatName: finalUsername.replace('@', ''),
          bio: bio.trim() || `From ${country}`,
          avatarUrl: avatar || undefined,
        }),
      });
    } catch {}

    // Persist avatar and permanent onboarding clearance so it never asks again
    if (typeof window !== 'undefined') {
      if (avatar) {
        try { localStorage.setItem('ledger_avatar', avatar); } catch {}
        // Notify the app that avatar changed
        window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: avatar } }));
      }
      try {
        localStorage.setItem(`ledger_onboarded_${address}`, 'true');
        if (address) localStorage.setItem(`ledger_onboarded_${address.toLowerCase()}`, 'true');
        localStorage.setItem('ledger_onboarded_global', 'true');
        localStorage.setItem('ledger_account_already_created', 'true');
        localStorage.setItem('ledger_pin_configured', 'true');
      } catch {}
    }

    // Request notification permission if the user opted in
    if (notificationsEnabled && typeof window !== 'undefined' && 'Notification' in window) {
      try { await Notification.requestPermission(); } catch {}
    }

    setIsSubmitting(false);
    onComplete();
  };

  const totalSteps = pinLockEnabled() ? 5 : 4;
  // Step 4 (the PIN) is skipped when there is no PIN lock: the last step is then "4 of 4", not "5 of 4".
  const shownStep = shownOnboardingStep(step, totalSteps);

  const fadeVariants: any = {
    // Opacity and position only (11 Dec 2026): an animated blur repainted the whole step on every frame.
    // 160 ms in, 120 ms out (NORMA §7), in answer to the person tapping Continue.
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } },
    exit: { opacity: 0, y: -8, transition: { duration: 0.12, ease: [0.7, 0, 0.84, 0] } }
  };

  return (
    <div className="fixed inset-0 z-[999999] lg-canvas text-[#141900] overflow-y-auto font-sans flex flex-col selection:bg-[#f2ede4]">
      <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col relative px-6 py-12 md:px-12 md:py-20 justify-center">
        
        {/* Progress (design 001): the product, "Step n of N" in words, and one ink bar per step. */}
        <div className="absolute top-6 left-6 right-6 md:left-12 md:right-12 flex flex-col gap-2" data-testid="onboarding-progress">
          <div className="flex items-center justify-between gap-3">
            <span className="ld-meta" style={{ color: 'var(--ld-ink)', fontWeight: 600 }}>Ledger Chat</span>
            <span className="ld-meta" data-testid="onboarding-step">{t("Step {n} of {total}", { n: shownStep, total: totalSteps })}</span>
          </div>
          <div className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <div key={i} className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: 'var(--ld-line)' }}>
                <motion.div
                  initial={false}
                  animate={{ scaleX: i + 1 <= step ? 1 : 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  style={{ transformOrigin: '0 50%', background: 'var(--ld-ink)' }}
                  className="h-full w-full"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="relative w-full h-full flex items-center justify-center min-h-[500px]">
          <AnimatePresence mode="wait">
            
            {/* STEP 1 — Welcome (design 001): three things worth knowing, the language (022), one action. */}
            {step === 1 && (
              <motion.div
                key="step1"
                variants={fadeVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-md mx-auto flex flex-col gap-6 text-left"
                data-testid="onboarding-welcome"
              >
                <div>
                  <h1 className="ld-display">{inPlayApp ? t("Private messages and calls") : t("Private messages and payments in one app")}</h1>
                  <p className="ld-body" style={{ color: 'var(--ld-text-2)', marginTop: 8 }}>{t("Three things worth knowing before you start.")}</p>
                </div>

                <div className="ld-card">
                  <div className="ld-row" style={{ alignItems: 'flex-start' }}>
                    <span className="ld-row__icon" aria-hidden="true"><Lock size={20} strokeWidth={1.9} /></span>
                    <span className="ld-row__text">
                      <span className="ld-body" style={{ display: 'block', fontWeight: 600 }}>{t("Only the people in the chat read it")}</span>
                      {/* lib/privacy/defaults.ts: previews are off by default; when on, their text passes through /api/push/send. */}
                      <span className="ld-small" style={{ display: 'block', color: 'var(--ld-text-2)' }}>{t("Messages are encrypted on your device and we cannot read them. If you turn on notification previews, their text passes through our server.")}</span>
                    </span>
                  </div>
                  <div className="ld-row" style={{ alignItems: 'flex-start' }}>
                    <span className="ld-row__icon" aria-hidden="true"><Shield size={20} strokeWidth={1.9} /></span>
                    <span className="ld-row__text">
                      <span className="ld-body" style={{ display: 'block', fontWeight: 600 }}>{t("Your account lives on your devices")}</span>
                      <span className="ld-small" style={{ display: 'block', color: 'var(--ld-text-2)' }}>{t("There is no password we could reset. You can add a backup passkey or another device in Settings → Linked devices.")}</span>
                    </span>
                  </div>
                  <div className="ld-row" style={{ alignItems: 'flex-start' }}>
                    <span className="ld-row__icon" aria-hidden="true"><AlertCircle size={20} strokeWidth={1.9} /></span>
                    <span className="ld-row__text">
                      <span className="ld-body" style={{ display: 'block', fontWeight: 600 }}>{t("It is a beta")}</span>
                      <span className="ld-small" style={{ display: 'block', color: 'var(--ld-text-2)' }}>{inPlayApp ? t("Some things will change, and some may fail. Tell us in Settings → Support and reports.") : t("Payments have limits during the beta, and the Aztec network is in its alpha.")}</span>
                    </span>
                  </div>
                </div>

                <LanguagePicker variant="start" account={address} />

                <button
                  type="button"
                  onClick={handleNext}
                  className="ld-btn ld-btn--primary"
                >
                  {t("Begin Setup")}
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </motion.div>
            )}

            {/* STEP 2 — Identity */}
            {step === 2 && (
              <motion.div
                key="step2"
                variants={fadeVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-sm mx-auto flex flex-col"
              >
                <div className="mb-8 text-center">
                  <div className="inline-flex items-center justify-center p-3 lg-recessed rounded-2xl mb-4 text-[#141900]">
                    <User size={24} />
                  </div>
                  <h2 className="text-3xl mb-2 font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("Your Identity")}</h2>
                  <p className="text-[15px] text-[#626554] font-medium">{t("How should the network recognize you?")}</p>
                </div>

                <div className="flex flex-col items-center mb-8">
                  <div
                    className={`w-24 h-24 flex flex-col items-center justify-center relative cursor-pointer transition overflow-hidden group ${avatar ? 'lg-recessed ring-1 ring-inset ring-black/[0.09]' : 'bg-black/5 border-2 border-dashed border-black/20 hover:border-[#141900] hover:bg-[#f2ede4]'}`}
                    style={{ borderRadius: AVATAR_RADIUS }}
                    onClick={() => fileRef.current?.click()}
                  >
                    {avatar ? (
                      <img src={avatar} alt={t("Avatar")} className="block w-full h-full object-cover object-center" />
                    ) : (
                      <>
                        <Camera size={28} className="text-[#626554] group-hover:text-[#141900] transition-colors mb-1" />
                        <span className="text-[12.5px] font-semibold text-[#626554] group-hover:text-[#141900]">{t("Upload")}</span>
                      </>
                    )}
                    <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handleFileChange} />
                  </div>
                </div>

                <div className="space-y-4 mb-8">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#626554] mb-1.5 pl-1">{t("Display Name")}</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t("Satoshi Nakamoto")}
                      className="w-full bg-white border border-black/10 focus:border-[#141900] focus:ring-4 focus:ring-[#141900]/15 rounded-xl py-3.5 px-4 text-[16px] font-medium text-black outline-none transition placeholder:text-[#626554] shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#626554] mb-1.5 pl-1">{t("Username")}</label>
                    <div className="relative">
                      <AtSign size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#626554]" />
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={t("satoshi")}
                        className="w-full bg-white border border-black/10 focus:border-[#141900] focus:ring-4 focus:ring-[#141900]/15 rounded-xl py-3.5 pl-11 pr-4 text-[16px] font-medium text-black outline-none transition placeholder:text-[#626554] shadow-sm"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleNext}
                  disabled={username.trim().length < 3}
                  className="w-full py-4 bg-[#141900] lg-ink disabled:bg-black/10 disabled:text-[#626554] active:scale-95 rounded-2xl text-white font-semibold text-[16px] flex items-center justify-center gap-2 transition shadow-lg shadow-black/5 disabled:shadow-none"
                >
                  {t("Continue")}{" "}<ChevronRight size={20} />
                </button>
              </motion.div>
            )}

            {/* STEP 3 — Location & Bio */}
            {step === 3 && (
              <motion.div
                key="step3"
                variants={fadeVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-sm mx-auto flex flex-col"
              >
                <div className="mb-8 text-center">
                  <div className="inline-flex items-center justify-center p-3 lg-recessed rounded-2xl mb-4 text-[#141900]">
                    <Globe size={24} />
                  </div>
                  <h2 className="text-3xl mb-2 font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("About You")}</h2>
                  <p className="text-[15px] text-[#626554] font-medium">{t("Add some context to your profile.")}</p>
                </div>

                <div className="space-y-6 mb-8">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#626554] mb-1.5 pl-1">{t("Region")}</label>
                    <div className="relative">
                      <MapPin size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#626554]" />
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="w-full bg-white border border-black/10 focus:border-[#141900] focus:ring-4 focus:ring-[#141900]/15 rounded-xl py-3.5 pl-11 pr-10 text-[16px] font-medium text-black outline-none transition appearance-none cursor-pointer shadow-sm"
                      >
                        {COUNTRIES.map(c => <option key={c} value={c}>{t(c)}</option>)}
                      </select>
                      <ChevronRight size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#626554] rotate-90 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-[#626554] mb-1.5 pl-1">{t("Bio")}</label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder={t("Building the future of finance...")}
                      rows={4}
                      className="w-full bg-white border border-black/10 focus:border-[#141900] focus:ring-4 focus:ring-[#141900]/15 rounded-xl p-4 text-[16px] font-medium text-black outline-none transition resize-none placeholder:text-[#626554] shadow-sm"
                    />
                  </div>
                </div>

                <button
                  onClick={handleNext}
                  className="w-full py-4 bg-black hover:bg-black/90 active:scale-95 rounded-2xl text-white font-semibold text-[16px] flex items-center justify-center gap-2 transition shadow-xl shadow-black/10"
                >
                  {t("Continue")}{" "}<ChevronRight size={20} />
                </button>
              </motion.div>
            )}

            {/* STEP 4 — Security Enclave */}
            {step === 4 && (
              <motion.div
                key="step4"
                variants={fadeVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-sm mx-auto flex flex-col"
              >
                <div className="mb-8 text-center">
                  <div className="inline-flex items-center justify-center p-3 lg-recessed rounded-2xl mb-4 text-[#141900]">
                    <Key size={24} />
                  </div>
                  <h2 className="text-3xl mb-2 font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("Vault Security")}</h2>
                  <p className="text-[15px] text-[#626554] font-medium">{t("Protect your keys with an enclave PIN.")}</p>
                </div>

                <div className="lg-sheet border border-black/5 rounded-3xl p-6 mb-8">
                  <label className="block text-center text-[12px] font-semibold text-[#626554] mb-6">
                    {t("Create 6-Digit PIN")}
                  </label>
                  
                  <div className="flex justify-center gap-3 mb-6 relative">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-12 h-14 rounded-xl flex items-center justify-center text-2xl font-semibold transition ${
                          pin.length > i ? 'bg-[#141900] lg-ink text-white shadow-lg shadow-black/5 scale-105' : 'bg-black/5 text-transparent'
                        }`}
                      >
                        {pin.length > i ? '•' : ''}
                      </div>
                    ))}
                    <input
                      type="password"
                      inputMode="numeric"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                      maxLength={6}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
                      autoFocus
                    />
                  </div>
                  
                  <p className="text-center text-[13px] text-[#626554] font-medium">
                    {t("This PIN locks your local encrypted database.")}
                  </p>
                </div>

                <div className="space-y-4 mb-8">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#626554] mb-1.5 pl-1">{t("Last Seen Privacy")}</label>
                    <div className="relative">
                      <select
                        value={privacyLastSeen}
                        onChange={(e) => setPrivacyLastSeen(e.target.value as any)}
                        className="w-full bg-white border border-black/10 focus:border-[#141900] focus:ring-4 focus:ring-[#141900]/15 rounded-xl py-3.5 pl-4 pr-10 text-[16px] font-medium text-black outline-none transition appearance-none cursor-pointer shadow-sm"
                      >
                        <option value="everybody">{t("Visible to Everybody")}</option>
                        <option value="contacts">{t("My Contacts Only")}</option>
                        <option value="nobody">{t("Nobody")}</option>
                      </select>
                      <ChevronRight size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#626554] rotate-90 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleNext}
                  disabled={pin.length !== 6}
                  className="w-full py-4 bg-[#141900] lg-ink hover:bg-[#141900] disabled:bg-black/10 disabled:text-[#626554] active:scale-95 rounded-2xl text-white font-semibold text-[16px] flex items-center justify-center gap-2 transition shadow-lg shadow-black/5 disabled:shadow-none"
                >
                  {t("Secure Account")}{" "}<ChevronRight size={20} />
                </button>
              </motion.div>
            )}

            {/* STEP 5 — Done */}
            {step === 5 && (
              <motion.div
                key="step5"
                variants={fadeVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-sm mx-auto flex flex-col items-center text-center"
              >
                <motion.div
                  initial={{ scale: 0, rotate: -45 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', damping: 28, stiffness: 260, delay: 0.1 }}
                  className="w-24 h-24 rounded-full bg-[#141900] flex items-center justify-center mb-6 shadow-2xl shadow-black/5"
                >
                  <Check size={40} className="text-white" strokeWidth={3} />
                </motion.div>

                <h2 className="text-4xl text-black mb-3 font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("You're in.")}</h2>
                <p className="text-[16px] text-[#626554] font-medium leading-relaxed mb-10">
                  {t("Your encrypted identity is secured and ready for the sovereign network.")}
                </p>

                <div className="w-full bg-white border border-black/10 rounded-2xl p-5 flex items-center justify-between mb-10 shadow-sm">
                  <div className="flex items-center gap-4">
                    <div className="icon-btn w-10 h-10 rounded-full bg-black/5 flex items-center justify-center">
                      <Bell size={18} className="text-black/60" />
                    </div>
                    <div className="text-left">
                      <p className="text-[15px] font-semibold text-black leading-tight">{t("Enable Notifications")}</p>
                      <p className="text-[13px] text-[#626554] mt-0.5">{t("Alerts for messages & calls")}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setNotificationsEnabled(!notificationsEnabled)}
                    className={`icon-btn w-14 h-8 rounded-full relative transition-colors duration-300 ${notificationsEnabled ? 'bg-[#141900]' : 'bg-black/15'}`}
                  >
                    <div className={`icon-btn w-6 h-6 rounded-full bg-white absolute top-1 transition-transform duration-300 shadow-sm ${notificationsEnabled ? 'translate-x-7' : 'translate-x-1'}`} />
                  </button>
                </div>

                <button
                  onClick={handleFinish}
                  disabled={isSubmitting}
                  className="w-full py-4 bg-black hover:bg-black/90 disabled:opacity-50 active:scale-95 rounded-2xl text-white font-semibold text-[16px] flex items-center justify-center gap-2 transition shadow-xl shadow-black/10"
                >
                  {/* Words, not a spinning icon: nothing loops (NORMA §7). */}
                  {isSubmitting ? (
                    <span role="status">{t("Saving…")}</span>
                  ) : (
                    t("Enter Ledger Chat")
                  )}
                </button>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}


