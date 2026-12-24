'use client';

/**
 * Design 039 (15 Dec 2026): what comes to a new device, inside Settings › Linked devices.
 * One card of rows, each with its answer as an icon and a word (LdStatus), and the note on private
 * notes. Every row is backed by code: see lib/link/new-device-carry.ts.
 */

import React from 'react';
import { Lock } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdStatus } from '@/components/ledger-ds';
import { NEW_DEVICE_CARRY, NEW_DEVICE_CARRY_NOTE } from '@/lib/link/new-device-carry';

export function NewDeviceCarry() {
  const t = useT();
  return (
    <section aria-labelledby="new-device-carry-title" data-testid="new-device-carry" className="mb-4">
      <h4 id="new-device-carry-title" className="ld-label !mb-2">{t('What comes to a new device')}</h4>
      <ul className="ld-card list-none p-0">
        {NEW_DEVICE_CARRY.map((row) => (
          <li key={row.id} className="ld-row">
            <span className="ld-row__text">
              <span className="ld-body block" style={{ fontWeight: 500 }}>{t(row.title)}</span>
              {row.detail ? <span className="ld-small block">{t(row.detail)}</span> : null}
            </span>
            <span className="shrink-0"><LdStatus kind={row.kind}>{t(row.status)}</LdStatus></span>
          </li>
        ))}
      </ul>
      <div className="ld-note mt-3">
        <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} aria-hidden="true" /></span>
        <span>{t(NEW_DEVICE_CARRY_NOTE)}</span>
      </div>
    </section>
  );
}
