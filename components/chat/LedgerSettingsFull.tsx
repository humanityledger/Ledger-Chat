'use client';
import { AgentsSettingsPanel } from '@/components/agents/AgentsSettingsPanel';
import { pinLockEnabled } from '@/lib/auth/pin-lock';
import { FEE_PRIVACY } from '@/lib/landing/content';
import { alertShows } from '@/lib/privacy/defaults';
import { setLinkPreviewsEnabled } from '@/lib/chat/link-previews';
import { HistoryBackupSheet } from '@/components/chat/settings/HistoryBackupSheet';
import { NodeChoiceSheet } from '@/components/chat/settings/NodeChoiceSheet';
import { RelaySheet } from '@/components/chat/settings/RelaySheet';
import { relayEnabled } from '@/lib/relay/relays';
import { PaymentsSettingsSheet } from '@/components/chat/settings/PaymentsSettingsSheet';
import { PublicTipTokenPicker } from '@/components/chat/settings/PublicTipTokenPicker';
import { MemoryDiagnostics } from '@/components/chat/settings/MemoryDiagnostics';
import { DataUsageCard } from '@/components/chat/settings/DataUsageCard';
import { MessagingStatusPanel } from '@/components/chat/settings/MessagingStatusPanel';
import { MutedChatsSheet } from '@/components/chat/settings/MutedChatsSheet';
import { NotificationExceptionsSheet } from '@/components/chat/settings/NotificationExceptionsSheet';
import { AccessibilityPanel } from '@/components/chat/settings/AccessibilityPanel';
import { EmojiStylePanel } from '@/components/chat/settings/EmojiStylePanel';
import { emojiStyleOf } from '@/lib/chat/emoji-style';
import { AboutPanel } from '@/components/chat/settings/AboutPanel';
import { HelpArticlesPanel } from '@/components/chat/settings/HelpArticlesPanel';
import { HumanVerificationCenter } from '@/components/g8/HumanVerificationCenter';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Ban,
  ArrowLeft, Lock, Shield, ShieldAlert, Eye, Bell, Database, Palette, Key, Trash2, UserX, X,
  ChevronRight, User, Wallet, Copy, Check, LogOut, Camera, Phone,
  MessageSquare, Volume2, Vibrate, Moon, Globe, Download, ShieldCheck,
  Fingerprint, Zap, RefreshCw, AlertTriangle, Smartphone, Monitor,
  QrCode, Link, Unlink, Sun, Sliders, HardDrive, Archive, Clock,
  Mic, Video, VideoOff, WifiOff, BellOff, BellRing, EyeOff, FileText, Star, Hash,
  ChevronDown, Info, Send, ArrowDownToLine, ArrowUpFromLine, Cpu, ChevronLeft, BadgeCheck, Bot, Activity, BookOpen, LifeBuoy,
  Pencil, History, Gamepad2, Smile, Server,
} from 'lucide-react';
import { IdentitySettingsPanel, IdentitySummary } from '@/components/personhood/IdentitySettingsPanel';
import { GoldTick, GoldTickFor } from '@/components/personhood/GoldTick';
import { type SettingsGlyphName as MedallionGlyph } from '@/components/settings/Medallion';
type SettingsGlyphName = MedallionGlyph | 'agent' | 'status' | 'guides' | 'support' | 'about';
import { useVerifiedName } from '@/lib/personhood/verified-names';
import { useAccount, useBalance, useDisconnect, useSignMessage } from 'wagmi';
import { toast } from 'sonner';
import { useLedgerSettings } from '@/lib/hooks/useLedgerSettings';
import { usePushNotifications } from '@/lib/push/usePushNotifications';
import { PUSH_DEVICE_COPY, isAppleMobile, needsHomeScreenForPush, pushDeviceState } from '@/lib/push/pushStatus';
import { completeSessionHandshake } from '@/lib/scan/sessionHandshake';

import { ZkPrivacyScore } from '@/components/zk/ZkPrivacyScore';
import { PrivateWalletStatus } from '@/components/zk/PrivateWalletStatus';
import { PaymentsAvailability } from '@/components/beta/PaymentsAvailability';
import { BetaMembership } from '@/components/beta/BetaMembership';
import { PaymentHistory } from '@/components/settings/PaymentHistory';
import { PRIVATE_ASSET } from '@/lib/payments/private-asset';
import { chatTextPx, textSizeLevel, textSizeName, TEXT_SIZE_NAMES, TEXT_SIZE_PX, DEFAULT_TEXT_SIZE_LEVEL } from '@/lib/chat/textSize';
import { useSystemSignOut } from '@/hooks/useSystemSignOut';
import { DeleteAccountSheet } from '@/components/settings/DeleteAccountSheet';
import { exportableLocalStorage } from '@/lib/settings/exportSafety';
import { wipeLocalChatData } from '@/lib/settings/localWipe';
import { loadBlockList } from '@/lib/chat/blockList';
import { applyPeerBlock } from '@/lib/chat/blockActions';
import { CHAT_FONTS, resolveChatFont } from '@/lib/chat/fonts';
import { AUTO_DELETE_OPTIONS } from '@/lib/chat/autoDelete';
import { copyText } from '@/lib/ui/copyText';
import { measureStorage, purgeCachedMedia, purgeProverCrs, purgeOfflineCaches, formatBytes, type StorageUsage } from '@/lib/storage/usage';
import { downscaleAvatar, pushPublicProfile } from '@/lib/chat/profileSync';
import { GiftShelf } from '@/components/gifts/GiftShelf';
import { PLAY_HREF, ThemePickerSheet, type AppearanceTab } from './ThemePickerSheet';
import { CHAT_DENSITIES, chatDensityOf } from '@/lib/chat/density';
import { LanguagePicker } from '@/components/i18n/LanguagePicker';
import { findChatTheme } from '@/lib/chat/themes';
import { resolveWallpaper } from '@/lib/chat/wallpapers';
import { BUBBLE_STYLES } from '@/lib/chat/bubbleStyles';
import { setStickerEffectsEnabled, stickerEffectsEnabled } from './StickerSceneHost';
import { LinkedDevicesPanel } from '@/components/link/LinkedDevicesPanel';
import { LastAccessPanel } from '@/components/link/LastAccessPanel';
import { ServerSeesPanel } from '@/components/chat/settings/ServerSeesPanel';
import { ProfileHeaderCard, ProfilePanel, ProfileSharePanel, UsernameEditor } from './profile/ProfileShare';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';
import { AVATAR_RADIUS, UserAvatar } from '@/components/chat/UserAvatar';

function downloadSettingsBackup(): void {
  const data = exportableLocalStorage();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `ledger-settings-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface LedgerSettingsFullProps {
  myAddress: string;
  myName?: string;
  onClose: () => void;
}

// ─── Switch: the same one as the call settings sheet in the chat ────────────────
const Toggle = ({ value, onChange, disabled = false, label }: { value: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label?: string }) => (
  <button
    type="button"
    role="switch"
    aria-checked={value}
    aria-label={label}
    disabled={disabled}
    onClick={(e) => {
      e.stopPropagation();
      onChange?.(!value);
    }}
    // The design standard's switch (ld-switch, docs/design/NORMA.md §4). icon-btn: exempt from the
    // 44 px minimum height for buttons on mobile (globals.css); the whole row is the touch target.
    className={`icon-btn ld-switch ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
  >
    <span className="icon-btn ld-switch__knob" aria-hidden="true" />
  </button>
);

// ─── Setting row: icon tile, title, one line of help (as in the chat's call settings) ──
const Row = ({
  icon, label, sublabel, value, onTap, danger = false,
  toggle, onToggle, badge, disabled = false
}: {
  icon?: React.ReactNode; label: string; sublabel?: string; value?: string;
  onTap?: () => void; danger?: boolean; toggle?: boolean;
  onToggle?: (v: boolean) => void; badge?: string; disabled?: boolean;
}) => {
  const hasToggle = onToggle !== undefined && toggle !== undefined;

  return (
    <div
      role={onTap ? 'button' : undefined}
      tabIndex={onTap && !disabled ? 0 : undefined}
      onClick={() => {
        if (disabled) return;
        if (onTap) onTap();
        else if (hasToggle) onToggle(!toggle);
      }}
      onKeyDown={(e) => {
        if (!disabled && onTap && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onTap();
        }
      }}
      // ld-row (docs/design/NORMA.md §4): 56 px minimum, hairline between rows, a 40 px icon tile.
      style={{ paddingLeft: 0, paddingRight: 0 }}
      className={`ld-row select-none ${
        disabled ? 'opacity-40 cursor-not-allowed' : (onTap || hasToggle) ? 'hover:opacity-90 active:opacity-80 cursor-pointer' : 'cursor-default'
      }`}
    >
      {icon && (
        <span className="ld-row__icon" aria-hidden="true" style={{ color: danger ? 'var(--ld-danger)' : 'var(--ld-ink)' }}>
          {icon}
        </span>
      )}
      <div className="ld-row__text pr-2">
        <p className="ld-body" style={{ fontWeight: 500, color: danger ? 'var(--ld-danger)' : 'var(--ld-ink)' }}>{label}</p>
        {sublabel && <p className="ld-small" style={{ marginTop: 1 }}>{sublabel}</p>}
      </div>
      {/* Design 233 (text at 200 %): the value wraps inside its half of the row instead of being cut. */}
      <div className="flex items-center gap-2 shrink-0 max-w-[45%]">
        {badge && (
          <span className="bg-[var(--ld-ink)] text-white text-[12.5px] font-semibold px-1.5 py-0.5 rounded-full min-w-[20px] text-center tabular-nums">
            {badge}
          </span>
        )}
        {value && <span className="ld-meta min-w-0 text-right [overflow-wrap:anywhere]">{value}</span>}
        {hasToggle ? (
          <Toggle value={toggle} onChange={onToggle} disabled={disabled} label={label} />
        ) : onTap ? (
          <ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
        ) : null}
      </div>
    </div>
  );
};


// ─── Settings Group ───────────────────────────────────────────────────────────
const Group = ({ title, footer, children }: {
  title?: string; footer?: string; children: React.ReactNode;
}) => (
  <div className="mb-5">
    {title && (
      <p className="ld-label px-1 !mb-2">
        {title}
      </p>
    )}
    {/* px-4: the card keeps its inner margin for the pickers and notes that sit between rows;
        Row drops its own side padding to match (one 16 px margin either way). */}
    <div className="ld-card px-4">
      {children}
    </div>
    {footer && (
      <p className="ld-small px-1 !mt-2">{footer}</p>
    )}
  </div>
);

// Settings sections as design 199 draws them (docs/design/INTEGRATION_MAP.md): plain cards of rows
// with a 40 px icon tile, no group labels. Every section the app had is still here (NORMA §1.6):
// the titles stay as keys and for screen readers. "Help and service status" opens /status.
type SettingsItem = { id: string; label: string; sublabel?: string; glyph: SettingsGlyphName; href?: string };
const SETTINGS_SECTIONS: { title: string; items: SettingsItem[] }[] = [
  {
    title: 'Account',
    items: [
      { id: 'profile', label: 'Profile and devices', sublabel: 'Name, photo, username, linked devices', glyph: 'profile' as SettingsGlyphName },
      { id: 'identity', label: 'Verified identity', sublabel: 'ZKPassport: one person, one account', glyph: 'identity' as SettingsGlyphName },
      { id: 'security', label: 'Security', sublabel: pinLockEnabled() ? 'PIN lock, encryption, IP hiding' : 'Encryption, IP hiding', glyph: 'security' as SettingsGlyphName },
      { id: 'privacy', label: 'Privacy', sublabel: 'Last seen, read receipts, disappearing messages', glyph: 'privacy' as SettingsGlyphName },
      // Agents that message their owner here (docs/design/AGENT_BRIDGE.md, packages/ledgerchat-agent).
      { id: 'agents', label: 'Ledger Agent', sublabel: 'Give tasks to Claude on your computer', glyph: 'agent' as SettingsGlyphName },
      { id: 'help', label: 'Help and service status', glyph: 'status' as SettingsGlyphName, href: '/status' },
      // Design 288 (23 Dec 2026): short articles inside the app, read with no request (lib/help/articles.ts).
      { id: 'guides', label: 'Help articles', sublabel: 'What to do when messages or alerts do not arrive', glyph: 'guides' as SettingsGlyphName },
      // Tickets with Ledger Chat: abuse, a child at risk, account, payments, appeals (16 Dec 2026, app/support).
      { id: 'support', label: 'Support and reports', sublabel: 'Write to Ledger Chat and follow your reports', glyph: 'support' as SettingsGlyphName, href: '/support' },
    ],
  },
  {
    title: 'Messages',
    items: [
      { id: 'chat', label: 'Chat appearance', sublabel: 'Theme, wallpaper, text size, bubbles', glyph: 'chat' as SettingsGlyphName },
      { id: 'notifications', label: 'Notifications', sublabel: 'Sounds, vibration, alerts', glyph: 'notifications' as SettingsGlyphName },
      { id: 'calls', label: 'Calls', sublabel: 'Hide my IP address, video, vibration', glyph: 'calls' as SettingsGlyphName },
      { id: 'storage', label: 'Storage and data', sublabel: 'Cache, media, settings export', glyph: 'storage' as SettingsGlyphName },
    ],
  },
  {
    title: 'Payments',
    items: [
      { id: 'payments', label: 'Payments', sublabel: 'Aztec private wallet (Alpha), payment options', glyph: 'payments' as SettingsGlyphName },
    ],
  },
  {
    title: 'About',
    items: [
      // Design 223: the build that is running, terms, privacy, source, licences and the audit as it is.
      { id: 'about', label: 'About Ledger Chat', sublabel: 'Version, terms, source code', glyph: 'about' as SettingsGlyphName },
    ],
  },
];

