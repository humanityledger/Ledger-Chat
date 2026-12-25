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
 * Communities in common (196, 23 Dec 2026, ficha docs/plan/fichas/196-en-comun.md): a row on a request
 * the server holds, and the list behind it (components/chat/CommunitiesInCommon.tsx). Not on a first
 * message held by the shield: our server does not know who wrote it, and asking would tell it.
 *
 * Not copied from the boards, because the code does not have them: contacts in common (196, waits for the
 * operator), account age (183, 091), withdrawing a sent request (189, no API), comparing safety numbers on
 * the first chat (186).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, Check, Clock, Copy, Filter, Lock, Send, Shield, UserPlus, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { acceptRequest, dismissRequest, listQuarantined, QUARANTINE_EVENT } from '@/lib/g8/quarantine';
import { inviteText, requestAge, sentState, type SentState } from '@/lib/chat/contact-requests';
import { acceptedBy, peerOfAction, type InboxItem } from '@/lib/notifications/inbox';
import { EmptyState } from './ui/kit';
import s from './sheets/HumanSheet.module.css';
import { useSheetMotion } from '@/lib/ui/sheet-motion';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { LdBar, LdButton, LdCard, LdHeader, LdNote, LdRow, LdSection, LdSegmented, LdStatus } from '@/components/ledger-ds';
import { CommunitiesInCommonList, InCommonRow, useCommunitiesInCommon } from './CommunitiesInCommon';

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
  /** The personal notifications were marked read on the server: the bell drops them. */
  onInboxRead?: () => void;
  /** How many incoming requests are waiting, each time the panel learns it. */
  onPendingCount?: (n: number) => void;
  /** Opens the chat a notification is about. */
  onOpenChat?: (peerAddress: string) => void;
}

type Tab = 'new' | 'filtered';
type View =
  | { kind: 'list' }
  | { kind: 'request'; req: ContactRequest }
  | { kind: 'held'; peer: string }
  | { kind: 'in-common'; peer: string; name: string; from: View }
  | { kind: 'sent' }
  | { kind: 'sent-one'; req: ContactRequest }
  | { kind: 'invite' }
  | { kind: 'address-book' };

const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

/**
 * One sheet for every view, so moving between the inbox and a request keeps the same surface. It
 * rises with the shared sheet motion (lib/ui/sheet-motion.ts) and leaves with it: the chat keeps
 * this panel inside AnimatePresence.
 */
function Shell({ title, subtitle, onBack, onClose, footer, overlay, children }: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose: () => void;
  footer?: React.ReactNode;
  overlay?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT();
  const motionProps = useSheetMotion();
  return (
    <motion.div {...motionProps.scrim} className={s.scrim} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={title} {...motionProps.sheet} onClick={e => e.stopPropagation()} className={s.sheet}>
        <LdHeader
          title={title}
          subtitle={subtitle}
          onBack={onBack}
          backLabel={t('Back')}
          right={<button type="button" className="ld-icon-btn" onClick={onClose} aria-label={t('Close')}><X size={18} /></button>}
        />
        <div className={s.body}>{children}</div>
        {footer}
      </motion.div>
      {overlay ? <div onClick={e => e.stopPropagation()}>{overlay}</div> : null}
    </motion.div>
  );
}

