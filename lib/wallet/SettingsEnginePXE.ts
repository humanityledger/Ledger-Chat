import { vault } from '@/lib/core/SecureVault';
import { announceLocalSettingsChange } from '@/lib/sync/bus';
import { registerRemoteSettingsSink, setSynced, syncDeviceSync } from '@/lib/sync/runtime';
import { chatTextPx } from '@/lib/chat/textSize';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';

/**
 * в•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђ
 *  Ledger Settings Engine
 *
 *  Architecture:
 *    1. LedgerProtocolSettings — The complete typed settings interface
 *    2. SettingsEnginePXE     — Singleton class with encrypted vault backing
 *    3. pxeEngine             — Singleton instance (import this into React components)
 *
 *  Every field in LedgerProtocolSettings maps to:
 *    a) A UI toggle/selector in LedgerChatSettings.tsx
 *    b) A runtime behaviour gate in LedgerChat.tsx
 *    c) An encrypted blob in the secure vault (key: pxe_settings_<address>)
 *
 *  Data flow:
 *    UI mutate -> pxeEngine.mutate() -> optimistic cache update -> broadcast() ->
 *    React re-render -> async re-encryption -> vault.setItem()
 * в•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђв•ђ
 */
import { DEFAULT_PXE_SETTINGS, type LedgerProtocolSettings } from '@/lib/settings/schema';
import { userEvents } from '@/lib/events/client';
import { LIVE_FALLBACK_MS } from '@/lib/events/config';

/** The server copy of the settings is read at most this often from the background poll. */
export const SettingsEngine_REFRESH_MIN_MS = 30_000;
export { DEFAULT_PXE_SETTINGS };
export type { LedgerProtocolSettings };

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
//  SECTION 3: REACTIVE SUBSCRIPTION TYPE
// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

type PXESubscriber = (settings: LedgerProtocolSettings) => void;

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
//  SECTION 4: SETTINGS ENGINE CLASS
// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

const addrKey = (address: string): string => {
  const raw = (address || '').trim().toLowerCase();
  return !raw || raw === '0x0' ? '' : raw;
};

function syncOwnProfileMirrors(accepted: Record<string, unknown>, accountKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof accepted.avatar_url === 'string') {
      if (accepted.avatar_url) localStorage.setItem('ledger_avatar', accepted.avatar_url);
      else localStorage.removeItem('ledger_avatar');
      window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: accepted.avatar_url } }));
    }
    if (typeof accepted.displayName === 'string') {
      if (accepted.displayName) localStorage.setItem('ledger_displayName', accepted.displayName);
      else localStorage.removeItem('ledger_displayName');
      window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { displayName: accepted.displayName } }));
    }
    if (typeof accepted.bio === 'string') {
      if (accepted.bio) localStorage.setItem('ledger_bio', accepted.bio);
      else localStorage.removeItem('ledger_bio');
    }
    if (typeof accepted.sticker_effects === 'boolean') {
      localStorage.setItem('ledger_sticker_effects_v2', accepted.sticker_effects ? 'on' : 'off');
      window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { stickerEffects: accepted.sticker_effects } }));
    }
    if (accountKey && typeof accepted.zk_handle === 'string' && accepted.zk_handle) {
      localStorage.setItem(`zkTag_${accountKey}`, accepted.zk_handle);
      localStorage.setItem(`zkTag_${accountKey.toLowerCase()}`, accepted.zk_handle);
    }
  } catch { /* storage unavailable */ }
}

function syncRemoteLocale(nextLang: unknown): void {
  if (typeof nextLang !== 'string' || !nextLang) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const cur = localStorage.getItem('hl_locale') || document.documentElement?.lang || 'en';
    if (nextLang === cur) return;
    const secure = window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `hl_locale=${nextLang}; path=/; max-age=31536000; SameSite=Lax${secure}`;
    localStorage.setItem('hl_locale', nextLang);
    window.dispatchEvent(new CustomEvent('ledger_locale_update', { detail: { locale: nextLang } }));
    if (typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  } catch { /* ignore */ }
}

