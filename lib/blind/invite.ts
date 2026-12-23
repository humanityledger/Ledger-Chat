/** What one phone hands to the other: the secret of the conversation, the box to read and the round it starts in. 40 bytes, 54 letters. */
export interface Invite { secret: Uint8Array; box: number; round: number }

export function packInvite(i: Invite): string {
  const b = new Uint8Array(40), v = new DataView(b.buffer);
  b.set(i.secret);
  v.setUint32(32, i.box);
  v.setUint32(36, i.round);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function readInvite(hash: string): Invite | null {
  const text = hash.replace(/^#/, '');
  if (!/^[\w-]{54}$/.test(text)) return null;
  try {
    const b = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), v = new DataView(b.buffer);
    return { secret: b.slice(0, 32), box: v.getUint32(32), round: v.getUint32(36) };
  } catch { return null; }
}
