/**
 * lib/platform/play-words.ts: what the Android app says where the site speaks of money (lib/platform/play-edition.ts).
 *
 * A text on the left is said as the one on the right, and then translated as always. A text that warns somebody before losing
 * something is not here: whoever deletes the account from the app has to read that their money has to be moved first.
 */
export const PLAY_WORDS: Record<string, string> = {
  // An address is an address: only the word for it changes.
  "Wallet address": "Account address",
  "Copy wallet address": "Copy account address",
  "Ethereum wallet": "Account address",
  "Add a member by wallet address": "Add a member by address",
  "Search by @username or 0x wallet address": "Search by @username or 0x address",
  "You can search with {0} or paste a wallet address.": "You can search with {0} or paste an address.",
  "Try searching by wallet address (0x...) or exact username.": "Try searching by address (0x...) or exact username.",
  "Search by wallet or role": "Search by address or role",
  "Scan a Ledger Chat code or any wallet's address code to start a chat and save the contact, or the code shown on your computer to sign in there.": "Scan a Ledger Chat code to start a chat and save the contact, or the code shown on your computer to sign in there.",
  "Your QR code and link open a chat with you without showing your wallet address. They need a username.": "Your QR code and link open a chat with you without showing your address. They need a username.",
  "This code shows your wallet address. Your username code does not.": "This code shows your address. Your username code does not.",
  // The account.
  "Your account is your wallet. Metadata such as when you are online may be visible to the network.": "Metadata such as when you are online may be visible to the network.",
  "We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey or your wallet.": "We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey.",
  "It opens your account, already verified with ZKPassport, on that computer. No new verification and no wallet.": "It opens your account, already verified with ZKPassport, on that computer. No new verification.",
  "Signing in is free. Nothing is written to the blockchain.": "Signing in is free.",
  "Nothing is written to a blockchain.": "Nothing about it is published.",
  // Signing in.
  "You scanned the code from your computer. Create a passkey on this phone with Face ID, then confirm once on your computer. Same account, same address, same balances.": "You scanned the code from your computer. Create a passkey on this phone with Face ID, then confirm once on your computer. It is the same account.",
  "Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. Same account, same balances.": "Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. It is the same account.",
  "You scanned the code from your other device. Create a passkey here with Face ID, then confirm once on that device. Same account, same address, same balances.": "You scanned the code from your other device. Create a passkey here with Face ID, then confirm once on that device. It is the same account.",
  "The one you created in Settings → Linked devices on ledgerchat.org. Same account, same balances.": "The one you created in Settings → Linked devices on ledgerchat.org. It is the same account.",
  "With Face ID or your fingerprint (a passkey). No wallet and no password.": "With Face ID or your fingerprint (a passkey). No password.",
  "This browser cannot use passkeys here. Use a wallet instead.": "This browser cannot use passkeys here. Update Chrome and try again.",
  "Your identity is confirmed, but the passkey that opens your account was created on another device, such as your computer. Create a passkey on this device with Face ID, then confirm it once on that device. Your account, address and balances stay the same.": "Your identity is confirmed, but the passkey that opens your account was created on another device, such as your computer. Create a passkey on this device with Face ID, then confirm it once on that device. It is the same account.",
  // What this device keeps.
  "Messages and the wallet are not counted here: their libraries do not report what they use.": "Messages are not counted here: their library does not report what it uses.",
  "Keys, notes and messages stay on this device. The node reopens on your next private payment.": "Keys and messages stay on this device.",
  "A payment or proof is running. Try again when it finishes.": "A proof is running. Try again when it finishes.",
  "Downloaded again on your next private payment.": "Downloaded again when it is needed.",
  // Help.
  "Write to us about abuse, a child at risk, your account, payments, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.": "Write to us about abuse, a child at risk, your account, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.",
  "This list is written from the code and changes with it. The full list also says what XMTP and the Aztec network see.": "This list is written from the code and changes with it. The full list also says what other services see.",
  "We are fixing a problem. Your messages and funds are safe. This page reopens by itself with the latest version as soon as everything is green.": "We are fixing a problem. Your messages are safe. This page reopens by itself with the latest version as soon as everything is green.",
};

/** The names a payment, an agreement or a gift has in the list, in a quote and in a notification. */
const MONEY_LABEL = /^(Payment|Payment stream|Payment request|Private payment|Private payment \(legacy message\)|Private payment stream|Private tip|Private tip \(legacy message\)|Private escrow|Private agreement|Escrow \(legacy message\)|Asked for your Aztec address|Shared an Aztec address|Gift|Invoice|Invoice: [\d.,]+ [A-Za-z]{2,10}|__TIP__.*)$/s;
/** In the app those say "Message". Only for showing: what is stored keeps its name, because the browser reads it too. */
export const labelInPlay = (label: string): string => (MONEY_LABEL.test(label) ? 'Message' : label);
