/**
 * lib/sync/xmtpSyncChannel.ts
 *
 * The transport for device sync: an XMTP group whose only member is the
 * account itself.
 *
 * Why this works: in XMTP v3 every device (installation) of an inbox is part
 * of every conversation that inbox is in. A group with no other members
 * therefore reaches exactly the account's own devices, end-to-end encrypted
 * with MLS like any other conversation. The server never sees the contents,
 * and no new key exchange or server endpoint is needed: the phone and the PC
 * are already trusted by the inbox because the user signed each one in.
 *
 * Rules that keep it safe:
 *  - A group counts as a sync group only if it has the reserved name AND
 *    every member is our own inbox. Someone else cannot invite us into a
 *    "sync group" and feed us state.
 *  - A message is applied only if its sender is our own inbox.
 *  - If two devices each create a sync group before seeing the other's (both
 *    set up at the same moment), we keep all valid ones and send to each.
 *    The data model (lib/sync/lww.ts) makes duplicates harmless.
 */

import type { ChatClient as Client } from '@/lib/xmtp/contract';

export const SYNC_GROUP_NAME = 'hl.device-sync.v1';
const SYNC_GROUP_DESCRIPTION = 'Keeps Ledger Chat in step across your own devices. Not a chat.';

type AnyGroup = {
  id: string;
  name?: string;
  createdAtNs?: bigint;
  members(): Promise<Array<{ inboxId: string; installationIds?: string[] }>>;
  addMembers?(inboxIds: string[]): Promise<void>;
  send(content: string): Promise<string>;
  sync?(): Promise<unknown>;
  messages?(opts?: { limit?: bigint | number }): Promise<any[]>;
};

export interface PulledSyncMessage {
  id?: string;
  conversationId: string;
  senderInboxId?: string;
  content?: unknown;
  sentAtNs?: unknown;
}

/** True for a group that carries the reserved name, whatever its members. */
export function hasSyncGroupName(conv: { name?: string } | null | undefined): boolean {
  return !!conv && conv.name === SYNC_GROUP_NAME;
}

export class XmtpSyncChannel {
  private groups: AnyGroup[] = [];
  private ids = new Set<string>();
  private knownInstallKey = '';
  private createdForInstallKey = '';
  /** The installation set we already tried to cover with addMembers (once per set, see refresh). */
  private coverageTriedForInstallKey = '';
  private discoveredSinceLastCheck = false;

  constructor(private readonly client: Client) {}

  get selfInboxId(): string {
    return (this.client as any).inboxId ?? '';
  }

  /** Conversation ids of the sync groups currently in use. */
  isSyncConversation(conversationId: string | undefined | null): boolean {
    return !!conversationId && this.ids.has(String(conversationId).toLowerCase());
  }

  /** Returns true once when a prior refresh discovered new sync groups or new inbox installations. */
  consumeDiscovery(): boolean {
    const d = this.discoveredSinceLastCheck;
    this.discoveredSinceLastCheck = false;
    return d;
  }

  private async getSelfInstallations(): Promise<string[]> {
    const prefs = (this.client as any).preferences;
    if (!prefs || typeof prefs.inboxState !== 'function') return [];
    try {
      const state = await prefs.inboxState(true).catch(() => prefs.inboxState(false));
      const raw = Array.isArray(state?.installations) ? state.installations : [];
      const ids: string[] = raw
        .map((i: any) => String(i?.id || '').toLowerCase())
        .filter(Boolean)
        .sort();
      // Only installations that can still be added (valid key package). A browser whose storage
      // was wiped stays in the inbox for good; counting it meant no sync group ever "covered all
      // installations", so each new device opened yet another group (1 Dec 2026).
      const statusFn = (this.client as any).getKeyPackageStatusesForInstallationIds;
      if (typeof statusFn === 'function' && ids.length > 1) {
        const st = await statusFn.call(this.client, ids).catch(() => null);
        if (st instanceof Map) {
          const valid = ids.filter((id) => {
            const s = st.get(id) ?? st.get(id.replace(/^0x/, '')) ?? st.get(`0x${id.replace(/^0x/, '')}`);
            return !s || !s.validationError;
          });
          if (valid.length) return valid;
        }
      }
      return ids;
    } catch {
      return [];
    }
  }