export function ContactRequestsPanel({ myAddress, onClose, onAccepted, onInboxRead, onPendingCount, onOpenChat }: ContactRequestsPanelProps) {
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
  // Activity (23 Dec 2026): personal notifications such as "X accepted your request". Opening the panel
  // marks them read on the server, so the bell does not light up again for them (lib/notifications/inbox.ts).
  const [activity, setActivity] = useState<InboxItem[]>([]);
  const onInboxReadRef = useRef(onInboxRead);
  onInboxReadRef.current = onInboxRead;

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
      const list: ContactRequest[] = Array.isArray(data.requests) ? data.requests : [];
      setRequests(list);
      onPendingCount?.(list.length);
    } catch {
      /* offline: keep what is shown */
    } finally {
      setLoading(false);
    }
  }, [onPendingCount]);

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

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const res = await fetch('/api/notifications/inbox', { credentials: 'include', cache: 'no-store' });
        if (!res.ok || dead) return;
        const data = await res.json();
        const items: InboxItem[] = Array.isArray(data?.notifications) ? data.notifications : [];
        if (dead) return;
        setActivity(items.slice(0, 20));
        if (!items.some(n => !n.read)) { onInboxReadRef.current?.(); return; }
        // Seen now: read on every device. Unread ones keep their dot until the panel closes.
        const mark = await fetch('/api/notifications/inbox', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        });
        if (mark.ok && !dead) onInboxReadRef.current?.();
      } catch { /* offline: the bell keeps its number and the next opening tries again */ }
    })();
    return () => { dead = true; };
  }, []); // once per opening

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
        toast.error(serverWords(data.error, action === 'accept' ? t('The request could not be accepted. Try again.') : t('The request could not be deleted. Try again.'), t));
        return;
      }
      setRequests(prev => { const next = prev.filter(r => r.id !== request.id); onPendingCount?.(next.length); return next; });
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

  // Communities in common (196): asked once for the person of the open request. Only for requests the
  // server already holds: a first message held by the shield came through XMTP, and asking about its
  // sender would tell our server who wrote to you.
  const inCommonPeer = view.kind === 'request' ? view.req.user.address : view.kind === 'in-common' ? view.peer : null;
  const inCommon = useCommunitiesInCommon(inCommonPeer ? inCommonPeer.toLowerCase() : null);

  // ── Communities in common (196) ────────────────────────────────────────
  if (view.kind === 'in-common') {
    const from = view.from;
    return (
      <Shell onClose={onClose} onBack={() => setView(from)} title={t('In common')} subtitle={t('With {name}', { name: view.name })}>
        <CommunitiesInCommonList list={inCommon.status === 'ready' ? inCommon.list : []} />
      </Shell>
    );
  }

  // ── One request (183) ──────────────────────────────────────────────────
  if (view.kind === 'request') {
    const r = view.req;
    const processing = processingIds.has(r.id);
    return (
      <Shell
        onClose={onClose}
        onBack={back}
        title={t('Request')}
        footer={
          <LdBar
            primary={<LdButton onClick={() => handleAction(r, 'accept')} disabled={processing}>{t('Accept')}</LdButton>}
            secondary={<LdButton variant="secondary" onClick={() => handleAction(r, 'reject')} disabled={processing}>{t('Delete')}</LdButton>}
          />
        }
      >
        <div className="flex flex-col gap-3" data-testid="request-detail">
          <LdCard padded>
            <div className="flex flex-col items-center text-center gap-1">
              {avatar(r.user.address, r.user.avatarUrl, 72)}
              <p className="ld-title !mt-2 flex items-center gap-1">{r.user.nickname}<GoldTickFor address={r.user.address} size={15} /></p>
              <p className="ld-small tabular-nums">{short(r.user.address)}</p>
            </div>
          </LdCard>
          <LdSection>{t('What we know')}</LdSection>
          <LdCard>
            <LdRow title={t('Verified person')} trailing={verifiedStatus(r.user.isVerified)} />
            <LdRow title={t('Request sent')} trailing={<span className="ld-meta">{age(r.createdAt)}</span>} />
            <InCommonRow state={inCommon} onOpen={() => setView({ kind: 'in-common', peer: r.user.address, name: r.user.nickname || short(r.user.address), from: view })} />
          </LdCard>
        </div>
      </Shell>
    );
  }

  // ── A first message held by the shield (187, one) ──────────────────────
  if (view.kind === 'held') {
    const p = view.peer;
    return (
      <Shell
        onClose={onClose}
        onBack={back}
        title={t('Request')}
        footer={
          <LdBar
            primary={<LdButton onClick={() => acceptHeld(p)}>{t('Accept')}</LdButton>}
            secondary={<LdButton variant="secondary" onClick={() => dismissHeld(p)}>{t('Delete')}</LdButton>}
            help={t('When you accept, their messages and calls reach you.')}
          />
        }
      >
        <div className="flex flex-col gap-3" data-testid="held-detail">
          <LdCard padded>
            <div className="flex flex-col items-center text-center gap-1">
              {avatar(p, null, 72)}
              <p className="ld-title !mt-2 flex items-center gap-1 tabular-nums">{short(p)}<GoldTickFor address={p} size={15} /></p>
              <p className="ld-small">{t('Wrote to you for the first time')}</p>
            </div>
          </LdCard>
          <LdNote icon="pause">{t('Held by your privacy shield: it did not ring or notify you.')}</LdNote>
        </div>
      </Shell>
    );
  }

  // ── Requests you sent (189, 190) ───────────────────────────────────────
  if (view.kind === 'sent-one') {
    const r = view.req;
    const st = sentState(r.status);
    return (
      <Shell
        onClose={onClose}
        onBack={() => setView({ kind: 'sent' })}
        title={st === 'not-accepted' ? t('Not accepted') : t('Request sent')}
        subtitle={t('To {name}', { name: r.user.nickname })}
        footer={<LdBar primary={<LdButton onClick={() => setView({ kind: 'sent' })}>{t('Back')}</LdButton>} />}
      >
        <div data-testid={`sent-${st}`}>
          {st === 'not-accepted' ? (
            <EmptyState icon={<XCircle size={22} />} title={t('They did not accept your request')} text={t('We do not tell you whether they declined it or deleted it.')} />
          ) : st === 'accepted' ? (
            <EmptyState icon={<Check size={22} />} title={t('Accepted')} text={t('You can write to {name} from your chats.', { name: r.user.nickname })} />
          ) : (
            <EmptyState icon={<Clock size={22} />} title={t('Waiting for an answer')} text={t('{name} sees your request when they open Ledger Chat. You will not know whether they saw it until they accept.', { name: r.user.nickname })} />
          )}
        </div>
      </Shell>
    );
  }

  if (view.kind === 'sent') {
    return (
      <Shell onClose={onClose} onBack={back} title={t('Requests you sent')}>
        <div className="flex flex-col gap-3" data-testid="sent-list">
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
      </Shell>
    );
  }

  // ── Invite someone (198) ───────────────────────────────────────────────
  if (view.kind === 'invite') {
    return (
      <Shell onClose={onClose} onBack={back} title={t('Invite someone')}>
        <div className="flex flex-col gap-3" data-testid="invite">
          <LdCard padded>
            <p className="ld-body" style={{ fontWeight: 600 }}>{t('Join Ledger Chat')}</p>
            <p className="ld-meta !mt-1 [overflow-wrap:anywhere]">{invite}</p>
          </LdCard>
          <LdCard>
            {canShare && <LdRow leading={<Send size={18} aria-hidden="true" />} title={t('Send with another app')} onClick={shareInvite} />}
            <LdRow leading={<Copy size={18} aria-hidden="true" />} title={t('Copy the text')} onClick={copyInvite} />
          </LdCard>
          <LdNote icon="check">{t('We do not know who you invite: the text goes through the app you choose.')}</LdNote>
        </div>
      </Shell>
    );
  }

  // ── Your address book (197) ────────────────────────────────────────────
  if (view.kind === 'address-book') {
    return (
      <Shell onClose={onClose} onBack={back} title={t('Your contacts')}>
        <div className="flex flex-col gap-3" data-testid="address-book">
          <EmptyState icon={<Shield size={22} />} title={t('We do not read your contacts')} text={t("Ledger Chat does not upload your phone's contacts. Nobody learns who you know, not even us.")} />
          <LdCard padded>
            <p className="ld-body" style={{ fontWeight: 600 }}>{t('How to find your people')}</p>
            <ul className="ld-meta !mt-2 list-disc pl-5 space-y-1">
              <li>{t('Share your username or your link.')}</li>
              <li>{t('Scan each other’s codes in person.')}</li>
              <li>{t('Join a community with an invitation.')}</li>
            </ul>
          </LdCard>
        </div>
      </Shell>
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
      <Shell
        onClose={onClose}
        title={t('Requests')}
        subtitle={t('People who are not your contacts yet')}
        footer={tab === 'filtered' && held.length > 0
          ? <LdBar primary={<LdButton onClick={() => setConfirmAll(true)}>{t('Delete all {n}', { n: held.length })}</LdButton>} />
          : undefined}
        overlay={
          <ConfirmDialog
            open={confirmAll}
            title={t('Delete all {n}', { n: held.length })}
            text={t('They leave Requests without being accepted, on all your devices. Nobody is told.')}
            confirmLabel={t('Delete')}
            onConfirm={dismissAllHeld}
            onCancel={() => setConfirmAll(false)}
          />
        }
      >
        <div className="flex flex-col gap-3" data-testid="requests-inbox">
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
                {requests.map(req => (
                  <LdRow
                    key={req.id}
                    leading={avatar(req.user.address, req.user.avatarUrl)}
                    title={<span className="flex items-center gap-1 min-w-0"><span className="truncate">{req.user.nickname}</span><GoldTickFor address={req.user.address} size={14} /></span>}
                    subtitle={<>{verifiedStatus(req.user.isVerified)}{req.createdAt ? <span className="ld-small"> · {age(req.createdAt)}</span> : null}</>}
                    onClick={() => setView({ kind: 'request', req })}
                  />
                ))}
              </LdCard>
            )
          ) : null}

          {tab === 'new' && activity.length > 0 && (
            <div data-testid="notifications-activity">
              <LdSection>{t('Activity')}</LdSection>
              <LdCard>
                {activity.map(n => {
                  const peer = peerOfAction(n.actionUrl), name = n.type === 'CONTACT_ACCEPTED' ? acceptedBy(n.message) : null;
                  return (
                    <LdRow
                      key={n.id}
                      leading={peer ? avatar(peer) : <Bell size={18} aria-hidden="true" />}
                      title={<span className="flex items-center gap-2 min-w-0">{!n.read && <span className="w-2 h-2 rounded-full brand-count shrink-0" aria-label={t('New')} />}<span className="truncate">{name ? t('{name} accepted your contact request', { name }) : n.title}</span></span>}
                      subtitle={<>{name ? t('You can write to {name} from your chats.', { name }) : n.message}<span className="ld-small"> · {age(n.createdAt)}</span></>}
                      onClick={peer && onOpenChat ? () => onOpenChat(peer) : undefined}
                    />
                  );
                })}
              </LdCard>
            </div>
          )}

          {tab === 'filtered' && (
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
      </Shell>
  );
}
