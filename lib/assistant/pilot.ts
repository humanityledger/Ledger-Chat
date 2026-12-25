'use client';
/**
 * lib/assistant/pilot.ts: who sees the ways into Ledger Chat Agent (the row in the list, the menu of a message, Settings).
 *
 * "1": everyone. "pilot": the accounts of AGENT_PILOT_ACCOUNTS, on all their devices. It decides what the app shows and
 * guards nothing: in a pilot the page itself opens for anyone who has its address, and works with their own key.
 */
import { useEffect, useState } from 'react';
import { agentChatMode } from './config';

export async function askAgentPilot(account?: string | null, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchImpl('/api/agents/pilot', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return false;
    const b = (await r.json()) as { allowed?: unknown; account?: unknown } | null;
    // An answer about another account (the person has just changed) is not an answer.
    return b?.allowed === true && typeof b.account === 'string' && (!account || b.account.toLowerCase() === account.toLowerCase());
  } catch {
    return false; // no answer: not shown
  }
}

/** `account` starts the question again when the person changes; undefined asks about whoever is signed in. */
export function useAgentEntry(account?: string | null): boolean {
  const mode = agentChatMode();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (mode !== 'pilot' || account === null) return;
    let gone = false;
    setAllowed(false);
    void askAgentPilot(account).then((yes) => { if (!gone) setAllowed(yes); });
    return () => { gone = true; };
  }, [mode, account]);
  return mode === 'on' || (mode === 'pilot' && allowed);
}
