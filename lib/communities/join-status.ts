/**
 * lib/communities/join-status.ts — what a device that is not yet in a community's encrypted channel
 * shows, derived only from what this device really knows (2 Dec 2026, launch hardening).
 *
 * In MLS only a device already in the group can add another one (R2 in
 * docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md). This device cannot see whether another device is
 * open; it knows whether it is online, whether encrypted messaging has started here, whether the
 * server took its request (welcome-queue), how long it has waited and when it last looked. Every
 * sentence below says one of those facts, or what the person can do. Nothing claims progress that
 * has not happened, and no state lasts without saying why.
 *
 *   starting  — encrypted messaging has not started on this device yet
 *   offline   — no network: nothing can arrive; posts wait here
 *   asking    — the request to the person's other devices and to members is on its way
 *   retrying  — the server did not take the request (rate limit, error, no answer); retried
 *   waiting   — the request was taken; usually seconds when one of those devices is open
 *   blocked   — waited JOIN_HINT_MS: nobody who can add this device seems to be open (R2)
 *
 * Pure and deterministic; the reader renders it (components/communities/CommunityReader.tsx).
 */

export const JOIN_HINT_MS = 45_000;

export type JoinPhase = 'starting' | 'offline' | 'asking' | 'retrying' | 'waiting' | 'blocked';
export type AskFailure = 'rate' | 'server' | 'network' | 'forbidden' | null;

export interface JoinInput {
  online: boolean;
  xmtpReady: boolean;
  /** When this screen first found that the device is not in the channel. */
  waitingSince: number | null;
  /** When the server last took the request (welcome-queue POST answered ok). */
  askedAt: number | null;
  /** Why the last request was not taken, if it was not. */
  askFailure: AskFailure;
  /** When this device last looked for the channel. */
  checkedAt: number | null;
  now: number;
}

export interface JoinStatus {
  phase: JoinPhase;
  /** The main sentence (an i18n key with {seconds}). */
  text: string;
  /** A second sentence: what decides the wait, or what to do. */
  hint: string;
  /** Seconds waited, for {seconds}. */
  waitedS: number;
  /** Seconds since the last look, or null. */
  checkedS: number | null;
  /** The three steps of the access card. */
  steps: { member: true; asked: boolean; added: false };
  /** What a post written now shows while it waits. */
  queued: string;
}

const secs = (ms: number) => Math.max(0, Math.round(ms / 1000));

export function joinStatus(i: JoinInput): JoinStatus {
  const waitedS = i.waitingSince === null ? 0 : secs(i.now - i.waitingSince);
  const checkedS = i.checkedAt === null ? null : secs(i.now - i.checkedAt);
  const base = { waitedS, checkedS, steps: { member: true as const, asked: i.askedAt !== null, added: false as const } };

  if (!i.online) {
    return {
      ...base, phase: 'offline',
      text: 'You are offline. This device joins the encrypted channel when the connection is back.',
      hint: 'Your posts stay on this device and go out after it joins.',
      queued: 'Waiting for a connection. It goes out after this device joins the encrypted channel.',
    };
  }
  if (!i.xmtpReady) {
    return {
      ...base, phase: 'starting',
      text: 'Encrypted messaging is starting on this device.',
      hint: 'It usually takes a few seconds after you open Ledger Chat.',
      queued: 'Waiting to send: encrypted messaging is starting on this device.',
    };
  }
  if (i.waitingSince !== null && i.now - i.waitingSince >= JOIN_HINT_MS) {
    return {
      ...base, phase: 'blocked',
      text: 'Waiting {seconds} s. Only a device already in the channel can add this one: open Ledger Chat on another of your devices, or ask a member to open it. Your posts stay here and go out then.',
      hint: i.askFailure ? 'The server has not taken the request yet; it is asked again every few seconds.' : 'Nothing else is needed on this device. It joins by itself as soon as one of those devices is open.',
      queued: 'Waiting for one of your devices or a member to open Ledger Chat. It goes out then.',
    };
  }
  if (i.askFailure) {
    return {
      ...base, phase: 'retrying',
      text: i.askFailure === 'rate'
        ? 'Too many requests from this account just now. This device asks again in a few seconds.'
        : i.askFailure === 'forbidden'
          ? 'The server does not list this account as a member of this community. Join it again from the invite link.'
          : 'The server did not take the request to add this device. It asks again in a few seconds.',
      hint: 'Your other devices and members that are open still add this one when they check.',
      queued: 'Waiting to send: it goes out after this device joins the encrypted channel.',
    };
  }
  if (i.askedAt === null) {
    return {
      ...base, phase: 'asking',
      text: 'Asking your other devices and members’ devices to add this one.',
      hint: 'This usually takes a few seconds when another of your devices or a member has Ledger Chat open.',
      queued: 'Waiting to send: it goes out after this device joins the encrypted channel.',
    };
  }
  return {
    ...base, phase: 'waiting',
    text: 'This device is joining the encrypted channel. You can write now: your posts are sent as soon as it joins.',
    hint: 'This usually takes a few seconds when another of your devices or a member has Ledger Chat open.',
    queued: 'Waiting to send: it goes out after this device joins the encrypted channel.',
  };
}

