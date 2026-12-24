'use client';
/**
 * Maintenance gate for /chat (5 Dec 2026). Asks /api/status/summary?lite=1 about once a minute
 * (every 15 s while in maintenance). When the server says maintenance is on, it covers the chat with
 * a notice; when it ends, it reloads the page so everyone comes back on the latest version, but never in the middle of a
 * payment: then the notice goes and the page waits for the payment to end (24 Dec 2026).
 * If the status cannot be read it does nothing: an unreachable status endpoint never closes the chat.
 */
import { Wrench } from 'lucide-react';
import { LdSystemCard } from '@/components/ledger-ds/SystemPage';
import React, { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { onceStill } from '@/lib/aztec/single-flight';

type Lite = { maintenance?: { on: boolean; reason: 'manual' | 'critical' | null }; build?: { commit: string | null } };

export function MaintenanceGate() {
  const t = useT();
  const [on, setOn] = useState(false);
  const wasOn = useRef(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      let next = wasOn.current;
      try {
        const r = await fetch('/api/status/summary?lite=1', { cache: 'no-store' });
        if (r.ok) {
          const d: Lite = await r.json();
          next = d.maintenance?.on === true;
          if (wasOn.current && !next) { setOn(false); onceStill(() => window.location.reload()); return; }
        }
      } catch { /* unreadable status: keep the current state */ }
      wasOn.current = next;
      setOn(next);
      if (!stop) timer = setTimeout(check, next ? 15_000 : 55_000 + Math.random() * 10_000);
    };
    timer = setTimeout(check, 3_000 + Math.random() * 4_000);
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, []);

  if (!on) return null;
  return (
    // Design 013: the system card of the design standard over the frosted scrim (liquid glass).
    <div role="alertdialog" aria-modal="true" aria-labelledby="hl-maint-title" className="ld-scrim"
      style={{ position: 'fixed', inset: 0, zIndex: 2147483000, display: 'grid', placeItems: 'center', padding: 16 }}>
      <LdSystemCard
        titleId="hl-maint-title"
        icon={<Wrench size={24} strokeWidth={1.9} />}
        title={t('Ledger Chat is under maintenance')}
        text={t('We are fixing a problem. Your messages and funds are safe. This page reopens by itself with the latest version as soon as everything is green.')}
        action={{ label: t('See live status'), href: '/status' }}
      />
    </div>
  );
}
