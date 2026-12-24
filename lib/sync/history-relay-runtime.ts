/**
 * lib/sync/history-relay-runtime.ts — runs the history relay (lib/sync/history-relay.ts) on one device.
 *
 * Asking: a device that has not received its history yet asks once per installation, as soon as its
 * own sync group is open, and asks again after RESEND_AFTER_MS while nothing complete came, at most
 * MAX_REQUESTS times. State per installation in localStorage: hl.devhist.v1.<installation>.
 *
 * Answering: another open device of the person answers a request only after the person approves it
 * on that device (23 Dec 2026 audit: a device added to the account by mistake or by a trick must not
 * collect the history silently; Signal and WhatsApp ask on the old device too). Each requesting
 * installation is served once; answered request ids are kept, so a reload does not ask again. Also
 * a request found later in the group, up to a day old. After a short random wait, a device that sees
 * another device's capsules for the same request stays quiet. At most ANSWERS_PER_WINDOW answers per
 * ANSWER_WINDOW_MS.
 *
 * Receiving: only capsules for this device's own requests are applied, record by record, never over a
 * record this device already has, and only from before the first message this device decrypted itself
 * in that conversation (anything later it can read natively, so a relayed copy there could only be a
 * forgery by a compromised device of the person). When every chunk of an answer arrived, the installation is done.
 * Each applied chunk dispatches `hl:history-relayed` so an open chat shows the messages at once.
 *
 * Everything that touches the browser comes in through HistoryRelayDeps (tests use plain fakes).
 */

import {
  decodeCapsule,
  decodeRequest,
  encodeCapsules,
  encodeRequest,
  newRequestId,
  REQUEST_MAX_AGE_MS,
  selectRecords,
  DEVHIST_CAP_PREFIX,
  DEVHIST_REQ_PREFIX,
  type RelayRecord,
} from './history-relay';

export const HISTORY_RELAYED_EVENT = 'hl:history-relayed';
export interface HistoryRelayedDetail { conversationIds: string[]; count: number; done: boolean }
/** Another device of the person asks for the history: the screen asks the person and calls respond. */
export const HISTORY_REQUEST_EVENT = 'hl:history-request';
export interface HistoryRequestDetail { inst: string; at: number; respond: (ok: boolean) => void }

/** A request with no complete answer is sent again after this long (on the next start or sync). */
export const RESEND_AFTER_MS = 10 * 60_000;
/** Requests per installation before this device stops asking by itself, for RETRY_AFTER_MS. */
export const MAX_REQUESTS = 5;
/** After giving up, a device whose chats are still without history starts asking again (24 Dec 2026). */
export const RETRY_AFTER_MS = 24 * 60 * 60_000;
/** Request ids this device still accepts capsules for (the newest). */
const KEEP_RIDS = 5;
export const ANSWER_WINDOW_MS = 10 * 60_000;
export const ANSWERS_PER_WINDOW = 3;
/** Random wait before answering, so two open devices rarely both answer. */
export const ANSWER_JITTER_MS: readonly [number, number] = [400, 2_400];
/** Pause between two capsules of one answer. */
export const CAPSULE_GAP_MS = 150;
const ANSWERED_KEY = 'hl.devhist.answered.v1';
const SERVED_KEY = 'hl.devhist.served.v1';
const KEEP_SERVED = 32;
const KEEP_ANSWERED = 50;
const markKey = (inst: string) => `hl.devhist.v1.${inst}`;

export interface KVLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

