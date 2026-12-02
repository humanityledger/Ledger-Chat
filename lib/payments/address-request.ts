/**
 * lib/payments/address-request.ts: the address request message and the two window events of
 * lib/payments/address-share.ts. No dependencies, so the chat screen can import it without loading
 * the Aztec code.
 */
export const ADDRESS_REQUEST_TYPE = 'hl.address_request';

/** The card's button asks the chat to share this person's address (LedgerChatV2 listens). */
export const SHARE_ADDRESS_EVENT = 'hl:share-aztec-address';
/** A peer's address was recorded on this device: open payment sheets look again. */
export const PEER_BINDING_EVENT = 'hl:peer-binding';

/** The exact text of an address request. Key order fixed so the chat recognises it ('{"type":"hl.'). */
export function buildAddressRequest(id: string = randomId()): string {
  return JSON.stringify({ type: ADDRESS_REQUEST_TYPE, version: 1, id });
}

export function parseAddressRequest(content: unknown): { id: string } | null {
  if (typeof content !== 'string' || content.length > 256 || !content.startsWith(`{"type":"${ADDRESS_REQUEST_TYPE}"`)) return null;
  try {
    const o = JSON.parse(content) as { type?: unknown; version?: unknown; id?: unknown };
    return o.type === ADDRESS_REQUEST_TYPE && o.version === 1 && typeof o.id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(o.id) ? { id: o.id } : null;
  } catch {
    return null;
  }
}

function randomId(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

