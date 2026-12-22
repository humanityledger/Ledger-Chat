import type { DocPage } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

export const messaging: DocPage = {
  slug: "ledger-chat",
  href: "/docs/ledger-chat",
  label: "Messaging",
  title: "Messaging in Ledger Chat",
  summary: "How direct messages are encrypted, where your history is kept, and how to recognise a message that was not.",
  keywords: ["chat", "messages", "dm", "direct message", "encryption", "e2ee", "end to end", "xmtp", "mls", "history", "fallback", "readable", "requests", "privacy shield", "articles", "notes"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "Direct messages in Ledger Chat are encrypted on your device before they are sent, and can only be decrypted on the devices of the people in the conversation. Encryption and delivery are handled by [XMTP](https://xmtp.org), an open messaging network in which every identity is an Ethereum address; in Ledger Chat it is the address of your account.",
    },
    { t: "h2", text: "How a message is protected" },
    {
      t: "p",
      text: "XMTP uses **Messaging Layer Security** (MLS), the IETF standard published as [RFC 9420](https://www.rfc-editor.org/rfc/rfc9420). Each device has its own keys, created in your browser the first time you allow secure messaging. Keys are rotated as the conversation continues, so a key taken from a device later does not unlock earlier messages.",
    },
    {
      t: "ul",
      items: [
        "The text of a message, your replies and your reactions travel encrypted.",
        "XMTP nodes store the encrypted data so a recipient who is offline can receive it later. How long they keep it is decided by XMTP, not by us. XMTP is moving from a network run by XMTP Labs to [independent node operators](https://xmtp.org/decentralization).",
        "Neither XMTP nor Humanity Ledger holds the keys needed to read it.",
      ],
    },
    { t: "h2", text: "Messages that travel through our server" },
    {
      t: "p",
      text: "Sometimes XMTP delivery fails, for example when the other person has not yet set up secure messaging on any device. Rather than lose the message, the app can send it through our own server instead. **A message sent this way is stored on our server in a form we can read.**",
    },
    {
      t: "p",
      text: "These messages are marked in the conversation with a label that reads **Not end to end encrypted**. Messages without the label went through XMTP.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "We are closing this gap",
      text: "Our server now refuses to log the content of these messages and can be set to reject unencrypted messages entirely. That setting stays off until every client can encrypt fallback messages, so that nobody's messages are silently dropped. Progress is tracked on the [audits page](/docs/audits).",
    },
    { t: "h2", text: "Where your history is kept" },
    {
      t: "p",
      text: "Your conversation history is stored in your browser on each device. If you clear your browser data, or use a private window, the history on that device is removed. It can be downloaded again from XMTP only for as long as the network keeps it and only on a device that holds valid keys.",
    },
    { t: "h3", text: "One signature to sign in" },
    {
      t: "p",
      text: "The local history is encrypted with its own key. Since 17 November 2026 that key is kept on your device, wrapped by a browser key that no script can read or export, so signing in takes one signature instead of two or three on every visit. A device that used the old method asks for that signature one last time. Where the browser cannot keep the key (a private window, some older browsers), Ledger Chat asks for the signature on each visit, as before. In a passkey account the signature is made by your account key after one Face ID, fingerprint or Windows Hello check; in an older wallet account, by the wallet.",
    },
    {
      t: "hint",
      tone: "info",
      title: "The trade off",
      text: "Like a desktop messenger, the local copy is now protected by your browser profile. Someone who can use your unlocked browser profile on this device can read it. A copy of the profile's files alone cannot, because the key never leaves the browser.",
    },
    { t: "h2", text: "Attachments" },
    {
      t: "p",
      text: "Images, videos, files and voice notes are **encrypted in your browser before they are uploaded**. Each file gets its own fresh key (AES-256-GCM, derived with HKDF-SHA256). Only the encrypted file reaches our storage; the key travels inside the encrypted XMTP message, so our server and the storage provider hold only data they cannot read. The recipient checks the file's SHA-256 digest before decrypting, so a swapped or truncated file is rejected, never shown.",
    },
    {
      t: "p",
      text: "If our file storage is unavailable, a small file (up to 700 KB) can travel inside the XMTP message itself, still end to end encrypted and never through our server. A larger file fails with a message that says so; it is never dropped silently.",
    },
    {
      t: "hint",
      tone: "info",
      text: "The encrypted format follows XMTP's RemoteAttachment scheme, but Ledger Chat sends it as its own text message, so other XMTP apps show it as text rather than as a file.",
    },
    { t: "h2", text: "What else our server knows" },
    {
      t: "table",
      head: ["Information", "Who can see it"],
      strongFirst: true,
      rows: [
        ["Message content sent through XMTP", "Only the people in the conversation."],
        ["Message content sent through the fallback", "The people in the conversation and our server."],
        ["Your contacts and contact requests", "Our server, so that they follow you to new devices."],
        ["Whether you are online", "Our server, for a short time, so others can see that you are available."],
        ["Who you talk to and when, for XMTP messages", "XMTP nodes can see that encrypted data was sent to a conversation and when. They cannot read it."],
      ],
    },
    { t: "h2", text: "Features" },
    {
      t: "ul",
      items: [
        "Replies, reactions, voice notes, images, polls and GIFs.",
        "Emoji, stickers and GIFs in one panel. Switch between them with the tabs or by swiping with a finger or a trackpad.",
        "Voice notes play on Safari. When the browser cannot play one directly, Ledger Chat decodes it itself; if that also fails, it says so and offers the file.",
        "Read receipts, which you can turn off in settings.",
        "Clear chat empties a conversation on this device. The chat list shows nothing from before the clear.",
        "Saved messages for anything you want to keep.",
        "**Private Notes**, a conversation with yourself pinned at the top of your chats. Its content is encrypted on this device and never sent over the network, so it does not follow you to another device.",
        "**Articles**: long texts with headings, lists, quotes, code, formulas, tables and two or three columns, written from the composer (**+**, then **Article**) in a chat or a community, and sent as one end to end encrypted message of up to 240 KB.",
        "Message search across the history stored on your device.",
        "A message that could not be sent is marked **Not sent** with a **Retry** button, which sends the same text again.",
        "Ledger Chat is available in English, Spanish, Russian, German and Chinese. The language you choose applies to the chat and to the website.",
      ],
    },
    { t: "h2", text: "Message requests" },
    {
      t: "p",
      text: (OPEN ? "Accounts that are not verified carry no gold tick, so you can always tell who has proved with ZKPassport that they are one real person." : "Every account belongs to one verified person.") + " If you also want strangers kept at a distance, turn on **Privacy shield** in **Settings**, then **Privacy and security**. A first message or call from someone you have never talked to, never accepted and who did not use one of your invite links then waits in **Requests**: it is kept, but it does not ring and does not notify you until you accept it. Your existing contacts are never affected. The shield is off by default.",
    },
    {
      t: "p",
      text: "An invite link created in the same place works once. The person who uses it is accepted, so their first message reaches you directly. The shield is applied by your own app, because our server cannot read your messages; it does not stop anyone from writing to the XMTP network.",
    },
  ],
};

