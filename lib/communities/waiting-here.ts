/**
 * lib/communities/waiting-here.ts — the communities whose encrypted channel THIS tab is still
 * waiting for (CommunityReader marks them). The welcomer (hooks/useCommunityWelcomer.ts) uses it
 * to tell "my own other device is waiting" (act at once) from "I am the one waiting" (nothing to
 * do here). In memory only; nothing leaves the tab.
 */
const here = new Set<string>();

export function markWaitingHere(communityId: string, waiting: boolean): void {
  if (!communityId) return;
  if (waiting) here.add(communityId); else here.delete(communityId);
}

export function isWaitingHere(communityId: string): boolean {
  return here.has(communityId);
}

/** The communities a welcomer should act on: everyone waiting except when the only one waiting is this tab. */
export function communitiesToWelcome(pending: ReadonlyArray<{ communityId?: unknown; waiting?: unknown; own?: unknown }>): string[] {
  const out: string[] = [];
  for (const p of pending) {
    const id = String(p?.communityId ?? '');
    if (!id) continue;
    const onlyMe = p?.own === true && Number(p?.waiting) <= 1 && isWaitingHere(id);
    if (!onlyMe) out.push(id);
  }
  return out;
}
