/**
 * lib/communities/access-check.ts: "has this device been added to the channel yet?", asked by hand
 * (the "Check access" button of components/communities/CommunityReader.tsx).
 *
 * In MLS only a device already in the group can add this one, so a check can only find out; it can
 * never grant access. It is therefore one look with a limit. Until 22 Dec 2026 the button chained an
 * unbounded syncAll, a patient lookup (up to 24 s), an attempt to add members (impossible from
 * outside the group) and a full reload: it stayed on "Checking…" for most of a minute, or for ever
 * when the network never answered.
 */
export const ACCESS_CHECK_MS = 8_000;

type Convs = {
  getConversationById?: (id: string) => Promise<unknown>;
  syncAll?: (consent: number[]) => Promise<unknown>;
  sync?: () => Promise<unknown>;
};

const running = new WeakMap<object, Map<string, Promise<boolean>>>();

/** True when this device holds the group. Never throws, never takes longer than `budgetMs`. */
export function checkChannelAccess(client: unknown, groupId: string, budgetMs: number = ACCESS_CHECK_MS): Promise<boolean> {
  const convs = (client as { conversations?: Convs } | null | undefined)?.conversations;
  if (!client || !convs || !groupId) return Promise.resolve(false);
  const mine = running.get(client as object) ?? new Map<string, Promise<boolean>>();
  running.set(client as object, mine);
  const key = groupId.toLowerCase();
  const shared = mine.get(key);
  if (shared) return shared; // a second tap joins the check in progress

  const held = async () => !!(await Promise.resolve(convs.getConversationById?.(groupId)).catch(() => null));
  const look = async (): Promise<boolean> => {
    if (await held()) return true;
    try {
      if (typeof convs.syncAll === 'function') await convs.syncAll([0, 1]);
      else await convs.sync?.();
    } catch { /* no network: the answer is what this device holds */ }
    return held();
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), budgetMs); });
  const task = Promise.race([look().catch(() => false), limit]).finally(() => {
    if (timer) clearTimeout(timer);
    mine.delete(key);
  });
  mine.set(key, task);
  return task;
}
