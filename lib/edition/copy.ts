/**
 * lib/edition/copy.ts: what the messaging edition (lib/edition/play.ts) says where the web speaks of wallets or
 * payments. Left, the text in the code; right, the one shown instead, translated like any other. A text about money
 * that no screen of this edition draws is not here: test/unit/edition/no-money.test.ts keeps that list, and fails
 * when a new one appears in neither.
 */
export const MESSAGING_TEXT: Readonly<Record<string, string>> = {
  // The end of /account/delete.
  "This browser may still hold a copy of your chats and, if you used it here, your private wallet. To erase the copy, clear this site's data in the browser, but not while the wallet holds funds.":
    "This browser may still hold a copy of your chats. To erase it, clear this site's data in the browser.",
  "Start chatting now. Verify with ZKPassport when you want private payments and the verified seal.":
    "Start chatting now. Verify with ZKPassport when you want the verified seal.",
  "Optional. It adds the gold tick and lets you send private payments. Already verified? Sign in here.":
    "Optional. It adds the gold tick. Already verified? Sign in here.",
  "With Face ID or your fingerprint (a passkey). No wallet and no password.":
    "With Face ID or your fingerprint (a passkey). No password.",
  "Private messages and payments, without a phone number.":
    "Private messages, without a phone number.",
  "Private messages and payments, tied to your wallet.":
    "Private messages, without a phone number.",
  "A passkey on your device opens your account. Verify with ZKPassport when you want the gold tick and private payments.":
    "A passkey on your device opens your account. Verify with ZKPassport when you want the gold tick.",
  "Your wallet address is your account, so there is no phone number to share and no password to forget.":
    "A passkey on your device opens your account. Verify with ZKPassport when you want the gold tick.",
  "Signing in is free. Nothing is written to the blockchain.":
    "Signing in is free.",
  "After the scan, a passkey on this device (Face ID, Touch ID or Windows Hello) opens your account. Signing in is free and nothing is written to the blockchain.":
    "After the scan, a passkey on this device (Face ID, Touch ID or Windows Hello) opens your account.",
  "Face ID, Touch ID or Windows Hello on this device. No phone number, no password, and nothing is written to the blockchain.":
    "Face ID, Touch ID or Windows Hello on this device. No phone number and no password.",
  "Scan your passport or ID card with the ZKPassport app to get the gold tick and send private payments. Ledger Chat receives a proof, not a copy of your document.":
    "Scan your passport or ID card with the ZKPassport app to get the gold tick. Ledger Chat receives a proof, not a copy of your document.",
  "Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. Same account, same balances.":
    "Your account is already open on another phone or computer? Show its code in Settings → Linked devices, scan it here and confirm there. Same account, on both.",
  "The one you created in Settings → Linked devices on ledgerchat.org. Same account, same balances.":
    "The one you created in Settings → Linked devices on ledgerchat.org. It opens the same account.",
  "Your identity is confirmed, but the passkey that opens your account was created on another device, such as your computer. Create a passkey on this device with Face ID, then confirm it once on that device. Your account, address and balances stay the same.":
    "Your identity is confirmed, but the passkey that opens your account was created on another device, such as your computer. Create a passkey on this device with Face ID, then confirm it once on that device. Your account stays the same.",
  "You scanned the code from your other device. Create a passkey here with Face ID, then confirm once on that device. Same account, same address, same balances.":
    "You scanned the code from your other device. Create a passkey here with Face ID, then confirm once on that device. It is the same account.",
  "This browser cannot use passkeys here. Use a wallet instead.":
    "This phone cannot use passkeys here. Update Chrome and set a screen lock, then try again.",
  "Nothing is written to the blockchain and nothing is shared with other users.":
    "Nothing is shared with other users.",
  "Nothing is written to a blockchain.":
    "Nothing is published.",
  "Wallet address":
    "Account address",
  "Copy wallet address":
    "Copy account address",
  "Wallet address copied":
    "Account address copied",
  "Wallet copied":
    "Account address copied",
  "Ethereum wallet":
    "Ledger Chat account",
  "Enter an exact @username, a Ledger Chat link, or a wallet address that starts with 0x.":
    "Enter an exact @username, a Ledger Chat link, or an account address that starts with 0x.",
  "Enter a wallet address that starts with 0x, or a @username.":
    "Enter an account address that starts with 0x, or a @username.",
  "This code holds no wallet address or Ledger Chat link.":
    "This code holds no account address or Ledger Chat link.",
  "Search by @username or 0x wallet address":
    "Search by @username or 0x account address",
  "You can search with {0} or paste a wallet address.":
    "You can search with {0} or paste an account address.",
  "Try searching by wallet address (0x...) or exact username.":
    "Try searching by account address (0x...) or exact username.",
  "This code shows your wallet address. Your username code does not.":
    "This code shows your account address. Your username code does not.",
  "Your QR code and link open a chat with you without showing your wallet address. They need a username.":
    "Your QR code and link open a chat with you without showing your account address. They need a username.",
  "Scan a Ledger Chat code or any wallet's address code to start a chat and save the contact, or the code shown on your computer to sign in there.":
    "Scan a Ledger Chat code to start a chat and save the contact, or the code shown on your computer to sign in there.",
  "A username cannot look like a wallet address.":
    "A username cannot look like an account address.",
  "Add a member by wallet address":
    "Add a member by account address",
  "Search by wallet or role":
    "Search by account or role",
  "Manage blocked wallets":
    "Manage blocked accounts",
  "Communities that chose to be listed. Joining opens Ledger Chat and requires signing in with your wallet.":
    "Communities that chose to be listed. Joining opens Ledger Chat and requires signing in.",
  "Disconnect your wallet":
    "Close your account on this device",
  "What our server, XMTP and the Aztec network can and cannot see.":
    "What our server and XMTP can and cannot see.",
  "This list is written from the code and changes with it. The full list also says what XMTP and the Aztec network see.":
    "This list is written from the code and changes with it. The full list also says what XMTP sees.",
  "Private wallet and local data":
    "Local data",
  "Private wallet notes, prover files and the local copy of messages.":
    "The local copy of your messages and lists.",
  "Your message database, private wallet, contacts and settings are kept. Ledger Chat reloads when it finishes.":
    "Your message database, contacts and settings are kept. Ledger Chat reloads when it finishes.",
  "Erases what Ledger Chat keeps on this device: cached messages, contacts, blocked list, notes, saved files and settings, and signs you out. Your messages stay in your encrypted inbox and come back when you sign in again. Your wallet and funds are not touched.":
    "Erases what Ledger Chat keeps on this device: cached messages, contacts, blocked list, notes, saved files and settings, and signs you out. Your messages stay in your encrypted inbox and come back when you sign in again.",
  "This ends your session on this device and disconnects your wallet. Your chats stay in your encrypted inbox; sign in again with the same wallet to see them.":
    "This ends your session on this device. Your chats stay in your encrypted inbox; sign in again with the same account to see them.",
  "Your wallet is your account. To use another device, sign in with the same wallet there.":
    "To use another device, link it in Settings → Linked devices.",
  "Your account is your wallet. Metadata such as when you are online may be visible to the network.":
    "Metadata such as when you are online may be visible to the network.",
  "Messages and the wallet are not counted here: their libraries do not report what they use.":
    "Messages are not counted here: their library does not report what it uses.",
  "Your private wallet and its balances are not touched: the verification is only linked to your account address.":
    "The verification is only linked to your account address.",
  "Move any funds out of your private wallet first. We also delete the key backups that let another device open it.":
    "If you use Ledger Chat on the web too, this deletes the same account there, and everything in it. Take out what you want to keep first.",
  "We cannot delete messages already on other people's devices or on the XMTP network, or transactions on a blockchain.":
    "We cannot delete messages already on other people's devices or on the XMTP network.",
  "Write to us about abuse, a child at risk, your account, payments, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.":
    "Write to us about abuse, a child at risk, your account, something that does not work, or to appeal a moderation decision. To report one message, account or community, use Report on it: it is faster.",
  "Payments or the private wallet":
    "Something about the web app",
  "Private messages and payments in one app":
    "Private messages and calls in one app",
  "Payments have limits during the beta, and the Aztec network is in its alpha.":
    "Some things may change or fail. Tell us in Settings → Support and reports.",
  "They proved a passport, but not one they had shown before. Check it before you trust this chat or pay.":
    "They proved a passport, but not one they had shown before. Check it before you trust this chat.",
  "Nobody has confirmed that {name} is still the same person. Check it before you trust this chat or pay.":
    "Nobody has confirmed that {name} is still the same person. Check it before you trust this chat.",
  "Your contacts see a warning and cannot pay you until they check it. Open Ledger Chat on your other device and say that this one is yours.":
    "Your contacts see a warning until they check it. Open Ledger Chat on your other device and say that this one is yours.",
  "We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey or your wallet.":
    "We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey.",
  "Whoever has that device will open your account, your messages and your balances. Different code, or not you? Tap Not me.":
    "Whoever has that device will open your account and your messages. Different code, or not you? Tap Not me.",
  "It opens your account, already verified with ZKPassport, on that computer. No new verification and no wallet.":
    "It opens your account, already verified with ZKPassport, on that computer. No new verification.",
  "A second passkey for this same account, tied to {domain}. If ledgerchat.org ever stops working, it is the key that can open your account there, with the same address and balances. Messages kept only in this browser do not move with it.":
    "A second passkey for this same account, tied to {domain}. If ledgerchat.org ever stops working, it is the key that can open your account there. Messages kept only in this browser do not move with it.",
  "It is {n} minutes behind. Encrypted messages, identity checks and payment proofs carry times, and some of them fail with the wrong time.":
    "It is {n} minutes behind. Encrypted messages and identity checks carry times, and some of them fail with the wrong time.",
  "It is {n} minutes ahead. Encrypted messages, identity checks and payment proofs carry times, and some of them fail with the wrong time.":
    "It is {n} minutes ahead. Encrypted messages and identity checks carry times, and some of them fail with the wrong time.",
  "WebAssembly (the message client and the wallet)":
    "WebAssembly (the message client)",
  "Ledger Chat comes back on its own when your connection does. Your wallet was disconnected in the meantime.":
    "Ledger Chat comes back on its own when your connection does.",
  "This page hit an unexpected error. Your wallet, keys and messages are not affected.":
    "This page hit an unexpected error. Your keys and messages are not affected.",
  "The chat stopped because of an unexpected error. Your wallet, keys and messages are not affected.":
    "The chat stopped because of an unexpected error. Your keys and messages are not affected.",
  "Reconnect wallet":
    "Sign in again",
  "We are fixing a problem. Your messages and funds are safe. This page reopens by itself with the latest version as soon as everything is green.":
    "We are fixing a problem. Your messages are safe. This page reopens by itself with the latest version as soon as everything is green.",
  "Entering without verifying has ended. Your account, your messages on this device and your money are still yours: verify once and carry on, or open your private wallet to take your money out.":
    "Entering without verifying has ended. Your account and your messages on this device are still yours: verify once and carry on.",
  "Every time you sign in. If you sign out and come back, your PIN is required before anyone can access your account — even with your wallet seed phrase.":
    "Every time you sign in. If you sign out and come back, your PIN is required before anyone can open your account.",
  "Your Ledger Chat PIN is a second lock on top of your wallet. You chose it the first time you opened Ledger Chat. It is required every time you sign in — protecting your account even if someone has your wallet seed phrase.":
    "Your Ledger Chat PIN is a second lock on your account. You chose it the first time you opened Ledger Chat, and it is required every time you sign in.",
  "This account has no email address. To reset your PIN, you need to re-connect your wallet. This verifies ownership and clears the PIN so you can set a new one.":
    "This account has no email address. To reset your PIN, sign in again. This proves the account is yours and clears the PIN so you can set a new one.",
  "Open this screen on your phone and on your computer: the code must be the same. If it is different, each device is signed in with a different wallet and nothing can sync between them.":
    "Open this screen on your phone and on your computer: the code must be the same. If it is different, each device is signed in to a different account and nothing can sync between them.",
  "Your messaging account has only this device. If you use Ledger Chat on another device, it is signed in with a different wallet: compare the account code on both screens.":
    "Your messaging account has only this device. If you use Ledger Chat on another device, it is signed in to a different account: compare the account code on both screens.",
  "Encrypted messaging has not started on this device yet. Open Chats and approve the signature your wallet asks for.":
    "Encrypted messaging has not started on this device yet. Open Chats to start it.",
  "{reachable} of your {total} contacts can receive messages. The others have not opened Ledger Chat with their wallet yet.":
    "{reachable} of your {total} contacts can receive messages. The others have not opened Ledger Chat yet.",
  "It sees only what you send it here. It cannot read your other chats, send messages, pay or sign. It can be wrong: check what matters.":
    "It sees only what you send it here. It cannot read your other chats or send messages. It can be wrong: check what matters.",
  "First edition, kept by Ledger Chat. It is not on a blockchain yet.":
    "First edition, kept by Ledger Chat.",
  "Ledger Chat keeps who gives it, who has it and since when. It is not on a blockchain yet. When they open it, it is shown on their profile with who gave it, and they can take it off. Your note only goes in this encrypted chat.":
    "Ledger Chat keeps who gives it, who has it and since when. When they open it, it is shown on their profile with who gave it, and they can take it off. Your note only goes in this encrypted chat.",
  "Unlocking this device takes one Face ID check. Nothing is sent to the chain.":
    "Unlocking this device takes one Face ID or fingerprint check.",
  "Unlocking this computer takes one approval on your phone, with Face ID. Nothing is sent to the chain.":
    "Unlocking this computer takes one approval on your phone, with Face ID or your fingerprint.",
  "Free, no transaction":
    "Free",
  "Wallet":
    "Account",
  "Connect your wallet":
    "Sign in to Ledger Chat",
  "Ledger Chat uses your wallet as your account. Your message keys are created on this device and stay here.":
    "Your message keys are created on this device and stay here.",
  "Open Ledger Chat on your phone and tap Approve. If your account uses a wallet, accept the signature request in your wallet app and come back to Ledger Chat.":
    "Open Ledger Chat on your phone and tap Approve.",
  "Your wallet asks for one signature. New messages arrive here again; earlier ones stay on your other devices.":
    "You confirm it once. New messages arrive here again; earlier ones stay on your other devices.",
  "This archive belongs to another wallet. Sign in with that wallet to restore it.":
    "This archive belongs to another account. Sign in to that account to restore it.",
  "Failed to verify wallet signature. Please try again.":
    "We could not check that it is you. Please try again.",
  "Active wallet connection lost or not detected. Connect your wallet app directly to this browser to proceed.":
    "The connection with your account was lost. Sign out and sign in again.",
  "Active wallet connection lost or not detected. Reconnect the wallet you signed in with, or sign out and connect again.":
    "The connection with your account was lost. Sign out and sign in again.",
  "Your identity is not synchronized yet. Connect your wallet or keep this browser open while the desktop terminal finishes the handshake.":
    "The connection with your account was lost. Sign out and sign in again.",
  "You declined the signature in your wallet. Ledger Chat needs it to open your messages on this device. Try again and approve it.":
    "You did not confirm it. Ledger Chat needs it to open your messages on this device. Try again.",
  "This code is not a desktop session QR. On the mobile home screen use “Scan label” for product URLs, wallet codes, or GS1 links.":
    "This is not the code of a computer. Open Ledger Chat on your computer and scan the code it shows.",
  "This code is not supported yet. Try a desktop session QR, wallet address, product label URL, or GS1 Digital Link.":
    "This code is not a Ledger Chat code.",
  "Your wallet stays on this phone. You can unlink the computer at any time in Settings → Linked devices.":
    "You can unlink the computer at any time in Settings → Linked devices.",
  "Connect Wallet":
    "Sign in",
  "Connect your wallet to link the session.":
    "Sign in to link the session.",
  "Your computer asks to register itself with the encrypted messaging network (XMTP) so your chats work there. Signing gives it no access to your funds.":
    "Your computer asks to register itself with the encrypted messaging network (XMTP) so your chats work there.",
  "Signing proves this account is yours. It does not move funds, approve a token or send a transaction.":
    "Signing proves this account is yours. It does nothing else.",
  "Add credit, from $5, and set a monthly limit there. It is separate from a Claude subscription, though the Max, Ultra and Team plans include some.":
    "Set a monthly limit there. Anthropic says on that page what it charges, and it is separate from a Claude subscription.",
  "Try a shorter word, or a different one such as PIN, wallet or encryption.":
    "Try a shorter word, or a different one such as privacy or cookies.",
};

export function messagingText(value: unknown): unknown {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MESSAGING_TEXT, value) ? MESSAGING_TEXT[value] : value;
}
