"use client";

/**
 * Contact Requests: everyone who asked to talk to you, in one place (1 Dec 2026).
 *
 * Two sources, shown together:
 *  - requests stored by the server: someone tapped Add in search, opened your QR code or link, or
 *    started a chat with your @username (components/terminal/LedgerChatV2.tsx sends one);
 *  - first messages from strangers held by your privacy shield (lib/g8/quarantine.ts), which until
 *    now were visible only in the Human Verification Center.
 * Styled like /connect and the ZKPassport verification (components/chat/sheets/HumanSheet.module.css).
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { acceptRequest, dismissRequest, listQuarantined, QUARANTINE_EVENT } from '@/lib/g8/quarantine';
import s from './sheets/HumanSheet.module.css';
import { useSheetMotion } from '@/lib/ui/sheet-motion';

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

const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

function ago(iso: string, t: ReturnType<typeof useT>): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const m = Math.floor(ms / 60_000);
  if (m < 1) return t('just now');
  if (m < 60) return t('{n} min ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n} h ago', { n: h });
  return t('{n} d ago', { n: Math.floor(h / 24) });
}

/** An original illustration: a passport-like card with a hologram ring. */
function EmptyArt() {
  return (
    <svg width="148" height="104" viewBox="0 0 148 104" aria-hidden="true">
      <defs>
        <linearGradient id="crCard" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f1f2f5" />
        </linearGradient>
        <linearGradient id="crGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e3a1" />
          <stop offset="0.5" stopColor="#c9a24a" />
          <stop offset="1" stopColor="#fff4cc" />
        </linearGradient>
      </defs>
      <rect x="10" y="10" width="128" height="84" rx="16" fill="url(#crCard)" stroke="#e3e5ea" />
      <circle cx="44" cy="52" r="20" fill="none" stroke="url(#crGold)" strokeWidth="3" />
      <circle cx="44" cy="46" r="7" fill="#d9dce2" />
      <path d="M30 64c3-8 9-11 14-11s11 3 14 11" fill="#d9dce2" />
      <rect x="76" y="36" width="46" height="7" rx="3.5" fill="#e3e5ea" />
      <rect x="76" y="50" width="34" height="7" rx="3.5" fill="#eceef1" />
      <rect x="76" y="64" width="40" height="7" rx="3.5" fill="#eceef1" />
    </svg>
  );
}

