'use client';
/**
 * A gift that is already theirs and whose message never went out (lib/gifts/outbox.ts): the chat with that person says
 * so and sends it. The chain is asked first, so it never offers one that did not happen.
 */
import React, { useEffect, useState } from 'react';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { giftsOn } from '@/lib/gifts/config';
import { OUTBOX, dropOwed, messageOf, owedTo, whereIs, type Owed } from '@/lib/gifts/outbox';
import { myAccount } from '@/lib/gifts/signer';
import { useT } from '@/lib/i18n/client';
import type { GiftPeer } from './GiftDetail';
import s from './gifts.module.css';

export function GiftOwed({ peer }: { peer: GiftPeer }) {
  const t = useT(), me = myAccount(), [owed, setOwed] = useState<Owed | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!giftsOn() || !me) return;
    let dead = false, timer: ReturnType<typeof setTimeout> | undefined;
    const go = async (): Promise<void> => {
      clearTimeout(timer); let found: Owed | null = null, waiting = false;
      for (const o of owedTo(me, peer.address)) { const at = await whereIs(o).catch(() => 'waiting' as const); if (at === 'theirs') found ??= o; else if (at === 'never') dropOwed(o); else waiting = true; }
      if (dead) return; setOwed(found); if (waiting) timer = setTimeout(() => void go(), 12_000);
    };
    const f = (): void => void go(); f(); window.addEventListener(OUTBOX, f); return () => { dead = true; clearTimeout(timer); window.removeEventListener(OUTBOX, f); };
  }, [me, peer.address]);
  if (!owed) return null;
  const send = async (): Promise<void> => { setBusy(true); setFailed(false); let ok = false; try { ok = (await peer.send(messageOf(owed))) !== false; } catch { /* said below */ } setBusy(false); if (ok) { setOwed(null); dropOwed(owed); } else setFailed(true); };
  return (
    <BodyPortal>
      <div className={s.owed} role="status" data-testid="gift-owed">
        <p>{failed ? t('The message did not go out. Try again in a moment.') : t('A gift to {name} is already theirs, but its message did not go out.', { name: peer.name })}</p>
        <button type="button" className={s.go} disabled={busy} onClick={() => void send()}>{busy ? t('Sending') : t('Send it now')}</button>
      </div>
    </BodyPortal>
  );
}