  /** Find our sync group(s), creating one if none exists yet or if installations lack coverage. */
  async open(): Promise<void> {
    await this.refresh();
    if (this.groups.length) return;
    const installs = await this.getSelfInstallations();
    const created = await (this.client.conversations as any).newGroup([], {
      name: SYNC_GROUP_NAME,
      description: SYNC_GROUP_DESCRIPTION,
    }) as AnyGroup;
    this.groups = [created];
    this.ids = new Set([String(created.id).toLowerCase()]);
    if (installs.length) {
      this.knownInstallKey = installs.join(',');
      this.createdForInstallKey = this.knownInstallKey;
    }
  }

  /** Re-scan for sync groups (another device may have created one or registered a new installation). */
  async refresh(): Promise<void> {
    const self = this.selfInboxId;
    if (!self) return;
    const prevIds = new Set(this.ids);
    const convs = this.client.conversations as any;
    try {
      if (typeof convs.syncAll === 'function') {
        await convs.syncAll([0, 1]).catch(() => convs.sync?.());
      } else {
        await convs.sync?.();
      }
    } catch { /* offline: use local view */ }
    const installs = await this.getSelfInstallations();
    const installKey = installs.join(',');
    const installsChanged = Boolean(installKey && this.knownInstallKey && installKey !== this.knownInstallKey);
    if (installKey) this.knownInstallKey = installKey;

    const all = (await (convs.listGroups?.({ consentStates: [0, 1] })?.catch?.(() => convs.listGroups?.()) ?? convs.listGroups?.())) as AnyGroup[];
    const valid: AnyGroup[] = [];
    let anyCoversAllInstalls = installs.length <= 1;
    const memberInstallsOf = (members: Array<{ inboxId: string; installationIds?: string[] }>): Set<string> => {
      const s = new Set<string>();
      for (const m of members) {
        if ((m.inboxId || '').toLowerCase() !== self.toLowerCase()) continue;
        for (const iid of m.installationIds ?? []) s.add(String(iid).toLowerCase());
      }
      return s;
    };
    for (const g of all || []) {
      if (!hasSyncGroupName(g)) continue;
      try {
        const members = await g.members();
        if (members.length > 0 && members.every(m => (m.inboxId || '').toLowerCase() === self.toLowerCase())) {
          valid.push(g);
          if (!anyCoversAllInstalls) {
            const covered = memberInstallsOf(members);
            if (covered.size > 0 && installs.every(id => covered.has(id))) {
              anyCoversAllInstalls = true;
            }
          }
        }
      } catch { /* skip groups we cannot inspect */ }
    }
    valid.sort((a, b) => {
      const zero = BigInt(0);
      const ta = a.createdAtNs ?? zero, tb = b.createdAtNs ?? zero;
      return ta < tb ? -1 : ta > tb ? 1 : a.id.localeCompare(b.id);
    });

    // If a new device/installation joined this inbox after existing sync groups were created,
    // older MLS epochs may not include its installation. Try adding our inbox to the newest
    // sync group first, and if still un-covered, open one fresh sync group for all installations.
    // Once per installation set: an old installation without key packages can never be added, and
    // retrying every refresh (~10 s) committed again and again, raising the epoch and stalling this
    // browser's publishes (delivery log, 25-30 Nov 2026: epochs 6, 8 and 11, one commit log forked).
    if (valid.length > 0 && !anyCoversAllInstalls && installs.length > 1 && this.coverageTriedForInstallKey !== installKey) {
      this.coverageTriedForInstallKey = installKey;
      const newest = valid[valid.length - 1];
      try {
        await newest.addMembers?.([self]).catch(() => {});
        await newest.sync?.().catch(() => {});
        const updatedMembers = await newest.members();
        const covered = memberInstallsOf(updatedMembers);
        if (covered.size > 0 && installs.every(id => covered.has(id))) {
          anyCoversAllInstalls = true;
        }
      } catch { /* fallback to fresh group below */ }

      if (!anyCoversAllInstalls && this.createdForInstallKey !== installKey && typeof convs.newGroup === 'function') {
        try {
          const created = await convs.newGroup([], {
            name: SYNC_GROUP_NAME,
            description: SYNC_GROUP_DESCRIPTION,
          }) as AnyGroup;
          this.createdForInstallKey = installKey;
          if (created?.id) valid.push(created);
        } catch { /* best-effort; retry on next full refresh */ }
      }
    }

    // Keep the oldest few; more than that would only come from a bug.
    // Keep up to 8 valid sync groups (preserving both the 4 oldest canonical ones
    // and the 4 newest so a newly opened installation never gets partitioned).
    this.groups = valid.length <= 8 ? valid : [...valid.slice(0, 4), ...valid.slice(-4)];
    this.ids = new Set(this.groups.map(g => String(g.id).toLowerCase()));
    const discoveredNewGroup = [...this.ids].some(id => !prevIds.has(id));
    if (discoveredNewGroup || installsChanged) {
      this.discoveredSinceLastCheck = true;
    }
  }

