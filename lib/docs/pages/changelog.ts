import type { Block, DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

/**
 * The changelog is written from the repository history, in plain language.
 * Each entry describes the effect on someone using the product, not the
 * internal change. Superlatives from commit messages are left out.
 */

export type ChangeKind = "new" | "improved" | "fixed" | "security";

export interface ChangeEntry {
  kind: ChangeKind;
  text: string;
}

export interface Release {
  id: string;
  title: string;
  date?: string;
  note?: string;
  changes: ChangeEntry[];
}

export const RELEASES: Release[] = [
  {
    id: "2026-12-25",
    title: "25 December 2026",
    date: "2026-12-25",
    changes: [
      { kind: "security", text: "Opening the chat with a passkey no longer tells other companies' servers that you are here. Until today it asked a public Polygon server for the balance of your account, it asked the maker of our wallet library whether your address is a contract, and it started that library, which also contacts its maker. No message was ever in those requests." },
      { kind: "fixed", text: "An account without a wallet no longer sees \"Active wallet connection lost\" while its messages are still opening." },
      { kind: "fixed", text: "Linking a computer works when your phone's own camera reads the code: it signed the phone out on the way and lost the code. If you were signed out, you sign in and go on with the same code. A lost connection no longer signs you out, and no longer calls a computer that was linked a failure." },
      { kind: "fixed", text: "Private Notes no longer says \"Encrypted on this device\". Your notes travel end-to-end encrypted and only to your own devices, but the copy that keeps them in step sits next to your messages in this browser, and that copy is not encrypted. Your screen lock protects it." },
      { kind: "improved", text: "When you add a phone and the connection fails, trying again uses the passkey you just made instead of making another, and that phone remembers it next time." },
    ],
  },
  {
    id: "2026-12-24",
    title: "24 December 2026",
    date: "2026-12-24",
    changes: [
      { kind: "security", text: "Correction: the copy of your messages that your browser keeps is not encrypted. The XMTP browser SDK does not use the key we gave it, and we had said the opposite on the landing, on the security page and when asking for a signature. Between devices, messages are end to end encrypted as before. Keep your device locked, and on a shared one clear the data of this site when you finish." },
      { kind: "fixed", text: "Ledger Chat no longer asks for a signature to unlock that copy, and no longer refuses to open your messages when the browser has lost its key." },
      { kind: "new", text: "Ledger Chat Agent on your computer installs with one line, on Windows, macOS and Linux, and opens with an icon. It is in Settings, Ledger Chat Agent, and at [ledgerchat.org/agent/computer](/agent/computer)." },
    ],
  },
  {
    id: "2026-12-23",
    title: "23 December 2026",
    date: "2026-12-23",
    changes: [
      { kind: "new", text: "Gifts: five objects in 3D to give in a chat, from the attach menu or from the profile of the other person. You choose the finish, the backdrop and the symbol, and write a note that only goes in the encrypted chat. They get a wrapped box and open it. The first edition is free, three a day for each account, and there are never two alike." },
      { kind: "new", text: "The gifts you open are shown on your profile with their number, who gave them and since when. You can take any of them off, or pass it on. Ledger Chat keeps this first edition on its server: it is not on a blockchain yet." },
      { kind: "improved", text: "A new look for the whole of Ledger Chat, the app, the site and these pages: paper, ink and one lime that marks what is lit. It follows the published design system of Aztec Network, the network private payments run on; we are not affiliated with it. The rules are on the page [Brand & Design](/docs/brand)." },
      { kind: "new", text: "Two chat themes, Lime and Ink, and three wallpapers, Cipher, which draw a conversation as the network that carries it sees it: in hexadecimal. In Settings, Chat appearance." },
      { kind: "improved", text: "The look reaches every corner: calls, live activities, the private wallet, emails, notices and the screen for when you are offline. The folding phone of the landing and the screens on these pages now show the app as it is, and the pages for the beta, fees and protocol open without signing in." },
      { kind: "improved", text: "Aztec's wordmark names the network that private payments run on: on the landing, in the footers, on the sign-in page, in the private wallet and in Settings, About." },
    ],
  },
  {
    id: "2026-12-22",
    title: "22 December 2026",
    date: "2026-12-22",
    changes: [
      { kind: "new", text: "Public communities are open: you read what was said before and write at once, with no wait to enter. Their posts are on our server and are not end to end encrypted, and the app says so before you create one and in every one of them. Private communities stay end to end encrypted." },
      { kind: "new", text: "Overlap, a free game at [ledgerchat.org/play](/play): two equal chat bubbles that touch become the next one, from the typing dots to the logo. It has eight stages, chains, spam to block, powers, missions, levels and a game a day that is the same for everyone. What you win is used in the chat: each stage is a wallpaper and some levels are colour themes, in Settings, Chat appearance. No account, no ads and nothing to buy; the progress stays on your device. It takes the place of Night Shift." },
      { kind: "improved", text: "Every tab bar is one drop of liquid glass: tap a tab and it glides there, or hold and drag it with a finger or the mouse. On a phone, the bar at the bottom draws in while you read down a list. Devices that cannot draw all the glass smoothly get less of it." },
      { kind: "improved", text: "What you write in a community while you wait to enter, or without a connection, is kept on your device and sent later." },
      { kind: "new", text: "Link the Ledger Chat agent on your computer by scanning a code with your phone and confirming the account on the computer." },
      { kind: "security", text: "The private wallet checks that the wallet that signs is the one of the account before it opens." },
    ],
  },
  // Only while the switch is on, so the changelog never describes a rule the build does not apply.
  ...(OPEN
    ? [
        {
          id: "2026-12-18",
          title: "18 December 2026",
          date: "2026-12-18",
          changes: [
            { kind: "new" as const, text: "Chat first: anyone can open an account with a passkey and start chatting, calling and joining communities without a passport." },
            { kind: "security" as const, text: "ZKPassport is now needed only where it matters: the verified seal, joining a payments beta and sending cUSDC. Taking money out never waits for it. Every sign-in asks for a short human presence check." },
          ],
        },
      ]
    : []),
  {
    id: "2026-12-13",
    title: "8 to 13 December 2026",
    date: "2026-12-13",
    changes: [
      { kind: "new", text: "Received cUSDC payments appear in the Activity of the private wallet, found from a rise in your balance. The sender and the transaction are not shown: the token sends no private event to the recipient." },
      { kind: "fixed", text: "The receive QR code of the private wallet scans again in the app's scanner." },
      { kind: "improved", text: "Before you pay a request that was already paid from another of your devices, the payment form asks you to confirm that it is not paid yet." },
      { kind: "security", text: "While you are calling someone, the app answers only the person you called." },
      { kind: "new", text: "\"Create a passkey on this device\" on the sign-in page, under ZKPassport." },
      { kind: "new", text: "Two screens that were missing: asking for a place in the closed cUSDC beta, and exporting your data." },
      { kind: "improved", text: "The sign-in page says clearly that Ledger Chat is an independent project." },
      { kind: "improved", text: "From 900 px wide the chat list and the conversation sit side by side, and the inner display of a foldable is no longer treated as a phone." },
      { kind: "improved", text: "Reduce motion is respected everywhere, and every animation moves by transform or opacity only." },
      { kind: "improved", text: "The USDC logo is shown throughout the private wallet, sharp at every pixel density." },
    ],
  },
  {
    id: "2026-12-07",
    title: "7 December 2026",
    date: "2026-12-07",
    changes: [
      { kind: "security", text: "The Ethereum Foundation advised on 6 December 2026 that the BN254 curve be treated as insecure. A new [BN254 notice](/docs/bn254) explains, layer by layer, what it means for Ledger Chat: your messages never relied on BN254; private payments on Aztec and the ZKPassport proofs behind verified accounts do. The [post-quantum plan](/docs/post-quantum) now marks those proofs as weakened, and the notice says where we stand with Oxide, the protection Aztec Labs open-sourced the same day." },
      { kind: "improved", text: "Accounts opened with an Ethereum wallet can use the app without the ZKPassport seal until 31 December 2026. After that date their private wallet still opens, to move money out." },
      { kind: "fixed", text: "A new account is created with a Fee Juice deposit that has already arrived, instead of asking for more when network fees rise." },
    ],
  },
  {
    id: "2026-12-06",
    title: "5 and 6 December 2026",
    date: "2026-12-06",
    changes: [
      { kind: "security", text: "The findings of an internal security review dated 6 December 2026 are fixed in the contract source, and the contracts were recompiled. It is not an external audit, and these contracts are not deployed on Aztec Alpha." },
      { kind: "security", text: "With private fees on, a payment never falls back to a public fee payer without your confirmation." },
      { kind: "new", text: "A live [status page](/status) with 90-day bars for Ledger Chat and the Aztec network it uses." },
      { kind: "improved", text: "Settings are on one screen." },
      { kind: "fixed", text: "Two people sharing one phone each sign in with their own passkey." },
      { kind: "fixed", text: "A muted microphone or a camera turned off shows again on video calls." },
      { kind: "fixed", text: "Identity cards whose chip holds no given name now verify with ZKPassport." },
    ],
  },
  {
    id: "2026-12-04",
    title: "4 December 2026",
    date: "2026-12-04",
    changes: [
      { kind: "fixed", text: "Signing in with ZKPassport and a passkey no longer loops. If the ZKPassport app fails (for example \"We couldn't verify this phone\"), the page stops waiting after a while and shows Start again with what usually fixes the app. A passkey that opens another account is signed out at once, and your verified request stays, so the right passkey or adding this device needs no second scan. A second document of the same person (a passport and an ID card) is linked to the same account, so you can sign in with either." },
      { kind: "improved", text: "Integrity pass. Each payment re-checks that the Aztec node is still the network your wallet opened on, and stops before any proof if it is not. A contract description fetched at run time is used only if it matches the hash committed in the repository. Limits you set that cannot be read mean receive-only. Every GitHub Action is pinned by commit, CI installs without running package scripts, and each release is signed with its real source, artifacts and software bill of materials. 21 server routes that nothing called now answer 410. Our own ML-KEM-768 matches NIST's test vectors; it still protects no data until an external review." },
      { kind: "new", text: "Communities read like a messenger: type @ to mention a member (the post names their wallet, so no look-alike can pose as them), posts that mention you are marked and an @ button takes you through them, pinned posts show in a bar above the posts, and replies, pins and search results take you to the post. A wallet in a post shows the member's name; an Ethereum or Aztec transaction hash gets links to Etherscan and Aztecscan. On a computer Enter sends." },
      { kind: "fixed", text: "Nothing on screen is cut any more. Rows wider than the screen (role filters in Members, tabs in Shared media, Favourites in Calls, sticker packs, the article toolbar) wrap or fade at the edge with an arrow to see the rest. On a phone, the architecture on the home page is drawn top to bottom, documentation tables become cards, code wraps and flowcharts turn vertical." },
    ],
  },
  {
    id: "2026-12-03",
    title: "3 December 2026",
    date: "2026-12-03",
    changes: [
      { kind: "improved", text: "Communities are simpler: Apps and Governance are gone from Manage, with their code, their server routes and the frame that ran apps. A community decides with a poll in a post." },
      { kind: "new", text: "A new logo for Ledger Chat, Dialogue: two speech bubbles that overlap in gold. It is the icon when you add ledgerchat.org to your home screen, the icon of the browser tab, and the mark in the app and in this documentation. Files and rules are in [Brand](/docs/brand#logo)." },
      { kind: "new", text: "A technical note on [ZKPassport](/docs/zkpassport): how a passport chip becomes a proof, how the unique identifier is derived, and exactly what Ledger Chat checks and keeps." },
      { kind: "fixed", text: "In Calls, the pictures of your favourite contacts are shown whole again; a long list of recent calls no longer squeezes them." },
      { kind: "security", text: "A post-quantum plan, published: every layer of Ledger Chat listed with the cryptography it uses, which parts already agree keys with hybrid ML-KEM-768 (the connection to our site and the secrets of every conversation) and how payments, proofs and signatures move with Aztec and Ethereum. See Post-quantum plan." },
      { kind: "fixed", text: "Creating your private account no longer stops with \"Response has not returned OK status\" when a part of the wallet fails to download: it is fetched again, and if it still fails the message says what to do. Your Fee Juice deposits stay waiting for your account." },
    ],
  },
  {
    id: "2026-11-29",
    title: "26 to 29 November 2026",
    date: "2026-11-29",
    changes: [
      { kind: "security", text: "One person, one account: every account passes ZKPassport once, a proof made on your phone from the chip of your passport or ID card with a face match. Our server keeps two keyed fingerprints to refuse a second account, never the document." },
      { kind: "new", text: "Accounts open with a passkey: Face ID, a fingerprint or Windows Hello. No wallet and no password. Accounts created with a wallet keep signing in with it from their own link." },
      { kind: "new", text: "Your verified name, your first given name and the initial of your surname, appears with a gold tick on every screen that names you: chats, calls, status, contacts and communities." },
      { kind: "new", text: "Add a device: a new phone or computer creates its own passkey, and a device that holds your account confirms it with a pairing code. A computer can also show a code in Settings, Linked devices, for your phone to scan." },
      { kind: "new", text: "Articles: long texts with headings, tables, columns, code and formulas, sent as one end to end encrypted message." },
      { kind: "new", text: "Privacy shield, off by default: first messages and calls from people you have never talked to wait in Requests, without ringing or notifying, until you accept them." },
      { kind: "new", text: "Private Notes: a conversation with yourself, pinned first, kept encrypted on this device and never sent over the network." },
      { kind: "improved", text: "Communities: voice notes, reactions, replies, forwarding, polls that can be closed, search on your device, Shared media, member profiles, join approval, slow mode and a spam filter." },
      { kind: "improved", text: "On phones the app shows one screen at a time, and the back gesture closes one layer at a time." },
      { kind: "improved", text: "The private wallet's Protocol tab no longer reports a mismatch when Aztec's nodes run 6.1.0 on the same network; the node's software version is shown as a note." },
      { kind: "fixed", text: "After ZKPassport on a phone, sign in no longer stops while it waits for your computer: requests last fifteen minutes and reach a computer whose tab is hidden." },
      { kind: "fixed", text: "For a few hours after the first release, the ZKPassport check answered every proof with an error. The server now loads the library correctly." },
      { kind: "fixed", text: "An owner or administrator can restore a community channel whose encrypted group no device can reach any more." },
      { kind: "fixed", text: "The chat list is always ordered by the latest message." },
      { kind: "security", text: "Sign in limits leave room for many people behind one network address, and count each person apart once the human check is done, so people who share a mobile network no longer lock each other out." },
      { kind: "security", text: "In communities a role acts only on members ranked below it: administrators can no longer demote or remove each other." },
      { kind: "improved", text: "New versions are deployed without interrupting the service: the new version starts before the old one stops." },
    ],
  },
  {
    id: "2026-11-25",
    title: "24 and 25 November 2026",
    date: "2026-11-25",
    changes: [
      { kind: "fixed", text: "Replies reach people again in chats whose sender Ledger Chat could not resolve. Those chats were filed under an XMTP identifier, and every reply in them showed Not sent." },
      { kind: "new", text: "A message that could not be sent shows Retry next to Not sent, which sends the same text again." },
      { kind: "new", text: "Ledger Chat in five languages: English, Spanish, Russian, German and Chinese. The language you pick applies to the website and to the chat, and is remembered on this device." },
      { kind: "improved", text: "Video calls in HD on 4G and 5G: 720p at 30 frames a second, using up to 2.5 Mbps, keeping the picture sharp before it drops frames. Data saver now also lowers what you send, to 360p and 0.5 Mbps." },
      { kind: "improved", text: "The private wallet has a new, lighter design: the balance on white, round keys for each action, a clearer opening screen, and a recipient picture on every payment so you can tell at a glance that it goes where you meant." },
      { kind: "new", text: "Shield and Unshield show what each balance becomes while you type the amount." },
      { kind: "fixed", text: "On iPhone, the home page no longer shows a grey band at the bottom of the screen when Safari hides its toolbar." },
      { kind: "fixed", text: "Every page of the documentation failed to open for a few hours after the translation release. They open again, and a test now guards against the cause." },
      { kind: "new", text: "New communities keep their posts in an end to end encrypted XMTP group from the first channel. Communities created before stay as they were." },
      { kind: "security", text: "Communities created before 24 November 2026 are read-only: our server no longer stores new posts for them. The old posts stay, and an administrator can re-create the community end to end encrypted; each member chooses whether to join." },
      { kind: "new", text: "Paying the network fee privately, through the shared PrivateFPC recommended by Aztec, is written and off by default. It has not been tried on Aztec Alpha." },
      { kind: "security", text: "The four checks every change must pass run again: a package missing from the lockfile had stopped them, and nineteen tests that matched old code or comments now check the code itself." },
    ],
  },
  {
    id: "2026-11-24",
    title: "18 to 23 November 2026",
    date: "2026-11-23",
    changes: [
      { kind: "security", text: "Verify encryption: every chat has a Verify button. It shows a 60-digit safety number made from both people's XMTP inboxes and every device on them, so a device added to either account changes the number. Compare it in person or on a call, then mark the contact verified; if the number changes later, the chat tells you." },
      { kind: "security", text: "Only the person who sent a message can edit it or delete it for everyone, and edits are accepted for 24 hours. Before, an edit or delete from the other person could change your own messages on your screen." },
      { kind: "security", text: "Notification previews are hidden by default. Turn them on in Privacy if you want the text on your lock screen." },
      { kind: "new", text: "Back up your chat history to an encrypted file protected by a passphrase, and restore it on another device signed in with the same wallet." },
      { kind: "new", text: "Choose your own Aztec node. The wallet runs the same network checks on it and sends nothing through our relay." },
      { kind: "new", text: "Payment limits on this device: receive only, or a cap per payment, checked before a payment is proven. Export your payments as a CSV file and copy a receipt from any payment card. Nothing is uploaded." },
      { kind: "improved", text: "Before each payment, a short panel says what stays private and what is public on the network you are on. On Alpha, the account that pays the fee is public." },
      { kind: "improved", text: "Stickers: three new packs, Hoops, Hammy and Noel, 40 stickers in all. Each one plays a short moment of under three seconds across the whole screen when it arrives or when you tap it; you can keep typing and scrolling while it plays. Stickers sent from earlier packs, Spike the cactus included, still show in your chats." },
      { kind: "improved", text: "The closed beta page has a new look, and asking for an invitation is now three short steps with a summary to check before you send." },
      { kind: "security", text: "Communities moving to encrypted groups: an admin's app only removes people from a group when it has the full member list, so a partial answer from the server can never empty a group." },
      { kind: "security", text: "A chat history backup now belongs to the wallet that made it and cannot be restored into another wallet's chats on a shared browser." },
      { kind: "security", text: "The closed alpha admits a tester only after they accept the signed terms in three separate boxes, and after the operator's sanctions and age checks. Only the results of the checks are kept, and they are deleted 6 months after the alpha ends." },
      { kind: "improved", text: "Aztec Network is named in text, with a link, until Aztec's brand rules for this use are in writing." },
      { kind: "fixed", text: "Landing: scrolling with the mouse or the finger no longer shows half-scrolled or empty frames. Each scene now fades in over the one before it, and on phones the words and the picture each have their own part of the screen." },
      { kind: "improved", text: "Landing: one design for the whole page, with a number and a label on every part, a sources line under each, a menu on phones, and the current section marked in the bar." },
      { kind: "fixed", text: "Appearance: Theme, Wallpaper and Bubbles each have their own space in the bar, with the number of options beside each name. The same fix keeps every tab bar in the app laid out as designed." },
      { kind: "improved", text: "Ledger Chat on a computer is wider, and the space around it follows the window, so zooming in or out keeps it whole." },
      { kind: "fixed", text: "Communities: the owner can always change every setting, and admins can reset the invite link so an old link stops working." },
      { kind: "fixed", text: "Your profile photo no longer appears on your contacts. Each contact shows their own photo, or their initials." },
      { kind: "fixed", text: "Settings on phones: tapping Account, Messages, Privacy and security or any other section opens it full screen in Safari and Chrome." },
      { kind: "improved", text: "Change your @username from Profile with one tap: the Change button sits next to it." },
      { kind: "fixed", text: "The Emojis, Stickers and GIF tabs each take a third of the bar and the switch follows the one you pick. Emojis your device cannot draw are no longer shown as empty boxes." },
      { kind: "new", text: "A live map on the home page: a lit globe with the real number of accounts, @usernames reserved and visitors, refreshed every 15 seconds. Visitors are counted once a day per browser and placed by time zone; no IP address is stored. Counting started on 18 November 2026." },
      { kind: "fixed", text: "Creating a group no longer shows \"synced 1 messages, 0 failed…\" as an error. That text means the network confirmed the group late; the group exists and opens." },
      { kind: "improved", text: "A cleaner start screen: only New chat and New group." },
      { kind: "improved", text: "Lighter on the network for every open window: the online status check, the contact list backup, the search for new conversations and the typing signal now do work only when something changed, so the app stays fast as more people use it." },
      { kind: "fixed", text: "Messages reach the other person again. Since the morning of 18 November, one stuck send could hold every later message, typing signal and read receipt of that conversation until the page was reloaded. A stuck send now waits at most 15 seconds before the next one goes out, and nothing is sent twice." },
      { kind: "new", text: "Usernames. Choose a @username in Settings → Profile. Each one is unique in the world: a name someone else holds cannot be saved, in any capitalisation, and the app offers free endings like name.01. Only letters a to z, numbers and \"_\" are allowed, so no look-alike letters can imitate another person's name." },
      { kind: "new", text: "Your QR code and link. Settings → QR code or link shows a code on a card you can recolour and save as an image, and a link you can copy. They open a chat with you without showing your wallet address, and Reset makes every old code and link stop working." },
      { kind: "improved", text: "A new QR code design: round dots, rounded corner eyes and a logo in the centre. It uses the strongest error correction (up to 30 % of the code can be covered and it still scans) and is the same in the app, in the saved image, on the sign-in screen and in the wallet's receive codes." },
      { kind: "fixed", text: "Usernames could not be saved and the QR code screen stayed empty: the update that adds usernames had not finished setting up the database. Deploys now wait for, or clear, a stuck database lock before starting, and the screen says when usernames are unavailable, with Try again, instead of showing nothing." },
      { kind: "new", text: "Find people by username. Type an exact @username, paste a Ledger Chat link or scan a code to open a chat. Usernames match exactly: nobody can list them by typing the first letters." },
      { kind: "improved", text: "Settings in two panes on computers and tablets, with your profile card at the top, as in Signal Desktop." },
      { kind: "fixed", text: "Answering a video call while another chat, the chat list or Communities was open now shows both faces straight away. The call screen used to stay hidden until the caller's chat was opened." },
      { kind: "fixed", text: "An empty conversation shows the Chit Chatting animation. Some browsers kept showing the previous one from their cache." },
      { kind: "new", text: "Passkeys for the private wallet: open it with Face ID, Touch ID, Windows Hello or a security key instead of your Ethereum wallet. A passkey opens the same account, and Ledger Chat keeps only an encrypted copy of the account key that the passkey alone can open. A passkey can spend like your wallet, and the wallet says so before you add one." },
      { kind: "new", text: "A Security section in the private wallet lists what protects your account right now (keys made on your device, the ways to open it, address checks bound to the network, whether new payments are allowed) and what does not yet (the public fee payer, no external audit). Passkeys are managed there." },
      { kind: "new", text: "Ethereum in the private wallet: receiver addresses, deposits and withdrawals through a portal to Aztec. The contracts are written and tested but deployed nowhere, so the wallet shows their status step by step and moves no money through them." },
      { kind: "security", text: "The proof that an Aztec address belongs to the person in a conversation now names the network. On Aztec Alpha a proof without a network is refused, so an address announced on the test network can never receive a payment of real value." },
      { kind: "security", text: "A passkey can only open your own account: what it unlocks must be your wallet's own signature for this network before any key is derived. Records on your device are never replaced by the backup." },
      { kind: "security", text: "The Ethereum portal turns itself off unless the release pairs Aztec Alpha with Ethereum and every token is the official contract with its real decimals. Before proving, the wallet checks that the Aztec token is linked to this portal." },
      { kind: "security", text: "Claiming a deposit and withdrawing to Ethereum stay available while new payments are paused, so a pause never traps your money. The withdraw form stays off until the wallet can also finish the payout on Ethereum itself." },
      { kind: "improved", text: "Signing in takes one signature. The key of your local message history is kept on your device under a browser key that no script can read, instead of being rebuilt from a second signature on every visit." },
      { kind: "fixed", text: "A call rings wherever you are in the app, without its conversation open, and answering opens the caller's conversation. Hanging up or declining ends the call on both sides in every state, also while connecting." },
      { kind: "improved", text: "New incoming, outgoing and voice call screens: a card on a computer, full screen on a phone, one tap to answer. Screen sharing is offered only where the browser can capture a screen." },
      { kind: "improved", text: "Emoji, stickers and GIFs share one panel that you can swipe through with a finger or a trackpad without the browser going back." },
      { kind: "fixed", text: "Voice notes play on Safari. When the browser cannot play one, Ledger Chat decodes it itself, and otherwise says so and offers the file." },
      { kind: "fixed", text: "After Clear chat, the chat list no longer shows the last message from before the clear." },
      { kind: "fixed", text: "Signing in from Safari and Chrome on a phone opens the wallet app you choose (MetaMask, Coinbase Wallet, Rainbow, Trust Wallet, OKX) with its own WalletConnect link, from your tap or from a plain Open button. Every other wallet in the WalletConnect directory stays under Other wallets." },
      { kind: "fixed", text: "Inside a wallet's own browser, one Continue button signs you in with the wallet already in the page, and the signature request is sent once. A request sent again while the first was still open in the wallet left sign in waiting forever." },
      { kind: "fixed", text: "Video calls show both cameras as soon as the video arrives. A call could stay in Connecting with the voice playing and both videos hidden." },
      { kind: "fixed", text: "A call started from the Calls tab or from a scheduled call rings the person you chose. The call offer used to go to the chat that was open before." },
      { kind: "improved", text: "Screen sharing is in every call. Phone browsers that cannot share a screen say so and point to a computer. Call settings let you choose the audio output where the browser allows it." },
      { kind: "improved", text: "Contact info (About, Media and files, Personalization, Privacy, Actions) is part of the details column beside a chat on wide screens, under the safety glyphs." },
      { kind: "security", text: "Communities: nothing is reported as created unless the database stored it; single use invites are claimed once across every server; an invite stops working when its author is no longer an admin; join attempts are limited." },
      { kind: "security", text: "Deployments stop instead of starting on a database whose migrations failed, and a failed migration is resolved only when the database proves its state." },
      { kind: "improved", text: "Ledger Chat no longer asks for a PIN when you open it or when you create an account: connect your wallet, sign, and you are in. The PIN never encrypted anything; it was a lock in front of the screen. A PIN you already set is kept on the server and ignored until the screen returns." },
      { kind: "security", text: "An exits only switch: when we turn it on, the app refuses new private payments, shielding and agreements, and still lets you claim, refund, cancel and withdraw what is already open. It stops our interface only; the Aztec contracts cannot be paused, and it is not a rollback." },
      { kind: "security", text: "Dozens of old server routes from the removed terminal, forum, market, network and wallet products that nothing called now answer 410 before any code runs." },
      { kind: "security", text: "Server routes for group calls, community invite tokens, token gates and some sign in helpers, which no screen uses, now answer 410. The sign in and chat flows are unchanged." },
      { kind: "fixed", text: "A page that tried to load a market stream from a route that no longer exists was removed." },
      { kind: "fixed", text: "The legal pages no longer say the Aztec mainnet runs an older version than the test network; both run 6.0.0 since 3 November 2026. The wallet still refuses the mainnet." },
      { kind: "new", text: "Private agreements in conversations: open an escrow or a payment stream to the person you are talking to, on the Aztec test network. The recipient verifies the invitation against the contract before accepting, and both of you can claim, refund, withdraw or cancel from the conversation." },
      { kind: "new", text: "Share your Aztec address in a conversation. Ledger Chat saves the other person's address the first time and warns if a different one appears." },
      { kind: "fixed", text: "The private wallet in the web app is built against the Aztec 6.0.0 libraries the networks run, instead of an older preview build of them." },
      { kind: "security", text: "The private wallet refuses an Aztec node on a different network or rollup version, and never offers sponsored fees where none exist." },
      { kind: "security", text: "Agreement invitations, which carry secrets, never appear as text in previews, notifications, replies or copies, and are never queued in plain storage while offline." },
      { kind: "fixed", text: "Signing in at /connect works with wallets on any network the wallet list offers (BNB Chain, Linea, Avalanche, zkSync, World Chain and others), which were refused as unsupported." },
      { kind: "fixed", text: "Signing in works on both ledgerchat.org and www.ledgerchat.org, and no longer fails when the server's cache missed the moment you asked to sign in." },
      { kind: "fixed", text: "Smart contract wallets (Safe, Coinbase Smart Wallet and similar) can sign in." },
      { kind: "improved", text: "When signing in fails, the page says why instead of always saying the signature was declined." },
      { kind: "improved", text: "The message menu adds quick reactions, private and regular payments, message details and keyboard navigation. Deleting for everyone is now described as a request, because other apps can keep a copy." },
      { kind: "improved", text: "Pinch to zoom works on every page." },
      { kind: "improved", text: "A new look for the home page, sign in, documentation and Ledger Chat: a living background that responds to your cursor, a frosted navigation bar with menus, editorial headings and a fuller footer with our X, GitHub and LinkedIn." },
      { kind: "security", text: "Screens that showed simulated cryptography were removed or say what is missing: the solvency check, the setup ceremony, the age proof and payment streams, which ran only in your browser and moved no money." },
      { kind: "new", text: "A legal notice, and a content and copyright page explaining how to report illegal content and how our code is licensed." },
      { kind: "improved", text: "Terms, Privacy Policy, Cookie Policy and risk disclosure rewritten to match the code: who provides the service, every cookie we set, and what the private payments wallet can and cannot do." },
      { kind: "improved", text: "Older pages that described a token, open source licensing or guarantees the product does not offer now lead to the matching documentation page." },
      { kind: "security", text: "Every route that sold, credited, airdropped or transferred Quantum Dots (QD) now refuses all requests. Ledger Chat has no token, and the in app screen that took ETH for QD has been removed." },
      { kind: "new", text: "A redesigned home page, sign in page and documentation site, with search across every page." },
      { kind: "new", text: "Documentation rewritten to describe the product as it works today, including the findings that are still open." },
      { kind: "security", text: "Signing in now follows EIP-4361 throughout, with a nonce issued and checked by the server." },
      { kind: "security", text: "Requests that change data are refused unless they come from our own website." },
      { kind: "security", text: "Session tokens are only accepted with the expected signing algorithm." },
      { kind: "security", text: "The private balance endpoint now answers only for the account that is signed in." },
      { kind: "security", text: "The server no longer records the content of fallback messages in its logs, and can be set to refuse them." },
      { kind: "fixed", text: "Checking a PIN failed for every account after it was set. It now works." },
      { kind: "fixed", text: "Signing in no longer fails when the cache is unavailable." },
    ],
  },
  {
    id: "2026-10-21",
    title: "21 October 2026",
    date: "2026-10-21",
    changes: [
      { kind: "improved", text: "Online status is kept in the cache with an expiry instead of being written to the database, which removes a database write every time someone comes online." },
    ],
  },
  {
    id: "2026-10-19",
    title: "19 October 2026",
    date: "2026-10-19",
    changes: [
      { kind: "new", text: "Group calls inside communities." },
      { kind: "improved", text: "One light theme across the whole app. Dark mode has been removed." },
      { kind: "improved", text: "Aztec libraries upgraded to the V6 release." },
      { kind: "fixed", text: "Signing in with a six digit PIN." },
      { kind: "fixed", text: "Calls that did not end when you pressed hang up." },
      { kind: "security", text: "A set of fixes to how every route identifies the person making a request." },
    ],
  },
  {
    id: "2026-10-15",
    title: "15 October 2026",
    date: "2026-10-15",
    changes: [
      { kind: "improved", text: "Redesigned screens for private payments." },
      { kind: "improved", text: "Deposits into a private balance are sent from your own wallet." },
    ],
  },
  {
    id: "2026-10-14",
    title: "14 October 2026",
    date: "2026-10-14",
    changes: [
      { kind: "new", text: "Experimental streaming payments and invoices inside a conversation." },
      { kind: "fixed", text: "Linking a device with a QR code." },
      { kind: "fixed", text: "New community posts appear immediately for the person who wrote them." },
      { kind: "security", text: "Rich text in community posts is cleaned before it is shown, to prevent script injection." },
      { kind: "security", text: "A device link code can no longer be used twice." },
      { kind: "security", text: "Stronger checks against spending the same private note twice." },
    ],
  },
  {
    id: "2026-10-13",
    title: "13 October 2026",
    date: "2026-10-13",
    changes: [
      { kind: "new", text: "A redesigned PIN setup that explains each step." },
      { kind: "fixed", text: "Messages written while you were offline are delivered when you reconnect." },
      { kind: "fixed", text: "The PIN lockout shown in the app now matches the five minutes enforced by the server." },
      { kind: "fixed", text: "The Windows download now serves the real installer." },
    ],
  },
  {
    id: "2026-10-12",
    title: "12 October 2026",
    date: "2026-10-12",
    changes: [
      { kind: "new", text: "Community access by token, proposals, tips for creators and saved messages." },
      { kind: "security", text: "Community invite links are signed, so they cannot be forged." },
      { kind: "security", text: "Removed an administrative shortcut that should not have existed." },
      { kind: "security", text: "Stories can no longer be used to make our server fetch arbitrary addresses." },
    ],
  },
  {
    id: "2026-10-10",
    title: "10 October 2026",
    date: "2026-10-10",
    changes: [
      { kind: "new", text: "Communities rebuilt, with channels, posts, polls, voice notes and settings." },
      { kind: "new", text: "Analytics for community owners." },
      { kind: "new", text: "Notification settings, including do not disturb." },
      { kind: "improved", text: "Redesigned call screens." },
    ],
  },
  {
    id: "2026-10-09",
    title: "9 October 2026",
    date: "2026-10-09",
    changes: [
      { kind: "fixed", text: "Some XMTP messages were sent but never shown to the recipient." },
      { kind: "fixed", text: "Duplicate conversations with the same person." },
      { kind: "security", text: "Fixed database query injection in four endpoints." },
      { kind: "security", text: "Removed a file search from an animation endpoint that could expose server files." },
      { kind: "security", text: "Privacy settings can only be changed by the account they belong to." },
    ],
  },
  {
    id: "2026-10-08",
    title: "8 October 2026",
    date: "2026-10-08",
    changes: [
      { kind: "new", text: "Push notifications, message threads and syncing between your devices." },
      { kind: "security", text: "Third party API keys moved behind our own server so they are no longer sent to browsers." },
      { kind: "improved", text: "The repository was cleaned up, and its description now says beta rather than production." },
    ],
  },
];

export const KIND_LABEL: Record<ChangeKind, string> = { new: "New", improved: "Improved", fixed: "Fixed", security: "Security" };

/** One section per release, newest first: a heading, its note, and each change with its kind. */
export function releaseBlocks(releases: Release[] = RELEASES): Block[] {
  return releases.flatMap((r): Block[] => [
    { t: "h2", text: r.title, id: r.id },
    ...(r.note ? [{ t: "p", text: r.note } as Block] : []),
    { t: "ul", items: r.changes.map((c) => `**${KIND_LABEL[c.kind]}.** ${c.text}`) },
  ]);
}

export const changelog: DocPage = {
  slug: "changelog",
  href: "/docs/changelog",
  label: "Changelog",
  summary: "What changed in Ledger Chat, newest first, written from the repository history.",
  keywords: ["changelog", "releases", "updates", "versions", "history", "what's new", "release notes"],
  updated: "2026-12-21",
  blocks: [
    {
      t: "p",
      text: "Every change below is live on ledgerchat.org: each one is deployed as soon as it is merged. The full history is in the [repository](https://github.com/ledgerchatapp/Ledger-Chat/commits/main).",
    },
    ...releaseBlocks(),
  ],
};
