/**
 * lib/sync/deviceState.ts
 *
 * The per-account store of everything that should look the same on every
 * device signed in to that account: which chats are muted, locked, archived
 * or favourite, each chat's disappearing-message timer, when a chat was
 * cleared, when it was last read, and the chat settings.
 *
 * The existing UI reads these from localStorage under older key names
 * (ledger_muted_<peer>, ledger_archived_<account>, ...). Rather than rewrite
 * every reader, the store writes through to those keys whenever a value
 * changes, locally or from another device. Readers keep working unchanged;
 * only writers move to `set()`.
 *
 * Storage is injected so the store can be tested without a browser.
 */

import { decodeDraft, encodeDraft } from '@/lib/chat/draft-sync';
import { MAX_CALL_RECORDS } from '@/lib/wallet/callHistory';
import {
  applyOps, isValidOp, maxTime, nextTime, stateToOps,
  type SyncOp, type SyncState, type SyncValue,
} from './lww';

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ChangeSource = 'local' | 'remote';
export type ChangeListener = (keys: string[], source: ChangeSource) => void;

const DEVICE_ID_KEY = 'hl_device_id';

export function getOrCreateDeviceId(kv: KV, random: () => string): string {
  try {
    const existing = kv.getItem(DEVICE_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{6,64}$/.test(existing)) return existing;
    const id = random();
    kv.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return random();
  }
}

/** Split "muted:0xabc" into ["muted", "0xabc"]. */
function splitKey(key: string): [string, string] {
  const i = key.indexOf(':');
  if (i === -1) return [key, ''];
  return [key.slice(0, i), key.slice(i + 1)];
}

export class DeviceStateStore {
  private state: SyncState = {};
  private clock = 0;
  private listeners = new Set<ChangeListener>();
  private readonly stateKey: string;
  /** Lowercase account, used for the sync state itself. */
  readonly account: string;
  /**
   * The account exactly as the UI spells it. Some legacy keys embed the
   * address as given (often checksummed), e.g. ledger_archived_0xAbC...,
   * so they must be written with the same spelling to be found.
   */
  private readonly legacyAccount: string;

  constructor(
    account: string,
    readonly deviceId: string,
    private readonly kv: KV,
  ) {
    this.legacyAccount = account;
    this.account = account.toLowerCase();
    this.stateKey = `hl_devsync_${this.account}`;
    this.load();
  }

  // ── Reading ───────────────────────────────────────────────────────────────

  get(key: string): SyncValue | undefined {
    return this.state[key]?.v;
  }

  /** Last-writer-wins timestamp for a key (0 if unset). */
  timeOf(key: string): number {
    return this.state[key]?.t ?? 0;
  }

  /** Every op, newest first, for a full snapshot to another device. */
  snapshot(limit?: number): SyncOp[] {
    return stateToOps(this.state, limit);
  }

  // ── Writing ───────────────────────────────────────────────────────────────

  /**
   * Change values made on this device. Returns the ops to send to the other
   * devices (empty when nothing actually changed).
   */
  set(changes: Record<string, SyncValue>): SyncOp[] {
    const ops: SyncOp[] = [];
    for (const [k, v] of Object.entries(changes)) {
      if (this.state[k] && this.state[k].v === v) continue;
      const t = nextTime(this.clock);
      const op: SyncOp = [k, v, t, this.deviceId];
      // Keys outside the schema (e.g. a chat keyed by something other than an
      // address) are not synced; the caller's own storage still holds them.
      if (!isValidOp(op)) continue;
      this.clock = t;
      ops.push(op);
    }
    if (!ops.length) return [];
    const changed = this.merge(ops);
    if (changed.length) this.emit(changed, 'local');
    return ops;
  }

  /** Ops received from another device. Returns the keys that changed. */
  applyRemote(ops: SyncOp[]): string[] {
    const changed = this.merge(ops);
    if (changed.length) this.emit(changed, 'remote');
    return changed;
  }

  onChange(fn: ChangeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private merge(ops: SyncOp[]): string[] {
    const { state, changed } = applyOps(this.state, ops);
    this.state = state;
    this.clock = Math.max(this.clock, maxTime(state));
    if (changed.length) {
      this.persist();
      for (const k of changed) this.writeLegacy(k);
    }
    return changed;
  }

  private emit(keys: string[], source: ChangeSource) {
    for (const fn of this.listeners) {
      try { fn(keys, source); } catch (e) { console.warn('[device-sync] listener failed', e); }
    }
  }

  private load() {
    try {
      const raw = this.kv.getItem(this.stateKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          // Re-validate on load: storage is not trusted either.
          const ops = Object.entries(parsed as SyncState).map(([k, e]) => [k, e?.v, e?.t, e?.d] as SyncOp);
          this.state = applyOps({}, ops).state;
          this.clock = maxTime(this.state);
          // Backfill any newly supported legacy keys not yet present (or tombstoned) in this.state.
          this.importLegacy(true);
          return;
        }
      }
    } catch { /* fall through to import */ }
    this.importLegacy(false);
  }