/** The welcome-queue answer, as a failure kind (null when it was taken). */
export function askFailureOf(status: number | null): AskFailure {
  if (status === null) return 'network';
  if (status >= 200 && status < 300) return null;
  if (status === 429) return 'rate';
  if (status === 403) return 'forbidden';
  return 'server';
}

/**
 * What members' devices answered (welcome-queue reports, 2 Dec 2026), for this channel, since this
 * wait began. Before, a device could wait without end and say only "not added yet": it never knew
 * whether anyone tried. Now it says what the newest answer was, and when every answer is "not in
 * this channel either" (the channel's only devices are gone, for instance a phone signed out by the
 * installation limit) it says so, and the owner or an admin can recreate the channel.
 */
export type ChannelAnswer = 'added' | 'current' | 'outside' | 'failed';
export interface AnswerReport { at: number; role: 'owner' | 'admin' | 'member'; own?: boolean; ch: Record<string, ChannelAnswer> }
export interface JoinAnswer {
  /** One sentence (i18n key with {seconds}/{count}), or null when there is nothing to say yet. */
  text: string | null;
  seconds: number;
  count: number;
  /** Every device that answered is outside this channel too. */
  outside: boolean;
  /** The owner or an admin may recreate the channel from this screen. */
  canRecreate: boolean;
}

/**
 * After this long with no device in the channel answering, an owner or admin may recreate it: when the
 * screen starts to say that only a device already inside can add this one. It was 2 minutes until
 * 24 Dec 2026, and owners left the screen before the button appeared.
 */
export const JOIN_RECREATE_MS = JOIN_HINT_MS;

/** Whether the answers say that a device inside this community's channels was open lately. */
export function someoneInside(reports: readonly AnswerReport[]): boolean {
  return reports.some((r) => Object.values(r.ch ?? {}).some((o) => o !== 'outside'));
}
/** After this long, "nobody answered yet" is worth saying. */
export const JOIN_NO_ANSWER_MS = 20_000;

export function joinAnswer(i: { reports: readonly AnswerReport[]; groupId: string; waitingSince: number | null; now: number; canManage: boolean }): JoinAnswer {
  const gid = i.groupId.toLowerCase();
  const since = (i.waitingSince ?? i.now) - 5_000;
  const mine = i.reports
    .filter((r) => r.at >= since && r.ch && typeof r.ch[gid] === 'string')
    .sort((a, b) => b.at - a.at);
  const waited = i.waitingSince === null ? 0 : i.now - i.waitingSince;
  const none: JoinAnswer = { text: null, seconds: 0, count: 0, outside: false, canRecreate: false };
  const pick = (o: ChannelAnswer) => mine.find((r) => r.ch[gid] === o);
  const ago = (r: AnswerReport) => secs(i.now - r.at);
  if (!mine.length) {
    return {
      ...none,
      text: waited >= JOIN_NO_ANSWER_MS ? 'No device that is in this channel has answered yet.' : null,
      canRecreate: i.canManage && waited >= JOIN_RECREATE_MS,
    };
  }
  const added = pick('added');
  if (added) return { ...none, seconds: ago(added), text: added.own ? 'Your other device added this one {seconds} s ago. It arrives with the next check.' : 'A member’s device added this one {seconds} s ago. It arrives with the next check.' };
  const failed = pick('failed');
  if (failed) return { ...none, seconds: ago(failed), text: 'A device in this channel tried to add this one {seconds} s ago and the encrypted network did not accept it. It tries again.' };
  const current = pick('current');
  if (current) return { ...none, seconds: ago(current), text: 'A device in this channel looked {seconds} s ago and did not find this device yet. It looks again.' };
  // Every answer: outside.
  const onlyOwn = mine.every((r) => r.own);
  return {
    ...none,
    seconds: ago(mine[0]),
    count: mine.length,
    outside: true,
    canRecreate: i.canManage,
    text: onlyOwn
      ? 'Your other device answered: it is not in this channel either, so it cannot add this one.'
      : 'The devices that answered ({count}) are not in this channel either, so they cannot add this one.',
  };
}