class SettingsEnginePXE {
  /** Per-address (lowercase) in-memory cache for instant synchronous access */
  private cache: Record<string, LedgerProtocolSettings> = {};
  /** Remote changes that arrived before mountNode finished. */
  private pendingRemote: Record<string, Partial<LedgerProtocolSettings>> = {};
  /** Per-address React subscriber callbacks for reactive UI updates */
  private subscribers: Record<string, Set<PXESubscriber>> = {};
  /** Throttle async vault writes to prevent encryption storms */
  private lastRefreshAt = new Map<string, number>();
  private writeDebounce: Record<string, ReturnType<typeof setTimeout>> = {};
  /** Accounts with local changes not yet confirmed saved on the server. */
  private dirtyAccounts = new Set<string>();
  /** Consecutive failed server pushes per account; unlocks refresh after 3 failures so it never wedges forever. */
  private dirtyFailures = new Map<string, number>();
  private lastActiveKey = '';
  /** In-flight mount/refresh promises to avoid concurrent fetches racing. */
  private mountInFlight = new Map<string, Promise<LedgerProtocolSettings>>();
  private refreshInFlight = new Map<string, Promise<LedgerProtocolSettings | null>>();
  /** Track schema version to perform automatic field migrations */
  private readonly CURRENT_SCHEMA = 4;

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: mountNode — async boot for a user wallet address
  // ═════════════════════════════════════════════════════════════════════════

  async mountNode(address: string): Promise<LedgerProtocolSettings> {
    const k = addrKey(address);
    if (!k) return { ...DEFAULT_PXE_SETTINGS };
    this.lastActiveKey = k;
    if (this.cache[k]) return this.cache[k];
    const inflight = this.mountInFlight.get(k);
    if (inflight) return inflight;
    const p = this.doMount(address, k).finally(() => {
      if (this.mountInFlight.get(k) === p) this.mountInFlight.delete(k);
    });
    this.mountInFlight.set(k, p);
    return p;
  }

  private async doMount(rawAddress: string, k: string): Promise<LedgerProtocolSettings> {
    try {
      let rawData = await vault.getItem(`pxe_settings_${k}`);
      if (!rawData && rawAddress && rawAddress !== k) {
        rawData = await vault.getItem(`pxe_settings_${rawAddress}`);
      }
      let parsed: Partial<LedgerProtocolSettings> | null = null;

      // 1. Fetch from Local Vault
      if (rawData) {
        try {
          parsed = JSON.parse(rawData);
        } catch {
          console.warn('[PXE ENGINE] Parse failed, resetting local cache');
        }
      }

      // 2. Fetch from Global Database (Decentralized Prisma Backend)
      let serverNewer = false;
      let serverTs = 0;
      if (typeof window !== 'undefined') {
        try {
          const res = await fetch('/api/chat/settings', {
            credentials: 'include',
            cache: 'no-store',
          });
          if (res.ok) {
            const data = await res.json();
            if (data.settings && Object.keys(data.settings).length > 0) {
              serverTs = Number(data.settings.last_synced_at || 0);
              const localTs = Number(parsed?.last_synced_at || 0);
              if (!parsed || serverTs > localTs) {
                parsed = data.settings;
                serverNewer = true;
                await vault.setItem(`pxe_settings_${k}`, JSON.stringify(parsed));
              }
            }
          }
        } catch (err) {
          console.warn('[PXE ENGINE] Remote fetch error, falling back to local:', err);
        }
      }

      if (!parsed) {
        // First run — initialize defaults and persist
        const pending = this.pendingRemote[k];
        delete this.pendingRemote[k];
        const fresh = { ...DEFAULT_PXE_SETTINGS, ...(pending || {}), last_synced_at: Date.now() };
        this.cache[k] = fresh;
        await this.syncToPXE(k, fresh);
        this.broadcast(k, fresh);
        if (pending) syncOwnProfileMirrors(pending as Record<string, unknown>);
        Object.entries(fresh).forEach(([field, v]) => this.applyDOMSideEffects(field as keyof LedgerProtocolSettings, v));
        return fresh;
      }

      // Schema migration: merge any new fields from DEFAULT_PXE_SETTINGS, then any pending remote ops
      const pending = this.pendingRemote[k];
      delete this.pendingRemote[k];
      const migrated = this.migrateSchema({ ...parsed, ...(pending || {}) } as LedgerProtocolSettings);
      this.cache[k] = migrated;
      this.broadcast(k, migrated);
      if (serverNewer || pending) {
        syncOwnProfileMirrors(migrated as unknown as Record<string, unknown>, k);
        if (typeof (pending as any)?.language === 'string' || serverNewer) syncRemoteLocale(migrated.language);
      }
      Object.entries(migrated).forEach(([field, v]) => this.applyDOMSideEffects(field as keyof LedgerProtocolSettings, v));

      // If local settings were newer than the server copy (e.g., modified offline), push them up.
      if (!serverNewer && Number(migrated.last_synced_at || 0) > serverTs && typeof window !== 'undefined') {
        void this.pushServer(k, migrated);
      }

      return migrated;
    } catch (error) {
      console.error('[PXE ENGINE] Fatal mount error:', error);
      const fallback = { ...DEFAULT_PXE_SETTINGS };
      this.cache[k] = fallback;
      return fallback;
    }
  }

