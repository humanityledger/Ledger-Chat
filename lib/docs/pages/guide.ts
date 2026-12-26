import type { DocPage, GalleryItem } from "../types";
import { chatWithoutDocument } from "../../access/chat-without-document";

/** Chat first, document later (docs/design/CHAT_WITHOUT_DOCUMENT.md): the texts follow the build switch. */
const OPEN = chatWithoutDocument();

/**
 * The plain language guide to Ledger Chat, for anyone, with diagrams of each part and the
 * desktop screens from the brand kit.
 * Every sentence describes what the app does today.
 */

const desktop = (name: string, alt: string, caption: string): GalleryItem => ({
  src: `/landing/desktop/${name}-2880.webp`,
  download: `/brand/ledger-chat/ledger-chat-${name}.png`,
  width: 2880,
  height: 1800,
  alt,
  caption,
});

export const guide: DocPage = {
  slug: "guide",
  href: "/docs/guide",
  label: "How Ledger Chat works",
  title: "How Ledger Chat works",
  summary: "A plain guide to everything you can do in Ledger Chat: messages, voice notes, calls, scheduled calls and messages, payments, communities and settings.",
  keywords: [
    "guide",
    "how to",
    "help",
    "tutorial",
    "voice note",
    "voice message",
    "video call",
    "schedule",
    "meeting",
    "calendar",
    "settings",
    "iphone",
    "beginner",
  ],
  updated: "2026-12-25",
  blocks: [
    {
      t: "p",
      text: (OPEN ? "Ledger Chat is a messenger. Each account is opened with a passkey on your own device; proving once with ZKPassport that you are one real person adds the verified seal and lets you send money." : "Ledger Chat is a messenger for verified people. Each account belongs to one real person, proved once with ZKPassport, and is opened with a passkey on your own device.") + " There is no phone number, no email and no password. Messages, calls, articles and payments happen in the same conversation, and what you write is encrypted on your device before it leaves.",
    },
    {
      t: "diagram",
      title: "One conversation for words, calls and payments",
      caption: "Everything happens in the same conversation. Messages and calls are encrypted between the two devices; a private payment is proved on your device and checked by Aztec without learning the amount or the recipient.",
      code: `flowchart LR
  You[You]:::accent --> Msg[Message]
  You --> Call[Call]
  You --> Pay[Private payment]
  Msg -->|encrypted on your device| Them[The person you talk to]
  Call -->|encrypted device to device| Them
  Pay -->|proof checked by Aztec| Them`,
    },

    { t: "h2", text: "Getting started", id: "start" },
    {
      t: "steps",
      items: [
        { title: "Open Ledger Chat", text: "Go to [ledgerchat.org/chat](/chat) in Safari, Chrome, Edge or Firefox, on your phone or your computer. There is nothing to install." },
        ...(OPEN ? [] : [{ title: "Verify with ZKPassport", text: "Scan the code on the page with the ZKPassport app, or tap the button on your phone, and confirm with your face. The proof is made on your phone and costs nothing." }]),
        { title: "Open your account with a passkey", text: "Confirm once with Face ID, a fingerprint or Windows Hello. The first time this creates your account; every time after it opens the same one." },
        OPEN ? { title: "Your name", text: "Choose the name, the photo and the short bio that people see in Settings. Verifying with ZKPassport is optional: people then see your given name and the initial of your surname, taken from the document, with a gold tick." } : { title: "Your verified name", text: "People see your given name and the initial of your surname with a gold tick. You can add a photo and a short bio in Settings." },
      ],
    },
    {
      t: "hint",
      tone: "info",
      text: "On a computer you can open the account of your phone instead: choose **Use your phone** on the computer and scan its code with your phone. See [Devices](/docs/devices).",
    },

    { t: "h2", text: "Chats and messages", id: "chats" },
    {
      t: "ul",
      items: [
        "**Start a chat** with **New chat**: type a name, an @username or a wallet address. You can also scan someone's code in person.",
        "**Write** in the field at the bottom and press send. On a computer, Enter sends and Shift and Enter starts a new line; you can change this in Settings.",
        "**Reply** to a message by swiping it to the left on a phone, or from its menu (right click or long press). **React** with a double tap for a heart, or choose another reaction from the menu.",
        "**Edit or delete** your own messages from their menu: **Delete for me** hides it on your devices, **Delete for everyone** removes it for both of you.",
        "**Pin** an important message to the top of the chat, and **save** messages to find them later in **Saved messages**.",
        "**Search** a conversation from the menu in its header, or press Ctrl and K (Cmd and K on a Mac).",
        "**Photos, videos and files** go through the **+** button. They are encrypted on your device first; files can be up to 20 MB.",
      ],
    },
    { t: "h3", text: "Voice messages" },
    {
      t: "steps",
      items: [
        { title: "Record", text: "With the message field empty, tap the microphone. The first time, your browser asks for permission to use it." },
        { title: "Send or cancel", text: "Tap the arrow to send, or **Cancel** to throw it away. If you open another chat while recording, the recording is discarded, so it never reaches the wrong person." },
        { title: "Listen", text: "Tap play on a voice message to hear it. It plays on every browser, including Safari on older iPhones." },
      ],
    },
    { t: "h3", text: "Receiving messages" },
    {
      t: "ul",
      items: [
        "New messages appear straight away while Ledger Chat is open, and the chat list shows how many you have not read.",
        "Turn on notifications in **Settings, Notifications** to be told when Ledger Chat is in the background. You can hide the message text in them.",
        "Read receipts and the typing indicator can be turned off in **Settings, Privacy**.",
        "If you were offline, messages wait on the network and arrive when you come back.",
      ],
    },
    { t: "h3", text: "Disappearing and secret chats" },
    {
      t: "p",
      text: "Set a timer for a chat and new messages delete themselves after it. **Secret chat** goes further while it is on: each message you send disappears 15 seconds after it is sent.",
    },

    { t: "h2", text: "Voice and video calls", id: "calls" },
    {
      t: "diagram",
      title: "A call, step by step",
      caption: "Ledger Chat connects the two devices directly when it can. When it cannot, an encrypted relay carries the call; the relay cannot decode it.",
      code: `flowchart LR
  A[You press call] --> R[Their phone rings]
  R -->|they answer| P{Direct path?}
  P -->|yes| D[Device to device]:::ok
  P -->|no| T[Through a relay,<br/>still encrypted]:::muted`,
    },
    {
      t: "ul",
      items: [
        "**Call** from the phone or camera button at the top of a chat, or from the **Calls** tab.",
        "**Answer or decline** from the screen that appears when someone calls you. Your browser asks for the microphone, and the camera for video, the first time.",
        "**During a call** you can mute, turn the camera off, switch to the speaker, share your screen on a computer, and keep using the app while the call stays in a bar at the top.",
        "Calls are encrypted end to end between the two browsers. Turn on **WebRTC IP masking** in **Settings, Security** if you do not want the other person to see your network address. See [Calls](/docs/calls) for how a call connects.",
      ],
    },

    { t: "h2", text: "Scheduling", id: "scheduling" },
    { t: "h3", text: "Schedule a call" },
    {
      t: "steps",
      items: [
        { title: "Choose the time", text: "In a chat, tap **+** and then **Schedule a call**, or type **/meet**. From the Calls tab, use **Schedule a call** and pick the person." },
        { title: "Send the invitation", text: "Give it a name, a date, a time, a length and choose voice or video. It is sent as an encrypted message in the chat." },
        { title: "Add it to your calendar", text: "Both of you see a card with the time in your own time zone and a calendar button that downloads the event, with a reminder ten minutes before." },
        { title: "Join", text: "From ten minutes before the start, the card shows **Join**. If Ledger Chat is open when the call starts, it also reminds you with a Join button. Upcoming calls are listed at the top of the Calls tab." },
      ],
    },
    { t: "h3", text: "Schedule a message" },
    {
      t: "p",
      text: "Tap **+** and **Schedule a message**, or type **/schedule**. Choose when, then write the message and send it as usual. It waits in the chat with a clock, and a line above the message field lets you cancel it.",
    },
    {
      t: "hint",
      tone: "info",
      title: "Sent from your device",
      text: "Your messages are encrypted on your device, so no server can send them for you. A scheduled message is sent by the device where you scheduled it. If Ledger Chat is closed at that time, it goes the next time you open it there.",
    },

    { t: "h2", text: "Payments", id: "payments" },
    {
      t: "diagram",
      title: "Your private wallet in three steps",
      caption: "Your account key, opened by your passkey, creates your private account; nobody else holds its key. Payments are proved on your phone or computer.",
      code: `flowchart LR
  W[Your passkey opens<br/>your account key] --> A[Your private account<br/>appears, same on every device]:::accent
  A --> F[Add Fee Juice<br/>to pay network fees]
  F --> P[Pay people in chats,<br/>amount and recipient hidden]:::ok`,
    },
    {
      t: "ul",
      items: [
        "**Public payment** sends ETH, USDC or USDT from an Ethereum wallet you connect. The wallet shows the transaction and nothing happens until you approve it there. It is visible on chain.",
        "**Private payment** sends from your private wallet on Aztec. The amount and the person you paid are not published. Proofs are made on your device.",
        "**Private invoice** asks someone for a private payment, and **Private agreement** sets up an escrow or a payment over time.",
        "Open the **Private wallet** from the menu of a chat to see your balance, fees and activity, receive money or add funds.",
      ],
    },
    {
      t: "hint",
      tone: "warning",
      text: "Private payments run in a closed beta on Aztec Alpha, in cUSDC, a token we did not write. None of our own contracts is deployed there, and nothing here has an external audit yet. Only use amounts you are comfortable losing. See [Private payments](/docs/payments).",
    },

    { t: "h2", text: "Communities and updates", id: "communities" },
    {
      t: "diagram",
      title: "Communities today",
      caption: "Communities are kept on our server, which checks every member's role. Their posts are not end-to-end encrypted yet; direct messages are.",
      code: `flowchart LR
  M[Members] --> S[Our server<br/>roles and channels]
  I[Invite link<br/>cannot be forged] --> S
  S --> P[Posts and channels]
  P -.-> N[Not end-to-end<br/>encrypted yet]:::danger`,
    },
    {
      t: "ul",
      items: [
        "**Communities** have channels, roles, announcements, polls, voice rooms and invite links you can switch off at any time. Everyone accepts the community guidelines when they join. Private communities created since 24 November 2026 keep their posts end to end encrypted in an XMTP group; public ones are stored on our server and anyone on Ledger Chat can read them; older ones are read-only; see [Communities](/docs/communities).",
        "**Status** is a short text (up to 700 characters), a photo or a video of up to 30 seconds (up to 20 MB), and it disappears after 24 hours. Only people you saved, and who saved you, can see it, and you can narrow that to contacts you pick. Status is stored on our server and is not end-to-end encrypted: photos and videos are encrypted at rest, but the key is kept in the status record on the server.",
      ],
    },

    { t: "h2", text: "Make it yours", id: "appearance" },
    {
      t: "p",
      text: "Choose a theme, a wallpaper and a bubble style for all chats in **Settings, Chat appearance**, or for one chat from its menu.",
    },

    { t: "h2", text: "Settings", id: "settings" },
    {
      t: "table",
      head: ["Section", "What you can change"],
      strongFirst: true,
      rows: [
        ["Profile and devices", "Your verified name, photo and bio, your account address, your identity card and the devices linked to your account."],
        ["Notifications", "Sounds, vibration, alerts, do not disturb, and whether notifications show the message text."],
        ["Chat appearance", "Theme, wallpaper, typography, text size and bubble style."],
        ["Privacy", "Who sees your last seen, read receipts, the typing indicator, blocked people, and screen protection."],
        ["Security", "Sessions, how your chats are protected, and WebRTC IP masking, which hides your IP address in calls."],
        ["Calls", "Camera, microphone, noise suppression and data saver."],
        ["Storage and data", "Media kept on this device, and clearing it."],
        ["Payments", "Payments in chats on or off, and the token you send by default."],
      ],
    },

    { t: "h2", text: "On a computer", id: "desktop" },
    {
      t: "p",
      text: "On a large screen Ledger Chat shows your chats, the conversation and its details side by side. These are the app's own screens, with example data.",
    },
    {
      t: "gallery",
      columns: 2,
      items: [
        desktop("chats", "Ledger Chat on desktop: the chat list, a conversation with a document, a voice note and a payment, and the contact panel", "Chats."),
        desktop("calls", "Ledger Chat on desktop: an incoming voice call with the keys to decline, send a message and answer", "Calls."),
        desktop("updates", "Ledger Chat on desktop: the row of stories above the chat list", "Stories."),
        desktop("communities", "Ledger Chat on desktop: a community with its channels, a pinned post, a question and a poll", "Communities."),
      ],
    },

    { t: "h2", text: "Your privacy, in plain words", id: "privacy" },
    {
      t: "ul",
      items: [
        "Direct messages, voice notes, photos and files are encrypted on your device. Only the people in the conversation can read them.",
        "Calls are encrypted between the two browsers.",
        "Your keys stay on your devices. We cannot read your direct messages and cannot recover them for you.",
        "Some things are on our server so the app can work: your public profile, communities and their posts, and a backup delivery path that is marked in the chat when it is used. The [security model](/docs/security-model) lists all of it.",
      ],
    },

    { t: "h2", text: "If something does not work", id: "help" },
    {
      t: "ul",
      items: [
        "Messages do not appear right after you sign in: Ledger Chat is still syncing. Give it a few seconds; the conversation shows a loader meanwhile.",
        "A call does not connect: check that the browser may use the microphone and camera, and that both of you are online. Some company networks block direct calls.",
        "Something else: tell us at [Report a vulnerability](/docs/bug-bounty) for security issues, or through [Contact](/docs/contact) for anything else.",
      ],
    },
  ],
};
