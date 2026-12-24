'use client';

/**
 * components/chat/settings/RelaySheet.tsx — Settings › Calls › Relay (design 209, wave 89).
 *
 * The relays your calls may use, from the Ledger Relay client that already exists (lib/relay, off
 * unless NEXT_PUBLIC_LEDGER_RELAY=1; LedgerSettingsFull shows the row only then): the
 * organisation's relays, set in the build, and the ones added on this device. Each row says, with
 * an icon and a word, whether the app could use it for calls now (lib/relay/relay-choice.ts asks
 * what iceFromRelays asks). «Check and add» saves only a relay that is ready for calls, and says
 * why when it saves nothing. Nothing changes which relay a call picks: the first one that answers,
 * then Ledger Chat's relay (/api/calls/ice) when the server has one.
 *
 * Not from the board: «Elige relay» as a choice (the app picks by itself), «Automático» and the
 * Ledger Relay Europa row (no such relay is deployed), the milliseconds (latency figures wait on
 * 159 and 181), «avisos» (the app does not use the relay's push yet, relay/README.md) and the
 * fingerprint (a web page cannot pin a relay's certificate: [FUNCIÓN PROPUESTA]).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Eye, Server, X } from 'lucide-react';
import { LdCard, LdSection, LdStatus } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import type { Relay } from '@/lib/relay/relays';
import { normaliseRelayUrl, organisationRelays, pinnedToOrganisation, userRelays } from '@/lib/relay/relays';
import {
  addUserRelay, checkRelay, relayAddProblem, relayCheckStatus, relayHost, relayRows, relayUrlProblem, removeUserRelay, withScheme,
  type RelayCheck,
} from '@/lib/relay/relay-choice';

/** How to run a relay: relay/README.md in the public repository. */
export const RELAY_HOWTO_URL = 'https://github.com/humanityledger/Ledger-Chat/blob/main/relay/README.md';

type Storage2 = Pick<Storage, 'getItem' | 'setItem'>;

