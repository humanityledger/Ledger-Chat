"use client";
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Shield, BellOff, Trash2, Ban, EyeOff, FileText, Image as ImageIcon, Link2, Copy, CheckCircle2, AlertTriangle, UserCircle2 } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';

interface LedgerChatProfileProps {
  peerAddress: string;
  onClose: () => void;
  onClearChat: () => void;
  onBlockUser: () => void;
  getDisplayName: (addr: string) => string;
}

export function LedgerChatProfile({
  peerAddress,
  onClose,
  onClearChat,
  onBlockUser,
  getDisplayName
}: LedgerChatProfileProps) {
  const t = useT();
  const [activeTab, setActiveTab] = useState<'info' | 'media' | 'privacy'>('info');
  const [copied, setCopied] = useState(false);

  const displayName = getDisplayName(peerAddress);

  const handleCopy = () => {
    navigator.clipboard.writeText(peerAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', stiffness: 350, damping: 35 }}
      className="absolute inset-y-0 right-0 w-full sm:w-[400px] bg-white shadow-2xl z-[100] border-l border-black/10 flex flex-col"
    >
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-black/5 shrink-0 lg-recessed">
        <h2 className="text-[17px] font-semibold text-black">{t("Contact Info")}</h2>
        <button onClick={onClose} className="p-2 rounded-full hover:bg-black/5 transition-colors">
          <X size={20} className="text-black" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Avatar Section */}
        <div className="flex flex-col items-center py-8 border-b border-black/5">
          <div className="mb-4 flex items-center justify-center leading-none"><UserAvatar address={peerAddress} size={112} /></div>
          <h1 className="text-[24px] text-black font-display font-normal leading-[1.06] tracking-[-0.045em]">{displayName}</h1>
          
          <button 
            onClick={handleCopy}
            className="mt-2 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/5 hover:bg-black/10 transition-colors"
          >
            <span className="text-[13px] tabular-nums text-black/60">
              {peerAddress.slice(0, 8)}...{peerAddress.slice(-6)}
            </span>
            {copied ? <CheckCircle2 size={14} className="text-[#6f9400]" /> : <Copy size={14} className="text-[#626554]" />}
          </button>
        </div>

        {/* Action Row */}
        <div className="flex items-center justify-center gap-6 py-6 border-b border-black/5">
          <button className="flex flex-col items-center gap-2 group">
            <div className="w-12 h-12 rounded-full lg-tile flex items-center justify-center text-[#141900] group-hover:bg-[#f2ede4] transition-colors">
              <BellOff size={22} />
            </div>
            <span className="text-[12px] font-semibold text-black/60 group-hover:text-[#141900]">{t("Mute")}</span>
          </button>
          <button className="flex flex-col items-center gap-2 group">
            <div className="w-12 h-12 rounded-full bg-[#6f9400]/10 flex items-center justify-center text-[#6f9400] group-hover:bg-[#6f9400]/20 transition-colors">
              <UserCircle2 size={22} />
            </div>
            <span className="text-[12px] font-semibold text-black/60 group-hover:text-[#6f9400]">{t("Add")}</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center border-b border-black/5">
          {(['info', 'media', 'privacy'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-3 text-[13px] font-semibold relative ${activeTab === tab ? 'text-black' : 'text-[#626554] hover:text-black/60'}`}
            >
              {tab}
              {activeTab === tab && (
                <motion.div layoutId="profileTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-4">
          <AnimatePresence mode="wait">
            {activeTab === 'info' && (
              <motion.div
                key="info"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="lg-recessed rounded-2xl p-4">
                  <div className="flex items-start gap-3">
                    <Shield size={20} className="text-[#6f9400] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-[14px] font-semibold text-black">{t("End-to-End Encrypted")}</h3>
                      <p className="text-[13px] text-black/60 mt-1 leading-relaxed">
                        {t("Messages with this contact are end-to-end encrypted with MLS over XMTP. Calls are encrypted between your devices with DTLS-SRTP.")}
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="lg-recessed rounded-2xl p-4">
                  <h3 className="text-[12.5px] font-semibold text-[#626554] mb-3">{t("About")}</h3>
                  <p className="text-[15px] font-medium text-black">{t("\"Sovereign individual building on L2.\"")}</p>
                </div>
              </motion.div>
            )}

            {activeTab === 'media' && (
              <motion.div
                key="media"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
              >
                <div className="grid grid-cols-3 gap-2">
                  <div className="aspect-square lg-recessed rounded-xl flex items-center justify-center cursor-pointer hover:bg-black/5 transition-colors">
                    <ImageIcon size={24} className="text-[#626554]" />
                  </div>
                  <div className="aspect-square lg-recessed rounded-xl flex items-center justify-center cursor-pointer hover:bg-black/5 transition-colors">
                    <FileText size={24} className="text-[#626554]" />
                  </div>
                  <div className="aspect-square lg-recessed rounded-xl flex items-center justify-center cursor-pointer hover:bg-black/5 transition-colors">
                    <Link2 size={24} className="text-[#626554]" />
                  </div>
                </div>
                <p className="text-center text-[12px] font-semibold text-[#626554] mt-4">
                  {t("Media gallery integration pending.")}
                </p>
              </motion.div>
            )}

            {activeTab === 'privacy' && (
              <motion.div
                key="privacy"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-2"
              >
                <div className="lg-recessed rounded-2xl overflow-hidden">
                  <button className="w-full flex items-center justify-between p-4 hover:bg-black/5 transition-colors text-left border-b border-black/5">
                    <div className="flex items-center gap-3">
                      <EyeOff size={20} className="text-black" />
                      <div>
                        <span className="block text-[15px] font-semibold text-black">{t("Read Receipts")}</span>
                        <span className="block text-[12px] text-[#626554]">{t("Allow peer to see when you read")}</span>
                      </div>
                    </div>
                    <div className="icon-btn w-10 h-6 bg-[#6f9400] rounded-full relative">
                      <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm" />
                    </div>
                  </button>
                  <button 
                    onClick={onClearChat}
                    className="w-full flex items-center gap-3 p-4 hover:bg-black/5 transition-colors text-left border-b border-black/5"
                  >
                    <Trash2 size={20} className="text-[#c0362c]" />
                    <span className="block text-[15px] font-semibold text-[#c0362c]">{t("Clear Chat History")}</span>
                  </button>
                  <button 
                    onClick={onBlockUser}
                    className="w-full flex items-center gap-3 p-4 hover:bg-red-50 transition-colors text-left group"
                  >
                    <Ban size={20} className="text-[#c0362c]" />
                    <div>
                      <span className="block text-[15px] font-semibold text-[#c0362c]">{t("Block Contact")}</span>
                      <span className="block text-[12px] text-[#c0362c]/70">{t("They won't be able to message you")}</span>
                    </div>
                  </button>
                </div>

                <div className="bg-red-50 rounded-2xl p-4 mt-4 border border-red-100 flex items-start gap-3">
                  <AlertTriangle size={20} className="text-[#c0362c] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-[13px] font-semibold text-red-600">{t("Report Abuse")}</h4>
                    <p className="text-[12px] text-red-600/80 mt-1">
                      {t("If this contact is sending spam or violating guidelines, report them. This action blocks them and flags the conversation.")}
                    </p>
                    <button className="mt-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-600 text-[12.5px] font-semibold rounded-lg transition-colors">
                      {t("Report User")}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
