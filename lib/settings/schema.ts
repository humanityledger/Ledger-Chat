/**
 * Ledger settings schema: the typed shape and the defaults.
 *
 * Pure data with no browser imports, so the client engine
 * (lib/wallet/SettingsEnginePXE.ts), device sync and the server route
 * (app/api/chat/settings) all read one list. A key that is not in
 * DEFAULT_PXE_SETTINGS is neither synced between devices nor stored on the
 * server: add new settings here first.
 */

// ───────────────────────────────────────────────────────────────────────────
//  SECTION 1: COMPLETE SETTINGS INTERFACE
// ───────────────────────────────────────────────────────────────────────────

export interface LedgerProtocolSettings {
  // ───────────────────────────────────
  //  NOTIFICATIONS
  // ───────────────────────────────────
  /** Notifications for messages */
  notifications_private: boolean;
  /** Message sound */
  notification_sound: boolean;
  /** Notifications say "New message" instead of the text */
  hide_notification_content?: boolean;
  /** Design 290: with the text hidden, the alert still names who wrote («Only the name»). */
  notification_show_sender?: boolean;
  /** Silences message and payment notifications */
  do_not_disturb?: boolean;
  /** Key click while typing */
  mechanical_keyboard: boolean;
  /** Vibration: 0 off, 1 light, 2 medium, 3 strong */
  haptics_intensity: 0 | 1 | 2 | 3;
  // ───────────────────────────────────
  //  PRIVACY (applied: lib/privacy/visibility.ts, presence, read receipts)
  // ───────────────────────────────────
  /** Who sees your last seen (sent with presence; reciprocal) */
  privacy_last_seen: 'nobody' | 'everybody' | 'contacts';
  /** Who is served your profile photo */
  privacy_profile_photo: 'nobody' | 'everybody' | 'contacts';
  /** Who is served your info (bio) */
  privacy_bio: 'nobody' | 'everybody' | 'contacts';
  /** Who may add you to groups */
  privacy_group_invites: 'nobody' | 'everybody' | 'contacts';
  /** Calls through the relay only, so the other person never sees your IP address */
  webrtc_ip_masking: boolean;
  /** A video call starts in data saver: 360p, 15 fps (lib/calls/start-prefs.ts, design 180) */
  call_data_saver?: boolean;
  /** A video call starts with your camera off */
  call_camera_off?: boolean;
  /** A call starts with noise suppression on the microphone */
  call_noise_suppression?: boolean;
  /** Send read and view receipts */
  show_read_receipts: boolean;
  /** Send and show "typing…" */
  typing_indicators?: boolean;
  /** Ask our server for link previews; their picture and icon load from the linked site (design 096) */
  link_previews?: boolean;
  /** Cover the conversation when the window loses focus */
  anti_screenshot?: boolean;
  /** A stranger's first message waits in Requests (no ring, no notification) */
  g8_privacy_shield?: boolean;
  /** Escudo antiestafas: warn on this device when a chat looks like a known scam, and ask before a recovery phrase or private key is sent (lib/safety) */
  scam_shield?: boolean;
  /** Ask for your PIN before the chat opens, when a PIN is set */
  biometric_lock: boolean;
  // ───────────────────────────────────
  //  DISAPPEARING MESSAGES
  // ───────────────────────────────────
  /** Default timer for new chats */
  auto_delete_timer: 'off' | '1 hour' | '24 hours' | '1 week' | '1 month' | '1 year'; // lib/chat/autoDelete.ts
  /** Received messages disappear after being read */
  burn_on_read: boolean;
  /** Seconds before a read message disappears */
  burn_on_read_seconds: 3 | 10 | 30 | 60;
  /** Per-chat timer shown in the conversation header (read only; not synced) */
  disappearing_messages?: string;
  // ───────────────────────────────────
  //  APPEARANCE
  // ───────────────────────────────────
  /** Base spacing of the chat */
  ui_density: 'relaxed' | 'compact' | 'dense';
  /** Message text size, 0..4 (lib/chat/textSize.ts) */
  text_size: number;
  /** An id from lib/chat/bubbleStyles.ts (BUBBLE_STYLES) */
  bubble_style: string;
  /** Accent colour (hex) */
  accent_color: string;
  /** A wallpaper id from lib/chat/wallpapers.ts; older values resolve through resolveWallpaper() */
  chat_background: string;
  /** Colour theme of the conversation (lib/chat/themes.ts) */
  chat_theme?: string;
  /** Message font (lib/chat/fonts.ts) */
  font_family?: string;
  /** Faint watermark behind the conversation */
  watermark_enabled: boolean;
  /** Full-screen sticker effects */
  sticker_effects?: boolean;
  /** More contrast: darker borders and secondary text (lib/chat/contrast.ts, design 232) */
  high_contrast: boolean;
  /** Which emoji you see: the device's own or Twemoji, the same on every device (lib/chat/emoji-style.ts, design 234) */
  emoji_style: 'system' | 'app';
  // ───────────────────────────────────
  //  STORIES
  // ───────────────────────────────────
  /** Keep a copy of your own stories on each device that opens Stories (lib/chat/story-archive.ts, design 154) */
  story_archive: boolean;
  // ───────────────────────────────────
  //  LANGUAGE
  // ───────────────────────────────────
  /**
   * The language chosen for this account (components/i18n/LanguagePicker), carried to the other
   * devices. '' = never chosen: each device keeps its own (6 Dec 2026: the old default 'en' was
   * imposed on every load from the server, switching people who browse in Spanish back to English).
   */
  language: '' | 'en' | 'es' | 'ru' | 'de' | 'zh';
  // ───────────────────────────────────
  //  COMPOSER
  // ───────────────────────────────────
  /** Enter sends; Shift+Enter makes a new line */
  enter_to_send?: boolean;
  /** Soften strong language before sending */
  tone_translator: boolean;
  /** /add sends your wallet address */
  smart_macros: boolean;
  // ───────────────────────────────────
  //  PROFILE
  // ───────────────────────────────────
  /** Your name */
  displayName: string;
  /** Your @handle as set in onboarding or mirrored from your public profile (chatName) */
  username: string;
  /** Your info */
  bio: string;
  /** Your photo (data URL or an uploaded path) */
  avatar_url: string;
  /** Your private-wallet tag */
  zk_handle?: string;
  // ───────────────────────────────────
  //  PAYMENTS
  // ───────────────────────────────────
  /** Payment button in conversations */
  payments_enabled?: boolean;
  /** Coin the public tip sheet opens with */
  default_token?: string;
  // ───────────────────────────────────
  //  SYNC METADATA
  // ───────────────────────────────────
  /** Epoch ms of the last settings sync: decides which copy is newer */
  last_synced_at: number;
  /** Version of the stored shape, for migrations */
  schema_version: number;
}


