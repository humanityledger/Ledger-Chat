/**
 * lib/settings/effects.ts — what every synced setting does, and where (6 Dec 2026).
 *
 * One entry per key of DEFAULT_PXE_SETTINGS (lib/settings/schema.ts):
 *   effect   the file where the value takes effect, and what it does there
 *   device   (reserved) a value that belongs to one device and must not be synced
 *   retired  (reserved) kept only so old stored values are understood
 *
 * test/unit/settings/settings-effects.test.ts fails when a key has no entry, when the named file
 * does not exist or does not use the key, or when an entry names a key the schema no longer has.
 * scripts/settings/audit.mjs reads this file too. A setting that does nothing is a promise the
 * code does not keep (CLAUDE.md §1): wire it, or remove it from the schema and the screens.
 */
import type { LedgerProtocolSettings } from '@/lib/settings/schema';

export type SettingEffect =
  | { effect: string; what: string }
  | { device: string; what: string }
  | { retired: string; what: string };

/**
 * Partial over the interface (it also types a few optional, unsynced fields); completeness over the
 * synced keys, DEFAULT_PXE_SETTINGS, is held by the test.
 */
export const SETTING_EFFECTS: Partial<Record<keyof LedgerProtocolSettings, SettingEffect>> = {
  // Notifications
  notifications_private: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Shows or silences message notifications.' },
  notification_sound: { effect: 'lib/hooks/useSettingsEffect.ts', what: 'Plays the message sound (playMessageSound reads it).' },
  hide_notification_content: { effect: 'lib/privacy/defaults.ts', what: 'Notifications say "New message" instead of the text.' },
  notification_show_sender: { effect: 'lib/privacy/defaults.ts', what: 'With the text hidden, the alert names who wrote ("Only the name", design 290); the name is written by this device and never sent through a server.' },
  do_not_disturb: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Silences message and payment notifications.' },
  haptics_intensity: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Vibration on send and receive (0 = off).' },
  mechanical_keyboard: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Key click sound while typing.' },

  // Privacy
  privacy_last_seen: { effect: 'lib/hooks/useSettingsEffect.ts', what: 'Sent with every presence heartbeat (hooks/useLedgerChatPresence.ts); the server shows last seen only to whom it allows, reciprocally.' },
  privacy_profile_photo: { effect: 'lib/privacy/visibility.ts', what: 'Who is served your photo by /api/user/profiles and /api/user/profile.' },
  privacy_bio: { effect: 'lib/privacy/visibility.ts', what: 'Who is served your info by /api/user/profile.' },
  privacy_group_invites: { effect: 'lib/privacy/visibility.ts', what: 'Who may add you to a group (/api/user/privacy/invite, checked by the server when someone adds you to a group).' },
  show_read_receipts: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Sends read and view receipts to the people you talk to.' },
  typing_indicators: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Sends and shows "typing…".' },
  link_previews: { effect: 'components/chat/LedgerLinkPreview.tsx', what: 'Off: no link preview is asked of our server and no picture or icon is loaded from the linked site (design 096).' },
  call_data_saver: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'A video call starts in data saver: 360p at 15 fps, 0.5 Mbps (lib/calls/start-prefs.ts).' },
  call_camera_off: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'A video call starts with your camera off; you turn it on in the call.' },
  call_noise_suppression: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'A call starts with noise suppression on the microphone, or without it.' },
  webrtc_ip_masking: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Calls go through the relay only (iceTransportPolicy relay): the other person never sees your IP address.' },
  anti_screenshot: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Covers the conversation whenever the window loses focus or is hidden (app switcher, another window on top).' },
  g8_privacy_shield: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'A stranger\'s first message waits in Requests until you admit them (lib/g8/quarantine.ts).' },
  biometric_lock: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Asks for your PIN before the chat opens, when a PIN is set (lib/auth/pin-lock.ts).' },

  // Disappearing messages
  auto_delete_timer: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Default timer for new chats.' },
  burn_on_read: { effect: 'lib/hooks/useSettingsEffect.ts', what: 'Received messages disappear after being read (MessageBubble reads the flag).' },
  burn_on_read_seconds: { effect: 'lib/hooks/useSettingsEffect.ts', what: 'Seconds before a read message disappears.' },

  // Appearance
  text_size: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Message text size, one 0..4 scale.' },
  font_family: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Message font.' },
  bubble_style: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Bubble shape and material.' },
  chat_theme: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Colour theme of the conversation.' },
  chat_background: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Wallpaper of the conversation.' },
  accent_color: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Accent colour of the chat.' },
  ui_density: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'Chat density (design 228): ui-<value> on <html>; "dense" (Compact) tightens the conversation in app/globals.css.' },
  watermark_enabled: { effect: 'lib/hooks/useSettingsEffect.ts', what: 'Faint watermark behind the conversation (CSS variable).' },
  sticker_effects: { effect: 'components/chat/LedgerSettingsFull.tsx', what: 'Full-screen sticker effects; the synced value is applied to the sticker scene (StickerSceneHost).' },
  high_contrast: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'More contrast (design 232): ld-contrast-more on <html>; app/ledger-ds.css darkens borders and secondary text, not the status colours.' },
  emoji_style: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'Which emoji you see (design 234): data-emoji="app" on <html> puts Twemoji, served from our site, in the --font-emoji slot of app/ledger-tokens.css; the characters sent do not change.' },
  story_archive: { effect: 'components/chat/LedgerUpdatesTab.tsx', what: 'Archived stories (design 154): each device that opens Stories keeps a copy of your stories in IndexedDB and shows it after 24 hours.' },
  language: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'The language chosen on one device is applied on the others; empty = each device keeps its own.' },

  // Composer and assistance
  enter_to_send: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Enter sends; Shift+Enter makes a new line.' },
  tone_translator: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Softens strong language before sending.' },
  smart_macros: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Typing /add sends your wallet address.' },
  scam_shield: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Scam warnings in chats and the check before sending a recovery phrase or private key, on this device.' },

  // Profile
  displayName: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Your name in the chat and on your devices.' },
  username: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Your @handle: set in onboarding, filled from your public profile (chatName) when a device has none.' },
  bio: { effect: 'lib/chat/profileSync.ts', what: 'Your info, published to your public profile.' },
  avatar_url: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Your photo in the chat and on your devices.' },
  zk_handle: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'Your private-wallet tag, restored on every device (zkTag_<account>).' },

  // Payments
  payments_enabled: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Shows the payment button in conversations.' },
  default_token: { effect: 'components/terminal/LedgerChatV2.tsx', what: 'Coin the public tip sheet opens with.' },

  // Sync metadata
  last_synced_at: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'When this copy was last synced: decides which copy is newer.' },
  schema_version: { effect: 'lib/wallet/SettingsEnginePXE.ts', what: 'Version of the stored shape, for migrations.' },
};
