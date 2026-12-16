/**
 * lib/calls/connect-failure.ts: design 164, "Call that doesn't connect" (wave 53).
 *
 * A call reaches "connecting" only after the other person answered (LedgerChatV2,
 * goLiveWhenConnectedRef): what fails there is the network path between the two devices (ICE). Until
 * this wave that ended the call with a 7 s notice; now the call closes and a sheet says what happened,
 * with «Call again» and «Write».
 *
 * Only what the code knows goes on the sheet: the kind of call, who it was with, and whether our own
 * TURN relay was offered for it (`ice.own` from /api/calls/ice, kept in `ownTurnRef`). The board's
 * «Sara didn't receive the call» is not true here (she answered), and its relay name and «12 s
 * without an answer» are not known to the app, so they are left out.
 */

export type CallFailure = {
  /** The other person's address. */
  peer: string;
  kind: 'audio' | 'video';
  /** Our TURN relay was offered for this call (ICE servers came with credentials of our own). */
  relayOffered: boolean;
  at: number;
};

export type FailureReason = {
  id: 'network' | 'relay' | 'no-relay';
  /** English keys, translated where they are shown. */
  title: string;
  text: string;
};

const ADDRESS = /^0x[0-9a-f]{40}$/i;

/** The sheet's record, or null when there is no one to call back (no sheet then: nothing to offer). */
export function callFailureFrom(input: {
  peer: string | null | undefined;
  kind?: string | null;
  relayOffered: boolean;
  now?: number;
}): CallFailure | null {
  const peer = typeof input.peer === 'string' ? input.peer.trim() : '';
  if (!ADDRESS.test(peer)) return null;
  return {
    peer,
    kind: input.kind === 'video' ? 'video' : 'audio',
    relayOffered: !!input.relayOffered,
    at: typeof input.now === 'number' ? input.now : Date.now(),
  };
}

/** What happened, in the order the sheet shows it. */
export function failureReasons(f: Pick<CallFailure, 'relayOffered'>): FailureReason[] {
  return [
    {
      id: 'network',
      title: 'No network path between the two devices',
      text: 'This happens on some office or hotel Wi-Fi and on some mobile networks.',
    },
    f.relayOffered
      ? {
          id: 'relay',
          title: "The relay didn't get through either",
          text: 'A relay was offered for this call and could not join the two devices.',
        }
      : {
          id: 'no-relay',
          title: 'No relay was available',
          text: 'Without a relay, calls between some networks cannot connect.',
        },
  ];
}

/** Every English key the sheet shows (the board test checks the four dictionaries against it). */
export const CALL_FAILURE_KEYS = [
  "Couldn't connect",
  "The call with {name} was answered, but your devices couldn't reach each other.",
  'Ledger Chat does not record calls.',
  'Try again, or switch one of you to Wi-Fi or mobile data.',
  ...failureReasons({ relayOffered: true }).flatMap((r) => [r.title, r.text]),
  ...failureReasons({ relayOffered: false }).slice(1).flatMap((r) => [r.title, r.text]),
] as const;