// ───────────────────────────────────────────────────────────────────────────
//  SECTION 2: DEFAULT SETTINGS MATRIX
// ───────────────────────────────────────────────────────────────────────────

export const DEFAULT_PXE_SETTINGS: LedgerProtocolSettings = {
  // Notifications
  notifications_private: true,
  notification_sound: true,
  hide_notification_content: true,
  notification_show_sender: false,
  do_not_disturb: false,
  mechanical_keyboard: false,
  haptics_intensity: 1,
  // Privacy
  privacy_last_seen: 'contacts',
  privacy_profile_photo: 'contacts',
  privacy_bio: 'everybody',
  privacy_group_invites: 'contacts',
  webrtc_ip_masking: true,
  call_data_saver: false,
  call_camera_off: false,
  call_noise_suppression: true,
  show_read_receipts: true,
  typing_indicators: true,
  link_previews: true,
  anti_screenshot: false,
  g8_privacy_shield: false,
  scam_shield: true,
  biometric_lock: false,
  // Disappearing messages
  auto_delete_timer: 'off',
  burn_on_read: false,
  burn_on_read_seconds: 10,
  // Appearance
  ui_density: 'compact',
  text_size: 2,
  bubble_style: 'default',
  accent_color: '#626554',
  chat_background: 'default',
  chat_theme: 'default',
  font_family: 'geist',
  watermark_enabled: false,
  sticker_effects: false,
  high_contrast: false,
  // Emoji: the device's own until you choose Twemoji (design 234)
  emoji_style: 'system',
  // Stories: off until you turn it on (design 154)
  story_archive: false,
  // Language: '' = never chosen, each device keeps its own
  language: '',
  // Composer
  enter_to_send: true,
  tone_translator: false,
  smart_macros: true,
  // Profile
  displayName: '',
  username: '',
  bio: '',
  avatar_url: '',
  zk_handle: '',
  // Payments
  payments_enabled: true,
  default_token: 'ETH',
  // Sync metadata
  last_synced_at: 0,
  schema_version: 4,
};

/** Every key the server keeps for an account (derived, never hand-listed). */
export const SYNCED_SETTING_KEYS: ReadonlySet<string> = new Set(Object.keys(DEFAULT_PXE_SETTINGS));