export interface HistoryRelayDeps {
  send(text: string): Promise<void>;
  /** This installation, lower case without 0x. */
  installationId: string;
  /** The signed-in account, lower case. */
  account: string;
  /** This inbox, lower case. */
  selfInboxId: string;
  kv: KVLike | null;
  now(): number;
  random(n: number): Uint8Array;
  sleep(ms: number): Promise<void>;
  /** Every message record this device keeps. */
  loadRecords(): Promise<unknown[]>;
  /** Conversation keys ("dm-…") the signed-in account lists on this device. */
  listed(): ReadonlySet<string>;
  /** False for a record the person cleared, deleted or hid here. */
  visible(rec: RelayRecord): boolean;
  /** The person approves on this device, or not (false on timeout or with no screen to ask on). */
  approve(req: { inst: string; at: number }): Promise<boolean>;
  /** Per conversation, the time of the first message this device decrypted itself (absent: none). */
  nativeFloor(conversationIds: string[]): Promise<Map<string, number>>;
  /** Saves the records this device does not have yet; returns the ids it saved. */
  saveIfAbsent(recs: RelayRecord[]): Promise<string[]>;
  emit(detail: HistoryRelayedDetail): void;
  report?(code: string): void;
}

interface Mark { attempts: number; sentAt: number; rids: string[]; doneAt?: number; got?: { rid: string; n: number; chunks: number[] } }

export type RequestOutcome = 'sent' | 'done' | 'waiting' | 'gave-up' | 'skipped' | 'failed';

