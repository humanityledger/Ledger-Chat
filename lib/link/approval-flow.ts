/**
 * lib/link/approval-flow.ts — keeps "Link a computer" one flow on the phone (24 Dec 2026).
 *
 * The computer asks for its approval a few seconds after the code was scanned. The scanner
 * (components/link/LinkComputerScanner.tsx) stays open for it, and the question itself is asked by
 * components/link/LinkedDeviceApprover.tsx, mounted in the chat. They share only this:
 *   - whether an approver is on this page (the scanner also opens on /connect, where there is none);
 *   - the outcome of an approval, by the id of the computer.
 */
export const LINK_APPROVAL_EVENT = 'hl:link-approval';
export interface LinkApprovalDetail { deviceId: string; kind: 'xmtp' | 'aztec'; ok: boolean; /** The earlier messages go to it too. */ history: boolean }

/** How long the scanner waits for the computer's question. A computer that is already registered never asks. */
export const APPROVAL_WAIT_MS = 60_000;

let approvers = 0;
/** An approver that can answer is on this page. Returns the function that takes it off. */
export function registerApprover(): () => void {
  approvers += 1;
  let on = true;
  return () => { if (on) { on = false; approvers -= 1; } };
}
export const approverReady = (): boolean => approvers > 0;

export function tellApproval(detail: LinkApprovalDetail): void {
  try { window.dispatchEvent(new CustomEvent<LinkApprovalDetail>(LINK_APPROVAL_EVENT, { detail })); } catch { /* no window */ }
}
