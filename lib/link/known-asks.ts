/**
 * What a linked computer can ask this phone to sign (lib/link/channel.ts, SignKind), read from the request itself. The phone answers
 * only these three, word for word; for anything else there is no question on the screen and no signature.
 *
 * The texts are the ones that the SDK the app ships writes (@xmtp/browser-sdk 5.2.0), taken from the real one in scripts/xmtp/lab. If a
 * new version of the SDK changes them, test/unit/link/known-asks.test.ts has the old ones and this file has to learn the new ones first.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import type { WalletTypedData } from '@/lib/aztec/wallet/keys';

export type KnownAsk =
  /** The computer joins the chats, with one device of its own. */
  | { what: 'chats' }
  /** Other devices of the account leave the chats: the network takes ten, and the computer makes room (lib/xmtp/client.ts). */
  | { what: 'remove'; devices: number; thisPhone: boolean }
  /** The private wallet, on the network of this app. What is signed is this phone's own text and not the one that came. */
  | { what: 'wallet'; typedData: WalletTypedData };

/** What this phone knows by itself. `inbox` and `device` are those of its open chat (currentIds in lib/same-person/service.ts), if it is open. */
export interface Here { owner: string; wallet: WalletTypedData; inbox?: string; device?: string }

// No look-behind and no other novelty: this is in the first code of the chat, and a browser that does not know one opens nothing at all.
const HEX = '[0-9a-fA-F]';
const HEAD = `XMTP : Authenticate to inbox\\n\\nInbox ID: (${HEX}{64})\\nCurrent time: \\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\dZ\\n\\n`;
const FOOT = '\\n\\nFor more info: https://xmtp\\.org/signatures';
const REVOKE = `- Revoke messaging access from app\\n {1,4}\\(ID: ${HEX}{64}\\)`;
const JOIN = new RegExp(`^${HEAD}(?:- Create inbox\\n {1,4}\\(Owner: (0x${HEX}{40})\\)\\n)?- Grant messaging access to app\\n {1,4}\\(ID: ${HEX}{64}\\)${FOOT}$`);
const REMOVE = new RegExp(`^${HEAD}(${REVOKE}(?:\\n${REVOKE})*)${FOOT}$`);

/** The only inbox that a new account gets: the network names it after the address and the number 1. */
export const firstInboxOf = (owner: string): string => bytesToHex(sha256(utf8ToBytes(`${owner.toLowerCase()}1`)));

/** The same object whatever the order of its keys. */
const flat = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(flat).join(',')}]`
    : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${flat((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v) ?? 'undefined';

function read(payload: unknown, here: Here): KnownAsk | null {
  const p = payload as { kind?: unknown; message?: unknown; typedData?: unknown } | null, same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  if (p?.kind === 'xmtp' && typeof p.message === 'string') {
    const join = JOIN.exec(p.message), remove = join ? null : REMOVE.exec(p.message), inbox = (join ?? remove)?.[1];
    if (!inbox || (here.inbox && !same(inbox, here.inbox))) return null; // of this account, and not of another one
    if (join) return !join[2] || (same(join[2], here.owner) && same(inbox, firstInboxOf(here.owner))) ? { what: 'chats' } : null;
    const out = new Set((remove![2].match(new RegExp(`${HEX}{64}`, 'g')) ?? []).map((id) => id.toLowerCase()));
    return { what: 'remove', devices: out.size, thisPhone: !!here.device && out.has(here.device.toLowerCase()) };
  }
  if (p?.kind === 'aztec' && flat(p.typedData) === flat(here.wallet)) return { what: 'wallet', typedData: here.wallet };
  return null;
}
export function knownAsk(payload: unknown, here: Here): KnownAsk | null {
  try { return read(payload, here); } catch { return null; } // a structure made to exhaust whoever reads it
}
