/**
 * lib/agents/linked-agents.ts: the signed-in person's linked agents, in the browser
 * (docs/design/AGENT_BRIDGE.md §3). One fetch of GET /api/agents, shared by every message bubble;
 * refreshed after linking or revoking. When agents are off (503) or nobody is signed in (401), the
 * list is empty and no message is ever shown as an agent's.
 */
import { useSyncExternalStore } from 'react';
import type { AgentLinkView } from './service';

export const AGENT_REPLY_EVENT = 'ledgerchat:agent-reply';
export interface AgentReplyDetail { text: string; peerAddress: string }

type State = { status: 'idle' | 'loading' | 'ready' | 'off' | 'error'; agents: AgentLinkView[] };
let state: State = { status: 'idle', agents: [] };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l();
}

/** The active link for a peer address, or null. Revoked links never match. */
export function activeAgentFor(address: string | null | undefined, agents: AgentLinkView[]): AgentLinkView | null {
  if (!address) return null;
  const a = address.toLowerCase();
  return agents.find((x) => !x.revokedAt && x.agentAddress === a) ?? null;
}

export function refreshLinkedAgents(fetchImpl: typeof fetch = fetch): Promise<void> {
  if (inflight) return inflight;
  set({ ...state, status: state.status === 'ready' ? 'ready' : 'loading' });
  inflight = (async () => {
    try {
      const res = await fetchImpl('/api/agents', { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 503 || res.status === 401 || res.status === 403) { set({ status: 'off', agents: [] }); return; }
      if (!res.ok) { set({ status: 'error', agents: state.agents }); return; }
      const body = await res.json().catch(() => null);
      const agents = Array.isArray(body?.agents) ? (body.agents as AgentLinkView[]) : [];
      set({ status: 'ready', agents });
    } catch {
      set({ status: 'error', agents: state.agents });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (state.status === 'idle' && typeof window !== 'undefined') void refreshLinkedAgents();
  return () => { listeners.delete(l); };
}

const getSnapshot = () => state;
const getServerSnapshot = (): State => ({ status: 'idle', agents: [] });

export function useLinkedAgents(): State & { refresh: () => Promise<void> } {
  const s = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ...s, refresh: () => refreshLinkedAgents() };
}

/** Tests only. */
export function __resetLinkedAgentsForTests() {
  state = { status: 'idle', agents: [] };
  inflight = null;
  listeners.clear();
}
