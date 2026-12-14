"use client";

/**
 * Contact Requests: everyone who asked to talk to you, in one place (1 Dec 2026), on the board
 * structure of designs 182-190, 197 and 198 (14 Dec 2026, docs/design/INTEGRATION_MAP.md).
 *
 * Two sources:
 *  - New (182): requests stored by the server: someone tapped Add in search, opened your QR code or
 *    link, or started a chat with your @username (components/terminal/LedgerChatV2.tsx sends one);
 *  - Filtered (187): first messages from strangers held by your privacy shield (lib/g8/quarantine.ts),
 *    which do not ring or notify until you accept them.
 * A tap opens the request (183) with only what we know: verified or not, and when it came. Requests
 * you sent (189, 190) come from GET /api/chat/contacts/request?direction=outgoing. Invite (198)
 * shares the site only; "Your contacts" (197) says what is true: the app never reads the phone's
 * address book (no Contacts API call anywhere in the code).
 *
 * Not copied from the boards, because the code does not have them: communities in common and account
 * age (183), withdrawing a sent request (189, no API), comparing safety numbers on the first chat (186).
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Copy, Filter, Lock, Send, Shield, UserPlus, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { acceptRequest, dismissRequest, listQuarantined, QUARANTINE_EVENT } from '@/lib/g8/quarantine';
import { inviteText, requestAge, sentState, type SentState } from '@/lib/chat/contact-requests';
import { Sheet, EmptyState } from './ui/kit';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { LdBar, LdButton, LdCard, LdNote, LdRow, LdSection, LdSegmented, LdStatus } from '@/components/ledger-ds';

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

type Tab = 'new' | 'filtered';
type View =
  | { kind: 'list' }
  | { kind: 'request'; req: ContactRequest }
  | { kind: 'held'; peer: string }
  | { kind: 'sent' }
  | { kind: 'sent-one'; req: ContactRequest }
  | { kind: 'invite' }
  | { kind: 'address-book' };

const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

export function ContactRequestsPanel({ myAddress, onClose, onAccepted }: ContactRequestsPanelProps) {
  const t = useT();
  const me = myAddress.toLowerCase();
  const [requests, setRequests] = useState<ContactRequest[]>([]);
  const [held, setHeld] = useState<string[]>([]);
  const [sent, setSent] = useState<ContactRequest[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<Tab>('new');
  const [view, setView] = useState<View>({ kind: 'list' });
  const [confirmAll, setConfirmAll] = useState(false);

  const age = (iso: string | null | undefined) => {
    const a = requestAge(iso);
    return a ? t(a.key, a.n != null ? { n: a.n } : undefined) : '';
  };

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

  const loadSent = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/contacts/request?direction=outgoing', { credentials: 'include', cache: 'no-store' });
      const data = res.ok ? await res.json() : {};
      setSent(Array.isArray(data.requests) ? data.requests : []);
    } catch {
      setSent(prev => prev ?? []);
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

  useEffect(() => { if (view.kind === 'sent') loadSent(); }, [view.kind, loadSent]);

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
      setView({ kind: 'list' });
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
    setView({ kind: 'list' });
    toast.success(t('Accepted. Their messages and calls now reach you.'));
    onAccepted?.(peer, '');
  };

  const dismissHeld = (peer: string) => {
    dismissRequest(me, peer);
    setHeld(prev => prev.filter(p => p !== peer));
    setView({ kind: 'list' });
  };

  const dismissAllHeld = () => {
    for (const p of held) dismissRequest(me, p);
    setHeld([]);
    setConfirmAll(false);
  };

  const invite = t('Join me on Ledger Chat: {link}', { link: inviteText(typeof window !== 'undefined' ? window.location.origin : null) });
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const shareInvite = async () => {
    try { await navigator.share({ text: invite }); } catch { /* closed by the person */ }
  };
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(invite); toast.success(t('Copied')); } catch { toast.error(t('Could not copy')); }
  };

  const back = () => setView({ kind: 'list' });
  const avatar = (address: string, photo?: string | null, size = 40) => <UserAvatar address={address} photo={photo ?? null} size={size} />;
  const verifiedStatus = (v: boolean) => v
    ? <LdStatus kind="ok">{t('Verified person')}</LdStatus>
    : <LdStatus kind="muted">{t('Not verified')}</LdStatus>;
  const sentStatus = (s: SentState) =>
    s === 'accepted' ? <LdStatus kind="ok">{t('Accepted')}</LdStatus>
    : s === 'not-accepted' ? <LdStatus kind="danger">{t('Not accepted')}</LdStatus>
    : <LdStatus kind="muted">{t('Waiting for an answer')}</LdStatus>;

  // ── One request (183) ──────────────────────────────────────────────────
  if (view.kind === 'request') {
    const r = view.req;
    const processing = processingIds.has(r.id);
    return (
      <Sheet
        open
        onClose={onClose}
        title={t('Request')}
        footer={
          <LdBar
            primary={<LdButton onClick={() => handleAction(r, 'accept')} disabled={processing}>{t('Accept')}</LdButton>}
            secondary={<LdButton variant="secondary" onClick={() => handleAction(r, 'reject')} disabled={processing}>{t('Delete')}</LdButton>}
          />
        }
      >
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="request-detail">
          <LdButton variant="text" onClick={back}>{t('Back')}</LdButton>
          <LdCard padded>
            <div className="flex flex-col items-center text-center gap-1">
              {avatar(r.user.address, r.user.avatarUrl, 72)}
              <p className="ld-title mt-2 flex items-center gap-1">{r.user.nickname}<GoldTickFor address={r.user.address} size={15} /></p>
              <p className="ld-small tabular-nums">{short(r.user.address)}</p>
            </div>
          </LdCard>
          <LdSection>{t('What we know')}</LdSection>
          <LdCard>
            <LdRow title={t('Verified person')} trailing={verifiedStatus(r.user.isVerified)} />
            <LdRow title={t('Request sent')} trailing={<span className="ld-meta">{age(r.createdAt)}</span>} />
          </LdCard>
        </div>
      </Sheet>
    );
  }

  // ── A first message held by the shield (187, one) ──────────────────────
  if (view.kind === 'held') {
    const p = view.peer;
    return (
      <Sheet
        open
        onClose={onClose}
        title={t('Request')}
        footer={
          <LdBar
            primary={<LdButton onClick={() => acceptHeld(p)}>{t('Accept')}</LdButton>}
            secondary={<LdButton variant="secondary" onClick={() => dismissHeld(p)}>{t('Delete')}</LdButton>}
            help={t('When you accept, their messages and calls reach you.')}
          />
        }
      >
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="held-detail">
          <LdButton variant="text" onClick={back}>{t('Back')}</LdButton>
          <LdCard padded>
            <div className="flex flex-col items-center text-center gap-1">
              {avatar(p, null, 72)}
              <p className="ld-title mt-2 flex items-center gap-1 tabular-nums">{short(p)}<GoldTickFor address={p} size={15} /></p>
              <p className="ld-small">{t('Wrote to you for the first time')}</p>
            </div>
          </LdCard>
          <LdNote icon="pause">{t('Held by your privacy shield: it did not ring or notify you.')}</LdNote>
        </div>
      </Sheet>
    );
  }

  // ── Requests you sent (189, 190) ───────────────────────────────────────
  if (view.kind === 'sent-one') {
    const r = view.req;
    const s = sentState(r.status);
    return (
      <Sheet
        open
        onClose={onClose}
        title={s === 'not-accepted' ? t('Not accepted') : t('Request sent')}
        subtitle={t('To {name}', { name: r.user.nickname })}
        footer={<LdBar primary={<LdButton onClick={() => setView({ kind: 'sent' })}>{t('Back')}</LdButton>} />}
      >
        <div data-testid={`sent-${s}`}>
          {s === 'not-accepted' ? (
            <EmptyState icon={<XCircle size={22} />} title={t('They did not accept your request')} text={t('We do not tell you whether they declined it or deleted it.')} />
          ) : s === 'accepted' ? (
            <EmptyState icon={<Check size={22} />} title={t('Accepted')} text={t('You can write to {name} from your chats.', { name: r.user.nickname })} />
          ) : (
            <EmptyState icon={<Clock size={22} />} title={t('Waiting for an answer')} text={t('{name} sees your request when they open Ledger Chat. You will not know whether they saw it until they accept.', { name: r.user.nickname })} />
          )}
        </div>
      </Sheet>
    );
  }

  if (view.kind === 'sent') {
    return (
      <Sheet open onClose={onClose} title={t('Requests you sent')}>
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="sent-list">
          <LdButton variant="text" onClick={back}>{t('Back')}</LdButton>
          {sent === null ? (
            <p className="ld-meta text-center py-6" role="status">{t('Loading')}</p>
          ) : sent.length === 0 ? (
            <EmptyState icon={<Send size={22} />} title={t('No requests sent')} text={t('When you add someone, the request shows here until they answer.')} />
          ) : (
            <LdCard>
              {sent.map(r => (
                <LdRow
                  key={r.id}
                  leading={avatar(r.user.address, r.user.avatarUrl)}
                  title={r.user.nickname}
                  subtitle={sentStatus(sentState(r.status))}
                  onClick={() => setView({ kind: 'sent-one', req: r })}
                />
              ))}
            </LdCard>
          )}
        </div>
      </Sheet>
    );
  }

  // ── Invite someone (198) ───────────────────────────────────────────────
  if (view.kind === 'invite') {
    return (
      <Sheet open onClose={onClose} title={t('Invite someone')}>
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="invite">
          <LdButton variant="text" onClick={back}>{t('Back')}</LdButton>
          <LdCard padded>
            <p className="ld-body" style={{ fontWeight: 600 }}>{t('Join Ledger Chat')}</p>
            <p className="ld-meta mt-1 [overflow-wrap:anywhere]">{invite}</p>
          </LdCard>
          <LdCard>
            {canShare && <LdRow leading={<Send size={18} aria-hidden="true" />} title={t('Send with another app')} onClick={shareInvite} />}
            <LdRow leading={<Copy size={18} aria-hidden="true" />} title={t('Copy the text')} onClick={copyInvite} />
          </LdCard>
          <LdNote icon="check">{t('We do not know who you invite: the text goes through the app you choose.')}</LdNote>
        </div>
      </Sheet>
    );
  }

  // ── Your address book (197) ────────────────────────────────────────────
  if (view.kind === 'address-book') {
    return (
      <Sheet open onClose={onClose} title={t('Your contacts')}>
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="address-book">
          <LdButton variant="text" onClick={back}>{t('Back')}</LdButton>
          <EmptyState icon={<Shield size={22} />} title={t('We do not read your contacts')} text={t("Ledger Chat does not upload your phone's contacts. Nobody learns who you know, not even us.")} />
          <LdCard padded>
            <p className="ld-body" style={{ fontWeight: 600 }}>{t('How to find your people')}</p>
            <ul className="ld-meta mt-2 list-disc pl-5 space-y-1">
              <li>{t('Share your username or your link.')}</li>
              <li>{t('Scan each other’s codes in person.')}</li>
              <li>{t('Join a community with an invitation.')}</li>
            </ul>
          </LdCard>
        </div>
      </Sheet>
    );
  }

  // ── The inbox (182) and the filtered tab (187) ─────────────────────────
  const more = (
    <LdCard>
      <LdRow leading={<Send size={18} aria-hidden="true" />} title={t('Requests you sent')} onClick={() => setView({ kind: 'sent' })} />
      <LdRow leading={<UserPlus size={18} aria-hidden="true" />} title={t('Invite someone')} onClick={() => setView({ kind: 'invite' })} />
      <LdRow leading={<Lock size={18} aria-hidden="true" />} title={t('Your contacts')} subtitle={t('We do not read your contacts')} onClick={() => setView({ kind: 'address-book' })} />
    </LdCard>
  );

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={t('Requests')}
        subtitle={t('People who are not your contacts yet')}
        footer={tab === 'filtered' && held.length > 0
          ? <LdBar primary={<LdButton onClick={() => setConfirmAll(true)}>{t('Delete all {n}', { n: held.length })}</LdButton>} />
          : undefined}
      >
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="requests-inbox">
          <LdSegmented
            label={t('Requests')}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'new', label: `${t('New')} · ${requests.length}` },
              { value: 'filtered', label: `${t('Filtered')} · ${held.length}` },
            ]}
          />

          {tab === 'new' ? (
            loading && requests.length === 0 ? (
              <p className="ld-meta text-center py-6" role="status">{t('Loading')}</p>
            ) : requests.length === 0 ? (
              <EmptyState icon={<UserPlus size={22} />} title={t('No pending requests')} text={t('When someone adds you with your QR code, your link or your @username, their request appears here.')} />
            ) : (
              <LdCard>
                {requests.map(r => (
                  <LdRow
                    key={r.id}
                    leading={avatar(r.user.address, r.user.avatarUrl)}
                    title={<span className="flex items-center gap-1 min-w-0"><span className="truncate">{r.user.nickname}</span><GoldTickFor address={r.user.address} size={14} /></span>}
                    subtitle={<>{verifiedStatus(r.user.isVerified)}{r.createdAt ? <span className="ld-small"> · {age(r.createdAt)}</span> : null}</>}
                    onClick={() => setView({ kind: 'request', req: r })}
                  />
                ))}
              </LdCard>
            )
          ) : (
            <>
              <LdNote icon="pause">
                <span className="inline-flex items-start gap-2"><Filter size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{t("With the privacy shield on, first messages from people you don't know wait here. They don't ring or notify you until you accept.")}</span>
              </LdNote>
              {held.length === 0 ? (
                <EmptyState title={t('Nothing filtered')} />
              ) : (
                <LdCard>
                  {held.map(peer => (
                    <LdRow
                      key={peer}
                      leading={avatar(peer)}
                      title={<span className="tabular-nums">{short(peer)}</span>}
                      subtitle={t('Wrote to you for the first time')}
                      onClick={() => setView({ kind: 'held', peer })}
                    />
                  ))}
                </LdCard>
              )}
            </>
          )}

          {more}
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirmAll}
        title={t('Delete all {n}', { n: held.length })}
        text={t('They leave Requests without being accepted, on all your devices. Nobody is told.')}
        confirmLabel={t('Delete')}
        onConfirm={dismissAllHeld}
        onCancel={() => setConfirmAll(false)}
      />
    </>
  );
}