  private persist() {
    try { this.kv.setItem(this.stateKey, JSON.stringify(this.state)); } catch { /* quota or private mode */ }
  }

  /**
   * First run (or upgrade with new key types) on this device: adopt what the old keys
   * already say, with the oldest possible time (t = 1) so that any real change made later,
   * on any device, wins over it. When `missingOnly` is true, keys already in `this.state`
   * (including null tombstones) are left untouched.
   */
  private importLegacy(missingOnly = false) {
    const ops: SyncOp[] = [];
    const t = 1;
    const add = (k: string, v: SyncValue) => {
      if (missingOnly && Object.prototype.hasOwnProperty.call(this.state, k)) return;
      ops.push([k, v, t, this.deviceId]);
    };
    const scan = (prefix: string, fn: (peer: string, raw: string) => void) => {
      const kvAny = this.kv as any;
      const len: number = typeof kvAny.length === 'number' ? kvAny.length : 0;
      for (let i = 0; i < len; i++) {
        const name: string | null = kvAny.key?.(i) ?? null;
        if (!name || !name.startsWith(prefix)) continue;
        const raw = this.kv.getItem(name);
        if (raw != null) fn(name.slice(prefix.length).toLowerCase(), raw);
      }
    };
    try {
      scan('ledger_muted_', p => add(`muted:${p}`, true));
      scan('ledger_muteuntil_', (p, raw) => { const n = Number(raw); if (Number.isFinite(n) && n > 0) add(`muteuntil:${p}`, n); });
      scan('ledger_locked_', p => add(`locked:${p}`, true));
      scan('ledger_disappearing_', (p, raw) => { if (raw && raw !== 'off') add(`disappearing:${p}`, raw); });
      const accountSpellings = this.account === this.legacyAccount ? [this.legacyAccount] : [this.legacyAccount, this.account];
      const accountSet = new Set(accountSpellings.map(a => a.toLowerCase()));
      scan('ledger_pinned_', (p, raw) => {
        if (!p || accountSet.has(p) || raw.startsWith('[')) return;
        add(`pinmsg:${p}`, raw);
      });
      scan('peer_profile_', (p, raw) => {
        if (p && raw && raw.length <= 1024) add(`peername:${p}`, raw);
      });
      for (const acc of accountSpellings) {
        scan(`ledger_cleared_${acc}_`, (p, raw) => {
          const n = parseInt(raw, 10);
          if (Number.isFinite(n) && n > 0) add(`cleared:${p}`, n);
        });
        scan(`ledger_deleted_${acc}_`, (p, raw) => {
          const n = parseInt(raw, 10);
          if (Number.isFinite(n) && n > 0) add(`deleted:${p}`, n);
        });
        scan(`ledger_draft_${acc}_`, (p, raw) => {
          // Plain text on the wire, like live updates (lib/chat/draft-sync.ts); base64 only on disk.
          if (p && raw) { const text = decodeDraft(raw); if (text && text.length <= 4000) add(`draft:${p}`, text); }
        });
        const archived = JSON.parse(this.kv.getItem(`ledger_archived_${acc}`) || '[]');
        if (Array.isArray(archived)) for (const p of archived) if (typeof p === 'string') add(`archived:${p.toLowerCase()}`, true);
        const pinned = JSON.parse(this.kv.getItem(`ledger_pinned_${acc}`) || '[]');
        if (Array.isArray(pinned)) for (const p of pinned) if (typeof p === 'string') add(`pinned:${p.toLowerCase()}`, true);
        const contacts = JSON.parse(this.kv.getItem(`ledger_contacts_${acc}`) || '[]');
        if (Array.isArray(contacts)) {
          for (const c of contacts) {
            const addr = typeof (c?.peerAddress ?? c?.address) === 'string'
              ? String(c?.peerAddress ?? c?.address).toLowerCase()
              : '';
            if (addr) add(`contact:${addr}`, JSON.stringify(c));
          }
        }
        const saved = JSON.parse(this.kv.getItem(`ledger_saved_msgs_${acc}`) || '[]');
        if (Array.isArray(saved)) {
          for (const m of saved) {
            if (typeof m?.id === 'string' && m.id) add(`savedmsg:${m.id}`, JSON.stringify(m));
          }
        }
        const calls = JSON.parse(this.kv.getItem(`ledger_calls_${acc}`) || '[]');
        if (Array.isArray(calls)) {
          for (const c of calls) {
            if (typeof c?.id === 'string' && c.id) add(`callrec:${c.id}`, JSON.stringify(c));
          }
        }
        const meetings = JSON.parse(this.kv.getItem(`ledger_meetings_${acc}`) || '[]');
        if (Array.isArray(meetings)) {
          for (const mt of meetings) {
            const id = mt?.invite?.id;
            if (typeof id === 'string' && id) add(`meeting:${id}`, JSON.stringify(mt));
          }
        }
        const scheds = JSON.parse(this.kv.getItem(`ledger_scheduled_${acc}`) || '[]');
        if (Array.isArray(scheds)) {
          for (const s of scheds) {
            if (typeof s?.id === 'string' && s.id) add(`sched:${s.id}`, JSON.stringify(s));
          }
        }
      }
      const favs = JSON.parse(this.kv.getItem('ledger_favourites') || '[]');
      if (Array.isArray(favs)) for (const p of favs) if (typeof p === 'string') add(`fav:${p.toLowerCase()}`, true);
      const secretPeers = JSON.parse(this.kv.getItem('hl_secret_chats_v1') || '[]');
      if (Array.isArray(secretPeers)) for (const p of secretPeers) if (typeof p === 'string') add(`secret:${p.toLowerCase()}`, true);
      const callFavs = JSON.parse(this.kv.getItem('ledger_call_favorites') || '[]');
      if (Array.isArray(callFavs)) for (const p of callFavs) if (typeof p === 'string') add(`callfav:${p.toLowerCase()}`, true);
      for (const acc of accountSpellings) {
        const quarantined = JSON.parse(this.kv.getItem(`hl.g8.quarantine.${acc}`) || '[]');
        if (Array.isArray(quarantined)) for (const p of quarantined) if (typeof p === 'string') add(`g8req:${p.toLowerCase()}`, 'q');
        const accepted = JSON.parse(this.kv.getItem(`hl.g8.accepted.${acc}`) || '[]');
        if (Array.isArray(accepted)) for (const p of accepted) if (typeof p === 'string') add(`g8req:${p.toLowerCase()}`, 'ok');
      }
      const wallpapers = JSON.parse(this.kv.getItem('ledger_conv_wallpapers') || '{}');
      if (wallpapers && typeof wallpapers === 'object' && !Array.isArray(wallpapers)) {
        for (const [p, wp] of Object.entries(wallpapers)) {
          if (typeof wp === 'string' && wp) add(`wallpaper:${p.toLowerCase()}`, wp);
        }
      }
    } catch { /* malformed legacy data is skipped */ }
    if (missingOnly && ops.length === 0) return;
    // applyOps drops anything that does not validate (e.g. non-address keys).
    this.state = applyOps(missingOnly ? this.state : {}, ops).state;
    this.clock = maxTime(this.state);
    this.persist();
  }

