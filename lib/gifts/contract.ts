/**
 * lib/gifts/contract.ts: how the app talks to LedgerChatGifts (contracts/gifts/LedgerChatGifts.sol): its
 * functions and the three things a person signs. Used in the browser, on the server and in the tests.
 */
import { encodeAbiParameters, keccak256, parseAbi, toBytes, type Address, type Hex, type TypedDataDomain } from 'viem';

export const GIFTS_ABI = parseAbi([
  'struct GiftView { address owner; address giver; uint32 serial; uint32 turn; uint32 hands; uint56 salePrice; uint56 price; uint32 modelCap; uint32 modelIssued; uint32 seriesCap; uint32 seriesIssued; bool closed; }',
  'struct Hand { address who; uint40 at; uint56 paid; }',
  'function giveWithAuthorization(uint256 id, address to, address payer, bytes32 salt, uint256 validBefore, bytes signature) returns (uint32)',
  'function buyWithAuthorization(uint256 id, address to, address payer, bytes32 salt, uint256 validBefore, bytes signature)',
  'function passOn(uint256 id, address to, uint256 deadline, bytes signature)',
  'function setPrice(uint256 id, uint56 price, uint256 deadline, bytes signature)',
  'function look(uint256[] ids) view returns (GiftView[])',
  'function history(uint256 id, uint256 from, uint256 count) view returns (Hand[] page, uint256 total)',
  'function giftsOf(address owner, uint256 from, uint256 count) view returns (uint256[] ids, uint256 total)',
  'function forSale(uint256 from, uint256 count) view returns (uint256[] ids, uint256 total)',
  'function salesOpen() view returns (bool)', 'function paused() view returns (bool)', 'function totalSupply() view returns (uint256)',
  'function paidForGifts() view returns (uint128)', 'function paidBetweenPeople() view returns (uint128)',
  'event Given(uint256 indexed id, address indexed from, address indexed to, uint32 serial, uint56 price)',
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
  'error NoSuchGift()', 'error SoldOut()', 'error Taken()', 'error Closed()', 'error NotForSale()', 'error BadSignature()', 'error Expired()', 'error EnforcedPause()', 'error ERC721NonexistentToken(uint256 tokenId)', 'error ERC721InvalidReceiver(address receiver)',
]);
export const USDC_ABI = parseAbi(['function balanceOf(address) view returns (uint256)', 'function name() view returns (string)', 'function version() view returns (string)']);

export interface GiftView { owner: Address; giver: Address; serial: number; turn: number; hands: number; salePrice: bigint; price: bigint; modelCap: number; modelIssued: number; seriesCap: number; seriesIssued: number; closed: boolean; /** First edition only: its owner has opened it; it is on their profile. */ opened?: boolean; shown?: boolean; /** First edition only: when they got it, in seconds. */ at?: number }
/** One of the people who have had a gift: `paid` is 0 when it was passed on for nothing. */
export interface GiftHand { who: Address; at: number; paid: bigint }

const GIVE = keccak256(toBytes('LedgerChatGifts.give')), BUY = keccak256(toBytes('LedgerChatGifts.buy'));
/** The nonce of the payment is the hash of the gift and its receiver, so nobody can change them on the way. */
export const giveNonce = (id: bigint, to: Address, salt: Hex): Hex =>
  keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }, { type: 'address' }, { type: 'bytes32' }], [GIVE, id, to, salt]));
/** The same for buying from somebody: it is also tied to the seller and to the turn of the gift. */
export const buyNonce = (id: bigint, to: Address, seller: Address, turn: number, salt: Hex): Hex =>
  keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }, { type: 'address' }, { type: 'address' }, { type: 'uint32' }, { type: 'bytes32' }], [BUY, id, to, seller, turn, salt]));

/** What whoever pays signs: a payment of USDC (EIP-3009) to the gifts contract, good for one gift and one person only. */
export function payment(o: { usdc: TypedDataDomain; gifts: Address; payer: Address; price: bigint; validBefore: bigint; nonce: Hex }) {
  return {
    domain: o.usdc,
    types: { ReceiveWithAuthorization: [
      { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
    ] },
    primaryType: 'ReceiveWithAuthorization',
    message: { from: o.payer, to: o.gifts, value: o.price, validAfter: 0n, validBefore: o.validBefore, nonce: o.nonce },
  } as const;
}

/** What the owner signs to pass a gift on. `turn` is read from the contract: it goes up with every change of hands and every signed price. */
export function passOnOrder(o: { chainId: number; gifts: Address; id: bigint; to: Address; turn: number; deadline: bigint }) {
  return {
    domain: { name: 'Ledger Chat Gifts', version: '1', chainId: o.chainId, verifyingContract: o.gifts },
    types: { PassOn: [{ name: 'id', type: 'uint256' }, { name: 'to', type: 'address' }, { name: 'turn', type: 'uint32' }, { name: 'deadline', type: 'uint256' }] },
    primaryType: 'PassOn',
    message: { id: o.id, to: o.to, turn: o.turn, deadline: o.deadline },
  } as const;
}

/** What the owner signs to ask a price for a gift, or 0 to take it off sale. */
export function priceOrder(o: { chainId: number; gifts: Address; id: bigint; price: bigint; turn: number; deadline: bigint }) {
  return {
    domain: { name: 'Ledger Chat Gifts', version: '1', chainId: o.chainId, verifyingContract: o.gifts },
    types: { SetPrice: [{ name: 'id', type: 'uint256' }, { name: 'price', type: 'uint56' }, { name: 'turn', type: 'uint32' }, { name: 'deadline', type: 'uint256' }] },
    primaryType: 'SetPrice',
    message: { id: o.id, price: o.price, turn: o.turn, deadline: o.deadline },
  } as const;
}