export function ContactRequestsPanel({ myAddress, onClose, onAccepted }: ContactRequestsPanelProps) {
  const t = useT();
  const me = myAddress.toLowerCase();
  const [requests, setRequests] = useState<ContactRequest[]>([]);
  const [held, setHeld] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const loadRequests = useCallback(async () => {
    try {
      // The session cookie identifies you; the server never trusts an address sent by the page.
      const res = await fetch('/api/chat/contacts/request?direction=incoming', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch {
      /* offline: keep what is shown */
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHeld = useCallback(() => setHeld(me ? listQuarantined(me) : []), [me]);

  useEffect(() => {
    loadRequests();
    loadHeld();
    const interval = setInterval(loadRequests, 30_000);
    window.addEventListener(QUARANTINE_EVENT, loadHeld);
    return () => { clearInterval(interval); window.removeEventListener(QUARANTINE_EVENT, loadHeld); };
  }, [loadRequests, loadHeld]);

  const busy = (id: string, on: boolean) => setProcessingIds(prev => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n; });

  const handleAction = async (request: ContactRequest, action: 'accept' | 'reject') => {
    busy(request.id, true);
    try {
      const res = await fetch(`/api/chat/contacts/request/${action}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: request.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || t('Failed to {action} request', { action }));
        return;
      }
      setRequests(prev => prev.filter(r => r.id !== request.id));
      if (action === 'accept') {
        toast.success(t("You're now connected with {nickname}!", { nickname: request.user.nickname }));
        onAccepted?.(request.fromAddress, request.user.nickname);
      } else {
        toast.success(t('Request declined.'));
      }
    } catch {
      toast.error(t('Network error. Please try again.'));
    } finally {
      busy(request.id, false);
    }
  };

  const acceptHeld = (peer: string) => {
    acceptRequest(me, peer);
    setHeld(prev => prev.filter(p => p !== peer));
    toast.success(t('Accepted. Their messages and calls now reach you.'));
    onAccepted?.(peer, '');
  };

  const dismissHeld = (peer: string) => {
    dismissRequest(me, peer);
    setHeld(prev => prev.filter(p => p !== peer));
  };

  const total = requests.length + held.length;
  // Rises from the bottom on phones, settles in on wider screens; exits the same way (lib/ui/sheet-motion.ts).
  const motionProps = useSheetMotion();

  return (
    <motion.div {...motionProps.scrim} className={s.scrim} onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cr-title"
        {...motionProps.sheet}
        onClick={e => e.stopPropagation()}
        className={s.sheet}
      >
        <div className={s.head}>
          <p className={s.eyebrow}><span className={s.eyebrowDot} aria-hidden="true" />{t('Requests')}</p>
          <h2 id="cr-title" className={s.title}>{t('Contact Requests')}</h2>
          <p className={s.subtitle}>
            {total > 0
              ? t('{n} people want to talk to you. Verified humans carry the gold tick.', { n: total })
              : t('People who add you by QR code, link or @username appear here.')}
          </p>
          <button type="button" className={s.close} onClick={onClose} aria-label={t('Close')}>
            <X size={18} />
          </button>
        </div>

        <div className={s.body}>
          {loading && total === 0 ? (
            <div className={s.empty}><span className={`${s.spinner} ${s.spinnerDark}`} aria-label={t('Loading')} /></div>
          ) : total === 0 ? (
            <div className={s.empty}>
              <EmptyArt />
              <p className={s.emptyTitle}>{t('No pending requests')}</p>
              <p className={s.emptyText}>{t('When someone adds you with your QR code, your link or your @username, their request appears here.')}</p>
            </div>
          ) : (
            <>
              {requests.length > 0 && (
                <>
                  <div className={s.sectionLabel}><span>{t('Want to connect')}</span><span className={s.count}>{requests.length}</span></div>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {requests.map(req => {
                      const processing = processingIds.has(req.id);
                      return (
                        <motion.div key={req.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} className={s.row}>
                          <div className={s.avatarRing}><UserAvatar address={req.user.address} photo={req.user.avatarUrl} size={44} /></div>
                          <div style={{ minWidth: 0 }}>
                            <div className={s.name}><span className={s.nameText}>{req.user.nickname}</span><GoldTickFor address={req.user.address} size={14} /></div>
                            <div className={s.meta}><span className={s.mono}>{short(req.user.address)}</span>{req.createdAt ? ` · ${ago(req.createdAt, t)}` : ''}</div>
                          </div>
                          <div className={s.actions}>
                            <button type="button" className={s.secondary} onClick={() => handleAction(req, 'reject')} disabled={processing} aria-label={t('Decline {name}', { name: req.user.nickname })}>
                              <X size={15} />
                            </button>
                            <button type="button" className={s.primary} onClick={() => handleAction(req, 'accept')} disabled={processing}>
                              {processing ? <span className={s.spinner} aria-label={t('Working')} /> : <><Check size={15} />{t('Accept')}</>}
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </>
              )}

              {held.length > 0 && (
                <>
                  <div className={s.sectionLabel}><span>{t('Held by your privacy shield')}</span><span className={s.count}>{held.length}</span></div>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {held.map(peer => (
                      <motion.div key={peer} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} className={s.row}>
                        <div className={s.avatarRing}><UserAvatar address={peer} size={44} /></div>
                        <div style={{ minWidth: 0 }}>
                          <div className={s.name}><span className={`${s.nameText} ${s.mono}`}>{short(peer)}</span><GoldTickFor address={peer} size={14} /></div>
                          <div className={s.meta}>{t('Wrote to you for the first time')}</div>
                        </div>
                        <div className={s.actions}>
                          <button type="button" className={s.secondary} onClick={() => dismissHeld(peer)} aria-label={t('Dismiss {name}', { name: short(peer) })}>
                            <X size={15} />
                          </button>
                          <button type="button" className={s.primary} onClick={() => acceptHeld(peer)}>
                            <Check size={15} />{t('Accept')}
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  <p className={s.note}>{t('Your privacy shield keeps first messages from strangers here until you accept them.')}</p>
                </>
              )}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
