/**
 * lib/payments/address-share.ts: getting the two Aztec addresses a private payment needs into a
 * conversation, without a hidden step (2 Dec 2026).
 *
 * A private payment goes to the address the other person shared, with a proof (G7), in this chat.
 * Before, sharing it was only offered under "Private agreement", so "Private payment" and "Request a
 * payment" stopped at "has not shared an Aztec address" with no way forward. Now:
 *  - whoever requests a payment shares their own address with the request (they want to be paid);
 *  - whoever wants to pay can ask for the address: an hl.address_request message, shown to the
 *    other person as a card with one button that shares theirs.
 * Nothing here pins or trusts an address: recordPeerAnnouncement still checks every proof.
 */
import { announcementFor, verifiedAnnouncementFor } from '@/lib/aztec/peer-binding';

export { ADDRESS_REQUEST_TYPE, SHARE_ADDRESS_EVENT, PEER_BINDING_EVENT, buildAddressRequest, parseAddressRequest } from './address-request';

const isInbox = (v?: string) => !!v && !/^0x[0-9a-fA-F]{40}$/.test(v);

/**
 * The announcement of this wallet's Aztec address for this conversation: signed (version 2, G7)
 * when both inbox IDs are known, which is what payments on Aztec Alpha need. Throws when the
 * private wallet is not open, or the proof cannot be made.
 */
export async function addressAnnouncement(
  wallet: { state: { aztecAddress?: string | null }; aztecAddressProof(self: string, peer: string): Promise<any> },
  selfInboxId: string | undefined,
  peerInboxId: string | undefined,
): Promise<string> {
  const address = wallet.state.aztecAddress;
  if (!address) throw new Error('Open your private wallet first.');
  if (isInbox(selfInboxId) && isInbox(peerInboxId)) {
    return verifiedAnnouncementFor(address, await wallet.aztecAddressProof(selfInboxId!, peerInboxId!));
  }
  return announcementFor(address);
}

/**
 * Why "Send privately" is off: one sentence (an i18n key, with {who}) and, where there is one, the
 * action that removes it. Null when nothing blocks the payment.
 */
export type PayBlocker = {
  kind: 'checking' | 'noAddress' | 'unverified' | 'viewing' | 'other' | 'amount' | 'fingerprint' | 'ack';
  text: string;
  vars?: { who: string };
  action?: 'ask';
};

/** The first thing that keeps a private payment from going out, in the order a person meets them. */
export function payBlocker(p: {
  who: string;
  payee: { address?: string; verified: boolean; viewing?: boolean } | null;
  amount: string;
  amountProblem?: string | null;
  otherProblem?: string | null;
  fingerprintConfirmed: boolean;
  ackNeeded: boolean;
  acked: boolean;
}): PayBlocker | null {
  const vars = { who: p.who };
  if (p.payee === null) return { kind: 'checking', text: 'Checking the saved address…' };
  if (!p.payee.address) return { kind: 'noAddress', action: 'ask', vars, text: '{who} has not shared an Aztec address in this chat yet.' };
  // G7 v3: the address has its proof, and what is missing is their device. It answers by itself once their wallet is open.
  if (!p.payee.verified && p.payee.viewing === false) return { kind: 'viewing', action: 'ask', vars, text: "{who}'s device has not shown yet that it can read what you send. It does so by itself when {who} opens their private wallet." };
  if (!p.payee.verified) return { kind: 'unverified', action: 'ask', vars, text: "{who}'s address has no proof yet. Ask them to share it again: payments need a verified address." };
  if (p.otherProblem) return { kind: 'other', text: p.otherProblem };
  if (!p.amount.trim()) return { kind: 'amount', text: 'Enter an amount.' };
  if (p.amountProblem) return { kind: 'amount', text: p.amountProblem };
  if (!p.fingerprintConfirmed) return { kind: 'fingerprint', vars, text: 'Confirm that the fingerprint matches {who}.' };
  if (p.ackNeeded && !p.acked) return { kind: 'ack', text: 'Tick the Aztec Alpha notice below.' };
  return null;
}

/** Which blockers the form says in its own line (the others already have a box of their own). */
export function saysBlocker(b: PayBlocker | null): boolean {
  return !!b && (b.kind === 'viewing' || b.kind === 'fingerprint' || b.kind === 'ack' || (b.kind === 'amount' && b.text === 'Enter an amount.'));
}