export const routing: DocPage = {
  slug: "p2p-routing",
  href: "/docs/p2p-routing",
  label: "How messages travel",
  summary: "The path a message takes from your device to someone else's, and what each part of the path can see.",
  keywords: ["routing", "relay", "delivery", "offline", "fallback", "network", "path", "server", "metadata", "p2p"],
  updated: "2026-11-25",
  blocks: [
    {
      t: "p",
      text: "A message can reach the other person by one of two paths. The normal path goes through the XMTP network. The fallback path goes through Humanity Ledger's own server and is only used when the normal path fails.",
    },
    { t: "figure", kind: "message-path", caption: "The normal path keeps the message encrypted from your device to theirs. The fallback path does not." },
    { t: "h2", text: "The normal path" },
    {
      t: "steps",
      items: [
        { title: "Your device encrypts the message", text: "Using the MLS keys for the conversation. Nothing readable leaves your browser." },
        { title: "XMTP nodes store and forward it", text: "Your browser sends the encrypted message to the XMTP network directly. Our server is not involved." },
        { title: "Their device decrypts it", text: "When the recipient opens Ledger Chat, their device downloads the message and decrypts it with its own keys." },
      ],
    },
    { t: "h2", text: "The fallback path" },
    {
      t: "p",
      text: "If the normal path fails, the app sends the message to our server, which keeps it until the recipient's device collects it. While it waits, a copy is held in our cache for up to seven days and another in our database. These copies are readable by us.",
    },
    {
      t: "p",
      text: "A message that took the fallback path is labelled **Not end to end encrypted** in the conversation, on both sides. See [Messaging](/docs/ledger-chat) for what we are doing to remove this path.",
    },
    { t: "h2", text: "What an observer on your network sees" },
    {
      t: "p",
      text: "All traffic between your browser, our server and XMTP is encrypted with TLS. Someone watching your network, such as a public WiFi operator, can see that you are connecting to Ledger Chat and to XMTP, and roughly how much data you send. They cannot see the content or who you are writing to.",
    },
  ],
};

