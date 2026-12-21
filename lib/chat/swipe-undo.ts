/**
 * Design 043 (16 Dec 2026): what the chat list's actions (the swipe island on a phone, the right-click
 * menu with a mouse) let you take back, and for how long.
 *
 * Archive, mute and pin only change a synced flag (`archived:`, `muted:`/`muteuntil:`, `pinned:` in
 * lib/sync), so the notice that confirms them carries "Undo" for UNDO_MS and Undo writes the flag back.
 * Two actions cannot be taken back, and the board no longer says "everything":
 *   - Mark as read: the unread count it clears is not kept anywhere.
 *   - Delete: the chat's messages leave this device's store; it asks first instead (ConfirmDialog).
 */

/** How long the notice offers Undo: the 4 seconds of the board (and of LdToast, NORMA §4). */
export const UNDO_MS = 4_000;

export type ListAction = 'archive' | 'unarchive' | 'pin' | 'unpin' | 'mute' | 'unmute' | 'read' | 'delete';

const INVERSE: Partial<Record<ListAction, ListAction>> = {
  archive: 'unarchive',
  unarchive: 'archive',
  pin: 'unpin',
  unpin: 'pin',
  mute: 'unmute',
  unmute: 'mute',
};

/** The action that takes `a` back, or null when it cannot be undone (read, delete). */
export function inverseOf(a: ListAction): ListAction | null {
  return INVERSE[a] ?? null;
}

export function canUndo(a: ListAction): boolean {
  return inverseOf(a) !== null;
}

/**
 * The options for the toast that confirms an action: Undo for UNDO_MS. `undo` runs at most once, even
 * if the button is pressed twice before the notice leaves.
 */
export function undoToastOptions(label: string, undo: () => void): { duration: number; action: { label: string; onClick: () => void } } {
  let done = false;
  return {
    duration: UNDO_MS,
    action: {
      label,
      onClick: () => {
        if (done) return;
        done = true;
        undo();
      },
    },
  };
}
