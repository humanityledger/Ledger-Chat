/**
 * lib/sync/device-setup.ts — what a new device knows about bringing the person's chats to it
 * (2 Dec 2026, launch hardening). In memory, one per tab; nothing is sent anywhere.
 *
 *   none     — not a new device here, or nothing to say
 *   opening  — first run of this installation: the DMs with the people on the contact list are
 *              being opened (bootstrapNewDevice), and the person's other devices were told
 *   ready    — that run finished: `opened` chats were opened here; the rest arrive as the person's
 *              other open devices add this one (cover), and new messages arrive from now on
 *   partial  — the run finished but some chats could not be opened; it is tried again
 *
 * The chat list shows it (components/chat/SyncStatusStrip.tsx). Earlier messages come from the person's
 * other devices, once they say yes there (lib/sync/history-relay.ts, 23 Dec 2026).
 */
export type DeviceSetupPhase = 'none' | 'opening' | 'ready' | 'partial';
export interface DeviceSetup { phase: DeviceSetupPhase; total: number; opened: number; at: number; /** Earlier messages can arrive from another device (history relay or native sync). */ history: boolean }

let state: DeviceSetup = { phase: 'none', total: 0, opened: 0, at: 0, history: false };
const subs = new Set<(s: DeviceSetup) => void>();

export function getDeviceSetup(): DeviceSetup { return state; }

export function setDeviceSetup(next: Partial<DeviceSetup>, now: number = Date.now()): void {
  state = { ...state, ...next, at: now };
  for (const fn of [...subs]) { try { fn(state); } catch { /* one listener does not stop the rest */ } }
}

export function onDeviceSetup(fn: (s: DeviceSetup) => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}

/** How long the "ready" line stays after the first run. */
export const READY_VISIBLE_MS = 12_000;

export function __resetDeviceSetupForTests(): void { state = { phase: 'none', total: 0, opened: 0, at: 0, history: false }; subs.clear(); }