export const communities: DocPage = {
  slug: "communities",
  href: "/docs/communities",
  label: "Communities",
  summary: "Groups with channels, roles and invite links, and how their privacy differs from direct messages.",
  keywords: ["community", "group", "channel", "server", "roles", "admin", "moderator", "invite", "posts", "members", "paid channel", "slow mode", "spam", "shared media", "restore", "mention", "pinned", "etherscan", "aztecscan"],
  updated: "2026-12-04",
  blocks: [
    {
      t: "p",
      text: "A community is a group with its own channels, members and rules. Use it for a project, a club, a customer base or anything else where more than a handful of people need to talk.",
    },
    { t: "h2", text: "What you can do" },
    {
      t: "ul",
      items: [
        "Create channels for different topics, including announcement channels where only some members can post.",
        "Give members a role: owner, administrator, moderator or member. A role can act only on members ranked below it, and our server checks every change again.",
        "Invite people with links and QR codes that you can revoke at any time, or ask new members to wait for approval. Invite links are signed by our server, so they cannot be forged.",
        "Post text, photos, videos, files, voice notes of up to five minutes, GIFs, polls and articles. React to a post, reply with a quote, or forward it to a private chat.",
        "Search posts, files, polls and authors, and browse **Shared media**. Both work on your device, over the posts it has already decrypted.",
        "Pin posts, set slow mode and a spam filter, and report a post to the moderators.",
        "Group calls are not available.",
      ],
    },
    { t: "h2", text: "Reading and writing every day" },
    {
      t: "ul",
      items: [
        "Type **@** to mention a member: the list shows names and the end of each wallet, and the post names the wallet, so nobody can be impersonated by a look-alike name. Posts that mention you are marked in gold, and an **@** button takes you through the ones you have not read.",
        "Pinned posts show in a bar above the posts. Tap it to go to a pinned post; tap again for the next one.",
        "A quoted reply, a search result or a pinned post takes you to the original post and highlights it for a moment.",
        "A wallet address in a post shows the member's name when they are in the community. A 32-byte hash (an Ethereum or Aztec transaction) gets links to Etherscan and Aztecscan. Nothing is looked up to do this: it is read from the text on your device.",
        "On a computer, Enter sends and Shift+Enter starts a new line. Where you stopped reading and what you were writing are kept per channel on your device.",
      ],
    },
    { t: "h2", text: "Privacy in communities" },
    {
      t: "table",
      head: ["Community", "Where posts live"],
      strongFirst: true,
      rows: [
        ["Private, and public ones created from 24 November to 22 December 2026", "When the creator's secure messaging is ready, the first channel is an XMTP MLS group, encrypted end to end like a direct message. Our server stores only the group's identifier and refuses to store posts for it."],
        ["Public, created from 22 December 2026", "Posts are stored on our server. Anyone on Ledger Chat can read them, and so can we; members write. There is no wait to enter: you read what was said before and write at once. It cannot be made private later."],
        ["Created before 24 November 2026", "Posts and channel messages are stored on our server and can be read by us. Since 25 November 2026 these communities are read-only: the old posts stay, nothing new is stored, and an administrator can re-create the community end to end encrypted. Each member chooses whether to join it."],
      ],
    },
    {
      t: "hint",
      tone: "warning",
      title: "Public and older communities are readable by our server",
      text: "The posts of a public community, and the old posts of one created before 24 November 2026, can be read by a server operator. For anything private, use a private community or a direct message.",
    },
    {
      t: "p",
      text: "In an encrypted community, any member's device adds people who joined while no administrator was online; only an administrator's device removes someone. Whether a removed member stops receiving new posts is checked with two real XMTP clients in our two browser test.",
    },
    {
      t: "p",
      text: "Posts, reactions, replies, votes and pins travel inside the encrypted group like any other message in it, and our server sees none of them. For the same reason, posting rules, slow mode and the spam filter are applied by each member's app: a modified app could ignore them.",
    },
    {
      t: "p",
      text: "If the encrypted group behind a channel can no longer be reached by any device, for example because the only browser that held it was cleared, the owner or an administrator can **Restore the channel**. The app first checks that the old group is really unreachable, then creates a new group with every member and moves the channel to it.",
    },
    {
      t: "p",
      text: "For every community our server also stores the list of members, their roles and the channels they belong to. This is what lets a community work the same way on every device.",
    },
  ],
};