/** The line icon for each section, on the ld-row icon tile. Gold only for the verified identity. */
const SECTION_ICON: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; style?: React.CSSProperties; 'aria-hidden'?: boolean }>> = {
  profile: User, identity: BadgeCheck, security: Lock, privacy: Shield, about: Info,
  agent: Bot, status: Activity, guides: BookOpen, support: LifeBuoy,
  chat: Palette, notifications: Bell, calls: Phone, storage: Database, payments: Wallet,
};

// Profile screens opened from the card at the top of Settings (not listed as sections).
const PROFILE_TABS: Record<string, string> = { profile: 'Profile', username: 'Username', share: 'QR code or link' };

const BlockListModal: React.FC<{ onClose: () => void; account: string }> = ({ onClose, account }) => {
  const tr = useT();
  const [blocked, setBlocked] = useState<string[] | null>(null);
  useEffect(() => {
    // Same list the chat enforces (vault `ledger_blocked`).
    let alive = true;
    loadBlockList().then(list => { if (alive) setBlocked(list); }).catch(() => { if (alive) setBlocked([]); });
    return () => { alive = false; };
  }, []);
  const unblock = (addr: string) => {
    const updated = (blocked || []).filter(a => a !== addr);
    setBlocked(updated);
    // Same four layers as blocking: vault, device sync, XMTP consent, server.
    applyPeerBlock(addr, false, { account }).then(() => toast.success(tr("Unblocked"))).catch(() => toast.error(tr("Could not unblock. Try again.")));
  };
  // Design 206 (14 Dec 2026): one row per blocked account, Unblock beside it, and what blocking does.
  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="blocked-list">
      <div className="flex items-center justify-between">
        <h3 className="ld-title">{tr("Blocked")}</h3>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} /></button>
      </div>
      {blocked === null ? (
        <p className="ld-meta text-center py-8" role="status">{tr("Loading…")}</p>
      ) : blocked.length === 0 ? (
        <div className="py-8 flex flex-col items-center gap-2 text-center">
          <Shield size={32} className="text-[var(--ld-text-3)]" aria-hidden="true" />
          <p className="ld-title">{tr("No blocked addresses")}</p>
          <p className="ld-meta max-w-[300px]">{tr("Block someone from their chat info.")}</p>
        </div>
      ) : (
        <ul className="ld-card list-none m-0 p-0 max-h-[360px] overflow-y-auto">
          {blocked.map(addr => (
            <li key={addr} className="ld-row">
              <span className="ld-row__icon"><UserAvatar address={addr} size={40} /></span>
              <span className="ld-row__text">
                <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500 }} title={addr}>
                  <span className="truncate tabular-nums">{addr.length > 16 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr}</span>
                  <GoldTickFor address={addr} size={14} />
                </span>
              </span>
              <button type="button" onClick={() => unblock(addr)} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto' }}>{tr("Unblock")}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Ban size={16} aria-hidden="true" /></span>
        <span>{tr("People you block cannot write to you or call you. They are not told.")}</span>
      </div>
    </div>
  );
};

// ─── Modal Subcomponents (Extracting out of render to adhere to React Hook Rules) ─────
const CustomRpcModalContent: React.FC<{
  currentRpc: string;
  onSave: (url: string) => void;
  onClose: () => void;
}> = ({ currentRpc, onSave, onClose }) => {
  const tr = useT();
  const [rpcVal, setRpcVal] = useState(currentRpc || '');
  const [rpcErr, setRpcErr] = useState<string | null>(null);

  return (
    <div className="px-6 pb-6">
      <h3 className="text-[20px] font-semibold text-[#141900] mb-5">{tr("Custom RPC URL")}</h3>
      <p className="text-[13px] text-[#626554] mb-4 leading-relaxed">{tr("Use your own Ethereum RPC provider for transactions and contract interactions.")}</p>
      <input
        type="url"
        value={rpcVal}
        onChange={e => { setRpcVal(e.target.value); setRpcErr(null); }}
        placeholder={tr("https://mainnet.infura.io/v3/your-key")}
        className={`w-full lg-card rounded-2xl px-4 py-4 text-[14px] tabular-nums text-[#141900] outline-none focus:ring-2 mb-1 ${rpcErr ? 'ring-2 ring-red-400 focus:ring-red-400' : 'focus:ring-black/30'}`}
      />
      {rpcErr && <p className="text-[12px] text-[#c0362c] mb-3 px-1">{rpcErr}</p>}
      <div className="flex gap-3 mt-4">
        <button
          type="button"
          onClick={() => { setRpcVal(''); onSave(''); onClose(); toast.success(tr("Restored default RPC")); }}
          className="flex-1 py-4 border border-[#e8e8e6] rounded-2xl text-[#626554] font-semibold text-[15px]"
        >
          {tr("Reset to Default")}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!rpcVal) { onSave(''); onClose(); toast.success(tr("Restored default RPC")); return; }
            try {
              const u = new URL(rpcVal);
              if (u.protocol !== 'https:' && u.protocol !== 'http:') { setRpcErr('Only https:// and http:// URLs are allowed.'); return; }
              if (!u.hostname.includes('.') || u.hostname === 'localhost') { setRpcErr('Local network URLs are not allowed.'); return; }
            } catch { setRpcErr('Please enter a valid URL.'); return; }
            onSave(rpcVal.slice(0, 512));
            onClose();
            toast.success(tr("RPC URL saved"));
          }}
          className="flex-1 py-4 bg-[#141900] lg-ink rounded-2xl text-white font-semibold text-[15px]"
        >
          {tr("Save")}
        </button>
      </div>
    </div>
  );
};

