'use client';
/**
 * Maintenance gate for /chat (5 Dec 2026). Asks /api/status/summary?lite=1 about once a minute
 * (every 15 s while in maintenance). When the server says maintenance is on, it covers the chat with
 * a notice; when it ends, it reloads the page so everyone comes back on the latest version.
 * If the status cannot be read it does nothing: an unreachable status endpoint never closes the chat.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';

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
          if (wasOn.current && !next) { window.location.reload(); return; }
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
    <div role="alertdialog" aria-modal="true" aria-labelledby="hl-maint-title"
      style={{ position: 'fixed', inset: 0, zIndex: 2147483000, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(247,248,250,0.86)', WebkitBackdropFilter: 'blur(14px)', backdropFilter: 'blur(14px)' }}>
      <div style={{ boxSizing: 'border-box', maxWidth: 440, width: '100%', textAlign: 'center', padding: '30px 26px', borderRadius: 28, background: '#fff', boxShadow: 'inset 0 0 0 1px rgba(176,122,30,0.2), 0 30px 80px -40px rgba(16,24,40,0.45)' }}>
        <span aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 0 6px rgba(239,68,68,0.15)' }} />
        <h2 id="hl-maint-title" style={{ margin: '16px 0 8px', fontSize: 22, fontWeight: 650, color: '#15171c' }}>{t('Ledger Chat is under maintenance')}</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#5f6673' }}>
          {t('We are fixing a problem. Your messages and funds are safe. This page reopens by itself with the latest version as soon as everything is green.')}
        </p>
        <a href="/status" style={{ display: 'inline-flex', marginTop: 20, height: 46, alignItems: 'center', padding: '0 22px', borderRadius: 999, background: '#15171c', color: '#fff', fontWeight: 600, fontSize: 15 }}>
          {t('See live status')}
        </a>
      </div>
    </div>
  );
}