export const calls: DocPage = {
  slug: "calls",
  href: "/docs/calls",
  label: "Voice and video calls",
  summary: "How calls connect, how they are encrypted, and what they reveal about your network.",
  keywords: ["call", "voice", "video", "webrtc", "ip address", "turn", "stun", "relay", "group call", "microphone", "camera", "picture in picture", "pip"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "Calls in Ledger Chat connect your browser directly to the other person's browser using WebRTC, the technology built into every modern browser for real time audio and video.",
    },
    { t: "h2", text: "Encryption" },
    {
      t: "p",
      text: "WebRTC always encrypts audio and video with **DTLS-SRTP**. The keys are negotiated between the two browsers, so a server that helps set up the call or relays its traffic cannot decode it.",
    },
    { t: "h2", text: "How a call connects" },
    {
      t: "steps",
      items: [
        { title: "Ringing", text: "The ring, the answer, a decline and a hang up travel as encrypted XMTP messages, so a call reaches the other person wherever they are in the app, without the conversation open." },
        { title: "Signalling", text: "The two browsers exchange connection details through our own signalling server, Ledger Relay, which speaks the PeerJS protocol. If it does not answer, the public PeerJS service is used instead, so the call still connects. Either one sees an identifier for each side and when the call is set up, not the audio or video." },
        { title: "Finding a route", text: "Each browser asks a STUN server, operated by Google or Cloudflare, for its public network address so the two can try to connect directly." },
        { title: "Direct or relayed", text: "If a direct connection is not possible, for example on a mobile network or behind a strict company network, the call goes through a relay (a TURN server). Ledger Chat uses Cloudflare's TURN service, over UDP, TCP and TLS on port 443, with short lived credentials issued by our server for each call. The relay passes encrypted packets and cannot decode them." },
      ],
    },
    { t: "h2", text: "During a call" },
    {
      t: "ul",
      items: [
        "Answering takes one tap and opens the caller's conversation. A ring never changes the conversation you have open.",
        "With **Privacy shield** on, a call from someone you have never talked to does not ring: it waits in **Requests**. See [Messaging](/docs/ledger-chat).",
        "On a computer the call is a card; on a phone it fills the screen.",
        "Hanging up or declining ends the call on both sides in every state, also while it is still connecting or reconnecting.",
        "Screen sharing is offered where the browser can capture a screen. Phone browsers that cannot say so and point to a computer.",
        "Picture in picture keeps both faces: the other person fills the floating window and your own camera is a small mirrored inset in its corner. On Chrome and Edge on a computer the floating window also has Mute, Camera and End. On Safari and Chrome on Android the two videos are combined into one before they leave the page. Where a browser offers neither, the button is not shown. Audio stays with the call and never moves into the floating window.",
        "Call settings let you choose the audio output where the browser allows it.",
        "Video is sent in HD, 720p at 30 frames a second, using up to 2.5 Mbps. On a weak connection the browser lowers the quality so the call keeps going. **Data saver** limits video to 360p at 15 frames a second and 0.5 Mbps.",
        "When your network changes, for example from WiFi to 4G or 5G, the call moves to the new connection before it lets go of the old one.",
      ],
    },
    { t: "h2", text: "Your IP address" },
    {
      t: "p",
      text: "In a direct call the other person's browser learns your IP address, which can reveal your approximate location. To avoid this, turn on **Hide my IP address in calls** in settings. Every call is then relayed, which hides your address from the other side at the cost of slightly higher latency.",
    },
    { t: "h2", text: "Group calls" },
    {
      t: "p",
      text: "Calls are one to one. Group calls are not available: the server routes for them answer 410.",
    },
    {
      t: "hint",
      tone: "info",
      text: "Your browser asks for permission before Ledger Chat can use your microphone or camera. You can withdraw it at any time from the address bar.",
    },
  ],
};

