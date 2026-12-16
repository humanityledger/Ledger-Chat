/**
 * lib/chat/density.ts — the chat's density (design 228, 16 Dec 2026).
 *
 * The `ui_density` setting (lib/settings/schema.ts) has three values and no screen wrote it until
 * now. SettingsEnginePXE puts `ui-<value>` on <html>, and app/globals.css spaces the app from it:
 *   - 'compact' is the default every account already has: the comfortable look of today;
 *   - 'dense' is design 228's "Compact": the conversation tightens (smaller bubble padding, less
 *     space between messages) and the rest of the app keeps the default spacing;
 *   - 'relaxed' was never written by the app; it reads as Comfortable and nothing rewrites it
 *     until the person picks an option.
 */

export type ChatDensity = 'comfortable' | 'compact';
export type UiDensity = 'relaxed' | 'compact' | 'dense';

export const CHAT_DENSITIES: ReadonlyArray<{ value: ChatDensity; label: string; hint: string }> = [
  { value: 'comfortable', label: 'Comfortable', hint: 'Default' },
  { value: 'compact', label: 'Compact', hint: 'More messages in view' },
];

/** What the picker shows for a stored value. Anything but 'dense' is Comfortable. */
export function chatDensityOf(uiDensity: unknown): ChatDensity {
  return uiDensity === 'dense' ? 'compact' : 'comfortable';
}

/** What the picker writes. Comfortable writes the schema default, so it looks exactly as before. */
export function uiDensityFor(choice: ChatDensity): UiDensity {
  return choice === 'compact' ? 'dense' : 'compact';
}
