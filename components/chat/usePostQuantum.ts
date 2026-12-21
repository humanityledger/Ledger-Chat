'use client';
/**
 * The post-quantum switch of one DM (lib/xmtp/pq-bridge.ts). Renders nothing unless
 * NEXT_PUBLIC_PQ_DM=1. Turning it on posts this device's prekey in the conversation; the layer
 * becomes active once every device of both people has done the same (session.ts).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PqStatus } from '@/lib/crypto/pq-envelope/session';
import { PQ_DM_ENABLED, pqControlFor, type PqControl } from '@/lib/xmtp/pq-bridge';

export interface PostQuantumState {
  status: PqStatus | null;
  busy: boolean;
  toggle: () => Promise<'on' | 'off' | 'error'>;
}

export function usePostQuantum(client: any, peerAddress: string, isGroup: boolean): PostQuantumState | null {
  const [status, setStatus] = useState<PqStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<PqControl | null>(null);
  const usable = PQ_DM_ENABLED && !!client && !!peerAddress && !isGroup;

  useEffect(() => {
    if (!usable) return;
    let alive = true;
    (async () => {
      try {
        const { getDmId } = await import('@/lib/xmtp/client');
        const id = await getDmId(client, peerAddress);
        const dm = id ? await client.conversations.getConversationById(id) : null;
        const c = dm ? await pqControlFor(client, dm) : null;
        if (!alive || !c) return;
        ctl.current = c;
        setStatus(await c.status());
      } catch {
        if (alive) setStatus(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [usable, client, peerAddress]);

  const toggle = useCallback(async (): Promise<'on' | 'off' | 'error'> => {
    const c = ctl.current;
    if (!c || busy) return 'error';
    setBusy(true);
    try {
      const cur = await c.status();
      if (cur.state === 'off') {
        const prekey = await c.enable();
        if (prekey) {
          const { sendMessage } = await import('@/lib/xmtp/client');
          await sendMessage(client, peerAddress, prekey);
        }
        setStatus(await c.status());
        return 'on';
      }
      await c.disable();
      setStatus(await c.status());
      return 'off';
    } catch {
      return 'error';
    } finally {
      setBusy(false);
    }
  }, [busy, client, peerAddress]);

  if (!usable || !status) return null;
  return { status, busy, toggle };
}
