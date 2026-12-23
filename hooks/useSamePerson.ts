'use client';
/** "Is it still the same person?" for the chat that is open, and "is this new device yours?" (docs/design/SAME_PERSON.md). */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Status } from '@/lib/same-person/core';
import { SAME_PERSON_EVENT, answerFor, askDocument, checkPeer, confirmPeer, lastStatus, myDevices, samePersonOn, setCurrent, shareWith, type MyDevices } from '@/lib/same-person/service';

type Devices = { inboxId: string; ids: string[] };
export interface SamePerson {
  /** The chat's client is there: a passport request can be picked up again. */
  ready: boolean;
  /** About the person of the open chat; null while there is nothing to say. */
  status: Status | null;
  mine: MyDevices;
  /** What the chat has just read of their devices. */
  check: (peer: string, devices: Devices, before: { inbox: string; ids: string[] } | null) => void;
  /** Runs it at once, or, when we cannot confirm who it is, shows why first. */
  guard: (peer: string, run: () => void) => void;
  /** The person whose payment waits for you to be sure. */
  held: string | null;
  release: () => void;
  confirm: (peer: string, share: boolean) => Promise<void>;
  answer: (id: string, yes: boolean) => Promise<void>;
  later: (id: string) => void;
}

const NOTHING: MyDevices = { asks: [], self: null, passport: false };
/** Devices of mine are looked at on opening, on coming back and when something is said; not more often than this. */
const MINE_EVERY_MS = 60_000;

export function useSamePerson(client: any, owner: string | null | undefined, peer: string | null | undefined, nameOf: (address: string) => string): SamePerson {
  const on = samePersonOn() && !!client && !!owner;
  const me = String(owner ?? '').toLowerCase();
  const [status, setStatus] = useState<{ peer: string; s: Status } | null>(null);
  const [mine, setMine] = useState<MyDevices>(NOTHING);
  const [held, setHeld] = useState<string | null>(null);
  const last = useRef<{ peer: string; devices: Devices } | null>(null);
  const names = useRef(nameOf);
  names.current = nameOf;
  const looked = useRef(0);
  const closed = useRef(new Set<string>());

  const check = useCallback((who: string, devices: Devices, before: { inbox: string; ids: string[] } | null) => {
    if (!on) return;
    last.current = { peer: who, devices };
    void checkPeer(client, me, who, devices, (a) => names.current(a), before)
      .then((s) => { if (last.current?.peer === who) setStatus({ peer: who, s }); })
      .catch(() => {});
    void shareWith(client, me, devices.inboxId.toLowerCase());
  }, [client, me, on]);

  const lookAtMine = useCallback(async () => {
    if (!on) return;
    looked.current = Date.now();
    const m = await myDevices(client, me).catch(() => NOTHING);
    setMine({ ...m, asks: m.asks.filter((a) => !closed.current.has(a.id)) });
  }, [client, me, on]);

  // Settings has no client of its own: the passport is linked to the device of this chat (lib/same-person/service.ts).
  useEffect(() => { if (on) setCurrent(client, me); return () => setCurrent(null, ''); }, [client, me, on]);

  useEffect(() => {
    if (!on) return;
    void askDocument(client, me).catch(() => {}).then(lookAtMine);
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - looked.current > MINE_EVERY_MS) void lookAtMine(); };
    const heard = () => { void lookAtMine(); if (last.current) check(last.current.peer, last.current.devices, null); };
    document.addEventListener('visibilitychange', again);
    window.addEventListener(SAME_PERSON_EVENT, heard);
    const t = setInterval(again, 5 * MINE_EVERY_MS);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', again); window.removeEventListener(SAME_PERSON_EVENT, heard); };
  }, [check, client, lookAtMine, me, on]);

  const guard = useCallback((who: string, run: () => void) => {
    const s = samePersonOn() && me && who ? lastStatus(me, who) : null;
    if (s && s.state !== 'same') { setStatus({ peer: who, s }); setHeld(who); } else run();
  }, [me]);
  const confirm = useCallback(async (who: string, share: boolean) => {
    const s = await confirmPeer(client, me, who, share);
    setHeld(null);
    if (s) setStatus({ peer: who, s });
  }, [client, me]);
  const answer = useCallback(async (id: string, yes: boolean) => {
    closed.current.add(id);
    try { await answerFor(client, me, id, yes); } finally { void lookAtMine(); }
  }, [client, lookAtMine, me]);
  const later = useCallback((id: string) => { closed.current.add(id); setMine((m) => ({ ...m, asks: m.asks.filter((a) => a.id !== id) })); }, []);

  return { ready: on, status: status && peer && status.peer.toLowerCase() === peer.toLowerCase() ? status.s : null, mine, check, guard, held, release: useCallback(() => setHeld(null), []), confirm, answer, later };
}
