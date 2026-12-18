// lib/wallet/localAddressBook.ts
// Sovereign Local Address Book - 100% Client Side, Zero-Knowledge

import { syncLocal } from '@/lib/sync/syncBridge';

export interface LocalContact {
  id: string;
  peerAddress: string;
  name: string;
  avatar?: string;
  createdAt: number;
}

const getStorageKey = (walletAddress: string) => `ledger_contacts_${walletAddress.toLowerCase()}`;

// A20 (18 Dec 2026): the chat list asks for a name per row on every render, and each call parsed the
// whole contact list. The parse is kept until the stored text changes (any writer, any tab).
let parsed: { key: string; raw: string; list: LocalContact[]; byPeer: Map<string, LocalContact> } | null = null;

function readContacts(walletAddress: string): { list: LocalContact[]; byPeer: Map<string, LocalContact> } {
  const key = getStorageKey(walletAddress);
  const raw = localStorage.getItem(key) || '';
  if (parsed && parsed.key === key && parsed.raw === raw) return parsed;
  let list: LocalContact[] = [];
  try { list = raw ? (JSON.parse(raw) as LocalContact[]) : []; } catch (e) { console.error("Failed to parse local contacts", e); list = []; }
  const byPeer = new Map<string, LocalContact>();
  for (const c of Array.isArray(list) ? list : []) if (c?.peerAddress) byPeer.set(String(c.peerAddress).toLowerCase(), c);
  parsed = { key, raw, list: Array.isArray(list) ? list : [], byPeer };
  return parsed;
}

export const getLocalContacts = (walletAddress: string): LocalContact[] => {
  if (typeof window === 'undefined') return [];
  try {
    // A copy: callers change the array they get (saveLocalContact pushes into it).
    return [...readContacts(walletAddress).list];
  } catch (e) {
    console.error("Failed to parse local contacts", e);
    return [];
  }
};

export const saveLocalContact = (walletAddress: string, contact: Omit<LocalContact, 'id' | 'createdAt'>): LocalContact => {
  const contacts = getLocalContacts(walletAddress);
  const existingIndex = contacts.findIndex(c => c.peerAddress.toLowerCase() === contact.peerAddress.toLowerCase());
  
  const newContact: LocalContact = {
    id: existingIndex >= 0 ? contacts[existingIndex].id : crypto.randomUUID(),
    peerAddress: contact.peerAddress.toLowerCase(),
    name: contact.name,
    avatar: contact.avatar,
    createdAt: existingIndex >= 0 ? contacts[existingIndex].createdAt : Date.now(),
  };

  if (existingIndex >= 0) {
    contacts[existingIndex] = newContact;
  } else {
    contacts.push(newContact);
  }

  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(contacts));
  syncLocal(walletAddress, { [`contact:${newContact.peerAddress}`]: JSON.stringify(newContact) });
  
  // Dispatch a custom event so the UI can update instantly across components
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_contacts_updated', { detail: { walletAddress, contacts } }));
  }
  
  return newContact;
};

export const resolveContactName = (walletAddress: string, peerAddress: string): string | null => {
  if (!peerAddress || typeof window === 'undefined') return null;
  try {
    const found = readContacts(walletAddress).byPeer.get(peerAddress.toLowerCase());
    return found ? found.name : null;
  } catch {
    return null;
  }
};

export const deleteLocalContact = (walletAddress: string, peerAddress: string): void => {
  const contacts = getLocalContacts(walletAddress);
  const filtered = contacts.filter(c => c.peerAddress.toLowerCase() !== peerAddress.toLowerCase());
  localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(filtered));
  syncLocal(walletAddress, { [`contact:${peerAddress.toLowerCase()}`]: null });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ledger_contacts_updated', { detail: { walletAddress, contacts: filtered } }));
  }
};
