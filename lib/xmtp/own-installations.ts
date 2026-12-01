/**
 * lib/xmtp/own-installations.ts — a person's new phone or computer joins every conversation they are
 * already in (1 December 2026).
 *
 * Each device is its own XMTP installation of the same inbox. In MLS, a new installation can only
 * be added to a conversation by a device that is already in it. Until that happens, the new device
 * does not get the messages of that conversation and the person's other devices do not see what it
 * sends. That is "my phone and my computer do not sync". The XMTP SDK catches up on its own, but
 * only at its next internal check and conversation by conversation.
 *
 * Here, each device that is already in a conversation looks at the person's installations. When the
 * set changes (a device was added), it adds the missing installations to each group it holds. A DM
 * is updated through the SDK when the SDK offers that call; otherwise the SDK's own check handles
 * it. Only installations whose key package is valid are used, so expired browsers cannot force a
 * commit. The work runs once per set of installations on each device, never on every refresh.
 *
 * End to end encryption is unchanged: only the person's own installations are added, by the
 * person's own devices.
 */
import { runGroupSerial } from '@/lib/xmtp/groups';
import { hasSyncGroupName } from '@/lib/sync/xmtpSyncChannel';

export const normInstallation = (id: unknown): string => String(id ?? '').trim().toLowerCase().replace(/^0x/, '');

/** One key per set of installations, independent of order and of the 0x prefix. */
export function ownInstallKey(ids: readonly string[]): string {
  return [...new Set(ids.map(normInstallation).filter(Boolean))].sort().join(',');
}

/** The person's valid installations that a conversation does not include yet. */
export function missingOwnInstallations(inConversation: readonly string[] | undefined, mine: readonly string[]): string[] {
  const have = new Set((inConversation ?? []).map(normInstallation));
  return [...new Set(mine.map(normInstallation))].filter((id) => id && !have.has(id));
}

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = (): KV | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};
const DONE_KEY = (inbox: string) => `hl.own-inst.v1.${inbox.toLowerCase()}`;
const MAX_CONVERSATIONS = 300;

let running: Promise<{ checked: number; covered: number }> | null = null;

/** Add this person's new installations to every conversation this device holds. Safe to call often. */
export function coverOwnInstallations(client: any, kv: KV | null = store()): Promise<{ checked: number; covered: number }> {
  if (running) return running;
  running = (async () => {
    const out = { checked: 0, covered: 0 };
    const selfInbox = String(client?.inboxId ?? '');
    const prefs = client?.preferences;
    if (!selfInbox || typeof prefs?.inboxState !== 'function' || typeof client?.conversations?.list !== 'function') return out;
    // A device new to this inbox asks the person's other devices, once, for its history through
    // the SDK's own history sync (when this SDK version offers it).
    const selfInst = normInstallation(client?.installationId);
    if (selfInst && typeof client?.sendSyncRequest === 'function' && kv && !kv.getItem(`hl.sync-req.v1.${selfInst}`)) {
      kv.setItem(`hl.sync-req.v1.${selfInst}`, String(Date.now()));
      await Promise.resolve(client.sendSyncRequest()).catch(() => {});
    }
    const state = await prefs.inboxState(true).catch(() => null);
    let mine: string[] = (Array.isArray(state?.installations) ? state.installations : []).map((i: any) => normInstallation(i?.id)).filter(Boolean);
    if (mine.length < 2) return out; // one device: nothing to cover
    if (typeof client.getKeyPackageStatusesForInstallationIds === 'function') {
      const st = await client.getKeyPackageStatusesForInstallationIds(mine).catch(() => null);
      if (st instanceof Map) mine = mine.filter((id) => { const s = st.get(id) ?? st.get(`0x${id}`); return !s || !s.validationError; });
    }
    const key = ownInstallKey(mine);
    if (!key || kv?.getItem(DONE_KEY(selfInbox)) === key) return out;

    const convs: any[] = ((await client.conversations.list().catch(() => [])) ?? []).slice(0, MAX_CONVERSATIONS);
    let failed = false;
    for (const conv of convs) {
      if (!conv?.id || hasSyncGroupName(conv)) continue; // the device-sync group covers itself
      out.checked++;
      try {
        const members: any[] = (await conv.members?.().catch(() => [])) ?? [];
        const me = members.find((m) => String(m?.inboxId ?? '').toLowerCase() === selfInbox.toLowerCase());
        if (!me) continue;
        if (!missingOwnInstallations(me.installationIds, mine).length) continue;
        if (typeof conv.addMembers === 'function') {
          await runGroupSerial(String(conv.id), () => Promise.resolve(conv.addMembers([selfInbox])));
          out.covered++;
        } else if (typeof conv.updateInstallations === 'function') {
          await runGroupSerial(String(conv.id), () => Promise.resolve(conv.updateInstallations()));
          out.covered++;
        }
        // Spread the commits out: one conversation at a time, a quarter second apart.
        await new Promise((r) => setTimeout(r, 250));
      } catch {
        failed = true; // tried again with the next run
      }
    }
    if (!failed) kv?.setItem(DONE_KEY(selfInbox), key);
    return out;
  })().finally(() => { running = null; });
  return running;
}
