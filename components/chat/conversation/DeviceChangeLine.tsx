'use client';

import React from 'react';
import { MonitorSmartphone } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { deviceChangeKind, type DeviceChange } from '@/lib/chat/device-change';

/**
 * Design 083: a line in a one-to-one chat where the other person's devices changed
 * (lib/chat/device-change.ts). It says what changed, that the safety numbers changed with it, and
 * offers "Compare numbers", which opens the same sheet as "Verify encryption". Not an alarm: a
 * new phone or laptop is the usual reason, so it asks to compare only if it matters.
 */
export function DeviceChangeLine({ name, change, onCompare }: { name: string; change: Pick<DeviceChange, 'added' | 'removed'>; onCompare?: () => void }) {
  const tr = useT();
  const kind = deviceChangeKind(change);
  const title =
    kind === 'added'
      ? change.added === 1 ? tr("{name} added a device", { name }) : tr("{name} added {count} devices", { name, count: change.added })
      : kind === 'removed'
        ? change.removed === 1 ? tr("{name} removed a device", { name }) : tr("{name} removed {count} devices", { name, count: change.removed })
        : tr("{name} changed devices", { name });
  return (
    <div className="flex justify-center px-2 py-1" data-testid="device-change-line">
      <div role="note" className="ld-card w-full max-w-[400px] px-4 py-3 flex flex-col items-center gap-1.5 text-center">
        <span className="inline-flex w-9 h-9 items-center justify-center rounded-full" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }} aria-hidden="true">
          <MonitorSmartphone size={18} strokeWidth={1.8} />
        </span>
        <p className="ld-title" style={{ fontSize: 15, lineHeight: '20px' }}>{title}</p>
        <p className="ld-meta">{tr("Your safety numbers have changed. If it matters, compare them again.")}</p>
        {onCompare && (
          <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact mt-1" style={{ width: 'auto', minHeight: 44 }} onClick={onCompare} data-testid="device-change-compare">
            {tr("Compare numbers")}
          </button>
        )}
      </div>
    </div>
  );
}
