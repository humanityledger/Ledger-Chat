/**
 * lib/chat/chat-folders.ts
 *
 * Design 052 (22 Dec 2026): chat folders. Pure: what the synced state says the folders are, and the
 * changes to write for each action. The state lives in the device-sync store (lib/sync/runtime.ts,
 * setSynced) and travels only between your own devices, in the XMTP sync group (end-to-end
 * encrypted). Nothing reaches our server or the people in your chats.
 *
 *   folder:<id>              the folder's name, or null once deleted
 *   infolder:<id>:<chat>     true while that chat is in the folder, else null
 *
 * One key per chat, so two devices adding different chats at the same moment keep both
 * (last writer wins per key, lib/sync/lww.ts). Ficha: docs/plan/fichas/052-carpetas.md.
 */
import { isValidOp, type SyncValue } from '@/lib/sync/lww';

export const FOLDER_PREFIX = 'folder:';
export const IN_FOLDER_PREFIX = 'infolder:';
/** A technical guard: each chat of each folder is one synced key. */
export const MAX_FOLDERS = 20;
export const MAX_FOLDER_NAME = 40;
const FOLDER_ID = /^[a-z0-9]{6,24}$/;

export interface ChatFolder {
  id: string;
  name: string;
  /** The chats in it, lower case, in a stable order. */
  peers: string[];
}

export type FolderFilter = `folder:${string}`;

export function folderFilter(id: string): FolderFilter {
  return `folder:${id}`;
}

/** The folder id a list filter points at, or null for the fixed filters. */
export function folderIdOfFilter(filter: string | null | undefined): string | null {
  if (typeof filter !== 'string' || !filter.startsWith(FOLDER_PREFIX)) return null;
  const id = filter.slice(FOLDER_PREFIX.length);
  return FOLDER_ID.test(id) ? id : null;
}

/** Created on this device: the time in base 36 and 4 random characters, so ids sort by creation. */
export function newFolderId(now = Date.now(), random: () => number = Math.random): string {
  let tail = '';
  for (let i = 0; i < 4; i++) tail += Math.floor(Math.max(0, Math.min(0.999999, random())) * 36).toString(36);
  return Math.max(0, Math.floor(now)).toString(36).padStart(9, '0') + tail;
}

/** Spaces collapsed, control characters out, at most 40 characters (by code point). */
export function cleanFolderName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const flat = raw.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(flat).slice(0, MAX_FOLDER_NAME).join('').trim();
}

const lower = (s: string) => s.toLowerCase();

/**
 * The folders in the synced state. Accepts the store's ops ([key, value, …]) or plain entries.
 * Tombstones (null), chats of folders that do not exist and malformed keys are skipped.
 */
export function readFolders(entries: Iterable<readonly [string, unknown, ...unknown[]]>): ChatFolder[] {
  const names = new Map<string, string>();
  const members = new Map<string, Set<string>>();
  for (const e of entries) {
    const [key, value] = e;
    if (typeof key !== 'string') continue;
    if (key.startsWith(FOLDER_PREFIX)) {
      const id = key.slice(FOLDER_PREFIX.length);
      const name = cleanFolderName(value);
      if (FOLDER_ID.test(id) && name) names.set(id, name);
    } else if (key.startsWith(IN_FOLDER_PREFIX) && value === true) {
      const rest = key.slice(IN_FOLDER_PREFIX.length);
      const i = rest.indexOf(':');
      if (i < 0) continue;
      const id = rest.slice(0, i);
      const peer = lower(rest.slice(i + 1));
      if (!FOLDER_ID.test(id) || !peer) continue;
      if (!members.has(id)) members.set(id, new Set());
      members.get(id)!.add(peer);
    }
  }
  return [...names.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, name]) => ({ id, name, peers: [...(members.get(id) ?? [])].sort() }));
}

export type FolderProblem = 'empty' | 'duplicate' | 'too-many';