export const payments: DocPage = {
  slug: "payments",
  href: "/docs/payments",
  label: "Payments in chat",
  summary: "Send tokens to the person you are talking to, from your own wallet, without leaving the conversation.",
  keywords: ["pay", "payment", "send money", "transfer", "usdc", "usdt", "eth", "tokens", "wallet", "fees", "receipt", "qr", "passkey"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "You can send ETH, USDC or USDT to the person you are chatting with, from an Ethereum wallet you connect. The payment is a normal public transaction: Ledger Chat prepares it, your wallet shows it to you, and nothing happens until you approve it there.",
    },
    { t: "h2", text: "Sending a payment" },
    {
      t: "steps",
      items: [
        { title: "Open the conversation", text: "Tap the payment button next to the message box and choose the token and amount." },
        { title: "Check it in your wallet", text: "Your wallet shows the recipient, the amount, the network and the network fee. Make sure they match what you intended." },
        { title: "Approve", text: "Your wallet signs and broadcasts the transaction. When it is confirmed, a receipt appears in the conversation for both of you." },
      ],
    },
    { t: "h2", text: "Things to know" },
    {
      t: "ul",
      items: [
        "We never hold your funds and cannot reverse a payment. Check the recipient before you approve.",
        "We do not add a fee. You pay the network fee, which your wallet shows before you approve.",
        "Payments on Ethereum and its layer 2 networks are public. Anyone can see the sender, the recipient and the amount on a block explorer.",
        "You can also show a payment request as a QR code that any Ethereum wallet can scan.",
      ],
    },
    { t: "h2", text: "Private payments" },
    {
      t: "p",
      text: "The private wallet sends payments on Aztec that hide the amount, the sender and the recipient. It runs on Aztec Alpha with a cap per payment, in cUSDC, a dollar token issued by human.tech, for members of the closed beta. The account that pays the network fee is public. It has no external audit yet. See [Private payments on Aztec](/docs/zero-knowledge) for how it works.",
    },
    {
      t: "table",
      head: ["Section", "What it shows"],
      strongFirst: true,
      rows: [
        ["Overview", "Your private and public balances, Send, Receive, Shield and Unshield, Fee Juice, and Ethereum."],
        ["Activity", "Every payment with its real stage, from making the proof on your device to settled in a block."],
        ["Security", "What protects the account right now and what does not yet: keys made on your device, the ways to open it, address checks bound to the network, whether new payments are allowed, the public fee payer and the audit status. Passkeys are managed here."],
        ["Protocol", "The contracts and network the wallet uses."],
      ],
    },
    { t: "h3", text: "Passkeys" },
    {
      t: "p",
      text: "In an account created with a passkey, that passkey already opens the private wallet: there is nothing more to set up, and every device you add opens the same wallet. In an older account created with an Ethereum wallet, you can enrol a passkey in **Security** so that Face ID, Touch ID, Windows Hello or a security key opens the private wallet instead of the wallet. It unlocks the same account, with the same address and balance, and Ledger Chat keeps only an encrypted copy of the account key that this passkey alone can open.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "A passkey can spend",
      text: "Whoever can use one of your passkeys, or one of your devices while it is unlocked, can open the wallet and spend. Keep passkeys only on devices you control, and remove any you no longer control. If you lose every device and every passkey that opens the account (and, for an older account, its Ethereum wallet), nobody can open it, Ledger Chat included.",
    },
    { t: "h3", text: "Checking who you pay" },
    {
      t: "p",
      text: "Before a private payment, Ledger Chat checks that the Aztec address belongs to the person in the conversation, with a proof signed by their account. Since 17 November 2026 that proof names the network, so a test network address can never receive a payment of real value.",
    },
    { t: "h3", text: "Receiving from Ethereum" },
    {
      t: "p",
      text: "Receiver addresses are written and tested but not live. They are ordinary Ethereum addresses you give to a payer; what arrives there becomes part of your private balance, and nothing on Ethereum names your Aztec account. The wallet shows their status and moves no money through them until the contracts are audited and deployed.",
    },
  ],
};

