'use client';

import React from 'react';
import { MonitorSmartphone } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { deviceChangeKind, type DeviceChange } from '@/lib/chat/device-change';
import type { Status } from '@/lib/same-person/core';
import { LdStatus } from '@/components/ledger-ds';
import { useMoment, useNames } from '@/components/chat/same-person/SamePersonSheets';

/**
 * Design 083: a line in a one-to-one chat where the other person's devices changed
 * (lib/chat/device-change.ts). It says what changed, that the safety numbers changed with it, and
 * offers "Compare numbers", which opens the same sheet as "Verify encryption". Not an alarm: a
 * new phone or laptop is the usual reason, so it asks to compare only if it matters.
 *
 * `person` (23 Dec 2026, docs/design/SAME_PERSON.md): whether the new device has been vouched for. The last line of the chat
 * says that it is the same person and who said so, or that nobody has, with a button to check it.
 */
export function DeviceChangeLine({ name, change, onCompare, person, onCheck }: { name: string; change: Pick<DeviceChange, 'added' | 'removed'>; onCompare?: () => void; person?: Status | null; onCheck?: () => void }) {
  const tr = useT(), moment = useMoment(), names = useNames();
  const how = person?.state === 'same' ? person.last?.how : undefined;
  const verdict = !person ? null
    : how === 'device' ? tr("Their other device confirmed it.")
    : how === 'passport' ? tr("They proved it with the same passport as before. Your phone checked it.")
    : how === 'contacts' ? tr("{people} have confirmed it.", { people: names(person.last?.by ?? []) })
    : how === 'document' ? tr("They passed the same document as before.")
    : how === 'me' ? tr("You checked it.")
    : person.state === 'denied' ? tr("Another device of {name} says this one is not theirs.", { name })
    : person.state === 'waiting' ? tr("{people} have confirmed it. We wait until {date} in case {name} objects.", { people: names(person.by ?? []), date: moment(person.until ?? 0), name })
    : person.otherDoc ? tr("They proved a passport, but not one they had shown before. Check it before you trust this chat or pay.")
    : person.state === 'unconfirmed' ? tr("Nobody has confirmed that {name} is still the same person. Check it before you trust this chat or pay.", { name })
    : null;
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
        {verdict ? (
          <>
            <LdStatus kind={how ? 'ok' : person?.state === 'denied' ? 'danger' : 'warn'}>{how ? tr("The same person") : tr("Not confirmed")}</LdStatus>
            <p className="ld-meta" data-testid="same-person-line">{verdict}</p>
            {!how && onCheck && <button type="button" className="ld-btn ld-btn--primary mt-1" style={{ width: 'auto', minHeight: 44, padding: '0 20px' }} onClick={onCheck} data-testid="same-person-check-open">{tr("Check it is them")}</button>}
          </>
        ) : <p className="ld-meta">{tr("Your safety numbers have changed. If it matters, compare them again.")}</p>}
        {onCompare && !verdict && (
          <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact mt-1" style={{ width: 'auto', minHeight: 44 }} onClick={onCompare} data-testid="device-change-compare">
            {tr("Compare numbers")}
          </button>
        )}
      </div>
    </div>
  );
}
