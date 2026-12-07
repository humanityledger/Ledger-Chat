/**
 * lib/aztec/oxide/texts.ts — every sentence a person can read about an Oxide payment, in one list, so that
 * test/unit/aztec/oxide/texts.test.ts can hold each one to a translation in every language.
 */
import { OXIDE_CONSENT } from './consent';
import { DEPOSIT_MESSAGES, type DepositStep } from './deposit';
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
  empty: 'Nothing here yet. Add DAI from Ethereum, or receive it: a payment through Oxide appears here when its sender is one of your chat contacts, or after you add the address below.',
  addSender: 'Find payments from this address',
  added: 'Added. Payments from this address will be found.',
  unread: 'Your Oxide balance could not be read. Nothing is lost: try again in a moment.',
  sent: 'Sent. It is confirmed when its block reaches Ethereum.',
  recent: 'Oxide payments from this device',
  onItsWay: 'On its way',
  confirmed: 'Confirmed',
  notSent: 'Not sent',
  notice: 'Early: use small amounts. No independent firm has audited this integration.',
  pilot: 'Pilot: only a few test accounts see this. At most 5 DAI, and no way out to Ethereum from here yet.',
  zero: 'Send a test of 0 DAI',
  zeroHint: 'A real transaction to the recipient above, with no money in it. It costs only the network fee.',
} as const;

export const DEPOSIT_TEXT = {
  open: 'Add DAI from Ethereum',
  title: 'Add DAI from Ethereum',
  intro: 'Your DAI goes straight to the Oxide contract on Ethereum and arrives in this private wallet. Ledger Chat charges nothing. Your Ethereum wallet asks twice: to approve this exact amount, and to deposit it.',
  connect: 'Connect an Ethereum wallet',
  network: 'Switch to Ethereum mainnet',
  from: 'From your Ethereum wallet',
  to: 'To this private wallet',
  gas: 'Ethereum gas, at most about',
  gasHint: 'For both steps. You usually pay less.',
  ack: 'I understand that the deposit is public on Ethereum (my address and the amount), that this is a test with at most 5 DAI, and that Ledger Chat cannot send this money back to Ethereum yet.',
  button: 'Add to my private wallet',
  tooMuch: 'At most 5 DAI in total while this is a test',
  noDai: 'Your Ethereum wallet does not hold that much DAI',
  noEth: 'Your Ethereum wallet needs a little more ETH for gas',
  onItsWay: 'A deposit is on its way. You can make another one when it arrives.',
  done: 'Ethereum confirmed your deposit. It appears in your balance when it reaches Aztec, usually in a few minutes.',
  confirming: 'Waiting for Ethereum',
  crossing: 'On its way to Aztec',
  arrived: 'Arrived',
} as const;

export const DEPOSIT_STEP_TEXT: Record<DepositStep, string> = {
  checking: 'Checking the contract, the enclave and your balances…',
  approve: 'Approve this exact amount in your Ethereum wallet…',
  approving: 'Waiting for the approval on Ethereum…',
  deposit: 'Confirm the deposit in your Ethereum wallet…',
  depositing: 'Waiting for the deposit on Ethereum. Do not make another one…',
};

export const ALL_TEXTS: readonly string[] = [
  ...Object.values(STEP_TEXT),
  ...SEND_MESSAGES,
  ...Object.values(CARD_TEXT),
  ...Object.values(DEPOSIT_TEXT),
  ...Object.values(DEPOSIT_STEP_TEXT),
  ...Object.values(DEPOSIT_MESSAGES),
  ...Object.values(ENCLAVE_MESSAGES),
  OXIDE_CONSENT.title, OXIDE_CONSENT.body, OXIDE_CONSENT.learnMore, OXIDE_CONSENT.accept, OXIDE_CONSENT.decline,
  'Second check passed: the enclave signed this payment.', 'Try again',
  PENDING_MESSAGE,
  'This amount is more than one payment through Oxide can carry.', 'The amount must be more than zero.',
];