  /** Keep the old localStorage keys in step, so existing readers see changes. */
  private writeLegacy(key: string) {
    const [ns, peer] = splitKey(key);
    const v = this.state[key]?.v ?? null;
    const accountSpellings = this.account === this.legacyAccount ? [this.legacyAccount] : [this.legacyAccount, this.account];
    try {
      switch (ns) {
        case 'muteuntil':
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) this.kv.setItem(`ledger_muteuntil_${peer}`, String(v));
          else this.kv.removeItem(`ledger_muteuntil_${peer}`);
          break;
        case 'muted':
        case 'locked':
          if (v === true) this.kv.setItem(`ledger_${ns}_${peer}`, '1');
          else this.kv.removeItem(`ledger_${ns}_${peer}`);
          break;
        case 'disappearing':
          if (typeof v === 'string' && v !== 'off') this.kv.setItem(`ledger_disappearing_${peer}`, v);
          else this.kv.removeItem(`ledger_disappearing_${peer}`);
          break;
        case 'cleared':
          for (const acc of accountSpellings) {
            if (typeof v === 'number') this.kv.setItem(`ledger_cleared_${acc}_${peer}`, String(v));
            else this.kv.removeItem(`ledger_cleared_${acc}_${peer}`);
          }
          break;
        case 'deleted':
          for (const acc of accountSpellings) {
            if (typeof v === 'number') this.kv.setItem(`ledger_deleted_${acc}_${peer}`, String(v));
            else this.kv.removeItem(`ledger_deleted_${acc}_${peer}`);
          }
          break;
        case 'archived': {
          const val = JSON.stringify(this.peersWhere('archived'));
          for (const acc of accountSpellings) this.kv.setItem(`ledger_archived_${acc}`, val);
          break;
        }
        case 'fav':
          this.kv.setItem('ledger_favourites', JSON.stringify(this.peersWhere('fav')));
          break;
        case 'secret':
          this.kv.setItem('hl_secret_chats_v1', JSON.stringify(this.peersWhere('secret')));
          break;
        case 'callfav':
          this.kv.setItem('ledger_call_favorites', JSON.stringify(this.peersWhere('callfav')));
          break;
        case 'g8req': {
          const qPeers: string[] = [];
          const okPeers: string[] = [];
          for (const [k, e] of Object.entries(this.state)) {
            if (!k.startsWith('g8req:')) continue;
            const p = k.slice('g8req:'.length);
            if (e.v === 'q') qPeers.push(p);
            else if (e.v === 'ok') okPeers.push(p);
          }
          const qVal = JSON.stringify(qPeers.sort().slice(-500));
          const okVal = JSON.stringify(okPeers.sort().slice(-500));
          for (const acc of accountSpellings) {
            this.kv.setItem(`hl.g8.quarantine.${acc}`, qVal);
            this.kv.setItem(`hl.g8.accepted.${acc}`, okVal);
          }
          break;
        }
        case 'pinmsg':
          if (typeof v === 'string' && v) this.kv.setItem(`ledger_pinned_${peer}`, v);
          else this.kv.removeItem(`ledger_pinned_${peer}`);
          break;
        case 'peername':
          if (typeof v === 'string' && v) this.kv.setItem(`peer_profile_${peer}`, v);
          else this.kv.removeItem(`peer_profile_${peer}`);
          break;
        case 'draft':
          for (const acc of accountSpellings) {
            if (typeof v === 'string' && v) this.kv.setItem(`ledger_draft_${acc}_${peer}`, encodeDraft(v));
            else this.kv.removeItem(`ledger_draft_${acc}_${peer}`);
          }
          break;
        case 'contact':
          this.writeRecordArray('contact', `ledger_contacts_${this.account}`);
          break;
        case 'savedmsg':
          this.writeRecordArray('savedmsg', `ledger_saved_msgs_${this.account}`);
          break;
        case 'callrec':
          this.writeRecordArray('callrec', `ledger_calls_${this.account}`, (a, b) => Number(b?.timestamp || 0) - Number(a?.timestamp || 0), MAX_CALL_RECORDS);
          break;
        case 'meeting':
          this.writeRecordArray('meeting', `ledger_meetings_${this.account}`);
          break;
        case 'sched':
          this.writeRecordArray('sched', `ledger_scheduled_${this.account}`);
          break;
        case 'pinned': {
          const val = JSON.stringify(this.peersWhere('pinned'));
          for (const acc of accountSpellings) this.kv.setItem(`ledger_pinned_${acc}`, val);
          break;
        }
        case 'wallpaper': {
          let cur: Record<string, string> = {};
          try {
            const parsed = JSON.parse(this.kv.getItem('ledger_conv_wallpapers') || '{}');
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) cur = parsed;
          } catch {}
          if (typeof v === 'string' && v) cur[peer] = v;
          else delete cur[peer];
          this.kv.setItem('ledger_conv_wallpapers', JSON.stringify(cur));
          break;
        }
        case 'delmsg': {
          const scopes = typeof v === 'string' && v !== 'global' ? [v.toLowerCase(), 'global'] : ['global'];
          if (v === true || typeof v === 'string') {
            for (const scope of scopes) {
              const sk = `hl_deleted_msg_${scope}`;
              let arr: string[] = [];
              try {
                const parsed = JSON.parse(this.kv.getItem(sk) || '[]');
                if (Array.isArray(parsed)) arr = parsed.filter((x): x is string => typeof x === 'string');
              } catch {}
              if (!arr.includes(peer)) {
                arr.push(peer);
                if (arr.length > 2000) arr.shift();
                this.kv.setItem(sk, JSON.stringify(arr));
              }
            }
          }
          break;
        }
      }
    } catch { /* storage unavailable */ }
  }

  private writeRecordArray(ns: string, storageKey: string, sortFn?: (a: any, b: any) => number, cap?: number) {
    const prefix = `${ns}:`;
    const items: any[] = [];
    for (const [k, e] of Object.entries(this.state)) {
      if (!k.startsWith(prefix) || typeof e.v !== 'string' || !e.v) continue;
      try { items.push(JSON.parse(e.v)); } catch {}
    }
    if (sortFn) items.sort(sortFn);
    const trimmed = cap ? items.slice(0, cap) : items;
    if (trimmed.length || ns === 'savedmsg' || ns === 'contact') {
      this.kv.setItem(storageKey, JSON.stringify(trimmed));
    } else {
      this.kv.removeItem(storageKey);
    }
  }

  /** Peers whose flag in `ns` is currently true. */
  peersWhere(ns: string): string[] {
    const out: string[] = [];
    for (const [k, e] of Object.entries(this.state)) {
      if (e.v === true && k.startsWith(ns + ':')) out.push(k.slice(ns.length + 1));
    }
    return out.sort();
  }
}
