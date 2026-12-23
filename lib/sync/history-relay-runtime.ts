/**
 * lib/sync/history-relay-runtime.ts — runs the history relay (lib/sync/history-relay.ts) on one device.
 *
 * Asking: a device that has not received its history yet asks once per installation, as soon as its
 * own sync group is open, and asks again after RESEND_AFTER_MS while nothing complete came, at most
 * MAX_REQUESTS times. State per installation in localStorage: hl.devhist.v1.<installation>.
 *
 * Answering: any other device of the person that is open answers a request it has not answered yet
 * (also one found later in the group, up to a day old), after a short random wait so two open devices
 * rarely both answer; a device that sees another device's capsules for the same request stays quiet.
 * At most ANSWERS_PER_WINDOW answers per ANSWER_WINDOW_MS. Answered request ids are kept, so a reload
 * does not answer again.
 *
 * Receiving: only capsules for this device's own requests are applied, record by record, never over a
 * record this device already has. When every chunk of an answer arrived, the installation is done.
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

/** A request with no complete answer is sent again after this long (on the next start or sync). */
export const RESEND_AFTER_MS = 10 * 60_000;
/** Requests per installation before this device stops asking by itself. */
export const MAX_REQUESTS = 5;
/** Request ids this device still accepts capsules for (the newest). */
const KEEP_RIDS = 5;
export const ANSWER_WINDOW_MS = 10 * 60_000;
export const ANSWERS_PER_WINDOW = 3;
/** Random wait before answering, so two open devices rarely both answer. */
export const ANSWER_JITTER_MS: readonly [number, number] = [400, 2_400];
/** Pause between two capsules of one answer. */
export const CAPSULE_GAP_MS = 150;
const ANSWERED_KEY = 'hl.devhist.answered.v1';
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
    const mark = this.readMark();
    if (mark?.doneAt) return 'done';
    if (mark && mark.attempts >= MAX_REQUESTS) return 'gave-up';
    const now = this.d.now();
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

  private async onRequest(content: string): Promise<void> {
    const req = decodeRequest(content);
    if (!req) return;
    const now = this.d.now();
    if (req.inst.replace(/^0x/, '') === this.d.installationId) return; // our own request
    if (now - req.at > REQUEST_MAX_AGE_MS || req.at > now + RESEND_AFTER_MS) return;
    if (this.answering.has(req.rid) || this.answeredIds().some(([r]) => r === req.rid)) return;
    this.answerTimes = this.answerTimes.filter((t) => now - t < ANSWER_WINDOW_MS);
    if (this.answerTimes.length >= ANSWERS_PER_WINDOW) return;
    this.answering.add(req.rid);
    this.answerTimes.push(now);
    this.writeJson(ANSWERED_KEY, [[req.rid, now] as [string, number], ...this.answeredIds()].slice(0, KEEP_ANSWERED));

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
    const saved = cap.recs.length ? await this.d.saveIfAbsent(cap.recs) : [];
    const savedSet = new Set(saved);
    const conversationIds = [...new Set(cap.recs.filter((r) => savedSet.has(r.id)).map((r) => r.conversationId))];
    const prev = mark.got && mark.got.rid === cap.rid && mark.got.n === cap.n ? mark.got.chunks : [];
    const chunks = [...new Set([...prev, cap.i])].sort((a, b) => a - b);
    const done = chunks.length >= cap.n;
    this.writeMark({ ...mark, got: { rid: cap.rid, n: cap.n, chunks }, ...(done ? { doneAt: this.d.now() } : {}) });
    if (saved.length) this.d.report?.('devhist_restored');
    if (done && !mark.doneAt) this.d.report?.('devhist_complete');
    this.d.emit({ conversationIds, count: saved.length, done });
  }
}
