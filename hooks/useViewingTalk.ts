'use client';

/**
 * hooks/useViewingTalk.ts: when to ask a contact's device whether it can read what is sent to their address
 * (G7 v3, lib/payments/viewing-talk.ts): after their address is checked in a chat, and when a payment waits for it.
 * Nothing runs, and nothing is loaded, unless the build does that check.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { IVSK_POP_ENABLED } from '@/lib/aztec/ivsk-challenge';
import { VIEWING_WANTED_EVENT } from '@/lib/payments/viewing-signals';
import { PEER_BINDING_EVENT } from '@/lib/payments/address-request';

const talk = () => import('@/lib/payments/viewing-talk');

export function useViewingTalk(client: unknown): { opened: (inbox: string) => void } {
  useEffect(() => {
    if (!client || !IVSK_POP_ENABLED()) return;
    const asks = (urgent: boolean) => (e: Event) => {
      const peer = (e as CustomEvent<{ peerInboxId?: string }>).detail?.peerInboxId;
      if (peer) void talk().then((m) => m.ask(client, peer, urgent)).catch(() => {});
    };
    const saved = asks(false);
    const wanted = asks(true);
    window.addEventListener(PEER_BINDING_EVENT, saved);
    window.addEventListener(VIEWING_WANTED_EVENT, wanted);
    return () => {
      window.removeEventListener(PEER_BINDING_EVENT, saved);
      window.removeEventListener(VIEWING_WANTED_EVENT, wanted);
    };
  }, [client]);
  const opened = useCallback((inbox: string) => {
    if (client && IVSK_POP_ENABLED()) void talk().then((m) => m.opened(client, inbox)).catch(() => {});
  }, [client]);
  return useMemo(() => ({ opened }), [opened]);
}