  /**
   * Pull recent messages from every valid sync group, synced from the network,
   * oldest first. Enables offline convergence when the other device closed.
   */
  async pullMessages(limit = 150): Promise<PulledSyncMessage[]> {
    if (!this.groups.length) await this.refresh();
    if (!this.groups.length) return [];
    const out: PulledSyncMessage[] = [];
    const seen = new Set<string>();
    for (const g of this.groups) {
      if (typeof g.sync === 'function') {
        try { await g.sync(); } catch { /* offline: use local copy */ }
      }
      if (typeof g.messages !== 'function') continue;
      let msgs: any[] = [];
      try {
        // Direction 1 = Descending in @xmtp/wasm-bindings SortDirection so >150 msgs still returns newest first.
        msgs = (await g.messages({ limit: BigInt(limit), direction: 1 } as any)) ?? [];
      } catch {
        try { msgs = (await g.messages({ limit: BigInt(limit) })) ?? []; }
        catch {
          try { msgs = (await g.messages()) ?? []; } catch { msgs = []; }
        }
      }
      for (const m of msgs) {
        if (!m) continue;
        const id = m.id ? String(m.id) : '';
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push({
          id: id || undefined,
          conversationId: g.id,
          senderInboxId: m.senderInboxId,
          content: m.content,
          sentAtNs: m.sentAtNs ?? m.sentAt,
        });
      }
    }
    out.sort((a, b) => {
      try {
        const ta = BigInt(a.sentAtNs ? String(a.sentAtNs) : '0');
        const tb = BigInt(b.sentAtNs ? String(b.sentAtNs) : '0');
        return ta < tb ? -1 : ta > tb ? 1 : 0;
      } catch {
        return Number(a.sentAtNs ?? 0) - Number(b.sentAtNs ?? 0);
      }
    });
    return out;
  }

  /** Send one encoded message to every sync group. */
  async send(text: string): Promise<void> {
    if (!this.groups.length) await this.open();
    let results = await Promise.allSettled(this.groups.map(g => g.send(text)));
    if (results.every(r => r.status === 'rejected')) {
      await this.refresh();
      if (this.groups.length) {
        results = await Promise.allSettled(this.groups.map(g => g.send(text)));
      }
    }
    if (results.every(r => r.status === 'rejected')) {
      throw (results[0] as PromiseRejectedResult).reason;
    }
  }

  /**
   * Whether a streamed message should be applied: it must come from one of
   * our sync groups and from our own inbox.
   */
  accepts(msg: { conversationId?: string; convoId?: string; conversation?: { id?: string }; senderInboxId?: string }): boolean {
    const cid = msg.conversationId || msg.convoId || msg.conversation?.id;
    return this.isSyncConversation(cid) && (msg.senderInboxId || '').toLowerCase() === this.selfInboxId.toLowerCase();
  }
}
