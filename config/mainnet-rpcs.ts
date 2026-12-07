/**
 * Where the browser reads Ethereum mainnet when Reown's own server (which AppKit asks first) does not answer, in order.
 * wagmi tries each one until one answers (@reown/appkit-utils getViemTransport makes a fallback of the whole list).
 *
 * Read from ledgerchat.org on 7 December 2026: cloudflare-eth.com, the only one here until then, refused every request; the two
 * below answered. PublicNode keeps about a day of events; reth.rs also has older ones, which is how a deposit is found
 * again on another device. Both are free and promise nothing: before many people use this, put a server of our own first.
 *
 * NEXT_PUBLIC_ETH_RPC_URL goes first when the build has it. The production build does not (it has no ARG in the Dockerfile), and
 * that is on purpose: its value would be published to every browser. Add the ARG only with a key limited to our domain.
 */
export const MAINNET_RPCS: readonly string[] = [
  ...(process.env.NEXT_PUBLIC_ETH_RPC_URL ? [process.env.NEXT_PUBLIC_ETH_RPC_URL] : []),
  'https://ethereum-rpc.publicnode.com',
  'https://ethereum.reth.rs/rpc',
];
