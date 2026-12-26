/** lib/backup/archive-argon2.ts — the passphrase of a copy of the chats, made into a key. Used by the worker, and by the page without one. */
import { argon2id } from '@noble/hashes/argon2';

export interface Argon2Cost { m: number; t: number; p: number }
export interface KdfRequest { passphrase: Uint8Array; salt: Uint8Array; cost: Argon2Cost }

/** 32 bytes. The library, not our code: checked against RFC 9106 and the C library in test/unit/backup/encrypted-archive.test.ts. */
export const argon2idHere = ({ passphrase, salt, cost }: KdfRequest): Uint8Array => argon2id(passphrase, salt, { ...cost, dkLen: 32 });