export class HistoryRelay {
  private answering = new Set<string>();
  private othersAnswering = new Set<string>();
  private answerTimes: number[] = [];
  /** Capsules are applied one at a time: each one reads and writes this installation's mark. */
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly d: HistoryRelayDeps) {}

  private readJson<T>(key: string): T | null {
    try { const v = this.d.kv?.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
  }
  private writeJson(key: string, v: unknown) {
    try { this.d.kv?.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
  }
  private readMark(): Mark | null {
    const m = this.readJson<Mark>(markKey(this.d.installationId));
    return m && typeof m.sentAt === 'number' && Array.isArray(m.rids) ? m : null;
  }
  private writeMark(m: Mark) { this.writeJson(markKey(this.d.installationId), m); }

  /** True once this installation received a complete answer. */
  isDone(): boolean { return !!this.readMark()?.doneAt; }

  /** Asks the person's other devices for the history, when this installation still needs it. */
  async maybeRequest(): Promise<RequestOutcome> {
    const inst = this.d.installationId;
    if (!inst) return 'skipped';
    let mark = this.readMark();
    if (mark?.doneAt) return 'done';
    const now = this.d.now();
    if (mark && mark.attempts >= MAX_REQUESTS) {
      if (now - mark.sentAt < RETRY_AFTER_MS) return 'gave-up';
      mark = { ...mark, attempts: 0 };
    }
    if (mark && now - mark.sentAt < RESEND_AFTER_MS) return 'waiting';
    const rid = newRequestId(this.d.random);
    this.writeMark({ attempts: (mark?.attempts ?? 0) + 1, sentAt: now, rids: [rid, ...(mark?.rids ?? [])].slice(0, KEEP_RIDS), ...(mark?.got ? { got: mark.got } : {}) });
    try {
      await this.d.send(encodeRequest({ rid, inst, at: now }));
      this.d.report?.('devhist_requested');
      return 'sent';
    } catch {
      return 'failed'; // counted as an attempt; asked again after RESEND_AFTER_MS
    }
  }

  /** One message from the own sync group with a history prefix. */
  async handle(content: string): Promise<void> {
    if (content.startsWith(DEVHIST_REQ_PREFIX)) return this.onRequest(content);
    if (content.startsWith(DEVHIST_CAP_PREFIX)) {
      const run = this.chain.then(() => this.onCapsule(content));
      this.chain = run.catch(() => {});
      return run;
    }
  }

  private answeredIds(): Array<[string, number]> {
    const a = this.readJson<Array<[string, number]>>(ANSWERED_KEY);
    return Array.isArray(a) ? a.filter((x) => Array.isArray(x) && typeof x[0] === 'string') : [];
  }

  private servedInstallations(): string[] {
    const a = this.readJson<string[]>(SERVED_KEY);
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  }

  private async onRequest(content: string): Promise<void> {
    const req = decodeRequest(content);
    if (!req) return;
    const now = this.d.now();
    if (req.inst.replace(/^0x/, '') === this.d.installationId) return; // our own request
    if (now - req.at > REQUEST_MAX_AGE_MS || req.at > now + RESEND_AFTER_MS) return;
    if (this.answering.has(req.rid) || this.answeredIds().some(([r]) => r === req.rid)) return;
    const inst = req.inst.replace(/^0x/, '');
    if (this.servedInstallations().includes(inst)) return; // each installation gets the history once
    this.answerTimes = this.answerTimes.filter((t) => now - t < ANSWER_WINDOW_MS);
    if (this.answerTimes.length >= ANSWERS_PER_WINDOW) return;
    this.answering.add(req.rid);
    this.answerTimes.push(now);

    // The person decides on this device. Nothing is read or sent before a yes. The request counts as
    // answered once they did: an app closed with the question open asks it again (24 Dec 2026).
    const yes = await this.d.approve({ inst, at: req.at }).catch(() => false);
    this.writeJson(ANSWERED_KEY, [[req.rid, now] as [string, number], ...this.answeredIds()].slice(0, KEEP_ANSWERED));
    if (!yes) return;
    const [lo, hi] = ANSWER_JITTER_MS;
    const wait = lo + ((this.d.random(1)[0] ?? 0) / 255) * (hi - lo);
    await this.d.sleep(Math.round(wait));
    if (this.othersAnswering.has(req.rid)) return; // another device of the person is already answering

    const recs = selectRecords(await this.d.loadRecords(), {
      now: this.d.now(),
      account: this.d.account,
      selfInboxId: this.d.selfInboxId,
      listed: this.d.listed(),
      visible: (r) => this.d.visible(r),
    });
    const capsules = encodeCapsules(req.rid, recs);
    if (!capsules.length) return; // nothing to give: another device may have it
    for (let i = 0; i < capsules.length; i++) {
      if (i > 0) await this.d.sleep(CAPSULE_GAP_MS);
      await this.d.send(capsules[i]);
    }
    this.writeJson(SERVED_KEY, [inst, ...this.servedInstallations().filter((x) => x !== inst)].slice(0, KEEP_SERVED));
    this.d.report?.('devhist_answered');
  }

  private async onCapsule(content: string): Promise<void> {
    const cap = decodeCapsule(content, this.d.now());
    if (!cap) return;
    const mark = this.readMark();
    if (!mark || !mark.rids.includes(cap.rid)) {
      // Another device's answer to a third device: do not answer that request twice.
      if (cap.recs.length) this.othersAnswering.add(cap.rid);
      return;
    }
    // Only from before the first message this device decrypted itself in each conversation.
    const convs = [...new Set(cap.recs.map((r) => r.conversationId))];
    const floor = convs.length ? await this.d.nativeFloor(convs).catch(() => null) : new Map<string, number>();
    if (!floor) return; // cannot check: apply nothing, ask again later
    const allowed = cap.recs.filter((r) => { const f = floor.get(r.conversationId); return f === undefined || r.sentAtNs < f; });
    const saved = allowed.length ? await this.d.saveIfAbsent(allowed) : [];
    const savedSet = new Set(saved);
    const conversationIds = [...new Set(allowed.filter((r) => savedSet.has(r.id)).map((r) => r.conversationId))];
    const prev = mark.got && mark.got.rid === cap.rid && mark.got.n === cap.n ? mark.got.chunks : [];
    const chunks = [...new Set([...prev, cap.i])].sort((a, b) => a - b);
    const done = chunks.length >= cap.n;
    this.writeMark({ ...mark, got: { rid: cap.rid, n: cap.n, chunks }, ...(done ? { doneAt: this.d.now() } : {}) });
    if (saved.length) this.d.report?.('devhist_restored');
    if (done && !mark.doneAt) this.d.report?.('devhist_complete');
    this.d.emit({ conversationIds, count: saved.length, done });
  }
}
