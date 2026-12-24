'use client';
/**
 * Settings › Storage and data › Data usage (design 222, ficha docs/plan/fichas/222-uso-de-datos.md).
 *
 * What this device sent and received this month for files and calls (lib/chat/data-usage.ts),
 * read from this device only when the screen opens. Nothing here is synced or sent. Not from the
 * board: messages and the wallet (their libraries do not report their traffic) and automatic
 * downloads (there is no such option: a file downloads when its message is shown).
 */
import React, { useEffect, useState } from 'react';
import { Video } from 'lucide-react';
import { useLocale, useT } from '@/lib/i18n/client';
import { monthStart, readDataUsage, type DataUsage } from '@/lib/chat/data-usage';
import { formatBytes } from '@/lib/storage/usage';

export function DataUsageCard({ refreshKey = 0, dataSaver, onDataSaver }: {
  /** Changes when the figures may have changed (Clear cache), so they are read again. */
  refreshKey?: number;
  dataSaver: boolean;
  onDataSaver: (on: boolean) => void;
}) {
  // Read off the render path, when the Storage screen opens: localStorage does not exist on the server.
  const [usage, setUsage] = useState<DataUsage | null>(null);
  useEffect(() => { setUsage(readDataUsage()); }, [refreshKey]);
  return <DataUsageView usage={usage} now={Date.now()} dataSaver={dataSaver} onDataSaver={onDataSaver} />;
}

/** The card itself, from figures already read (null while loading). */
export function DataUsageView({ usage, now, dataSaver, onDataSaver }: {
  usage: DataUsage | null;
  now: number;
  dataSaver: boolean;
  onDataSaver: (on: boolean) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const partial = usage !== null && usage.since > monthStart(now);
  let sinceText = '';
  if (partial && usage) {
    try { sinceText = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(usage.since)); }
    catch { sinceText = new Date(usage.since).toLocaleDateString(); }
  }
  const rows = [
    { key: 'files', label: t("Files and photos"), hint: t("Encrypted files you sent or opened"), bytes: usage?.files ?? 0 },
    { key: 'calls', label: t("Calls"), hint: t("Voice and video, sent and received"), bytes: usage?.calls ?? 0 },
  ];
  const nothing = usage !== null && usage.files === 0 && usage.calls === 0;

  return (
    <section className="ld-card ld-card--pad mb-6" aria-labelledby="data-usage-title" aria-busy={!usage} data-testid="data-usage">
      <h2 id="data-usage-title" className="ld-title">{t("Data usage")}</h2>
      <p className="ld-meta" data-testid="data-usage-period">{partial ? t("Since {date}", { date: sinceText }) : t("This month")}</p>
      <ul className="mt-2 list-none m-0 p-0" data-testid="data-usage-rows">
        {rows.map(r => {
          const f = formatBytes(r.bytes);
          return (
            <li key={r.key} className="ld-row" style={{ paddingLeft: 0, paddingRight: 0, alignItems: 'flex-start' }}>
              <span className="ld-row__text">
                <span className="ld-body block" style={{ fontWeight: 500 }}>{r.label}</span>
                <span className="ld-small block">{r.hint}</span>
              </span>
              <span className="ld-body tabular-nums shrink-0" style={{ fontWeight: 600 }}>{usage ? `${f.value} ${t(f.unit)}` : '…'}</span>
            </li>
          );
        })}
      </ul>
      {nothing && <p className="ld-small !mt-2 !mb-2" data-testid="data-usage-empty">{t("Nothing counted yet this month.")}</p>}

      {/* The whole row is the touch target (as Row in LedgerSettingsFull); the switch takes the keyboard. */}
      <div className="ld-row cursor-pointer select-none" style={{ paddingLeft: 0, paddingRight: 0 }} onClick={() => onDataSaver(!dataSaver)}>
        <span className="ld-row__icon" aria-hidden="true"><Video size={18} /></span>
        <span className="ld-row__text">
          <span className="ld-body block" style={{ fontWeight: 500 }} id="data-usage-saver">{t("Data saver")}</span>
          <span className="ld-small block">{t("Video calls start at 360p, 15 frames per second")}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={dataSaver}
          aria-labelledby="data-usage-saver"
          onClick={(e) => { e.stopPropagation(); onDataSaver(!dataSaver); }}
          className="icon-btn ld-switch"
          data-testid="data-usage-saver"
        >
          <span className="icon-btn ld-switch__knob" aria-hidden="true" />
        </button>
      </div>

      <p className="ld-small !mt-2">{t("Counted on this device and never sent.")}</p>
      <p className="ld-small !mt-1">{t("Messages and the wallet are not counted here: their libraries do not report what they use.")}</p>
    </section>
  );
}
