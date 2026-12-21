/**
 * lib/chat/contact-name.ts — the name you give a contact (design 193, 16 Dec 2026).
 *
 * The name is written by saveLocalContact() (lib/wallet/localAddressBook.ts): this browser's
 * localStorage and the device-sync key `contact:<address>`, which travels only inside your own
 * XMTP sync group (lib/sync/runtime.ts), encrypted between your devices. Nothing sends it to our
 * server or to the person; test/unit/chat/contact-name-density-boards-193-228.test.ts holds that.
 *
 * A person verified with ZKPassport is always shown with the name of their document
 * (getDisplayName in LedgerChatV2), so for them the sheet says the saved name is not shown.
 */

/** Same limit as the field always had. */
export const CONTACT_NAME_MAX = 60;

/** One line, no runs of spaces, at most CONTACT_NAME_MAX characters. Empty means "nothing to save". */
export function cleanContactName(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, CONTACT_NAME_MAX).trim();
}

/** "Edit contact" once a name is saved for this person on your devices, "Save contact" before. */
export function contactSheetMode(savedName: string | null | undefined): 'save' | 'edit' {
  return typeof savedName === 'string' && cleanContactName(savedName) !== '' ? 'edit' : 'save';
}

/** What the sheet says under the field. Every clause has its line of code above. */
export const CONTACT_NAME_NOTE =
  'Only you see this name. {name} is not told that you changed it. It is kept on this device and synced, encrypted, to your other devices.';

/** For a verified person: the document name wins over any saved name (getDisplayName). */
export const CONTACT_NAME_VERIFIED_NOTE =
  '{name} is verified, so Ledger Chat shows the name on their document. The name you save here is not shown.';