const NukeModalContent: React.FC<{
  onClose: () => void;
  onConfirm: () => Promise<void>;
}> = ({ onClose, onConfirm }) => {
  const tr = useT();
  const [nukeConfirm, setNukeConfirm] = useState('');
  const [working, setWorking] = useState(false);
  const confirmed = nukeConfirm.trim().toUpperCase() === 'DELETE' && !working;

  return (
    <div className="px-6 pb-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center">
          <AlertTriangle size={22} className="text-[#c0362c]" />
        </div>
        <div>
          <h3 className="text-[18px] font-semibold text-[#141900]">{tr("Delete all data")}</h3>
          <p className="text-[13px] text-[#c0362c] font-semibold">{tr("This cannot be undone")}</p>
        </div>
      </div>
      <p className="text-[14px] text-[#626554] mb-5 leading-relaxed">
        {tr("Erases what Ledger Chat keeps on this device: cached messages, contacts, blocked list, notes, saved files and settings, and signs you out. Your messages stay in your encrypted inbox and come back when you sign in again. Your wallet and funds are not touched.")}
      </p>
      <p className="text-[13px] text-[#292E17] mb-2 font-semibold">{tr("Type {0} to confirm:", { 0: <span className="font-semibold text-red-600">{tr("DELETE")}</span> })}</p>
      <input
        type="text"
        value={nukeConfirm}
        onChange={e => setNukeConfirm(e.target.value)}
        placeholder={tr("DELETE")}
        className="w-full lg-card rounded-2xl px-4 py-3 text-[15px] tabular-nums font-semibold text-[#141900] outline-none focus:ring-2 focus:ring-red-400 mb-4"
        autoCapitalize="characters"
      />
      <button
        type="button"
        disabled={!confirmed}
        onClick={async () => {
          setWorking(true);
          try { await onConfirm(); } catch { setWorking(false); toast.error(tr("Could not delete everything. Try again.")); }
        }}
        className={`w-full py-4 rounded-2xl text-white font-semibold text-[16px] transition-opacity ${confirmed ? 'bg-[#c0362c]' : 'bg-[#c0362c] opacity-30 cursor-not-allowed'}`}
      >
        {working ? tr("Deleting…") : tr("Delete everything")}
      </button>
      <button type="button" onClick={onClose} className="w-full py-3 mt-2 text-[#626554] font-semibold text-[16px]">
        {tr("Cancel")}
      </button>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
export const LedgerSettingsFull: React.FC<LedgerSettingsFullProps> = ({ myAddress, myName, onClose }) => {
  const tr = useT();
  // No money in the Android app (lib/platform/play-edition.ts).
  const inPlayApp = usePlayEdition();
  // The Android app has no Payments, and the status of the service is a page of the site (lib/platform/play-edition.ts).
  const sections = inPlayApp ? SETTINGS_SECTIONS.filter((x) => x.title !== 'Payments').map((x) => ({ ...x, items: x.items.filter((i) => i.id !== 'help') })) : SETTINGS_SECTIONS;
  const { connector, address, chain } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { disconnect } = useDisconnect();
  const { data: balance } = useBalance({ address: (address || myAddress) as `0x${string}` });
  const { settings, updateSetting, isLoaded: settingsLoaded } = useLedgerSettings(myAddress);
  const push = usePushNotifications(myAddress);
  const [storageUsage, setStorageUsage] = useState<StorageUsage | null>(null);
  const [storageTick, setStorageTick] = useState(0);

  const [activeTab, setActiveTab] = useState<string>('home');
  // Storage numbers are measured off the render path, when the Storage screen or media sheet opens.
  useEffect(() => {
    let alive = true;
    if (activeTab !== 'storage') return;
    measureStorage().then(u => { if (alive) setStorageUsage(u); }).catch(() => {});
    return () => { alive = false; };
  }, [storageTick, activeTab]);
  // Two panes (list and section side by side, as Signal Desktop) only when the Settings panel
  // itself is wide enough, measured on the panel, not on the viewport (18 November 2026). On
  // phones whose browser reports a desktop-sized viewport (Chrome's "Desktop site", Safari's
  // "Request Desktop Website", a large Android in landscape) the md: breakpoint showed the
  // desktop layout squeezed into the phone, and tapping a section seemed to do nothing.
  // A touch screen below 1024 px always gets one screen at a time.
  const rootRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  // On a phone the panel is pinned to the screen itself (position: fixed), not to the chat's
  // container: on phones that container can be wider than the screen (the list and the chat side
  // by side, one of them off screen), so the panel measured itself as wide, opened the section in
  // a right-hand pane outside the screen, and a tapped section seemed to do nothing (18 November
  // 2026, Safari and Chrome on phones). The width that counts is what is visible.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;
    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
    const update = () => {
      const screenW = Math.min(window.innerWidth || Infinity, window.visualViewport?.width || Infinity, document.documentElement.clientWidth || Infinity);
      const w = Math.min(el.clientWidth, screenW);
      setPhone(coarse && screenW < 1024);
      setWide(w >= 768 && !(coarse && screenW < 1024));
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('orientationchange', update);
    window.addEventListener('resize', update);
    return () => { ro?.disconnect(); window.removeEventListener('orientationchange', update); window.removeEventListener('resize', update); };
  }, []);
  // Wide: start on Profile, as Signal does. Narrow: the list first.
  useEffect(() => {
    if (wide) setActiveTab((t) => (t === 'home' ? 'profile' : t));
  }, [wide]);
  // Opening a section moves focus to its heading; on one screen at a time, Escape goes back to the list.
  const sectionTitleRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (activeTab !== 'home') sectionTitleRef.current?.focus({ preventScroll: true });
  }, [activeTab]);
  useEffect(() => {
    if (wide || activeTab === 'home') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setActiveTab('home'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wide, activeTab]);
  const [modal, setModal] = useState<string | null>(null);
  // The Appearance studio (theme, wallpaper, bubbles), opened on one of its tabs.
  const [studio, setStudio] = useState<AppearanceTab | null>(null);
  // Full-chat sticker moments, per device (components/chat/StickerSceneHost.tsx).
  const [stickerFx, setStickerFx] = useState(false);
  useEffect(() => {
    const synced = (settings as any)?.sticker_effects;
    if (settingsLoaded && typeof synced === 'boolean') {
      setStickerFx(synced);
      setStickerEffectsEnabled(synced);
    } else {
      setStickerFx(stickerEffectsEnabled());
    }
  }, [settingsLoaded, (settings as any)?.sticker_effects]);
  const [copied, setCopied] = useState(false);
  // ── Profile Photo ──────────────────────────────────────────────────────────
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const avatarFileRef = useRef<HTMLInputElement>(null);

  // Profile changes are applied locally at once, synced to your other devices
  // through the settings engine, and published so the people you chat with
  // see them. A failed publish is reported, not hidden.
  const publishProfile = useCallback(async (patch: { displayName?: string; bio?: string; avatarUrl?: string }, okMsg: string) => {
    const r = await pushPublicProfile(myAddress, patch);
    if (r.ok) {
      toast.success(tr(okMsg));
      return r.avatarUrl;
    }
    if (r.error === 'offline') toast.message(tr("{okMsg} on this device. It will be shared once you are back online.", { okMsg }));
    else toast.error(tr("Saved on this device, but others cannot see it yet: {error}", { error: r.error }));
    return undefined;
  }, [myAddress]);

  const handleAvatarChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error(tr("Choose an image file.")); return; }
    if (file.size > 15 * 1024 * 1024) { toast.error(tr("Photo must be under 15 MB")); return; }
    let dataUrl: string;
    try { dataUrl = await downscaleAvatar(file); } catch (err: any) { toast.error(err?.message || tr("Could not open that photo.")); return; }
    setAvatarUrl(dataUrl);
    try { localStorage.setItem('ledger_avatar', dataUrl); } catch {}
    try { updateSetting('avatar_url', dataUrl); } catch {}
    window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: dataUrl } }));
    const storedUrl = await publishProfile({ avatarUrl: dataUrl }, 'Profile photo updated');
    if (storedUrl && storedUrl !== dataUrl) {
      setAvatarUrl(storedUrl);
      try { localStorage.setItem('ledger_avatar', storedUrl); } catch {}
      try { updateSetting('avatar_url', storedUrl); } catch {}
      window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: storedUrl } }));
    }
  }, [publishProfile, updateSetting]);

  const removeAvatar = useCallback(async () => {
    setAvatarUrl('');
    try { localStorage.removeItem('ledger_avatar'); } catch {}
    try { updateSetting('avatar_url', ''); } catch {}
    window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: '' } }));
    await publishProfile({ avatarUrl: '' }, 'Profile photo removed');
  }, [publishProfile, updateSetting]);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [editingBio, setEditingBio] = useState(false);


  const [currentZkTag, setCurrentZkTag] = useState(() => {
    // zk handle stored locally (not on-chain); resolveZkTag removed — read direct from localStorage
    try { return localStorage.getItem(`zkTag_${myAddress}`) || `zk:${myAddress.slice(2, 8).toLowerCase()}`; } catch { return ''; }
  });
  const [editingZkTag, setEditingZkTag] = useState(false);
  const [newZkTag, setNewZkTag] = useState('');

  // Load saved profile info
  useEffect(() => {
    // The settings engine is the synced source; localStorage covers older builds.
    try {
      setDisplayName((settings as any)?.displayName || localStorage.getItem('ledger_displayName') || myName || '');
      setBio((settings as any)?.bio ?? localStorage.getItem('ledger_bio') ?? '');
      const syncedAvatar = (settings as any)?.avatar_url;
      const storedAvatar = localStorage.getItem('ledger_avatar') || '';
      const resolvedAvatar = settingsLoaded && syncedAvatar !== undefined ? syncedAvatar : (syncedAvatar || storedAvatar);
      setAvatarUrl(resolvedAvatar);
      if (settingsLoaded && typeof syncedAvatar === 'string' && syncedAvatar !== storedAvatar) {
        if (syncedAvatar) localStorage.setItem('ledger_avatar', syncedAvatar);
        else localStorage.removeItem('ledger_avatar');
        window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: syncedAvatar } }));
      }
      const syncedZk = (settings as any)?.zk_handle;
      if (settingsLoaded && typeof syncedZk === 'string' && syncedZk) {
        setCurrentZkTag(syncedZk);
        try { localStorage.setItem(`zkTag_${myAddress}`, syncedZk); } catch {}
      }
    } catch {}
  }, [myAddress, myName, settingsLoaded, (settings as any)?.displayName, (settings as any)?.bio, (settings as any)?.avatar_url, (settings as any)?.zk_handle]);

  const saveDisplayName = useCallback(async () => {
    const name = displayName.trim().slice(0, 50);
    setDisplayName(name);
    setEditingName(false);
    try { localStorage.setItem('ledger_displayName', name); } catch {}
    try { updateSetting('displayName', name); } catch {}
    window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { displayName: name } }));
    await publishProfile({ displayName: name }, 'Display name saved');
  }, [displayName, publishProfile, updateSetting]);

  const saveBio = useCallback(async () => {
    const text = bio.trim().slice(0, 250);
    setBio(text);
    setEditingBio(false);
    try { localStorage.setItem('ledger_bio', text); } catch {}
    try { updateSetting('bio', text); } catch {}
    await publishProfile({ bio: text }, 'Bio saved');
  }, [bio, publishProfile, updateSetting]);

  const copyAddress = useCallback(() => {
    void copyText(myAddress).then(ok => { if (!ok) toast.error(tr("Could not copy. Select and copy it manually.")); });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success(tr("Address copied"));
  }, [myAddress]);

  // Full sign-out: ends the server session (httpOnly cookies included),
  // disconnects the wallet and locks the vault. Asked for in a sheet, not a
  // blocking browser dialog.
  const { nuclearDisconnect } = useSystemSignOut();
  const [signingOut, setSigningOut] = useState(false);
  const [recordPass, setRecordPass] = useState('');
  const handleSignOut = useCallback(() => setModal('signout'), []);
  const confirmSignOut = useCallback(async () => {
    setSigningOut(true);
    try { await nuclearDisconnect(); } catch { setSigningOut(false); toast.error(tr("Failed to sign out")); }
  }, [nuclearDisconnect]);

  const deleteAllData = useCallback(async () => {
    await wipeLocalChatData(myAddress);
    toast.success(tr("Local data deleted. Signing you out…"));
    await nuclearDisconnect();
  }, [myAddress, nuclearDisconnect]);

  const purgeCache = useCallback(async () => {
    // What is cache: the offline app files, prover parameters, the local copy of messages (they come
    // back from the encrypted inbox), cached images and list caches. Never the message database or
    // the private wallet: those are your keys and history, not cache.
    const before = (await measureStorage().catch(() => null))?.originBytes ?? null;
    let count = 0;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (
        k?.startsWith('ledger_cache_') || 
        k?.startsWith('ledger_msg_cache_') || 
        k?.startsWith('ledger_chat_history_')
      ) {
        localStorage.removeItem(k); count++;
      }
    }
    
    // Prover reference strings (~33 MB, re-downloaded on the next private payment).
    await purgeProverCrs().catch(() => 0);
    // Offline app files (Cache Storage); the service worker fetches the shell again.
    count += await purgeOfflineCaches().catch(() => 0);
    // Cached photos and previews kept as data: URLs.
    count += purgeCachedMedia();

    // Clear IndexedDB for messages (they re-sync from the encrypted inbox)
    let clearedDb = false;
    try {
        const { chatDB } = await import('@/lib/chat/indexeddb');
        await chatDB.clearAll();
        clearedDb = true;
    } catch(e) {}

    setStorageTick(t => t + 1);
    const after = (await measureStorage().catch(() => null))?.originBytes ?? null;
    const freed = before != null && after != null ? Math.max(0, before - after) : null;
    if (freed != null) {
      const f = formatBytes(freed);
      toast.success(tr("Cache cleared: {value} {unit} freed. Reloading…", { value: f.value, unit: f.unit }));
    } else {
      toast.success(clearedDb ? tr("Message cache cleared. Reloading…") : (count === 1 ? tr("Cleared 1 cached item") : tr("Cleared {count} cached items", { count })));
    }
    setModal(null);
    setTimeout(() => window.location.reload(), 1000);
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (!('Notification' in window)) { toast.error(tr("Notifications not supported")); return; }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      toast.success(tr("Notifications enabled"));
      updateSetting('notifications_private', true);
    } else {
      toast.error(tr("Notifications are blocked. Check your browser settings."));
    }
  }, [updateSetting]);

  const shortAddr = (addr: string) =>
    addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';

  // Signing in on another device needs no secret, so the QR code is only a
  // convenient way to open the sign in page there.
  const walletAddrForDevices = (myAddress || address || '') as string;
  // 29 Nov 2026: a person verified with ZKPassport is named as their document says (given name +
  // surname initial, set by the server), with the gold tick. That name cannot be edited, here or anywhere.
  const myVerified = useVerifiedName(walletAddrForDevices);
  const nameLocked = myVerified.verified && !!myVerified.name;
  useEffect(() => {
    if (!nameLocked || !myVerified.name || displayName === myVerified.name) return;
    // Publish it as the profile name too, so every client and notification shows the same name.
    setDisplayName(myVerified.name);
    try { localStorage.setItem('ledger_displayName', myVerified.name); } catch {}
    try { updateSetting('displayName', myVerified.name); } catch {}
    window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { displayName: myVerified.name } }));
    void publishProfile({ displayName: myVerified.name }, 'Verified name');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameLocked, myVerified.name]);

  // The editable profile card and the account groups, shown together on the Profile page.
  const profileCardBody = (
                <div className="flex flex-col items-center py-8 px-6 gap-4">
                  {/* Avatar */}
                  <div className="relative">
                    {/* Hidden file input */}
                    <input
                      ref={avatarFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                    {/* Avatar frame */}
                    <button
                      type="button"
                      onClick={() => avatarFileRef.current?.click()}
                      className="w-[88px] h-[88px] flex items-center justify-center p-0 leading-none overflow-hidden transition active:scale-95 hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]"
                      style={{ borderRadius: AVATAR_RADIUS }}
                      title={tr("Change profile photo")}
                    >
                      {/* The same avatar as everywhere else: your photo, else the 10 × 10 mosaic. */}
                      <UserAvatar address={myAddress || address || ''} photo={avatarUrl || undefined} isMe size={88} />
                    </button>
                    {/* Camera badge */}
                    <button
                      type="button"
                      onClick={() => avatarFileRef.current?.click()}
                      // 32 px to see, 44 px to tap: the ::before ring widens the target without changing the look (16 Dec 2026).
                      className="icon-btn absolute -bottom-1 -right-1 w-8 h-8 bg-[#141900] rounded-full flex items-center justify-center shadow-md border-2 border-white hover:bg-black transition-colors before:absolute before:-inset-1.5 before:content-['']"
                      title={tr("Change photo")}
                      aria-label={tr("Change photo")}
                    >
                      <Camera size={14} className="text-white" />
                    </button>
                  </div>
                  {/* Design 200: the photo's actions in words, not only the camera badge. */}
                  <div className="flex items-center justify-center gap-2 -mt-1">
                    <button type="button" onClick={() => avatarFileRef.current?.click()} className="ld-btn ld-btn--text" style={{ padding: '0 12px', color: 'var(--ld-ink)', fontWeight: 600 }}>
                      {tr("Change photo")}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => { removeAvatar(); }}
                        className="ld-btn ld-btn--text"
                        style={{ padding: '0 12px', color: 'var(--ld-danger)', fontWeight: 600 }}
                      >
                        {tr("Remove photo")}
                      </button>
                    )}
                  </div>

                  {/* Display name */}
                  {nameLocked ? (
                    <div className="flex flex-col items-center gap-1">
                      <span className="ld-label">{tr("Name")}</span>
                      <span className="flex items-center gap-1.5 text-[20px] font-semibold" style={{ color: 'var(--ld-ink)' }}>
                        {myVerified.name}
                        <GoldTick size={19} />
                      </span>
                      {/* Design 200: "Verified person" as a status, icon and word (NORMA §4). */}
                      <span className="ld-status" data-testid="profile-verified" style={{ color: 'var(--ld-ink)' }}><BadgeCheck size={15} strokeWidth={2} style={{ color: 'var(--ld-gold)' }} aria-hidden="true" />{tr("Verified person")}</span>
                      <span className="ld-small text-center">{tr("Name from your verified document. It cannot be changed.")}</span>
                    </div>
                  ) : editingName ? (
                    <div className="flex items-center gap-2 w-full max-w-[280px]">
                      <input
                        autoFocus
                        value={displayName}
                        onChange={e => setDisplayName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && saveDisplayName()}
                        className="flex-1 text-center text-[20px] font-semibold text-[#141900] lg-card rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-black/30"
                        placeholder={tr("Display name")}
                        maxLength={32}
                      />
                      <button type="button" onClick={saveDisplayName} className="icon-btn w-9 h-9 bg-[#141900] rounded-full flex items-center justify-center shadow-sm">
                        <Check size={16} className="text-white" />
                      </button>
                    </div>
                  ) : (
                    // Design 200: a labelled field, and "Edit" always in view (it used to appear only on hover).
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="ld-label">{tr("Name")}</span>
                      <button type="button" onClick={() => setEditingName(true)} className="min-h-[44px] flex items-center gap-2" data-testid="profile-edit-name">
                        <span className="text-[20px] font-semibold" style={{ color: 'var(--ld-ink)' }}>
                          {displayName || tr("Add display name")}
                        </span>
                        <span className="ld-meta flex items-center gap-1" style={{ fontWeight: 600 }}><Pencil size={13} strokeWidth={2} aria-hidden="true" />{tr("Edit")}</span>
                      </button>
                    </div>
                  )}

                  {/* Bio */}
                  {editingBio ? (
                    <div className="flex items-start gap-2 w-full max-w-[280px]">
                      <textarea
                        autoFocus
                        value={bio}
                        onChange={e => setBio(e.target.value)}
                        rows={2}
                        className="flex-1 text-center text-[14px] text-[#626554] lg-card rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-black/30 resize-none"
                        placeholder={tr("About / bio")}
                        maxLength={100}
                      />
                      <button type="button" onClick={saveBio} className="icon-btn w-8 h-8 bg-[#141900] rounded-full flex items-center justify-center shadow-sm mt-1">
                        <Check size={14} className="text-white" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-0.5 max-w-[300px]">
                      <span className="ld-label">{tr("About you")}</span>
                      <button type="button" onClick={() => setEditingBio(true)} className="min-h-[44px] flex items-center gap-2 text-center" data-testid="profile-edit-bio">
                        <span className="ld-body" style={{ color: 'var(--ld-text-2)' }}>{bio || tr("Add a bio")}</span>
                        <span className="ld-meta flex items-center gap-1 shrink-0" style={{ fontWeight: 600 }}><Pencil size={13} strokeWidth={2} aria-hidden="true" />{tr("Edit")}</span>
                      </button>
                    </div>
                  )}

                  {/* Wallet address */}
                  <button
                    type="button"
                    onClick={copyAddress}
                    className="flex items-center gap-2 lg-card rounded-xl px-4 py-2 hover:bg-[#e8e8e6] transition-colors"
                  >
                    <Wallet size={13} className="text-[#626554]" />
                    <span className="text-[12px] tabular-nums text-[#626554]">{shortAddr(myAddress)}</span>
                    {copied ? <Check size={13} className="text-[#141900]" /> : <Copy size={13} className="text-[#626554]" />}
                  </button>

                  {/* ETH balance */}
                  {balance && !inPlayApp && (
                    <div className="flex items-center gap-2 lg-card rounded-xl px-4 py-2">
                      <span className="text-[13px] font-semibold text-[#627EEA]">Ξ</span>
                      <span className="text-[13px] font-semibold text-[#141900]">
                        {parseFloat(balance.formatted).toFixed(4)} {balance.symbol}
                      </span>
                      <span className="text-[12.5px] text-[#626554]">{tr("on {value}", { value: chain?.name || tr("Ethereum") })}</span>
                    </div>
                  )}
                </div>
  );

  const accountGroups = (
    <>
              <Group title={tr("Devices")} footer={tr("Your phone holds your account. Link a computer by scanning the code shown on ledgerchat.org, like WhatsApp Web.")}>
                <Row
                  icon={<Smartphone size={18} />}
                  label={tr("Linked devices")}
                  sublabel={tr("Link a computer, see and unlink your devices")}
                  onTap={() => setModal('linked_devices')}
                />
                <Row
                  icon={<Monitor size={18} />}
                  label={tr("This device")}
                  sublabel={tr("This browser, signed in now")}
                  value={tr("Active")}
                />
                <Row
                  icon={<Zap size={18} />}
                  label={tr("Messaging status")}
                  sublabel={tr("Check that messages go out, come in and reach your other devices")}
                  onTap={() => setModal('messaging_status')}
                />
              </Group>

              <Group title={tr("Profile visibility")} footer={tr("Your display name and bio are shared with people you message.")}>
                <Row
                  icon={<User size={18} />}
                  label={tr("Display name")}
                  sublabel={nameLocked ? tr("From your verified document · cannot be changed") : undefined}
                  value={(nameLocked ? myVerified.name : displayName) || tr("Not set")}
                  onTap={nameLocked ? undefined : () => setEditingName(true)}
                />
                <Row
                  icon={<FileText size={18} />}
                  label={tr("Bio")}
                  value={bio || tr("Not set")}
                  onTap={() => setEditingBio(true)}
                />
                
                {inPlayApp ? null : <Row
                  icon={<Globe size={18} />}
                  label={tr("Network")}
                  value={chain?.name || tr("Ethereum")}
                />}
              </Group>

              <Group title={tr("Data and backup")}>
                {inPlayApp ? null : <><Row
                  icon={<Wallet size={18} />}
                  label={tr("Payments")}
                  sublabel={tr("Receive only, limits per payment, a 30-day summary and a CSV report.")}
                  onTap={() => setModal('payments_settings')}
                />
                <Row
                  icon={<Globe size={18} />}
                  label={tr("Aztec node")}
                  sublabel={tr("Use your own node for the private wallet. The default is the public node.")}
                  onTap={() => setModal('aztec_node')}
                /></>}
                <Row
                  icon={<Eye size={18} />}
                  label={tr("Who sees what")}
                  sublabel={inPlayApp ? tr("What our server and XMTP can and cannot see.") : tr("What our server, XMTP and the Aztec network can and cannot see.")}
                  onTap={() => setModal('server_sees')}
                />
                <Row
                  icon={<Lock size={18} />}
                  label={tr("Chat history backup")}
                  sublabel={tr("Export or restore this device's messages as a file sealed with your passphrase.")}
                  onTap={() => setModal('history_backup')}
                />
                <Row
                  icon={<Download size={18} />}
                  label={tr("Export settings")}
                  sublabel={tr("Your preferences as a JSON file. Keys and sessions are never included.")}
                  onTap={() => {
                    try { downloadSettingsBackup(); toast.success(tr("Settings exported")); }
                    catch { toast.error(tr("Export failed")); }
                  }}
                />
                <Row
                  icon={<RefreshCw size={18} />}
                  label={tr("Clear message cache")}
                  sublabel={tr("Free up local storage")}
                  onTap={() => setModal('clearCache')}
                />
              </Group>

              <Group title={tr("Session")}>
                <Row
                  icon={<LogOut size={18} />}
                  label={tr("Sign out")}
                  sublabel={inPlayApp ? tr("On this device") : tr("Disconnect your wallet")}
                  danger
                  onTap={handleSignOut}
                />
                <Row
                  icon={<Trash2 size={18} />}
                  label={tr("Delete all data")}
                  sublabel={tr("Permanently erase everything")}
                  danger
                  onTap={() => setModal('nuke')}
                />
                <Row
                  icon={<UserX size={18} />}
                  label={tr("Delete account")}
                  sublabel={tr("Delete your account and its data on our servers")}
                  danger
                  onTap={() => setModal('deleteAccount')}
                />
              </Group>
    </>
  );

  return (
    // On screen from its first frame. It used to slide in from x: 100% with a spring; in WebKit on
    // iPad that animation sometimes never finished, leaving the panel one screen to the right
    // (buttons at x = 912 on an 834 px screen) and "nothing opened" (scripts/ui/settings-webkit.mjs,
    // 18 November 2026). Settings must never depend on an animation finishing to be visible.
    <motion.div
      initial={false}
      animate={{ x: 0, opacity: 1 }}
      ref={rootRef}
      data-testid="settings-root"
      data-layout={phone ? 'phone' : wide ? 'two-panes' : 'one-pane'}
      className={`${phone ? 'fixed inset-0 z-[1000] w-screen h-[100dvh]' : 'absolute inset-0 z-[200] md:rounded-[28px] lg:rounded-[32px] md:border md:border-black/[0.08] md:shadow-[0_24px_70px_-16px_rgba(20,25,0,0.22),0_0_0_1px_rgba(20,25,0,0.06)]'} lg-canvas flex flex-col overflow-hidden`}
    >
      {/* ── Header (ld-header, design 199): Back as a 44 px icon, the title on the left. On a phone
          inside a section the same header names the section and goes back to the list. ── */}
      <div
        className="ld-header relative z-10"
        style={{ height: 'auto', minHeight: 64, paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <button
          type="button"
          onClick={!wide && activeTab !== 'home' ? () => setActiveTab('home') : onClose}
          className="ld-icon-btn"
          aria-label={!wide && activeTab !== 'home' ? tr("Settings") : tr("Back")}
        >
          <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1
            className="ld-title outline-none"
            // Design 233: a long section name in large text wraps onto a second line; the header grows.
            style={{ overflowWrap: 'anywhere' }}
            ref={!wide && activeTab !== 'home' ? (el) => { sectionTitleRef.current = el; } : undefined}
            tabIndex={-1}
          >
            {!wide && activeTab !== 'home'
              ? (tr(PROFILE_TABS[activeTab]) || tr(SETTINGS_SECTIONS.flatMap(s => s.items).find(i => i.id === activeTab)?.label) || activeTab)
              : tr("Settings")}
          </h1>
        </div>
      </div>

      {/* ── Section Navigation: iOS grouped list when no section selected ── */}
      {/* Two panes from 768 px, as in Signal Desktop: the list on the left stays, the section
          opens on the right. Phones keep one screen at a time with a back link. */}
      <div className="flex-1 flex min-h-0">
      {/* Rendered only when it is to be seen (both panes, or the list screen): never hidden by a
          display class that a global rule could override (see app/globals.css, nav centering). */}
      {(wide || activeTab === 'home') && (
      <nav aria-label={tr("Settings sections")} className={`flex flex-col overflow-y-auto overscroll-contain ${wide ? 'w-[340px] lg:w-[360px] shrink-0 border-r border-black/[0.06] bg-transparent' : 'w-full'}`} style={{ paddingBottom: 'env(safe-area-inset-bottom)', alignItems: 'stretch' }}>
          <div className="max-w-2xl mx-auto w-full px-4 py-4 pb-16 space-y-3">
            {/* You, as Signal shows it at the top of Settings: photo, name, @username, QR code. */}
            <ProfileHeaderCard
              address={walletAddrForDevices}
              name={(nameLocked ? myVerified.name : null) || myName || shortAddr(walletAddrForDevices)}
              photo={avatarUrl || null}
              onOpenProfile={() => setActiveTab('profile')}
              onOpenShare={() => setActiveTab('share')}
            />
            {/* Verified identity (ZKPassport), always in view at the top of Settings. */}
            <IdentitySummary wallet={walletAddrForDevices} />
            {/* The closed beta: active once an invitation was redeemed on /beta, with the day. */}
            {inPlayApp ? null : <BetaMembership />}
            {sections.map(section => (
              <div key={section.title} role="group" aria-label={tr(section.title)} className="ld-card">
                {section.items.map((item) => {
                  const Icon = SECTION_ICON[item.glyph] ?? ChevronRight;
                  const body = (
                    <>
                      <span className="ld-row__icon" aria-hidden="true">
                        <Icon size={20} strokeWidth={1.9} style={{ color: item.glyph === 'identity' ? 'var(--ld-gold)' : 'var(--ld-ink)' }} aria-hidden={true} />
                      </span>
                      <span className="ld-row__text">
                        <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{tr(item.label)}</span>
                        {item.sublabel && <span className="ld-small" style={{ display: 'block', marginTop: 1 }}>{tr(item.sublabel)}</span>}
                      </span>
                      <ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)', flex: 'none' }} aria-hidden="true" />
                    </>
                  );
                  return item.href ? (
                    // A link to another page, not a section: data-settings-link, so the WebKit section check
                    // (scripts/ui/settings-webkit.mjs) only opens sections that show inside Settings.
                    <a key={item.id} href={item.href} data-settings-link={item.id} className="ld-row hover:bg-[var(--ld-canvas)]">{body}</a>
                  ) : (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      data-settings-item={item.id}
                      aria-current={activeTab === item.id ? 'page' : undefined}
                      className={`ld-row ${activeTab === item.id ? 'bg-[var(--ld-subtle)]' : 'hover:bg-[var(--ld-canvas)]'}`}
                    >
                      {body}
                    </button>
                  );
                })}
              </div>
            ))}
            <p className="ld-small text-center pt-2">Ledger Chat · Humanity Ledger</p>
          </div>
      </nav>
      )}

      <div className={`${!wide && activeTab === 'home' ? 'hidden' : 'flex'} flex-1 flex-col min-w-0 min-h-0`}>
      {/* ── Content (shown when a section is selected) ── */}
      {activeTab !== 'home' && (
      <div data-testid="settings-content" className="flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {/* Design 210 (settings on a computer): the open section's name as the page title, on the
            left in ld-display, with the 32 px desktop margin; a phone names it in the header instead. */}
        <div className={`max-w-2xl mx-auto w-full pb-16 ${wide ? 'px-8 pt-8' : 'px-4 pt-5'}`}>
          <h2 ref={wide ? (el) => { sectionTitleRef.current = el; } : undefined} tabIndex={-1} data-testid="settings-section-title" className={`${wide ? 'block' : 'hidden'} ld-display outline-none [overflow-wrap:anywhere]`} style={{ marginBottom: 20 }}>
            {tr(PROFILE_TABS[activeTab]) || tr( SETTINGS_SECTIONS.flatMap(s => s.items).find(i => i.id === activeTab)?.label) || ''}
          </h2>

          {/* Profile: one page with everything that used to be split between Profile and
              "Profile and devices" (18 November 2026): photo, name, bio, address and balance,
              username and QR, devices, profile visibility, data and backup, session. */}
          {(activeTab === 'profile' || activeTab === 'account') && (
            <ProfilePanel
              address={walletAddrForDevices}
              name={(nameLocked ? myVerified.name : displayName) || myName || shortAddr(walletAddrForDevices)}
              photo={avatarUrl || null}
              header={<div className="lg-group rounded-[20px] overflow-hidden divide-y divide-black/[0.05]">{profileCardBody}</div>}
              onEditName={nameLocked ? undefined : () => setEditingName(true)}
              onEditUsername={() => setActiveTab('username')}
              onOpenShare={() => setActiveTab('share')}
            >
              {inPlayApp ? null : <GiftShelf address={walletAddrForDevices} own />}
              {accountGroups}
            </ProfilePanel>
          )}
          {activeTab === 'identity' && <IdentitySettingsPanel wallet={walletAddrForDevices} />}
          {activeTab === 'agents' && <AgentsSettingsPanel />}
          {activeTab === 'username' && <UsernameEditor onDone={() => setActiveTab('profile')} />}
          {activeTab === 'share' && <ProfileSharePanel address={walletAddrForDevices} onEditUsername={() => setActiveTab('username')} />}

          {/* ════════════════════════════════════════════════════════════════════
              ACCOUNT TAB
          ════════════════════════════════════════════════════════════════════ */}


          {/* ════════════════════════════════════════════════════════════════════
              PRIVACY TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'privacy' && (
            <>
              <HumanVerificationCenter
                address={(myAddress || address || null) as string | null}
                shieldOn={!!(settings as any).g8_privacy_shield}
                onShield={v => updateSetting('g8_privacy_shield' as any, v)}
              />
              <Group title={tr("Who can see")} footer={tr("Last seen and online are only ever shown to contacts who added you back. If you choose Nobody, you won't see theirs either.")}>
                <Row icon={<Clock size={18} />} label={tr("Last seen and online")} value={tr(({ everybody: 'My contacts', contacts: 'My contacts', nobody: 'Nobody' } as Record<string, string>)[settings.privacy_last_seen || 'contacts'] || 'My contacts')} onTap={() => setModal('privacy_last_seen')} />
              </Group>

              <Group title={tr("Disappearing messages")} footer={tr("New messages in all chats will auto-delete after the chosen time.")}>
                <Row icon={<Trash2 size={18} />} label={tr("Default timer")} value={!settings.auto_delete_timer || settings.auto_delete_timer === 'off' ? tr("Off") : tr(settings.auto_delete_timer)} onTap={() => setModal('auto_delete')} />
                <Row
                  icon={<EyeOff size={18} />}
                  label={tr("Burn after reading")}
                  sublabel={tr("Messages you receive are removed from this device {value} s after you open them", { value: (settings as any).burn_on_read_seconds || 10 })}
                  toggle={!!settings.burn_on_read}
                  onToggle={v => updateSetting('burn_on_read', v)}
                />
              </Group>

              <Group title={tr("Interactions")}>
                <Row
                  icon={<Eye size={18} />}
                  label={tr("Read receipts")}
                  sublabel={tr("Show when you've read messages")}
                  toggle={settings.show_read_receipts !== false}
                  onToggle={v => updateSetting('show_read_receipts', v)}
                />
                <Row
                  icon={<MessageSquare size={18} />}
                  label={tr("Typing indicators")}
                  sublabel={tr("Show when you're typing")}
                  toggle={settings.typing_indicators !== false}
                  onToggle={v => updateSetting('typing_indicators', v)}
                />
                <Row
                  icon={<Link size={18} />}
                  label={tr("Link previews")}
                  sublabel={tr("Our server reads the page. Its picture and icon load from that site, which sees your IP address.")}
                  toggle={settings.link_previews !== false}
                  onToggle={v => { setLinkPreviewsEnabled(v); updateSetting('link_previews', v); }}
                />
                <Row
                  icon={<ShieldAlert size={18} />}
                  label={tr("Scam shield")}
                  sublabel={tr("Warns you on this device when a chat looks like a known scam. Nothing is sent anywhere.")}
                  toggle={settings.scam_shield !== false}
                  onToggle={v => updateSetting('scam_shield', v)}
                />
                <Row
                  icon={<Shield size={18} />}
                  label={tr("Screen privacy")}
                  sublabel={tr("Blurs the chat when you switch apps and turns off text selection. Browsers can't block screenshots.")}
                  toggle={!!settings.anti_screenshot}
                  onToggle={v => updateSetting('anti_screenshot', v)}
                />
              </Group>

              <Group title={tr("Contacts")}>
                <Row
                  icon={<BellOff size={18} />}
                  label={tr("Blocked addresses")}
                  sublabel={inPlayApp ? tr("Manage blocked accounts") : tr("Manage blocked wallets")}
                  onTap={() => setModal('blocked_list')}
                />
              </Group>
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════
              NOTIFICATIONS TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'notifications' && (() => {
            // Design 208 (14 Dec 2026): this device's state as an icon and a word with its one action,
            // what the alert shows, then the switches. Not integrated (none exists): a test alert, the
            // time of the last alert, "only the name", quiet hours and exceptions per chat (217).
            const permission = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : null;
            const state = pushDeviceState({ pushSupported: push.isSupported, subscribed: push.isSubscribed, permission });
            const copy = PUSH_DEVICE_COPY[state];
            const StateIcon = copy.tone === 'ok' ? Check : copy.tone === 'danger' ? Ban : BellOff;
            const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
            const homeScreen = needsHomeScreenForPush(state, isAppleMobile(navigator.userAgent, navigator.maxTouchPoints || 0), !!standalone);
            // Designs 208 and 290: the text, only who wrote, or only «New message».
            const shows = alertShows(settings);
            const showText = shows === 'text';
            const act = async () => {
              if (copy.action === 'unsubscribe') { await push.unsubscribe(); return; }
              if (copy.action === 'allow') { await requestNotificationPermission(); return; }
              if (copy.action === 'subscribe') {
                const ok = await push.subscribe();
                if (ok) toast.success(tr("Notifications enabled"));
                else toast.error(tr("Could not enable notifications"));
              }
            };
            return (
            <>
              <div className="ld-card ld-card--pad mb-5" data-testid="push-device">
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="ld-body" style={{ fontWeight: 600 }}>{tr("This device")}</p>
                    <span className={`ld-status ld-status--${copy.tone}`} role="status">
                      <StateIcon size={16} strokeWidth={2.2} aria-hidden="true" />{tr(copy.word)}
                    </span>
                  </div>
                  {copy.action && copy.actionLabel && (
                    <button
                      type="button"
                      onClick={() => void act()}
                      disabled={push.isLoading}
                      className="ld-btn ld-btn--secondary ld-btn--compact"
                      style={{ minHeight: 44 }}
                    >
                      {push.isLoading ? tr("Enabling") : tr(copy.actionLabel)}
                    </button>
                  )}
                </div>
                <p className="ld-meta !mt-2">{tr(copy.text)}</p>
                {homeScreen && <p className="ld-small !mt-1">{tr("On iPhone and iPad, alerts arrive with Ledger Chat closed only after you add it to the Home Screen.")}</p>}
              </div>

              <Group
                title={tr("What the alert shows")}
                footer={showText
                  ? tr("With Ledger Chat closed, the text passes through our server and your browser's push service to reach this device.")
                  : shows === 'name'
                    ? tr("The alert shows who wrote, not what: the text does not show on the lock screen. This device writes the name; an alert that comes through our server says only “New message”.")
                    : tr("The alert says only “New message”: not who wrote it or what.")}
              >
                <div role="radiogroup" aria-label={tr("What the alert shows")} data-testid="alert-preview">
                  {([
                    { id: 'text', label: tr("The text of the message"), sample: tr("Are we still on for Thursday?") },
                    { id: 'name', label: tr("Only the name"), sample: tr("Sara Ruiz · Wrote to you") },
                    { id: 'none', label: tr("Only “New message”"), sample: tr("New message") },
                  ] as const).map(o => {
                    const on = o.id === shows;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => { if (!on) { updateSetting('hide_notification_content', o.id !== 'text'); updateSetting('notification_show_sender', o.id === 'name'); } }}
                        className="ld-row w-full text-left"
                        style={{ paddingLeft: 0, paddingRight: 0 }}
                      >
                        <span className="ld-radio" data-checked={on ? 'true' : 'false'} aria-hidden="true" />
                        <span className="ld-row__text">
                          <span className="ld-body block" style={{ fontWeight: on ? 600 : 500 }}>{o.label}</span>
                          <span className="ld-small block">{o.sample}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Group>

              {/* Design 053: the muted chats and until when, each with Unmute. */}
              <Group title={tr("Chats")}>
                <Row
                  icon={<BellOff size={18} />}
                  label={tr("Muted chats")}
                  sublabel={tr("Which chats are muted and until when")}
                  onTap={() => setModal('muted_list')}
                />
                {/* Design 217: chats that alert even with Do not disturb, and the muted ones. */}
                <Row
                  icon={<BellRing size={18} />}
                  label={tr("Exceptions")}
                  sublabel={tr("Chats that always notify, also with Do not disturb")}
                  onTap={() => setModal('notify_exceptions')}
                />
              </Group>

              <Group title={tr("More settings")}>
                <Row
                  icon={<MessageSquare size={18} />}
                  label={tr("Message notifications")}
                  sublabel={tr("Alerts for new messages in your chats")}
                  toggle={settings.notifications_private !== false}
                  onToggle={v => updateSetting('notifications_private', v)}
                />
                <Row
                  icon={<Moon size={18} />}
                  label={tr("Do not disturb")}
                  sublabel={tr("No message alerts or banners. Calls still ring.")}
                  toggle={!!settings.do_not_disturb}
                  onToggle={v => updateSetting('do_not_disturb', v)}
                />
                <Row
                  icon={<Volume2 size={18} />}
                  label={tr("Message sound")}
                  toggle={settings.notification_sound !== false}
                  onToggle={v => updateSetting('notification_sound', v)}
                />
                <Row
                  icon={<Vibrate size={18} />}
                  label={tr("Vibration")}
                  toggle={settings.haptics_intensity > 0}
                  onToggle={v => updateSetting('haptics_intensity', v ? 2 : 0)}
                />
              </Group>
            </>
            );
          })()}

          {/* ════════════════════════════════════════════════════════════════════
              SECURITY TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'security' && (
            <>
              {/* The app lock needs a PIN on the account, and PINs can be created only while the PIN
                  screen is enabled (lib/auth/pin-lock.ts, off by default). Without it the switch
                  changed nothing, so it is shown only when it can lock. */}
              {pinLockEnabled() && (
                <Group title={tr("App lock")} footer={tr("When it is on, Ledger Chat asks for your six digit PIN each time it opens. The PIN is checked by the server, with a limit on attempts. It needs a PIN on your account.")}>
                  <Row
                    icon={<Fingerprint size={18} />}
                    label={tr("Ask for my PIN")}
                    sublabel={tr("Each time Ledger Chat opens")}
                    toggle={!!settings.biometric_lock}
                    onToggle={v => updateSetting('biometric_lock', v)}
                  />
                </Group>
              )}

              {/* Design 202: what this device does on its own, then the account's activity (212). The board's
                  passkey list and "Lock after" are not here: the app keeps no list of passkeys and the lock has
                  no delay. Screen privacy is the same switch as in Privacy. */}
              <Group title={tr("On this device")}>
                <Row
                  icon={<EyeOff size={18} />}
                  label={tr("Screen privacy")}
                  sublabel={tr("Blurs the chat when you switch apps and turns off text selection. Browsers can't block screenshots.")}
                  toggle={!!settings.anti_screenshot}
                  onToggle={v => updateSetting('anti_screenshot', v)}
                />
              </Group>

              <Group title={tr("Activity")}>
                <Row
                  icon={<History size={18} />}
                  label={tr("Last accesses")}
                  sublabel={tr("When each device of your account was last active")}
                  onTap={() => setModal('last_access')}
                />
              </Group>

              <Group title={tr("Encryption")} footer={tr("Direct messages use XMTP with MLS. Messages marked as sent through the server fallback are not end to end encrypted.")}>
                <Row
                  icon={<ShieldCheck size={18} />}
                  label={tr("How your chats are protected")}
                  sublabel={tr("Protocol, call encryption and limits")}
                  onTap={() => setModal('encryption')}
                />
              </Group>

              <Group title={tr("Network security")} footer={tr("IP masking uses a TURN relay only when the server has one configured. If it does not, calls between different networks may fail. The switch does not create a relay by itself.")}>
                <Row
                  icon={<Shield size={18} />}
                  label={tr("WebRTC IP masking")}
                  sublabel={tr("Hide your IP during calls")}
                  toggle={!!settings.webrtc_ip_masking}
                  onToggle={v => updateSetting('webrtc_ip_masking', v)}
                />
              </Group>


              <Group title={tr("Records on this device")} footer={tr("The passphrase wraps record keys on this device only. Other people in the chat keep their own copies. Locking drops the key from memory. A passkey, when this browser has one, is preferred over a passphrase.")}>
                <div className="py-3 flex flex-col gap-2">
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={recordPass}
                    onChange={e => setRecordPass(e.target.value)}
                    placeholder={tr("Passphrase, at least 8 characters")}
                    className="h-11 px-3 rounded-xl lg-card text-[15px] text-[#141900] outline-none"
                  />
                  <button
                    type="button"
                    className="h-10 rounded-xl bg-[#141900] lg-ink text-white text-[14px] font-semibold disabled:opacity-40"
                    disabled={recordPass.length < 8}
                    onClick={async () => {
                      try {
                        const { recordSession } = await import('@/lib/chat/record-session');
                        const { randomBytes, toHex } = await import('@/vendor/ledger-record/src/hex');
                        const existing = localStorage.getItem('hl_record_kdf_salt');
                        const salt = existing && existing.length === 32
                          ? Uint8Array.from(existing.match(/../g)!.map(h => parseInt(h, 16)))
                          : randomBytes(16);
                        await recordSession().unlockPassphrase(recordPass, salt);
                        localStorage.setItem('hl_record_kdf_salt', toHex(salt));
                        setRecordPass('');
                        toast.success(tr("This device is unlocked. Locking it drops record keys from memory. Other people in the chat are not affected."));
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : tr("Could not set the passphrase"));
                      }
                    }}
                  >{tr("Protect record keys")}</button>
                  <button
                    type="button"
                    className="h-10 rounded-xl lg-card text-[#141900] text-[14px] font-semibold"
                    onClick={async () => {
                      try {
                        const { passkeyKek } = await import('@/lib/chat/record-passkey');
                        const { recordSession } = await import('@/lib/chat/record-session');
                        const kek = await passkeyKek();
                        await recordSession().unlockPasskey(kek);
                        kek.fill(0);
                        toast.success(tr("Record keys on this device now unlock with this passkey"));
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : tr("This passkey could not be used"));
                      }
                    }}
                  >{tr("Use a passkey")}</button>
                </div>
              </Group>

              <Group title={tr("Danger zone")} footer={tr("These actions are permanent and cannot be undone.")}>
                <Row icon={<RefreshCw size={18} />} label={tr("Clear all caches")} onTap={() => setModal('clearCache')} />
                <Row icon={<Trash2 size={18} />} label={tr("Delete all data")} danger onTap={() => setModal('nuke')} />
                <Row icon={<UserX size={18} />} label={tr("Delete account")} danger onTap={() => setModal('deleteAccount')} />
              </Group>
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════
              CHAT TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'chat' && (
            <>
              {/* Design 205 (14 Dec 2026): the default timer for new chats, chosen in place. The same
                  AUTO_DELETE_OPTIONS the sender enforces (lib/chat/autoDelete.ts sendBurnSeconds). */}
              <Group title={tr("Disappearing messages for new chats")} footer={tr("A chat's own timer wins over this one. Someone can still take a screenshot before a message disappears.")}>
                <div role="radiogroup" aria-label={tr("Disappearing messages for new chats")} data-testid="chats-default-timer">
                  {AUTO_DELETE_OPTIONS.map(opt => {
                    const on = (settings.auto_delete_timer || 'off') === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => { if (!on) updateSetting('auto_delete_timer', opt); }}
                        className="ld-row w-full text-left"
                        style={{ paddingLeft: 0, paddingRight: 0 }}
                      >
                        <span className="ld-row__text">
                          <span className="ld-body" style={{ fontWeight: on ? 600 : 500 }}>{opt === 'off' ? tr("Off") : tr(opt)}</span>
                        </span>
                        {on && <Check size={18} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </Group>

              <Group title={tr("Appearance and themes")}>
                <LanguagePicker account={myAddress} />
                <Row
                  icon={<Palette size={18} />}
                  label={tr("Color theme")}
                  value={tr(findChatTheme(settings.chat_theme).label)}
                  onTap={() => setStudio('theme')}
                />
                <Row
                  icon={<Sun size={18} />}
                  label={tr("Chat wallpaper")}
                  value={(() => { const w = resolveWallpaper(settings.chat_background); return !w || w.id === 'default' ? tr("Theme") : tr(w.label); })()}
                  onTap={() => setStudio('wallpaper')}
                />
                <Row
                  icon={<FileText size={18} />}
                  label={tr("Font family")}
                  value={tr(resolveChatFont(settings.font_family).label)}
                  onTap={() => setModal('font_family')}
                />
                <Row
                  icon={<Smile size={18} />}
                  label={tr("Emoji")}
                  value={emojiStyleOf(settings.emoji_style) === 'app' ? tr("Twemoji") : tr("Your device's")}
                  onTap={() => setModal('emoji_style')}
                />
                <Row
                  icon={<Sliders size={18} />}
                  label={tr("Text size")}
                  value={tr(textSizeName(settings.text_size ?? DEFAULT_TEXT_SIZE_LEVEL))}
                  onTap={() => setModal('font_size')}
                />
                <Row
                  icon={<Eye size={18} />}
                  label={tr("Accessibility")}
                  value={settings.high_contrast === true ? tr("More contrast") : undefined}
                  onTap={() => setModal('accessibility')}
                />
                <Row
                  icon={<MessageSquare size={18} />}
                  label={tr("Bubbles and density")}
                  value={`${tr(BUBBLE_STYLES.find(b => b.id === settings.bubble_style)?.label ?? "Default")} · ${tr(CHAT_DENSITIES.find(d => d.value === chatDensityOf(settings.ui_density))!.label)}`}
                  onTap={() => setStudio('bubbles')}
                />
                <Row
                  icon={<Gamepad2 size={18} />}
                  label={tr("Overlap, the game")}
                  sublabel={tr("Play it to win wallpapers and themes for your chats")}
                  onTap={() => window.location.assign(PLAY_HREF)}
                />
                <Row
                  icon={<Star size={18} />}
                  label={tr("Sticker effects")}
                  sublabel={tr("Stickers play a full-chat moment when they arrive (this device)")}
                  toggle={stickerFx}
                  onToggle={v => { setStickerFx(v); setStickerEffectsEnabled(v); try { updateSetting('sticker_effects', v); } catch {} }}
                />
              </Group>

              <Group title={tr("Composing")}>
                <Row
                  icon={<Send size={18} />}
                  label={tr("Enter to send")}
                  sublabel={tr("On a computer. Shift+Enter makes a new line.")}
                  toggle={settings.enter_to_send !== false}
                  onToggle={v => updateSetting('enter_to_send', v)}
                />
                <Row
                  icon={<Zap size={18} />}
                  label={tr("Keyboard sound")}
                  sublabel={tr("Mechanical keyboard click on keypress")}
                  toggle={!!settings.mechanical_keyboard}
                  onToggle={v => updateSetting('mechanical_keyboard', v)}
                />
              </Group>

              <Group title={tr("Writing help")} footer={tr("Runs on this device. Your messages are not sent anywhere to be checked.")}>
                <Row
                  icon={<Zap size={18} />}
                  label={tr("Soften strong language")}
                  sublabel={tr("Replaces insults and swear words in messages you send")}
                  toggle={!!settings.tone_translator}
                  onToggle={v => updateSetting('tone_translator', v)}
                />
              </Group>
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════
              CALLS TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'calls' && (
            <>
              {/* Design 165 (wave 42). "Network": the same switch as before (webrtc_ip_masking, on by
                  default; LedgerChatV2 sets iceTransportPolicy 'relay'), named as the board names it.
                  Not here, because the code has no such setting: who can call you, the relay's name. */}
              <Group title={tr("Network")} footer={tr("IP masking uses a TURN relay when one is configured on the server. If none is set, calls between different networks may not connect. Voice and video stay encrypted with DTLS-SRTP either way.")}>
                <Row
                  icon={<Shield size={18} />}
                  label={tr("Always through the relay")}
                  sublabel={tr("Hides your IP address from the other person; a little more delay")}
                  toggle={!!settings.webrtc_ip_masking}
                  onToggle={v => updateSetting('webrtc_ip_masking', v)}
                />
                {/* Design 209 (wave 89): the Ledger Relay list, only where the build switches relays on
                    (NEXT_PUBLIC_LEDGER_RELAY=1, lib/relay/relays.ts); without the flag nothing here changes. */}
                {relayEnabled() && (
                  <Row
                    icon={<Server size={18} />}
                    label={tr("Relay")}
                    sublabel={tr("Your organisation's relays, or one of your own")}
                    onTap={() => setModal('call_relay')}
                  />
                )}
              </Group>

              {/* Design 180 (wave 53): how a call starts (lib/calls/start-prefs.ts, applied by LedgerChatV2
                  to the call's single getUserMedia). Synced settings: the same on all your devices. Not
                  from the board: «Automatic» (HD already lowers itself under congestion) and the camera
                  (chosen in the call with «Flip»). */}
              <Group title={tr("Video quality")}>
                <div role="radiogroup" aria-label={tr("Video quality")} data-testid="call-video-quality">
                  {([
                    { saver: false, label: tr("HD"), text: tr("Up to 720p; lowers itself on a weak connection") },
                    { saver: true, label: tr("Data saver"), text: tr("360p, 15 frames per second") },
                  ] as const).map(o => {
                    const on = (settings.call_data_saver === true) === o.saver;
                    return (
                      <button
                        key={String(o.saver)}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => { if (!on) updateSetting('call_data_saver', o.saver); }}
                        className="ld-row w-full text-left"
                        style={{ paddingLeft: 0, paddingRight: 0 }}
                      >
                        <span className="ld-radio" data-checked={on ? 'true' : 'false'} aria-hidden="true" />
                        <span className="ld-row__text">
                          <span className="ld-body block" style={{ fontWeight: on ? 600 : 500 }}>{o.label}</span>
                          <span className="ld-small block">{o.text}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Group>

              <Group title={tr("When a call starts")} footer={tr("These apply when a call starts, on all your devices. During a call, More › Call settings changes them for that call.")}>
                <Row
                  icon={<VideoOff size={18} />}
                  label={tr("Start video calls with the camera off")}
                  sublabel={tr("Turn it on in the call when you are ready")}
                  toggle={settings.call_camera_off === true}
                  onToggle={v => updateSetting('call_camera_off', v)}
                />
                <Row
                  icon={<Mic size={18} />}
                  label={tr("Reduce background noise")}
                  sublabel={tr("Noise suppression on your microphone")}
                  toggle={settings.call_noise_suppression !== false}
                  onToggle={v => updateSetting('call_noise_suppression', v)}
                />
              </Group>

              <Group title={tr("Vibration")}>
                <Row
                  icon={<Vibrate size={18} />}
                  label={tr("Vibrate")}
                  sublabel={tr("For incoming calls and new messages (same switch as in Notifications)")}
                  toggle={settings.haptics_intensity > 0}
                  onToggle={v => updateSetting('haptics_intensity', v ? 2 : 0)}
                />
              </Group>

              {/* The board's "This device" rows (microphone, sound) live in the call itself: More › Call
                  settings in LedgerChatV2 (noise suppression; data saver in a video call; where you hear
                  the call only where the browser can choose it, setSinkId). Said, not duplicated. */}
              <p className="ld-note" data-testid="calls-in-call-note">
                <Info size={16} strokeWidth={2} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
                <span>{tr("During a call, More › Call settings has noise suppression, data saver for video and, where the browser allows it, where you hear the call.")}</span>
              </p>
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════
              STORAGE TAB
          ════════════════════════════════════════════════════════════════════ */}
          {activeTab === 'storage' && (
            <>
              {(() => {
                // Measured asynchronously in an effect (lib/storage/usage.ts), never during render.
                const shown = formatBytes(storageUsage?.originBytes ?? storageUsage?.localBytes ?? 0);
                const pct = storageUsage?.originBytes != null && storageUsage.quotaBytes ? Math.min(100, (storageUsage.originBytes / storageUsage.quotaBytes) * 100) : 0;
                const count = storageUsage?.localCount ?? 0;
                return (
                  <div className="ld-card ld-card--pad mb-6" aria-busy={!storageUsage} data-testid="storage-summary">
                    {/* Design 203 (14 Dec 2026): the total on this device first, then each kind as a row. */}
                    <p className="ld-meta !mb-2">{tr("On this device")}</p>
                    <div className="flex items-end gap-2 mb-3">
                      <p className="leading-none tabular-nums" style={{ fontSize: 36, fontWeight: 600, color: 'var(--ld-ink)' }}>{storageUsage ? shown.value : '…'}</p>
                      <p className="ld-meta !mb-1" style={{ fontSize: 16, fontWeight: 600 }}>{tr(shown.unit)}</p>
                    </div>
                    <div className="w-full rounded-full h-2" style={{ background: 'var(--ld-line)' }} role="img" aria-label={tr("{value} {unit} used on this device", { value: shown.value, unit: tr(shown.unit) })}>
                      <div className="h-2 rounded-full" style={{ background: 'var(--ld-ink)', width: `${Math.max(pct, storageUsage ? 1 : 0)}%` }} />
                    </div>
                    <p className="ld-small !mt-2">{tr("Everything this site keeps in this browser, as the browser counts it.")}</p>
                    {storageUsage && (() => {
                      const opfs = storageUsage.opfsFiles.reduce((a, f) => a + f.bytes, 0);
                      const d = storageUsage.details;
                      const rows: { label: string; bytes: number; hint: string }[] = [
                        { label: tr("Message database"), bytes: Math.max(opfs, d?.fileSystem ?? 0), hint: tr("Your messages and this device's keys. Not cache.") },
                        inPlayApp ? { label: tr("Local data"), bytes: d?.indexedDB ?? 0, hint: tr("The local copy of messages.") } : { label: tr("Private wallet and local data"), bytes: d?.indexedDB ?? 0, hint: tr("Private wallet notes, prover files and the local copy of messages.") },
                        { label: tr("Offline app files"), bytes: (d?.caches ?? 0) + (d?.serviceWorker ?? 0), hint: tr("{count} files. Cleared by Clear cache.", { count: storageUsage.cacheEntries }) },
                        { label: tr("Settings and lists"), bytes: storageUsage.localBytes, hint: tr("{count} Ledger Chat items.", { count }) },
                      ].filter(r => r.bytes > 0 || r.label === tr("Settings and lists"));
                      return (
                        <ul className="mt-3 list-none m-0 p-0" data-testid="storage-kinds">
                          {rows.map(r => { const f = formatBytes(r.bytes); return (
                            <li key={r.label} className="ld-row" style={{ paddingLeft: 0, paddingRight: 0, alignItems: 'flex-start' }}>
                              <span className="ld-row__text">
                                <span className="ld-body block" style={{ fontWeight: 500 }}>{r.label}</span>
                                <span className="ld-small block">{r.hint}</span>
                              </span>
                              <span className="ld-body tabular-nums shrink-0" style={{ fontWeight: 600 }}>{f.value} {tr(f.unit)}</span>
                            </li>
                          ); })}
                          {!d && <li className="ld-small pt-2">{tr("This browser does not report the split by kind; the total above is exact.")}</li>}
                        </ul>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Design 222: what this device sent and received this month (files and calls), counted here only. */}
              <DataUsageCard
                refreshKey={storageTick}
                dataSaver={settings.call_data_saver === true}
                onDataSaver={(on) => updateSetting('call_data_saver', on)}
              />

              <MemoryDiagnostics />

              <Group title={tr("Manage")} footer={tr("Clearing cache removes temporary data only. Your conversations are stored via XMTP and are safe.")}>
                <Row icon={<RefreshCw size={18} />} label={tr("Clear cache")} sublabel={tr("Remove temporary files")} onTap={() => setModal('clearCache')} />
                <Row icon={<HardDrive size={18} />} label={tr("Manage media")} sublabel={tr("Cached photos and previews")} onTap={() => setModal('manage_media')} />
              </Group>

              <Group>
                <Row
                  icon={<Download size={18} />}
                  label={tr("Export settings")}
                  sublabel={tr("Your preferences as a JSON file. Keys and sessions are never included.")}
                  onTap={() => {
                    try { downloadSettingsBackup(); toast.success(tr("Settings exported")); }
                    catch { toast.error(tr("Export failed")); }
                  }}
                />
              </Group>
            </>
          )}

          {/* PAYMENTS TAB (Including Native zk.money Aztec Private Payments) */}
          {activeTab === 'guides' && <HelpArticlesPanel />}
          {activeTab === 'about' && <AboutPanel />}

          {activeTab === 'payments' && !inPlayApp && (
            <div className="space-y-6">
              {/* Real private wallet: balances, Fee Juice and local storage, read on this device only. */}
              <PrivateWalletStatus address={myAddress} />

              {/* What works today: public tips and private cUSDC payments in the closed beta. */}
              <PaymentsAvailability />

              {/* Sovereign Aztec Identity */}
              <Group title={tr("Your zk handle")} footer={tr("Stored only on this device. It is not registered on Aztec and it is not a payment address.")}>
                <Row
                  icon={<Wallet size={18} />}
                  label={tr("zk handle")}
                  sublabel={tr("A local alias. Payments use your Aztec address, not this name.")}
                  value={currentZkTag}
                  onTap={() => {
                    copyText(currentZkTag).then(ok => ok
                      ? toast.success(tr("Handle copied. It is local to this device."))
                      : toast.error(tr("Could not copy. Select and copy it manually.")));
                  }}
                />
                <div className="py-3 border-t border-black/[0.04]">
                  {!editingZkTag ? (
                    <button
                      type="button"
                      onClick={() => { setNewZkTag(currentZkTag.replace('zk:', '')); setEditingZkTag(true); }}
                      className="text-[13px] font-semibold text-[#141900] hover:underline flex items-center gap-1.5"
                    >
                      {tr("Change handle")}
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-gray-500 tabular-nums">{tr("zk:")}</span>
                        <input
                          type="text"
                          value={newZkTag}
                          onChange={e => setNewZkTag(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
                          placeholder={tr("newhandle")}
                          maxLength={32}
                          className="flex-1 px-3.5 py-2 rounded-xl lg-card text-[13px] tabular-nums outline-none focus:ring-1 focus:ring-black/30"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingZkTag(false)}
                          className="px-3.5 py-1.5 rounded-xl text-[12px] font-semibold lg-card text-gray-600 hover:bg-[#e8e8e6]"
                        >
                          {tr("Cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const fullTag = `zk:${newZkTag}`;
                            // Basic local validation (validateZkHandle removed — was zk.money simulation)
                            if (!newZkTag || newZkTag.length < 3) {
                              toast.error(tr("Handle must be at least 3 characters"));
                              return;
                            }
                            if (!/^[a-z0-9_.\\-]+$/.test(newZkTag)) {
                              toast.error(tr("Only lowercase letters, numbers, _ . - allowed"));
                              return;
                            }
                            // Store locally & sync across devices
                            try { localStorage.setItem(`zkTag_${myAddress}`, fullTag); } catch {}
                            try { updateSetting('zk_handle', fullTag); } catch {}
                            setCurrentZkTag(fullTag);
                            setEditingZkTag(false);
                            toast.success(tr("Saved on this device: {fullTag}. Not registered on Aztec.", { fullTag }));
                          }}
                          className="px-4 py-1.5 rounded-xl text-[12px] font-semibold bg-[#141900] lg-ink text-white hover:bg-black"
                        >
                          {tr("Save handle")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </Group>

              {/* Native Crypto Payments */}
              <Group title={tr("Crypto payments")}>
                <Row
                  icon={<Wallet size={18} />}
                  label={tr("Payments in chats")}
                  sublabel={tr("Show Payment, Tip and private payment options in the attach menu and /pay")}
                  toggle={settings.payments_enabled !== false}
                  onToggle={(v) => updateSetting('payments_enabled', v)}
                />
              </Group>

              <Group title={tr("Public tip token")} footer={tr("These are Ethereum mainnet coins for a public tip. Private payments on Aztec Alpha use {asset}. The network fee is Fee Juice from your own account, not USDC.", { asset: PRIVATE_ASSET.phrase })}>
                <PublicTipTokenPicker
                  value={settings.default_token}
                  paymentsEnabled={settings.payments_enabled !== false}
                  onChange={(symbol) => updateSetting('default_token', symbol)}
                />
              </Group>

              {/* The private wallet's own activity on this device, with a CSV of all of it. */}
              <PaymentHistory />
            </div>
          )}

        </div>
      </div>
      )}
      </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          MODALS (Bottom Sheet)
      ════════════════════════════════════════════════════════════════════════ */}
      <ThemePickerSheet
        open={studio !== null}
        initialTab={studio ?? 'theme'}
        currentThemeId={findChatTheme(settings.chat_theme).id}
        currentBubbleStyle={settings.bubble_style || 'default'}
        currentWallpaper={settings.chat_background || 'default'}
        wallpaperScope={tr("All chats (a chat's own wallpaper still wins)")}
        onSelectTheme={(t) => updateSetting('chat_theme', t.id as any)}
        onSelectBubbleStyle={(id) => updateSetting('bubble_style', id as any)}
        onSelectWallpaper={(w) => updateSetting('chat_background', w.id as any)}
        currentDensity={settings.ui_density}
        onSelectDensity={(d) => updateSetting('ui_density', d)}
        onClose={() => setStudio(null)}
      />

      <AnimatePresence>
        {modal && (
          <motion.div
            key={modal}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="lg-scrim fixed inset-0 z-[500] flex items-end justify-center"
            onClick={e => { if (e.target === e.currentTarget) setModal(null); }}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 30 }}
              className="w-full max-w-lg lg-sheet rounded-t-[28px] overflow-hidden flex flex-col"
              style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))', maxHeight: 'calc(100dvh - max(12px, env(safe-area-inset-top)))' }}
            >
              {/* Handle */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 rounded-full bg-[#e8e8e6]" />
              </div>
              {/* Visibility (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §6): the sheet is capped at the screen's
                  height and its content scrolls here. It used to grow past the top edge, where its title and close button
                  could not be reached (Linked devices with several computers). */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="settings-sheet-scroll">

              {/* ── Linked devices (WhatsApp / Signal model) ── */}
              {modal === 'linked_devices' && (
                <LinkedDevicesPanel address={walletAddrForDevices} onClose={() => setModal(null)} />
              )}

              {/* ── Last accesses (design 212): read only; unlinking stays in Linked devices ── */}
              {modal === 'last_access' && (
                <LastAccessPanel onClose={() => setModal(null)} onOpenDevices={() => setModal('linked_devices')} />
              )}

              {/* ── What our server sees (design 220): from lib/privacy/server-sees.ts; the full page is linked inside ── */}
              {modal === 'server_sees' && <ServerSeesPanel onClose={() => setModal(null)} />}

              {/* ── Messaging status (2 Dec 2026): is messaging working on this device? ── */}
              {modal === 'messaging_status' && <MessagingStatusPanel onClose={() => setModal(null)} />}

              {/* ── Privacy Selector ── */}
              {['privacy_last_seen','privacy_profile_photo','privacy_bio','privacy_group_invites'].includes(modal!) && (
                <div className="px-6 pb-6">
                  <h3 className="text-[20px] font-semibold text-[#141900] mb-5">
                    {modal === 'privacy_last_seen' ? tr("Last seen")
                      : modal === 'privacy_profile_photo' ? tr("Profile photo")
                      : modal === 'privacy_bio' ? tr("About / bio")
                      : tr("Group invites")}
                  </h3>
                  {/* Presence is only ever shared with mutual contacts, so "Everybody"
                      would promise something the server never does. */}
                  {(modal === 'privacy_last_seen' ? ['contacts', 'nobody'] : ['everybody', 'contacts', 'nobody']).map(opt => {
                    const current = (settings as any)[modal!] === 'everybody' && modal === 'privacy_last_seen' ? 'contacts' : (settings as any)[modal!];
                    const label = tr(({ everybody: 'Everybody', contacts: 'My contacts', nobody: 'Nobody' } as Record<string, string>)[opt]);
                    return (
                    <button
                      type="button"
                      key={opt}
                      onClick={() => { updateSetting(modal as any, opt); setModal(null); toast.success(tr("Privacy updated")); }}
                      className={`w-full flex items-center justify-between p-4 rounded-2xl mb-2 transition-colors ${current === opt ? 'bg-[#141900] lg-ink text-white' : 'lg-card text-[#141900] hover:bg-[#e8e8e6]'}`}
                    >
                      <span className="font-semibold">{label}</span>
                      {current === opt && <Check size={18} />}
                    </button>
                    );
                  })}
                </div>
              )}

              {/* ── Encryption details ── */}
              {modal === 'encryption' && (
                <div className="px-6 pb-6 max-h-[80vh] overflow-y-auto">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[20px] font-semibold text-[#141900]">{tr("How your chats are protected")}</h3>
                    <button type="button" onClick={() => setModal(null)} aria-label={tr("Close")} className="icon-btn w-8 h-8 rounded-full lg-pill flex items-center justify-center shrink-0">
                      <X size={16} className="text-[#626554]" />
                    </button>
                  </div>
                  {[
                    ['Direct messages', 'Sent with XMTP using MLS (Messaging Layer Security). Only you and the other person can read them.'],
                    ['Server fallback', 'If XMTP is unavailable, a message can go through our server. Those messages are not end to end encrypted and are marked in the chat.'],
                    ['Calls', 'Voice and video use WebRTC with DTLS-SRTP. With IP masking on, media goes through a TURN relay only when the server has one configured; it stays encrypted either way.'],
                    ['Communities', 'Community posts are stored on our server and are not end to end encrypted.'],
                    ['Your account', 'Your wallet is your account. To use another device, sign in with the same wallet there.'],
                    ['Payments', `Private payments run on Aztec Alpha in ${PRIVATE_ASSET.phrase}, with a cap per payment and no external audit. ${FEE_PRIVACY.long}`],
                  ].filter(([t]) => !inPlayApp || (t !== 'Payments' && t !== 'Your account')).map(([t, d]) => (
                    <div key={t} className="py-3 border-t border-black/[0.05] first:border-0">
                      <p className="text-[14px] font-semibold text-[#141900]">{tr(t)}</p>
                      <p className="text-[13px] text-[#4b4f3b] leading-relaxed mt-0.5">{d.startsWith('Private payments run on Aztec Alpha') ? tr("Private payments run on Aztec Alpha in {asset}, with a cap per payment and no external audit.", { asset: PRIVATE_ASSET.phrase }) + ' ' + tr(FEE_PRIVACY.long) : tr(d)}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Auto-Delete ── */}
              {modal === 'auto_delete' && (
                <div className="px-6 pb-6">
                  <h3 className="text-[20px] font-semibold text-[#141900] mb-5">{tr("Disappearing messages")}</h3>
                  {AUTO_DELETE_OPTIONS.map(opt => (
                    <button
                      type="button"
                      key={opt}
                      onClick={() => { updateSetting('auto_delete_timer', opt); setModal(null); toast.success(tr("Timer saved")); }}
                      className={`w-full flex items-center justify-between p-4 rounded-2xl mb-2 transition-colors ${(settings.auto_delete_timer || 'off') === opt ? 'bg-[#141900] lg-ink text-white' : 'lg-card text-[#141900] hover:bg-[#e8e8e6]'}`}
                    >
                      <span className="font-semibold">{opt === 'off' ? tr("Disabled") : tr(opt)}</span>
                      {(settings.auto_delete_timer || 'off') === opt && <Check size={18} />}
                    </button>
                  ))}
                </div>
              )}

              {/* ── Font Size ── */}
              {modal === 'font_size' && (() => {
                // Design 226 (14 Dec 2026): two bubbles at the chosen size, five stops, the size in words and px.
                const level = textSizeLevel(settings.text_size ?? DEFAULT_TEXT_SIZE_LEVEL);
                const px = chatTextPx(level);
                const names = TEXT_SIZE_NAMES;
                return (
                  <div className="px-5 pb-5 flex flex-col gap-3" data-testid="text-size">
                    <h3 className="ld-title">{tr("Text size")}</h3>
                    <div className="ld-card ld-card--pad flex flex-col gap-2" aria-hidden="true">
                      <p className="self-start rounded-2xl bg-[var(--ld-subtle)] px-3 py-2 text-[#141900]" style={{ fontSize: `${px}px` }}>{tr("Is Thursday at 10 good for you?")}</p>
                      <p className="lg-ink self-end rounded-2xl bg-[#141900] px-3 py-2 text-white" style={{ fontSize: `${px}px` }}>{tr("Yes, perfect. I'll bring the plans.")}</p>
                    </div>
                    <div className="ld-card ld-card--pad">
                      <div className="flex items-center gap-3">
                        <span className="text-[12px] font-semibold text-[#141900]" aria-hidden="true">A</span>
                        <div role="radiogroup" aria-label={tr("Text size")} className="relative flex flex-1 items-center justify-between">
                          <span className="absolute left-2 right-2 top-1/2 h-px bg-[var(--ld-line)]" aria-hidden="true" />
                          {TEXT_SIZE_PX.map((v, i) => (
                            <button
                              key={v}
                              type="button"
                              role="radio"
                              aria-checked={i === level}
                              aria-label={`${tr(names[i])} · ${v} px`}
                              onClick={() => updateSetting('text_size', i)}
                              className="relative z-[1] flex h-11 w-11 items-center justify-center"
                            >
                              <span className={`block rounded-full ${i === level ? 'h-5 w-5 bg-[#141900]' : i < level ? 'h-2.5 w-2.5 bg-[#141900]' : 'h-2.5 w-2.5 bg-[#d3d4ce]'}`} />
                            </button>
                          ))}
                        </div>
                        <span className="text-[20px] font-semibold text-[#141900]" aria-hidden="true">A</span>
                      </div>
                      <p className="ld-meta text-center !mt-1 tabular-nums" role="status">{tr(names[level])} · {px} px</p>
                    </div>
                    <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><FileText size={16} aria-hidden="true" /></span><span>{tr("Changes the size of the text in your chats.")}</span></div>
                    {/* Design 235 (14 Dec 2026): on a computer, the browser's own zoom enlarges the whole window. */}
                    <div className="hidden md:block" data-testid="text-size-desktop-note">
                      <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><Monitor size={16} aria-hidden="true" /></span><span>{tr("On a computer you can also enlarge the whole window with Ctrl + and Ctrl − (⌘ + and ⌘ − on a Mac).")}</span></div>
                    </div>
                    <button type="button" onClick={() => setModal(null)} className="ld-btn ld-btn--primary">{tr("Done")}</button>
                  </div>
                );
              })()}

              {/* ── Font Family ── */}
              {modal === 'font_family' && (
                <div className="px-6 pb-6">
                  <h3 className="text-[20px] font-semibold text-[#141900] mb-2">{tr("Font family")}</h3>
                  <p className="text-[13px] text-[#626554] mb-5">{tr("Change the typeface used across all chat messages and transcripts.")}</p>
                  {CHAT_FONTS.map(font => {
                    const isSel = resolveChatFont(settings.font_family).id === font.id;
                    return (
                      <button
                        type="button"
                        key={font.id}
                        onClick={() => {
                          updateSetting('font_family', font.id as any);
                          setModal(null);
                          toast.success(tr("Font set to {label}", { label: tr(font.label) }));
                        }}
                        className={`w-full flex items-center justify-between p-4 rounded-2xl mb-2 transition-colors ${
                          isSel ? 'bg-[#141900] lg-ink text-white' : 'lg-card text-[#141900] hover:bg-[#e8e8e6]'
                        }`}
                      >
                        <div className="text-left">
                          <p className="font-semibold text-[15px]" style={{ fontFamily: font.stack, letterSpacing: font.letterSpacing }}>{tr(font.label)}</p>
                          <p className={`text-[12px] mt-0.5 ${isSel ? 'text-white/70' : 'text-[#626554]'}`}>{tr(font.desc)}</p>
                        </div>
                        {isSel && <Check size={18} />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ── Clear Cache ── */}
              {modal === 'history_backup' && <HistoryBackupSheet account={myAddress || address} onClose={() => setModal(null)} />}
              {modal === 'aztec_node' && !inPlayApp && <NodeChoiceSheet onClose={() => setModal(null)} />}
              {modal === 'call_relay' && <RelaySheet onClose={() => setModal(null)} />}
              {modal === 'payments_settings' && !inPlayApp && <PaymentsSettingsSheet onClose={() => setModal(null)} />}
              {modal === 'clearCache' && (() => {
                // Design 215 (14 Dec 2026): what goes and what stays, then one action. The board lists
                // space per chat; the app does not measure files per chat, so it lists what this button
                // really removes (purgeCache above), with sizes only where the browser reports them.
                const d = storageUsage?.details;
                const total = storageUsage?.originBytes != null ? formatBytes(storageUsage.originBytes) : null;
                const offline = d ? formatBytes(d.caches + d.serviceWorker) : null;
                const media = storageUsage ? formatBytes(storageUsage.mediaBytes) : null;
                const removed: { label: string; hint: string; size: { value: string; unit: string } | null }[] = [
                  { label: tr("Offline app files"), hint: tr("The app downloads them again on your next visit."), size: offline },
                  { label: tr("Prover parameters"), hint: tr("Downloaded again on your next private payment."), size: null },
                  { label: tr("Cached photos and previews"), hint: tr("Copies kept in this browser."), size: media },
                  { label: tr("Local copy of messages"), hint: tr("They come back from your encrypted inbox."), size: null },
                ];
                return (
                  <div className="px-5 pb-5 flex flex-col gap-3" data-testid="free-space">
                    <div>
                      <h3 className="ld-title">{tr("Clear cache")}</h3>
                      {total && <p className="ld-meta !mt-1 tabular-nums">{tr("{value} {unit} on this device", { value: total.value, unit: tr(total.unit) })}</p>}
                    </div>
                    <p className="ld-label">{tr("What is removed")}</p>
                    <ul className="ld-card list-none m-0 p-0">
                      {removed.map(r => (
                        <li key={r.label} className="ld-row" style={{ alignItems: 'flex-start' }}>
                          <span className="ld-row__text">
                            <span className="ld-body block" style={{ fontWeight: 500 }}>{r.label}</span>
                            <span className="ld-small block">{r.hint}</span>
                          </span>
                          {r.size && <span className="ld-meta tabular-nums shrink-0">{r.size.value} {tr(r.size.unit)}</span>}
                        </li>
                      ))}
                    </ul>
                    <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><Check size={16} aria-hidden="true" /></span><span>{tr("Your message database, private wallet, contacts and settings are kept. Ledger Chat reloads when it finishes.")}</span></div>
                    <button type="button" onClick={purgeCache} className="ld-btn ld-btn--secondary ld-btn--danger w-full" style={{ height: 48 }}>
                      <RefreshCw size={16} aria-hidden="true" />{tr("Clear cache")}
                    </button>
                    <button type="button" onClick={() => setModal(null)} className="ld-btn ld-btn--text w-full">
                      {tr("Cancel")}
                    </button>
                  </div>
                );
              })()}

              {/* ── Delete account (design 020): the server first, then this device ── */}
              {modal === 'deleteAccount' && (
                <DeleteAccountSheet
                  onClose={() => setModal(null)}
                  onDeleted={async () => {
                    await wipeLocalChatData(myAddress).catch(() => {});
                    toast.success(tr("Your account was deleted."));
                    await nuclearDisconnect().catch(() => {});
                  }}
                />
              )}

              {/* ── Nuke ── */}
              {modal === 'nuke' && (
                <NukeModalContent
                  onClose={() => setModal(null)}
                  onConfirm={deleteAllData}
                />
              )}

              {/* ── Sign out ── */}
              {modal === 'signout' && (
                <div className="px-6 pb-6">
                  <h3 className="text-[20px] font-semibold text-[#141900] mb-2">{tr("Sign out?")}</h3>
                  <p className="text-[14px] text-[#626554] mb-6 leading-relaxed">
                    {inPlayApp ? tr("This ends your session on this device. Your chats stay in your encrypted inbox; sign in again with the same account to see them.") : tr("This ends your session on this device and disconnects your wallet. Your chats stay in your encrypted inbox; sign in again with the same wallet to see them.")}
                  </p>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={confirmSignOut}
                    className={`w-full py-4 bg-[#c0362c] rounded-2xl text-white font-semibold text-[16px] ${signingOut ? 'opacity-60 cursor-wait' : ''}`}
                  >
                    {signingOut ? tr("Signing out…") : tr("Sign out")}
                  </button>
                  <button type="button" disabled={signingOut} onClick={() => setModal(null)} className="w-full py-3 mt-2 text-[#626554] font-semibold text-[16px]">
                    {tr("Cancel")}
                  </button>
                </div>
              )}


              {/* ── Blocked Addresses ── */}
              {modal === 'blocked_list' && <BlockListModal account={myAddress} onClose={() => setModal(null)} />}

              {/* ── Muted chats (053) ── */}
              {modal === 'muted_list' && <MutedChatsSheet account={myAddress} onClose={() => setModal(null)} />}

              {/* ── Notification exceptions (217) ── */}
              {modal === 'notify_exceptions' && <NotificationExceptionsSheet account={myAddress} doNotDisturb={!!settings.do_not_disturb} onClose={() => setModal(null)} />}

              {/* ── Accessibility (221) and More contrast (232) ── */}
              {modal === 'accessibility' && (
                <AccessibilityPanel
                  textSizeLabel={tr(textSizeName(settings.text_size ?? DEFAULT_TEXT_SIZE_LEVEL))}
                  highContrast={settings.high_contrast}
                  onHighContrast={v => updateSetting('high_contrast', v)}
                  onOpenTextSize={() => setModal('font_size')}
                  onClose={() => setModal(null)}
                />
              )}

              {/* ── Emoji (234) ── */}
              {modal === 'emoji_style' && (
                <EmojiStylePanel value={settings.emoji_style} onChange={v => updateSetting('emoji_style', v)} onClose={() => setModal(null)} />
              )}

              {/* ── Manage Media ── */}
              {modal === 'manage_media' && (() => {
                // Design 215 (14 Dec 2026): the size on this device, one row per kind with its own action,
                // and what stays. Only photos and previews cached as data in this browser are measured
                // here (lib/storage/usage.ts), so that is the one row; there is no split per chat.
                const media = formatBytes(storageUsage?.mediaBytes ?? 0); const mediaCount = storageUsage?.mediaCount ?? 0;
                return (
                  <div className="px-5 pb-5 flex flex-col gap-3" data-testid="manage-media">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <h3 className="ld-title">{tr("Manage media")}</h3>
                        <p className="ld-meta !mt-1 tabular-nums" aria-busy={!storageUsage}>{storageUsage ? tr("{value} {unit} on this device", { value: media.value, unit: tr(media.unit) }) : tr("Checking…")}</p>
                      </div>
                      <button type="button" onClick={() => setModal(null)} className="ld-icon-btn" aria-label={tr("Close")}><X size={20} aria-hidden="true" /></button>
                    </div>
                    <div className="ld-card">
                      <div className="ld-row">
                        <span className="ld-row__icon" aria-hidden="true"><HardDrive size={18} /></span>
                        <span className="ld-row__text">
                          <span className="ld-body block" style={{ fontWeight: 500 }}>{tr("Cached photos and previews")}</span>
                          <span className="ld-small block tabular-nums">{mediaCount === 1 ? tr("1 media item") : tr("{mediaCount} media items", { mediaCount })} · {media.value} {tr(media.unit)}</span>
                        </span>
                        <button
                          type="button"
                          disabled={mediaCount === 0}
                          onClick={() => { const n = purgeCachedMedia(); toast.success(n === 1 ? tr("Cleared 1 cached item") : tr("Cleared {count} cached items", { count: n })); setStorageTick(t => t + 1); setModal(null); }}
                          className="ld-btn ld-btn--secondary ld-btn--compact ld-btn--danger"
                          style={{ minHeight: 44 }}
                          aria-label={tr("Clear media cache")}
                        >{tr("Clear")}</button>
                      </div>
                    </div>
                    <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span><span>{tr("Only the copies kept in this browser are removed. Your messages are not touched.")}</span></div>
                    <button type="button" onClick={() => setModal(null)} className="ld-btn ld-btn--text w-full">{tr("Cancel")}</button>
                  </div>
                );
              })()}

              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </motion.div>
  );
};

