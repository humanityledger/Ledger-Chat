/**
 * Link previews on or off (design 096, ficha docs/plan/fichas/096-vistas-previas.md).
 *
 * The synced setting is `link_previews` (lib/settings/schema.ts, on by default). This device keeps a
 * mirror so a bubble knows at once, before the settings load: `ledger_link_previews` = 'off' while it
 * is off, nothing while it is on. Off means no request to /api/link-preview, and so no picture or icon
 * loaded from the linked site, which would see the IP address of whoever receives the message.
 */
export const LINK_PREVIEWS_STORAGE_KEY = 'ledger_link_previews';
export const LINK_PREVIEWS_EVENT = 'ledger_link_previews_changed';

function storage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function linkPreviewsEnabled(): boolean {
  try {
    return storage()?.getItem(LINK_PREVIEWS_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setLinkPreviewsEnabled(on: boolean): void {
  const s = storage();
  try {
    if (on) s?.removeItem(LINK_PREVIEWS_STORAGE_KEY);
    else s?.setItem(LINK_PREVIEWS_STORAGE_KEY, 'off');
  } catch { /* storage unavailable: the synced setting still holds the choice */ }
  try {
    const w = globalThis as { dispatchEvent?: (e: Event) => boolean };
    if (typeof w.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      w.dispatchEvent(new CustomEvent(LINK_PREVIEWS_EVENT, { detail: { on } }));
    }
  } catch { /* no window */ }
}