export const devices: DocPage = {
  slug: "devices",
  href: "/docs/devices",
  label: "Linked devices",
  summary: "Use one account on your phone and your computer, add a device safely, and what to expect from the apps.",
  keywords: ["device", "link", "qr", "second device", "phone", "desktop", "windows", "mac", "linux", "ios", "android", "app", "download", "install", "passkey", "pairing code"],
  updated: "2026-11-29",
  blocks: [
    {
      t: "p",
      text: "One account can be open on several devices at once. There are two kinds of device, and the difference matters for what each one can do.",
    },
    {
      t: "table",
      head: ["Kind of device", "How it opens the account", "What it can do"],
      strongFirst: true,
      rows: [
        ["A device that holds the account", "Its own passkey unwraps the account key on the device.", "Everything, including private payments and confirming a new device."],
        ["A linked computer", "The phone it was linked from sends it a session and, sealed to it, the keys it needs for messages.", "Messages, calls and communities. It cannot confirm a new device."],
      ],
    },
    { t: "h2", text: "Open your phone's account on a computer" },
    {
      t: "steps",
      items: [
        { title: "On the computer", text: "Open the [sign in page](/connect) and choose **Use your phone**. A code appears on the screen." },
        { title: "On your phone", text: "In Ledger Chat, open the menu and choose **Scan a code**, or tap **Link another device** on the sign in page." },
        { title: "Scan and compare", text: "Point the camera at the code. Check that the number on your phone matches the one on the computer, then confirm. The code works once and expires after five minutes." },
      ],
    },
    { t: "h2", text: "Add a phone from your computer" },
    {
      t: "steps",
      items: [
        { title: "On the computer", text: "Open **Settings**, then **Linked devices**, and show the code. It works once, for two minutes, and is renewed by itself a few times." },
        { title: "On the phone", text: "Scan it with the phone's camera, or with the scanner on the sign in page, and create a passkey with Face ID or a fingerprint." },
        { title: "Confirm on the computer", text: "The computer shows the request with a pairing code. Check that both screens show the same code, then confirm with the computer's passkey." },
      ],
    },
    { t: "h2", text: "Add a device on its own" },
    {
      t: "p",
      text: "On a new device you can also start from ZKPassport. After the scan, if your account was created on another device, Ledger Chat offers to add this one: it creates a passkey here and opens a request that lives fifteen minutes. Confirm it on a device that holds your account, signed in, with Ledger Chat open. Both screens show the same pairing code.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "Only confirm a request you started yourself",
      text: "A confirmed device opens your account, your messages and your balances. If the pairing codes differ, or you did not start the request, choose **Not me**.",
    },
    {
      t: "p",
      text: "Messages sent before a device was added may not appear on it, because each device can only decrypt messages sent after its own messaging keys existed. Your history can be moved with an encrypted backup.",
    },
    { t: "h2", text: "Apps" },
    {
      t: "table",
      head: ["Platform", "Status"],
      strongFirst: true,
      rows: [
        ["Web", "Available in any modern browser, on phones and computers. This is the supported client."],
        ["Windows", "Preview build. It is not yet code signed, so Windows shows a warning when you open it."],
        ["macOS and Linux", "Not available yet. Use the web app."],
        ["iPhone and Android", "In development. Not yet in the App Store or Google Play. Use Ledger Chat in the phone's browser."],
      ],
    },
    {
      t: "hint",
      tone: "warning",
      text: "Only download Ledger Chat from this website or from our [GitHub releases](https://github.com/humanityledger/Ledger-Chat/releases). We do not distribute it anywhere else.",
    },
  ],
};
