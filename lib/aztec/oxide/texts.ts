/**
 * lib/aztec/oxide/texts.ts — every sentence a person can read about an Oxide payment, in one list, so that
 * test/unit/aztec/oxide/texts.test.ts can hold each one to a translation in every language.
 */
import { OXIDE_CONSENT } from './consent';
import { ENCLAVE_MESSAGES } from './enclave';
import type { SendStep } from './send';
import { PENDING_MESSAGE } from './wallet-messages';

export const STEP_TEXT: Record<SendStep, string> = {
  simulate: 'Preparing the payment…',
  sign: 'Second check by a hardware enclave…',
  rehearse: 'Rehearsing the signed payment…',
  prove: 'Making the proof on this device. Keep this page open…',
  submit: 'Sending to Aztec…',
};

/** What runOxideSend can say (lib/aztec/oxide/send.ts), as the person reads it. */
export const SEND_MESSAGES = [
  'This payment is already being sent.',
  'The record of payments on this device cannot be read. Nothing was sent.',
  'This payment already failed. Start a new one.',
  'This device could not record the payment. Nothing was sent.',
  'Your Oxide balance does not cover this amount. Nothing was sent.',
  'The payment could not be simulated. Nothing was sent.',
  'The second check by the enclave did not finish. Nothing was sent.',
  'The signed payment did not pass its rehearsal. Nothing was sent.',
  'The rehearsal did not give gas limits. Nothing was sent.',
  'Not enough Fee Juice for the network fee. Nothing was sent.',
  'The payment could not be proved. Nothing was sent.',
  'The proof gave no transaction hash. Nothing was sent.',
  'The network did not confirm receiving the payment. Check its status before trying again.',
] as const;

export const CARD_TEXT = {
  title: 'Dollars through Oxide',
  subtitle: 'DAI from the Oxide bridge (zk.money). Each payment is checked twice: by the proof and by a hardware enclave.',
  empty: 'Nothing here yet. DAI that someone sends to your Aztec address through Oxide appears here when its sender is one of your chat contacts, or after you add the address below.',
  addSender: 'Find payments from this address',
  added: 'Added. Payments from this address will be found.',
  unread: 'Your Oxide balance could not be read. Nothing is lost: try again in a moment.',
  sent: 'Sent. It is confirmed when its block reaches Ethereum.',
  recent: 'Oxide payments from this device',
  onItsWay: 'On its way',
  confirmed: 'Confirmed',
  notSent: 'Not sent',
  notice: 'Early: use small amounts. No independent firm has audited this integration.',
} as const;

export const ALL_TEXTS: readonly string[] = [
  ...Object.values(STEP_TEXT),
  ...SEND_MESSAGES,
  ...Object.values(CARD_TEXT),
  ...Object.values(ENCLAVE_MESSAGES),
  OXIDE_CONSENT.title, OXIDE_CONSENT.body, OXIDE_CONSENT.learnMore, OXIDE_CONSENT.accept, OXIDE_CONSENT.decline,
  'Second check passed: the enclave signed this payment.', 'Try again',
  PENDING_MESSAGE,
  'This amount is more than one payment through Oxide can carry.', 'The amount must be more than zero.',
];