/** Why a name cannot be saved, or null. `exceptId` is the folder being renamed. */
export function folderNameProblem(name: string, folders: ReadonlyArray<ChatFolder>, exceptId?: string): FolderProblem | null {
  const clean = cleanFolderName(name);
  if (!clean) return 'empty';
  const k = clean.toLocaleLowerCase();
  if (folders.some(f => f.id !== exceptId && f.name.toLocaleLowerCase() === k)) return 'duplicate';
  return null;
}

/** Whether the sync channel accepts this chat in a folder (it takes addresses and XMTP group ids). */
export function canFileChat(peer: string): boolean {
  return typeof peer === 'string' && isValidOp([`${IN_FOLDER_PREFIX}aaaaaa:${lower(peer)}`, true, 1, 'device']);
}

type Changes = Record<string, SyncValue>;

function chatChanges(id: string, before: ReadonlyArray<string>, after: Iterable<string>): Changes {
  const changes: Changes = {};
  const prev = new Set(before.map(lower));
  const next = new Set<string>();
  for (const p of after) if (typeof p === 'string' && p && canFileChat(p)) next.add(lower(p));
  for (const p of next) if (!prev.has(p)) changes[`${IN_FOLDER_PREFIX}${id}:${p}`] = true;
  for (const p of prev) if (!next.has(p)) changes[`${IN_FOLDER_PREFIX}${id}:${p}`] = null;
  return changes;
}

export function createFolder(
  folders: ReadonlyArray<ChatFolder>,
  name: string,
  peers: Iterable<string>,
  id = newFolderId(),
): { folder: ChatFolder; changes: Changes } | { problem: FolderProblem } {
  if (folders.length >= MAX_FOLDERS) return { problem: 'too-many' };
  const problem = folderNameProblem(name, folders);
  if (problem) return { problem };
  const clean = cleanFolderName(name);
  const changes: Changes = { [`${FOLDER_PREFIX}${id}`]: clean, ...chatChanges(id, [], peers) };
  const added = Object.keys(changes).filter(k => k.startsWith(IN_FOLDER_PREFIX)).map(k => k.slice(IN_FOLDER_PREFIX.length + id.length + 1)).sort();
  return { folder: { id, name: clean, peers: added }, changes };
}

/** A new name and/or new chats for a folder: only what changed is written. */
export function editFolder(
  folders: ReadonlyArray<ChatFolder>,
  folder: ChatFolder,
  name: string,
  peers: Iterable<string>,
): { changes: Changes } | { problem: FolderProblem } {
  const problem = folderNameProblem(name, folders, folder.id);
  if (problem) return { problem };
  const clean = cleanFolderName(name);
  const changes: Changes = chatChanges(folder.id, folder.peers, peers);
  if (clean !== folder.name) changes[`${FOLDER_PREFIX}${folder.id}`] = clean;
  return { changes };
}

/** The folder and each of its chats; the chats themselves are not touched. */
export function deleteFolder(folder: ChatFolder): Changes {
  const changes: Changes = { [`${FOLDER_PREFIX}${folder.id}`]: null };
  for (const p of folder.peers) changes[`${IN_FOLDER_PREFIX}${folder.id}:${lower(p)}`] = null;
  return changes;
}

export function inFolder(folder: ChatFolder | null | undefined, peer: string | null | undefined): boolean {
  return !!folder && typeof peer === 'string' && folder.peers.includes(lower(peer));
}

/** «N chats» counts only the chats of the folder that are in your list now. */
export function folderChatCount(folder: ChatFolder, listed: ReadonlySet<string>): number {
  return folder.peers.filter(p => listed.has(p)).length;
}

export function folderCountLabel(n: number): [string, Record<string, number>?] {
  return n === 1 ? ['1 chat'] : ['{count} chats', { count: n }];
}

export function folderProblemText(p: FolderProblem): [string, Record<string, number>?] {
  return p === 'empty' ? ['Give the folder a name.']
    : p === 'duplicate' ? ['You already have a folder with that name.']
      : ['You have {max} folders, the most there can be. Delete one to make another one.', { max: MAX_FOLDERS }];
}
