"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, UserX, Bell, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';

interface ContactRequest {
  id: string;
  fromAddress: string;
  toAddress: string;
  status: string;
  createdAt: string;
  user: {
    address: string;
    nickname: string;
    avatarUrl: string | null;
    isVerified: boolean;
    tier: string;
  };
}

interface ContactRequestsPanelProps {
  myAddress: string;
  onClose: () => void;
  onAccepted?: (peerAddress: string, nickname: string) => void;
}

export function ContactRequestsPanel({ myAddress, onClose, onAccepted }: ContactRequestsPanelProps) {
  const t = useT();
  const [requests, setRequests] = useState<ContactRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // [FIX] Use a Set so multiple requests can be independently in-flight
  // without race conditions unlocking each other's buttons.
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/contacts/request?direction=incoming', {
        headers: { 'x-web3-address': myAddress },
      });
      if (!res.ok) return;
      const data = await res.json();
      setRequests(data.requests ?? []);
    } catch {
      // Silently ignore — panel will just show empty
    } finally {
      setLoading(false);
    }
  }, [myAddress]);

  useEffect(() => {
    loadRequests();
    
    // Polling every 30s
    const interval = setInterval(() => {
      loadRequests();
    }, 30000);
    
    return () => clearInterval(interval);
  }, [loadRequests]);

  const handleAction = async (request: ContactRequest, action: 'accept' | 'reject') => {
    // [FIX] Add to Set rather than overwriting so concurrent actions don't interfere
    setProcessingIds(prev => new Set(prev).add(request.id));
    try {
      const res = await fetch(`/api/chat/contacts/request/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-web3-address': myAddress },
        body: JSON.stringify({ requestId: request.id }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || t("Failed to {action} request", { action }));
        return;
      }

      // Optimistically remove from list
      setRequests(prev => prev.filter(r => r.id !== request.id));

      if (action === 'accept') {
        toast.success(t("You're now connected with {nickname}!", { nickname: request.user.nickname }));
        // [FIX] Pass nickname so the parent can persist it to local contacts
        onAccepted?.(request.fromAddress, request.user.nickname);
      } else {
        toast.success(t("Request declined."));
      }
    } catch {
      toast.error(t("Network error. Please try again."));
    } finally {
      // [FIX] Remove from Set rather than nulling the whole state
      setProcessingIds(prev => {
        const next = new Set(prev);
        next.delete(request.id);
        return next;
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="lg-scrim fixed inset-0 z-[100001] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md lg-sheet rounded-[28px] overflow-hidden flex flex-col max-h-[75vh]"
      >
        {/* Header */}
        <div className="p-5 border-b border-black/5 bg-[#f9f9fb] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell size={20} className="text-[#15171c]" />
            <div>
              <h2 className="text-[17px] font-semibold text-black">{t("Contact Requests")}</h2>
              {requests.length > 0 && (
                <p className="text-[12.5px] text-black/40 mt-0.5">
                  {t("{length} pending request{value}", { length: requests.length, value: requests.length !== 1 ? 's' : '' })}
                </p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-black/5 rounded-full transition-colors">
            <X size={18} className="text-black/50" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          <AnimatePresence mode="popLayout">
            {loading ? (
              <div className="flex items-center justify-center p-12">
                <div className="icon-btn w-7 h-7 border-4 border-[#15171c] border-t-[#25D366] rounded-full animate-spin" />
              </div>
            ) : requests.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center p-12 text-center gap-3"
              >
                <Inbox size={42} className="text-black/15" />
                <p className="text-[14px] font-semibold text-black/35">{t("No pending requests")}</p>
                <p className="text-[12px] text-black/25">{t("When someone searches and connects with you, their request will appear here.")}</p>
              </motion.div>
            ) : (
              requests.map(req => {
                const isProcessing = processingIds.has(req.id);

                return (
                  <motion.div
                    key={req.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20, height: 0 }}
                    className="flex items-center gap-3 p-4 border-b border-black/[0.05] last:border-b-0"
                  >
                    <UserAvatar address={req.user.address} photo={req.user.avatarUrl} size={48} />

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[14px] font-semibold text-black truncate">{req.user.nickname}</span>
                        <GoldTickFor address={req.user.address} size={14} />
                      </div>
                      <p className="text-[12.5px] text-black/40 mt-0.5 truncate">{req.user.address.slice(0,8)}…{req.user.address.slice(-6)}</p>
                      <p className="text-[12.5px] text-black/30 mt-0.5">{t("wants to connect with you")}</p>
                    </div>

                    {/* Action buttons */}
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handleAction(req, 'accept')}
                        disabled={isProcessing}
                        className="icon-btn w-9 h-9 bg-[#15171c] lg-ink hover:bg-[#1fae52] text-white rounded-full flex items-center justify-center transition-colors disabled:opacity-50"
                        title={t("Accept")}
                      >
                        {isProcessing ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <Check size={16} />
                        )}
                      </button>
                      <button
                        onClick={() => handleAction(req, 'reject')}
                        disabled={isProcessing}
                        className="icon-btn w-9 h-9 bg-zinc-100 hover:bg-red-50 hover:text-[#d93036] text-zinc-500 rounded-full flex items-center justify-center transition-colors disabled:opacity-50"
                        title={t("Decline")}
                      >
                        <UserX size={15} />
                      </button>
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}

