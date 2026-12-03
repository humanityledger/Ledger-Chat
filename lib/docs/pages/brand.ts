import type { DocPage } from "../types";

export const brand: DocPage = {
  slug: "brand",
  href: "/docs/brand",
  label: "Brand & Design",
  title: "Brand & Design System",
  summary: "The visual identity, typography, color palette, and interface standards governing Humanity Ledger and Ledger Chat.",
  keywords: ["brand", "typography", "design system", "colors", "logo", "ledger chat logo", "app icon", "dialogue", "favicon", "identity", "screenshots", "press kit", "aztec logo", "live activities", "dynamic island", "ui guidelines"],
  updated: "2026-12-03",
  blocks: [
    {
      t: "p",
      text: "The Humanity Ledger brand should read as careful and exact: an interface that people can trust with their identity and their money. The visual system favours legibility, precision and restraint over ornament.",
    },
    { t: "h2", text: "Design philosophy" },
    {
      t: "defs",
      items: [
        {
          term: "Cryptographic Soberness",
          text: "Interfaces must communicate finality and cryptographic certainty. Every visual element has an informational purpose; decorative clutter and gratuitous animations are prohibited.",
        },
        {
          term: "Native Mobile Parity",
          text: "Mobile experiences must match or exceed the tactile responsiveness of native iOS applications. Interstitial states, haptic feedback triggers, and safe area boundaries are strictly respected.",
        },
        {
          term: "Zero Custody, Zero Pretense",
          text: "We describe protocols exactly as they exist in mathematics and code. We do not use speculative buzzwords or vague promises; state changes correspond directly to verifiable proofs.",
        },
      ],
    },
    { t: "h2", text: "Typography system" },
    {
      t: "p",
      text: "Our typographic hierarchy relies on variable weight geometric sans serif typefaces with optical alignment and tabular numerals for cryptographic addresses and balances.",
    },
    {
      t: "table",
      head: ["Role", "Font Family", "Weight", "Tracking", "Usage"],
      strongFirst: true,
      rows: [
        ["Display / Headlines", "Inter Display, -apple-system", "600 (Semibold)", "-0.02em", "Landing page headers, sheet titles"],
        ["Body Text", "Inter, system-ui, sans-serif", "400 (Regular) / 450", "-0.01em", "Documentation, chat bubbles, descriptions"],
        ["Technical / Monospace", "JetBrains Mono, SF Mono, Menlo", "500 (Medium)", "0em", "Addresses (0x...), transaction hashes, proofs, code blocks"],
        ["Financial Figures", "Inter (tabular-nums)", "500 (Medium)", "-0.01em", "Token amounts, invoices, transaction counters"],
      ],
    },
    { t: "h2", text: "Color palette" },
    {
      t: "p",
      text: "The palette is chosen for high contrast, aiming at WCAG AAA for body text, in light and dark modes.",
    },
    {
      t: "table",
      head: ["Token Name", "Hex Value", "Role", "Description"],
      strongFirst: true,
      rows: [
        ["--hl-onyx-primary", "#15171C", "Primary Text / Dark Surface", "Deep black for text and navigation bars."],
        ["--hl-aztec-violet", "#5200FF", "Cryptographic Accent", "Accent for proofs and verified states. Used sparingly, never for large surfaces."],
        ["--hl-slate-bg", "#F7F8FA", "Base Canvas (Light)", "Subtle cool tinted paper background avoiding clinical pure white fatigue."],
        ["--hl-border-subtle", "#E4E7EC", "Structural Borders", "Single pixel delineations separating cards and chat panels."],
        ["--hl-shield-emerald", "#10B981", "Private State / Success", "Unbroken end to end encryption indicator and confirmed proof state."],
        ["--hl-burn-vermilion", "#FF3B30", "Revocation / Timers", "Destructive actions, revoked payloads, and disappearing message intervals."],
      ],
    },
    { t: "h2", text: "Verified identity mark", id: "verified" },
    {
      t: "p",
      text: "A gold tick next to a name means that the person verified their identity with ZKPassport, and that the name is their first given name and the initial of their surname, taken from the document. The app draws it only from our server's answer for that account. It is never used as decoration, never placed next to a name that has not been verified, and never used in marketing material in a way that suggests a particular person is verified. The gold seal, with its guilloché ring, accompanies verified identity in the app and on the identity pages of this documentation.",
    },
    { t: "h2", text: "Ledger Chat logo", id: "logo" },
    {
      t: "p",
      text: "The official logo of Ledger Chat, since 3 December 2026, is **Dialogue**: two speech bubbles, yours in ink and the other person's in outline. Where they overlap, gold: what the two of you share, private and between verified people. It is the app icon on phones and computers, the icon of the browser tab, the mark in the app, at sign in, on the loading screen and in this documentation, and the logo ZKPassport shows when Ledger Chat asks for a verification.",
    },
    {
      t: "gallery",
      columns: 2,
      items: [
        {
          src: "/brand/ledger-chat/logo/ledger-chat-icon-1024.png",
          width: 1024,
          height: 1024,
          alt: "Ledger Chat logo: an ink speech bubble and an outlined speech bubble overlapping in gold, on a light square",
          caption: "Main logo, light. Vector file: ledger-chat-icon.svg.",
          download: "/brand/ledger-chat/logo/ledger-chat-icon.svg",
          surface: "paper",
        },
        {
          src: "/brand/ledger-chat/logo/ledger-chat-icon-dark-1024.png",
          width: 1024,
          height: 1024,
          alt: "Ledger Chat logo on a dark square, with a white speech bubble and a white outlined speech bubble overlapping in gold",
          caption: "Dark version, for dark materials. Vector file: ledger-chat-icon-dark.svg.",
          download: "/brand/ledger-chat/logo/ledger-chat-icon-dark.svg",
          surface: "ink",
        },
        {
          src: "/brand/ledger-chat/logo/ledger-chat-mark-1024.png",
          width: 1024,
          height: 1024,
          alt: "Ledger Chat mark without a background, for light surfaces",
          caption: "Mark without background, for light surfaces. Vector file: ledger-chat-mark.svg.",
          download: "/brand/ledger-chat/logo/ledger-chat-mark.svg",
          surface: "paper",
        },
        {
          src: "/brand/ledger-chat/logo/ledger-chat-mark-dark-1024.png",
          width: 1024,
          height: 1024,
          alt: "Ledger Chat mark without a background, for dark surfaces",
          caption: "Mark without background, for dark surfaces. Vector file: ledger-chat-mark-dark.svg.",
          download: "/brand/ledger-chat/logo/ledger-chat-mark-dark.svg",
          surface: "ink",
        },
      ],
    },
    {
      t: "defs",
      items: [
        { term: "Construction", text: "A grid of 100 by 100. Two bubbles of 48 by 38 with a corner radius of 12, offset by 22 on the diagonal; each bubble is one continuous outline whose tail grows from the straight bottom edge. Outline 4.6. The mark is centred optically inside the safe zone." },
        { term: "Colours", text: "Ink `#15171C`. Gold, a gradient from `#F5D57F` through `#DDAB3D` to `#B27E1B`, used only where the two bubbles overlap. Background white to `#F2F3F5`." },
        { term: "Small sizes", text: "At 32 pixels and below, the outline becomes 6.6 and the gold flat (`#DDAB3D`), so the mark still reads in a browser tab. The favicons already use this drawing." },
        { term: "Clear space and minimum size", text: "Leave at least a quarter of the icon's width clear on every side. The smallest size is 16 pixels on screen and 6 mm in print." },
        { term: "Do not", text: "Rotate, stretch or recolour the logo, swap the order of the bubbles, put gold anywhere but the overlap, add outlines or effects, or place it on a busy photograph." },
      ],
    },
    {
      t: "table",
      head: ["File", "Size", "Use"],
      strongFirst: true,
      rows: [
        ["`/apple-touch-icon.png`", "180 × 180", "iPhone and iPad home screen, and the logo in the ZKPassport request"],
        ["`/icon-192.png`, `/icon-512.png`", "192, 512", "Installed app on Android and computers"],
        ["`/icon-maskable-192.png`, `/icon-maskable-512.png`", "192, 512", "Android adaptive icons (circle and squircle masks)"],
        ["`/favicon.svg`, `/favicon.ico`, `/favicon-32x32.png`, `/favicon-16x16.png`", "16 to 48", "Browser tabs and bookmarks"],
        ["`/brand/ledger-chat/logo/`", "Vector and 1024", "Press, presentations and other printed or published material"],
      ],
    },
    { t: "h2", text: "Humanity Ledger mark", id: "company-mark" },
    {
      t: "p",
      text: "Humanity Ledger, the company that makes Ledger Chat, keeps its own mark: a black world map in a white disc. It appears where the company signs, such as \"made by Humanity Ledger\" and the footer, never as the icon of the app.",
    },
    {
      t: "defs",
      items: [
        {
          term: "Clear Space",
          text: "The mark must always be surrounded by clear space equal to at least 50% of the mark's height on all four sides. No text or graphic element may encroach on this boundary.",
        },
        {
          term: "Minimum Render Dimensions",
          text: "Digital displays: 24px height. Print publications: 8mm height. Below these sizes the map inside the mark is no longer legible.",
        },
        {
          term: "Unacceptable Variations",
          text: "Do not rotate, skew, recolor, or add gradients, shadows or outlines. The map stays black inside its white disc on every background; only the wordmark changes, ink (#15171C) on light and white on dark.",
        },
      ],
    },
    {
      t: "gallery",
      columns: 2,
      items: [
        {
          src: "/brand/humanity-ledger/humanity-ledger-logo-light.png",
          width: 2104,
          height: 640,
          alt: "Humanity Ledger logo, dark wordmark on white",
          caption: "Humanity Ledger logo for light backgrounds.",
        },
        {
          src: "/brand/humanity-ledger/humanity-ledger-logo-dark.png",
          width: 2104,
          height: 640,
          alt: "Humanity Ledger logo, white wordmark on near black",
          caption: "Humanity Ledger logo for dark backgrounds.",
        },
      ],
    },
    { t: "h2", text: "Ledger Chat screens", id: "screens" },
    {
      t: "p",
      text: "Reference screens for the Ledger Chat redesign, for press, partners and anyone writing about the product. Each one downloads as a full resolution PNG. Names, messages and amounts in them are examples. They date from November 2026, before verified names: the current app also shows the gold tick next to each verified name, and private payments on Aztec Alpha are in cUSDC rather than the test token shown here.",
    },
    { t: "h3", text: "Desktop" },
    {
      t: "gallery",
      columns: 2,
      items: [
        {
          src: "/landing/desktop/chats-2880.webp",
          download: "/brand/ledger-chat/ledger-chat-chats.png",
          width: 2880,
          height: 1800,
          alt: "Ledger Chat on desktop: the chat list, a conversation with a private payment of 48 HLC, and the contact panel with safety glyphs",
          caption: "Chats. A conversation with a private payment, a voice note and the live call pill.",
        },
        {
          src: "/landing/desktop/calls-2880.webp",
          download: "/brand/ledger-chat/ledger-chat-calls.png",
          width: 2880,
          height: 1800,
          alt: "Ledger Chat on desktop: call history and an encrypted direct video call",
          caption: "Calls. History, and an end to end encrypted call with a direct connection.",
        },
        {
          src: "/landing/desktop/updates-2880.webp",
          download: "/brand/ledger-chat/ledger-chat-updates.png",
          width: 2880,
          height: 1800,
          alt: "Ledger Chat on desktop: status updates, a post composer with an audience picker, and the feed",
          caption: "Status. Texts, photos and short videos for 24 hours, posts for chosen audiences, polls and private tips.",
        },
        {
          src: "/landing/desktop/communities-2880.webp",
          download: "/brand/ledger-chat/ledger-chat-communities.png",
          width: 2880,
          height: 1800,
          alt: "Ledger Chat on desktop: a community with channels, a live voice room, a pinned announcement and members",
          caption: "Communities. Channels, announcements and member roles. The voice room in this concept is not available: communities have no calls.",
        },
      ],
    },
    { t: "h3", text: "iPhone" },
    {
      t: "gallery",
      columns: 3,
      items: [
        {
          src: "/brand/ledger-chat/ledger-chat-iphone-chats.webp",
          download: "/brand/ledger-chat/ledger-chat-iphone-chats.png",
          width: 780,
          height: 1688,
          alt: "Ledger Chat on iPhone: the chat list with an ongoing call in the Dynamic Island",
          caption: "Chats, with the ongoing call in the Dynamic Island.",
        },
        {
          src: "/brand/ledger-chat/ledger-chat-iphone-payment.webp",
          download: "/brand/ledger-chat/ledger-chat-iphone-payment.png",
          width: 780,
          height: 1688,
          alt: "Ledger Chat on iPhone: a private payment being proved, shown in the expanded Dynamic Island",
          caption: "A private payment proving on the device.",
        },
        {
          src: "/brand/ledger-chat/ledger-chat-iphone-call.webp",
          download: "/brand/ledger-chat/ledger-chat-iphone-call.png",
          width: 780,
          height: 1688,
          alt: "Ledger Chat on iPhone: a full screen encrypted video call",
          caption: "An encrypted video call.",
        },
      ],
    },
    { t: "h3", text: "Live Activities" },
    {
      t: "p",
      text: "Calls and private payments stay visible around the camera while people move through the app. The island never shows message text, only names and amounts, and amounts hide while the screen is shared or recorded. On the web the same pill floats at the top of the conversation.",
    },
    {
      t: "gallery",
      columns: 1,
      items: [
        {
          src: "/brand/ledger-chat/ledger-chat-live-activities.webp",
          download: "/brand/ledger-chat/ledger-chat-live-activities.png",
          width: 1600,
          height: 1500,
          alt: "The Ledger Chat Dynamic Island states: compact call, compact payment, expanded incoming call, expanded payment received and minimal",
          caption: "The Live Activities state system.",
        },
      ],
    },
    { t: "h2", text: "Aztec Network", id: "aztec" },
    {
      t: "p",
      text: "Private payments in Ledger Chat settle on Aztec Network. We name it in text, \"Aztec Network\", with a link to [aztec.network](https://aztec.network). We do not reproduce the Aztec marks until we have Aztec's brand rules in writing for this use (decision D-1, 19/11/2026). Aztec Network is a trademark of its owner. Ledger Chat is not made, endorsed or operated by Aztec.",
    },
    { t: "h2", text: "ZKPassport", id: "zkpassport" },
    {
      t: "p",
      text: "Identity verification in Ledger Chat uses [ZKPassport](https://zkpassport.id), an open source protocol by Obsidion, which Aztec Labs acquired in May 2026. We name it with a link wherever we describe it. Ledger Chat is not made or operated by ZKPassport.",
    },
    { t: "h2", text: "Mobile interface benchmarks" },
    {
      t: "p",
      text: "Ledger Chat on phones follows the Apple Human Interface Guidelines and the conventions of Signal: touch targets of at least 44 points, safe areas at the top and bottom of the screen, gestures that close one layer at a time, and a sign in that returns to the same step after another app, such as ZKPassport, has been opened.",
    },
  ],
};
