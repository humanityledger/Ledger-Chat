'use client';
/**
 * Settings › About › Open source licences (design 224, 23 Dec 2026; ficha
 * docs/plan/fichas/224-licencias.md).
 *
 * The open source the app uses: every package of package-lock.json that is not only for
 * development, with its version and the licence it declares (lib/about/oss-licenses.ts; the file is
 * written in the build by scripts/oss-licenses.mjs). A search by name or licence. Below, Ledger
 * Chat's own licence, which this row of About opened before (NOTICE).
 *
 * Not from the board: the version of each package is added (two versions can carry different
 * licences). The full text of each licence is not shown: package-lock.json does not carry it.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Scale, Search } from 'lucide-react';
import { LdCard, LdNote } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { filterLicenses, loadLicenses, OSS_FIRST_PAGE, OSS_MORE_PAGE, type OssPackage } from '@/lib/about/oss-licenses';

export const OWN_LICENSE_URL = 'https://github.com/humanityledger/Ledger-Chat/blob/main/NOTICE';

export type LicensesState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; packages: OssPackage[] };

/** Loading: still grey blocks, no shimmer (NORMA §5). */
function Skeleton({ label }: { label: string }) {
  const bar = (w: string, h = 12) => <span aria-hidden="true" style={{ display: 'block', width: w, height: h, borderRadius: 6, background: 'var(--ld-subtle)' }} />;
  return (
    <LdCard padded>
      <div className="flex flex-col gap-3" role="status" aria-label={label}>
        {[0, 1, 2, 3].map((k) => <div key={k} className="flex flex-col gap-1">{bar('55%', 14)}{bar('25%')}</div>)}
      </div>
    </LdCard>
  );
}

function OwnLicense() {
  const t = useT();
  return (
    <LdCard>
      <a className="ld-row" href={OWN_LICENSE_URL} target="_blank" rel="noopener noreferrer" data-testid="licenses-own">
        <span className="ld-row__icon" aria-hidden="true"><Scale size={18} /></span>
        <span className="ld-row__text">
          <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{t("Ledger Chat's licence")}</span>
          <span className="ld-small" style={{ display: 'block' }}>{t('MIT or Apache-2.0, at your option')}</span>
        </span>
        <ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)', flex: 'none' }} aria-hidden="true" />
      </a>
    </LdCard>
  );
}

/** The screen itself, from a state: what the harness and the tests draw. */
export function LicensesView({ state, onBack, initialQuery = '' }: { state: LicensesState; onBack: () => void; initialQuery?: string }) {
  const t = useT();
  const [query, setQuery] = useState(initialQuery);
  const [shown, setShown] = useState(OSS_FIRST_PAGE);
  const all = state.status === 'ready' ? state.packages : null;
  const matches = useMemo(() => (all ? filterLicenses(all, query) : []), [all, query]);
  const left = Math.max(0, matches.length - shown);
  return (
    <div className="flex flex-col gap-4" data-testid="settings-licenses">
      <div className="flex items-center gap-1">
        <button type="button" className="ld-icon-btn" aria-label={t('Back to About Ledger Chat')} onClick={onBack}>
          <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <h2 className="ld-title">{t('Open source licences')}</h2>
      </div>
      {state.status === 'loading' ? <Skeleton label={t('Loading…')} /> : state.status === 'error' ? (
        <LdNote>{t('The list could not be loaded. It is made when the app is built.')}</LdNote>
      ) : (
        <>
          <p className="ld-meta">{t('Open source we use: {n} packages, each with the licence it declares.', { n: state.packages.length })}</p>
          <label className="relative block">
            <span className="sr-only">{t('Search packages')}</span>
            <Search size={16} strokeWidth={1.9} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShown(OSS_FIRST_PAGE); }}
              placeholder={t('Search')}
              className="ld-card w-full h-11 pl-9 pr-3 ld-body outline-none"
              style={{ color: 'var(--ld-ink)' }}
              data-testid="licenses-search"
            />
          </label>
          {matches.length === 0 ? (
            <p className="ld-meta text-center py-6" role="status">{t('No package matches «{q}».', { q: query.trim() })}</p>
          ) : (
            <LdCard>
              <ul className="list-none m-0 p-0" data-testid="licenses-list">
                {matches.slice(0, shown).map((p) => (
                  <li key={`${p.name}@${p.version}`} className="ld-row">
                    <span className="ld-row__text">
                      <span className="ld-body" style={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{p.name}</span>
                      <span className="ld-small tabular-nums" style={{ display: 'block' }}>{p.version}</span>
                    </span>
                    <span className="ld-meta" style={{ flex: 'none', maxWidth: '45%', textAlign: 'right', overflowWrap: 'anywhere' }}>
                      {p.license ?? t('Not stated')}
                    </span>
                  </li>
                ))}
              </ul>
            </LdCard>
          )}
          {left > 0 && (
            <button type="button" className="ld-btn ld-btn--secondary w-full" style={{ minHeight: 44 }} onClick={() => setShown((n) => n + OSS_MORE_PAGE)} data-testid="licenses-more">
              {t('Show more ({n} left)', { n: left })}
            </button>
          )}
        </>
      )}
      <OwnLicense />
    </div>
  );
}

/** Loads the list on open: a static file of this site, no session, nothing stored. */
export function LicensesPanel({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<LicensesState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadLicenses().then((packages) => { if (alive) setState(packages ? { status: 'ready', packages } : { status: 'error' }); });
    return () => { alive = false; };
  }, []);
  return <LicensesView state={state} onBack={onBack} />;
}