  /**
   * Re-checks the server for newer settings changed on another device (e.g. while this tab
   * was closed, backgrounded, or offline). Safe to call on resume/focus/reconnect.
   */
  async refresh(address: string, opts: { force?: boolean } = {}): Promise<LedgerProtocolSettings | null> {
    const k = addrKey(address);
    if (!k || typeof window === 'undefined') return null;
    if (!this.cache[k]) return this.mountNode(k);
    // 2 Dec 2026, scale: the chat's 9 s poll called this every time (one GET per tab every 9 s).
    // Settings also converge through the XMTP device-sync channel within seconds, so the server
    // copy is read at most every 30 s, unless the tab just came back (force).
    const lastAt = this.lastRefreshAt.get(k) ?? 0;
    // Phase 3: with the event stream live, another device's write arrives as an event (force).
    const minGap = userEvents.isLive() ? LIVE_FALLBACK_MS.settings : SettingsEngine_REFRESH_MIN_MS;
    if (!opts.force && !this.dirtyAccounts.has(k) && Date.now() - lastAt < minGap) return null;
    this.lastRefreshAt.set(k, Date.now());
    if (this.dirtyAccounts.has(k)) {
      await this.pushServer(k, this.cache[k]);
      if (this.dirtyAccounts.has(k)) return null;
    }
    const inflight = this.refreshInFlight.get(k);
    if (inflight) return inflight;
    const p = (async () => {
      try {
        const res = await fetch('/api/chat/settings', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) return null;
        const data = await res.json();
        const remote = data?.settings;
        if (!remote || typeof remote !== 'object' || Object.keys(remote).length === 0) return null;
        if (this.dirtyAccounts.has(k)) return null;
        const cur = this.cache[k];
        const remoteTs = Number(remote.last_synced_at || 0);
        const curTs = Number(cur?.last_synced_at || 0);
        // Clock-skew fix: instead of wholesale rejecting when remoteTs <= curTs,
        // also accept remote when it has field-level changes (another device may
        // have a slightly lagging clock but newer field values synced via XMTP
        // device-sync). The authoritative LWW source is the XMTP pref:* channel,
        // but settings refreshed from the server must still converge.
        const migrated = this.migrateSchema(remote as LedgerProtocolSettings);
        const changed = (Object.keys(DEFAULT_PXE_SETTINGS) as Array<keyof LedgerProtocolSettings>).filter(
          (field) => field !== 'last_synced_at' && field !== 'schema_version' && cur[field] !== migrated[field],
        );
        if (remoteTs <= curTs && changed.length === 0) return null;
        this.cache[k] = migrated;
        await vault.setItem(`pxe_settings_${k}`, JSON.stringify(migrated)).catch(() => {});
        if (changed.length) {
          this.broadcast(k, migrated);
          const patch: Record<string, unknown> = {};
          for (const field of changed) {
            patch[field] = migrated[field];
            this.applyDOMSideEffects(field, migrated[field]);
          }
          syncOwnProfileMirrors(patch, k);
          if (changed.includes('language')) syncRemoteLocale(migrated.language);
        }
        return migrated;
      } catch {
        return null;
      }
    })().finally(() => {
      if (this.refreshInFlight.get(k) === p) this.refreshInFlight.delete(k);
    });
    this.refreshInFlight.set(k, p);
    return p;
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: mutate — update a single setting field
  // ═════════════════════════════════════════════════════════════════════════

  async mutate<K extends keyof LedgerProtocolSettings>(
    address: string,
    key: K,
    value: LedgerProtocolSettings[K]
  ): Promise<void> {
    const k = addrKey(address);
    if (!k) return;
    if (!this.cache[k]) {
      await this.mountNode(k);
    }

    const syncAt = Math.max(Date.now(), (this.cache[k]?.last_synced_at || 0) + 1);
    this.lastActiveKey = k;
    this.dirtyAccounts.add(k);
    this.dirtyFailures.delete(k);
    // 1. Optimistic in-memory update (zero latency for UI)
    this.cache[k] = { ...this.cache[k], [key]: value, last_synced_at: syncAt };
    this.broadcast(k, this.cache[k]);
    // Live to the account's other devices (lib/sync). Remote changes come
    // back through applyRemote(), which does not announce, so no echo loop.
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      setSynced(k, { [`pref:${String(key)}`]: value as string | number | boolean | null });
    }
    announceLocalSettingsChange(k, { [key]: value });
    syncOwnProfileMirrors({ [key]: value }, k);

    // 2. DOM side-effects for critical settings
    this.applyDOMSideEffects(key, value);

    // 3. Debounced vault + server write (50ms window coalesces rapid mutations)
    clearTimeout(this.writeDebounce[k]);
    this.writeDebounce[k] = setTimeout(() => {
      void this.syncToPXE(k, this.cache[k]);
    }, 50);
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: mutateBatch — update multiple settings in one vault write
  // ═════════════════════════════════════════════════════════════════════════

  async mutateBatch(
    address: string,
    mutations: Partial<LedgerProtocolSettings>
  ): Promise<void> {
    const k = addrKey(address);
    if (!k) return;
    if (!this.cache[k]) {
      await this.mountNode(k);
    }

    const syncAt = Math.max(Date.now(), (this.cache[k]?.last_synced_at || 0) + 1);
    this.lastActiveKey = k;
    this.dirtyAccounts.add(k);
    this.dirtyFailures.delete(k);
    this.cache[k] = { ...this.cache[k], ...mutations, last_synced_at: syncAt };
    this.broadcast(k, this.cache[k]);
    const syncChanges: Record<string, string | number | boolean | null> = {};
    for (const [mKey, mVal] of Object.entries(mutations)) {
      if (mVal === null || ['string', 'number', 'boolean'].includes(typeof mVal)) {
        syncChanges[`pref:${mKey}`] = mVal as string | number | boolean | null;
      }
    }
    if (Object.keys(syncChanges).length) setSynced(k, syncChanges);
    announceLocalSettingsChange(k, mutations as Record<string, unknown>);
    syncOwnProfileMirrors(mutations as Record<string, unknown>, k);

    for (const [key, value] of Object.entries(mutations)) {
      this.applyDOMSideEffects(key as keyof LedgerProtocolSettings, value);
    }

    await this.syncToPXE(k, this.cache[k]);
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: applyRemote — settings changed on another of the user's devices
  // ═════════════════════════════════════════════════════════════════════════

  /**
   * Apply settings that arrived over device sync. Only known fields whose
   * type matches the default (and passes sanitizeSyncedSettings) are taken.
   * Written to the local vault without inflating last_synced_at with this
   * device's local clock (which could otherwise reject newer server copies).
   */
  applyRemote(account: string, changes: Record<string, unknown>): void {
    const k = addrKey(account);
    if (!k) return;
    const filtered: Record<string, unknown> = {};
    for (const [field, v] of Object.entries(changes)) {
      if (field === 'last_synced_at' || field === 'schema_version') continue;
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_PXE_SETTINGS, field)) continue;
      filtered[field] = v;
    }
    const accepted = sanitizeSyncedSettings(filtered);
    if (!Object.keys(accepted).length) return;

    if (!this.cache[k]) {
      this.pendingRemote[k] = { ...(this.pendingRemote[k] || {}), ...(accepted as Partial<LedgerProtocolSettings>) };
      syncOwnProfileMirrors(accepted, k);
      return;
    }

    const prevLang = this.cache[k].language;
    this.cache[k] = { ...this.cache[k], ...(accepted as Partial<LedgerProtocolSettings>) };
    this.broadcast(k, this.cache[k]);
    syncOwnProfileMirrors(accepted, k);
    for (const [key, value] of Object.entries(accepted)) {
      this.applyDOMSideEffects(key as keyof LedgerProtocolSettings, value);
    }
    Promise.resolve(vault.setItem(`pxe_settings_${k}`, JSON.stringify(this.cache[k]))).catch(() => {});
    if (typeof accepted.language === 'string' && accepted.language !== prevLang) {
      syncRemoteLocale(accepted.language);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: subscribe — wire a React component to live PXE updates
  // ═════════════════════════════════════════════════════════════════════════

  subscribe(address: string, callback: PXESubscriber): () => void {
    const k = addrKey(address);
    if (!k) {
      callback({ ...DEFAULT_PXE_SETTINGS });
      return () => {};
    }
    if (!this.subscribers[k]) {
      this.subscribers[k] = new Set();
    }
    this.subscribers[k].add(callback);

    // Immediately fire with current state
    if (this.cache[k]) {
      callback(this.cache[k]);
    } else {
      void this.mountNode(address).then(s => callback(s));
    }

    return () => {
      this.subscribers[k]?.delete(callback);
    };
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: get — synchronous read (call mountNode first in useEffect)
  // ═════════════════════════════════════════════════════════════════════════

  get(address: string): LedgerProtocolSettings {
    return this.cache[addrKey(address)] ?? { ...DEFAULT_PXE_SETTINGS };
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: purgeNode — wipe all settings for an address (nuclear option)
  // ═════════════════════════════════════════════════════════════════════════

  async purgeNode(address: string): Promise<void> {
    const k = addrKey(address);
    if (!k) return;
    delete this.cache[k];
    delete this.pendingRemote[k];
    this.dirtyAccounts.delete(k);
    clearTimeout(this.writeDebounce[k]);
    await vault.setItem(`pxe_settings_${k}`, '');
    const fresh = { ...DEFAULT_PXE_SETTINGS, last_synced_at: Date.now() };
    this.cache[k] = fresh;
    this.broadcast(k, fresh);
    Object.entries(fresh).forEach(([field, v]) => this.applyDOMSideEffects(field as keyof LedgerProtocolSettings, v));
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC: exportSettings — plain JSON dump for backup purposes
  // ═════════════════════════════════════════════════════════════════════════

  exportSettings(address: string): string {
    const s = this.cache[addrKey(address)] ?? DEFAULT_PXE_SETTINGS;
    return JSON.stringify(s, null, 2);
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PRIVATE: syncToPXE — AES-256-GCM encrypt + vault + server write
  // ═════════════════════════════════════════════════════════════════════════

  getActiveAccount(): string {
    return this.lastActiveKey;
  }

  /** Force pending local settings out to both /api/chat/settings and XMTP before a full-page reload (e.g. language switch). */
  async flushNow(address?: string): Promise<void> {
    const k = addrKey(address || this.lastActiveKey);
    if (!k || !this.cache[k]) return;
    if (this.writeDebounce[k]) {
      clearTimeout(this.writeDebounce[k]);
      delete this.writeDebounce[k];
    }
    await Promise.race([
      Promise.allSettled([
        this.syncToPXE(k, this.cache[k]),
        syncDeviceSync(false),
      ]),
      new Promise(resolve => setTimeout(resolve, 650)),
    ]);
  }

  private async pushServer(k: string, snapshot: LedgerProtocolSettings): Promise<boolean> {
    try {
      const res = await fetch('/api/chat/settings', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: snapshot }),
      });
      if (res.ok) {
        if (this.cache[k]?.last_synced_at === snapshot.last_synced_at) {
          this.dirtyAccounts.delete(k);
          this.dirtyFailures.delete(k);
        }
        return true;
      }
    } catch (err) {
      console.warn('[PXE ENGINE] Remote sync error:', err);
    }
    const n = (this.dirtyFailures.get(k) ?? 0) + 1;
    this.dirtyFailures.set(k, n);
    if (n >= 3) {
      this.dirtyAccounts.delete(k);
      this.dirtyFailures.delete(k);
    }
    return false;
  }

  private async syncToPXE(k: string, settings: LedgerProtocolSettings): Promise<void> {
    try {
      const syncAt = Math.max(Date.now(), settings.last_synced_at || 0);
      const updated = { ...settings, last_synced_at: syncAt };
      if (this.cache[k] && (this.cache[k].last_synced_at || 0) <= syncAt) {
        this.cache[k] = { ...this.cache[k], last_synced_at: syncAt };
      }
      const payload = JSON.stringify(updated);

      // 1. Local Encrypted Vault Backup
      await vault.setItem(`pxe_settings_${k}`, payload);

      // 2. Global Database Sync (Decentralized Prisma Backend)
      if (typeof window !== 'undefined') {
        await this.pushServer(k, updated);
      }
    } catch (error) {
      console.error('[PXE ENGINE] Vault sync error:', error);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PRIVATE: broadcast — notify all React subscribers
  // ═════════════════════════════════════════════════════════════════════════

  private broadcast(k: string, settings: LedgerProtocolSettings): void {
    this.subscribers[k]?.forEach(cb => {
      try { cb(settings); } catch (e) { console.error('[PXE ENGINE] Subscriber error:', e); }
    });
  }

  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  //  PRIVATE: applyDOMSideEffects — instant DOM mutations for critical keys
  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

  private applyDOMSideEffects(key: keyof LedgerProtocolSettings, value: any): void {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;

    switch (key) {
      case 'theme':
        html.setAttribute('data-ledger-theme', value);
        html.setAttribute('data-theme', value === 'neon_void' ? 'dark' : 'light');
        break;
      case 'accent_color':
        html.style.setProperty('--ledger-accent', value);
        break;
      case 'text_size':
        html.style.setProperty('--ledger-text-size', `${chatTextPx(value)}px`);
        break;
      case 'ui_density':
        html.classList.remove('ui-relaxed', 'ui-compact', 'ui-dense');
        html.classList.add(`ui-${value}`);
        break;
      case 'watermark_enabled':
        if (value) html.classList.add('watermark-active');
        else html.classList.remove('watermark-active');
        break;
      case 'bubble_style':
        html.setAttribute('data-bubble-style', value);
        break;
      case 'chat_background':
        html.setAttribute('data-chat-bg', value);
        break;
      case 'biometric_lock':
        if (value) html.classList.add('biometric-required');
        else html.classList.remove('biometric-required');
        break;
      case 'show_read_receipts':
        if (!value) html.classList.add('hide-receipts');
        else html.classList.remove('hide-receipts');
        break;
    }
  }

  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  //  PRIVATE: migrateSchema — forward-compatible schema upgrades
  // в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

  private migrateSchema(parsed: Partial<LedgerProtocolSettings>): LedgerProtocolSettings {
    // Merge with defaults so any new fields added in schema v3 are populated
    const migrated: LedgerProtocolSettings = { ...DEFAULT_PXE_SETTINGS, ...parsed };

    // Schema v1 в†’ v2: rename privacy_last_seen legacy values
    if ((migrated as any).privacy_last_seen === 'all') {
      migrated.privacy_last_seen = 'everybody';
    }

    // Schema v2 в†’ v3: populate new AI Ghost Mode defaults if missing
    if (!migrated.ghost_auto_reply_text) {
      migrated.ghost_auto_reply_text = DEFAULT_PXE_SETTINGS.ghost_auto_reply_text;
    }

    // Schema v3 в†’ v4. Two settings start being enforced with this version:
    //  - Last seen: until now the server ignored it, so every contact saw
    //    your presence whatever it said. The old default 'nobody' was never
    //    applied; keep people visible to their contacts, as before, instead
    //    of silently hiding everyone the day enforcement ships.
    //  - Text size: level 3 used to render at 12px. One scale now drives the
    //    preview and the chat, so move the old default to the new default.
    if ((parsed.schema_version ?? 0) < 4) {
      if (migrated.privacy_last_seen === 'nobody') migrated.privacy_last_seen = 'contacts';
      if (migrated.text_size === 3) migrated.text_size = 2;
      // A sample bio used to ship as the default and showed as people's own.
      if (migrated.bio === 'Building the Sovereign Network. Cryptography, Privacy, and Decentralization.') migrated.bio = '';
    }

    // Stamp current schema version
    migrated.schema_version = this.CURRENT_SCHEMA;

    return migrated;
  }
}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
//  SECTION 5: SINGLETON EXPORT
// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

/**
 * The global PXE Settings Engine singleton.
 * Import this anywhere in the application for zero-latency settings access.
 *
 * Usage:
 *   const s = pxeEngine.get(address);
 *   await pxeEngine.mutate(address, 'theme', 'neon_void');
 *   const unsub = pxeEngine.subscribe(address, callback);
 */
export const pxeEngine = new SettingsEnginePXE();

// Settings changed on the user's other devices arrive here (lib/sync/runtime).
registerRemoteSettingsSink((account, changes) => pxeEngine.applyRemote(account, changes));



