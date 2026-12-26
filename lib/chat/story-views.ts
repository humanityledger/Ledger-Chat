/**
 * lib/chat/story-views.ts: who saw a Status, as in Signal (1 Dec 2026).
 *
 * A view is recorded when someone who may see a Status opens it, and only the author can list the
 * viewers. Someone who turned read receipts off records no view, and sees no viewers of their own
 * (Signal's rule: view receipts go both ways). Status is not end-to-end encrypted (the server
 * stores it, app/api/chat/stories), so the server also sees who viewed; the app says so.
 * Views expire with the Status: rows older than VIEW_TTL_MS are deleted.
 */

export const VIEW_TTL_MS = 48 * 60 * 60 * 1000;

export type ViewDecision = 'record' | 'own' | 'expired' | 'not-allowed' | 'missing';

export interface StoryForView {
  authorAddress: string;
  audience?: string[] | null;
  expiresAt: Date | string;
}

/**
 * Whether a view by `viewer` counts. `viewerIsContactOfAuthor` is true when each has the other as a
 * contact and neither blocked the other, which is who may see the author's Status (app/api/chat/stories GET).
 */
export function viewDecision(story: StoryForView | null | undefined, viewer: string, viewerIsContactOfAuthor: boolean, now = Date.now()): ViewDecision {
  if (!story) return 'missing';
  const v = viewer.toLowerCase();
  const author = story.authorAddress.toLowerCase();
  if (author === v) return 'own';
  if (new Date(story.expiresAt).getTime() <= now) return 'expired';
  if (!viewerIsContactOfAuthor) return 'not-allowed';
  const audience = Array.isArray(story.audience) ? story.audience.map(a => a.toLowerCase()) : [];
  if (audience.length > 0 && !audience.includes(v)) return 'not-allowed';
  return 'record';
}

export interface ViewerRow {
  address: string;
  name: string;
  avatarUrl: string | null;
  viewedAt: string;
}

/**
 * The name shown for a viewer: the one this app shows for them everywhere else (their verified name, or
 * the one you saved), else the name in their profile. Until 24 Dec 2026 the list used the profile alone,
 * so the same person had a name under "Replies" and only an address under "Viewed by".
 */
export function viewerName(v: Pick<ViewerRow, 'address' | 'name'>, known?: string | null): string {
  const k = (known ?? '').trim();
  return k && !/^0x[0-9a-f]/i.test(k) ? k : v.name;
}

/** Newest first, one row per viewer, a readable name for everyone. */
export function viewersList(
  views: Array<{ viewerAddress: string; viewedAt: Date | string }>,
  profiles: Record<string, { name?: string | null; avatarUrl?: string | null } | undefined>,
): ViewerRow[] {
  const seen = new Set<string>();
  return views
    .map(v => ({ ...v, viewerAddress: v.viewerAddress.toLowerCase(), t: new Date(v.viewedAt).getTime() }))
    .sort((a, b) => b.t - a.t)
    .filter(v => (seen.has(v.viewerAddress) ? false : (seen.add(v.viewerAddress), true)))
    .map(v => {
      const p = profiles[v.viewerAddress];
      return {
        address: v.viewerAddress,
        name: (p?.name && p.name.trim()) || `${v.viewerAddress.slice(0, 6)}…${v.viewerAddress.slice(-4)}`,
        avatarUrl: p?.avatarUrl ?? null,
        viewedAt: new Date(v.t).toISOString(),
      };
    });
}