export function RelaySheet({
  onClose,
  organisation = organisationRelays(),
  pinned = pinnedToOrganisation(),
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  fetchImpl,
}: {
  onClose: () => void;
  /** For the harness and tests; the app passes nothing and gets the build's values. */
  organisation?: Relay[];
  pinned?: boolean;
  storage?: Storage2 | null;
  fetchImpl?: typeof fetch;
}) {
  const t = useT();
  // One fetch for the life of the sheet (the harness passes a stub; the app, the browser's).
  const fetchRef = useRef<typeof fetch>(fetchImpl ?? ((i: RequestInfo | URL, init?: RequestInit) => fetch(i, init)));
  const [user, setUser] = useState<Relay[]>(() => userRelays(storage));
  const [checks, setChecks] = useState<Record<string, RelayCheck | 'checking'>>({});
  const [value, setValue] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const rows = relayRows({ organisation, user, pinned });
  const problem = value.trim() ? relayUrlProblem(value) : null;
  // The rows as the sheet opened: each is checked once. A relay added later was checked by «Check and add».
  const openingRows = useRef(rows);

  const check = useCallback((url: string) => {
    setChecks((c) => ({ ...c, [url]: 'checking' }));
    void checkRelay(url, fetchRef.current).then((r) => { if (alive.current) setChecks((c) => ({ ...c, [url]: r })); });
  }, []);

  useEffect(() => {
    for (const r of openingRows.current) check(r.url);
  }, [check]);

  const add = async () => {
    const url = normaliseRelayUrl(withScheme(value));
    setAdded(null);
    if (!url) { setAddError(relayAddProblem('invalid')); return; }
    if (rows.some((r) => r.url === url)) { setAddError(relayAddProblem('duplicate')); return; }
    setAdding(true);
    setAddError(null);
    const result = await checkRelay(url, fetchRef.current);
    if (!alive.current) return;
    setAdding(false);
    if (result !== 'ok') { setAddError(relayAddProblem(result)); return; }
    addUserRelay(url, storage);
    setUser(userRelays(storage));
    setChecks((c) => ({ ...c, [url]: 'ok' }));
    setValue('');
    setAdded(relayHost(url));
  };

  const remove = (url: string) => {
    removeUserRelay(url, storage);
    setUser(userRelays(storage));
    setAdded(null);
  };

  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="relay-sheet">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="ld-title">{t("Relay")}</h3>
          <p className="ld-meta !mt-1">{t("For calls")}</p>
        </div>
        <button type="button" onClick={onClose} className="ld-icon-btn" aria-label={t("Close")} style={{ marginRight: -10, marginTop: -10 }}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Eye size={16} aria-hidden="true" /></span>
        <span>{t("A relay carries your calls when they cannot connect directly, and always while «Always through the relay» is on. It only passes encrypted voice and video, so it cannot listen, but it sees your IP address and when you call.")}</span>
      </div>

      <LdSection>{t("Relays")}</LdSection>
      {rows.length === 0 ? (
        <p className="ld-meta" data-testid="relay-empty">{t("No relay added yet.")}</p>
      ) : (
        <LdCard>
          <ul className="m-0 p-0 list-none" data-testid="relay-list">
            {rows.map((r) => {
              const st = relayCheckStatus(checks[r.url] ?? 'checking');
              return (
                <li key={r.url} className="ld-row">
                  <span className="ld-row__icon" aria-hidden="true"><Server size={18} /></span>
                  <span className="ld-row__text">
                    <span className="ld-body block truncate" style={{ fontWeight: 500 }}>{relayHost(r.url)}</span>
                    <span className="ld-small flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{r.source === 'organisation' ? t("From your organisation") : t("Added on this device")}</span>
                      <LdStatus kind={st.kind}>{t(st.label)}</LdStatus>
                    </span>
                  </span>
                  {r.source === 'user' && (
                    <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact shrink-0" onClick={() => remove(r.url)} aria-label={t("Remove {host}", { host: relayHost(r.url) })}>
                      {t("Remove")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </LdCard>
      )}
      <p className="ld-small">{t("Calls use the relay that answers first. When none is ready, they use Ledger Chat's relay, if the server has one. Changes reach your calls the next time you open Ledger Chat, or sooner.")}</p>

      {pinned ? (
        <p className="ld-small" data-testid="relay-pinned">{t("Your organisation lets calls use only its own relays.")}</p>
      ) : (
        <>
          <LdSection>{t("Add your own")}</LdSection>
          <div>
            <label htmlFor="relay-url" className="ld-label block !mb-1.5">{t("Address")}</label>
            <input
              id="relay-url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t("https://relay.example.org")}
              value={value}
              onChange={(e) => { setValue(e.target.value); setAddError(null); setAdded(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !problem && value.trim() && !adding) void add(); }}
              className="w-full h-12 rounded-[10px] border px-4 font-mono text-[14px] outline-none"
              style={{ borderColor: 'var(--ld-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)' }}
            />
            {problem && <p role="alert" className="ld-meta !mt-2" style={{ color: 'var(--ld-danger)' }}>{t(problem)}</p>}
            {addError && (
              <p role="alert" className="mt-2 flex flex-col gap-0.5" data-testid="relay-add-error">
                <LdStatus kind="danger">{t(addError)}</LdStatus>
                <span className="ld-small">{t("Nothing was saved.")}</span>
              </p>
            )}
            {added && <p role="status" className="mt-2" data-testid="relay-added"><LdStatus kind="ok">{t("Added {host}.", { host: added })}</LdStatus></p>}
          </div>
          <p className="ld-small">{t("The relays you add stay on this device. They are not copied to your other devices or sent to our server.")}</p>
          <button type="button" className="ld-btn ld-btn--primary" disabled={!value.trim() || !!problem || adding} aria-busy={adding || undefined} onClick={() => void add()}>
            {adding ? t("Checking…") : t("Check and add")}
          </button>
        </>
      )}

      <a href={RELAY_HOWTO_URL} target="_blank" rel="noopener noreferrer" className="ld-btn ld-btn--text self-start">
        {t("How to run a Ledger Relay")}
        <ExternalLink size={16} aria-hidden="true" />
      </a>
    </div>
  );
}
