"use client";
import { WalletGlyph } from '@/components/chat/WalletGlyph';
import { ChatListRow, formatRowTime } from '@/components/chat/list/ChatListRow';
import { ChatListFilters, ChatListFilterEmpty, ChatListInboxEmpty, ChatListLoading, ChatListSection } from '@/components/chat/list/ChatListChrome';
import { ArchivedEntry, ArchivedHeader, ArchivedNote } from '@/components/chat/list/ArchivedChats';
import { LocalSearchResults } from '@/components/chat/list/LocalSearchResults';
import { localSearch, searchableOf, type SearchChat, type SearchItem, type SearchKind } from '@/lib/chat/local-search';
import { unwrapMessage } from '@/lib/chat/unwrap-message';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { DeviceChangeLine } from '@/components/chat/conversation/DeviceChangeLine';
import { deviceChangesFor, isDeviceNotice, lastSeenDevices, observePeerDevices, readPeerDevices, withDeviceNotices, type DeviceChange } from '@/lib/chat/device-change';
import { SamePersonLayer } from '@/components/chat/same-person/SamePersonSheets';
import { useSamePerson } from '@/hooks/useSamePerson';
import { SIGNAL as SAME_PERSON_SIGNAL } from '@/lib/same-person/core';
import { hear as hearSamePerson } from '@/lib/same-person/service';
import { HeaderMenu } from '@/components/chat/conversation/HeaderMenu';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { ReportMessageSheet } from '@/components/chat/ReportMessageSheet';
import { accountReportBody } from '@/lib/moderation/report-reasons';
import { ForwardSheet } from '@/components/chat/ForwardSheet';
import { PhotoEditorSheet } from '@/components/chat/conversation/PhotoEditorSheet';
import { opensPhotoEditor } from '@/lib/chat/photo-edit';
import { CameraSheet } from '@/components/chat/conversation/CameraSheet';
import { usesInAppCamera } from '@/lib/chat/in-app-camera';
import { ScheduledMessagesSheet } from '@/components/chat/ScheduledMessagesSheet';
import { whenLabel } from '@/components/chat/ScheduleMessageSheet';
import { ChatListDesktopTitle, ChatListMobileBar, ChatListSearch } from '@/components/chat/list/ChatListHeader';
import { ChatPickPane } from '@/components/chat/list/ChatPickPane';
import { ChatSelectionActions, ChatSelectionHeader } from '@/components/chat/list/ChatSelection';
import { bulkNotice, deleteQuestion, liveSelection, planSelection, startChatSelection, toggleChatSelection, type BulkAction } from '@/lib/chat/list-selection';
import { OFFER_FRESH_MS, isFreshOffer, pendingCallOffer, ringWindowMs } from '@/lib/calls/pending-offer';
import { SIGNAL_SKEW_CROSS_DEVICE_MS, SIGNAL_SKEW_SAME_CLOCK_MS, signalBelongsToCall } from '@/lib/calls/ring-guard';
import { BUSY_HEARTBEAT_MS, BUSY_TTL_MS, CALL_TABS_CHANNEL, busyElsewhere, fromCalledPeer, isAnswerDial, readCallTabsMessage, ringMayPlay, stopsRingHere } from '@/lib/calls/ring-guard';
import { CallsIcon, ChatsIcon, CommunitiesIcon, ContactsIcon, PaymentsIcon, SettingsIcon, StatusIcon } from '@/components/chat/icons/LedgerIcons';
import { pinLockEnabled } from '@/lib/auth/pin-lock';
import { classifyChatScan } from '@/lib/scan/chatScan';
import { BootWait } from '@/components/layout/BootWait';
import { MapPin, Copy, LogOut, Trash2, UserPlus, Settings, Clock, Lock, Bell, Users, AlertTriangle, ChevronRight, Wifi, Zap, X, Bookmark } from 'lucide-react';
import React, { useState, useEffect, useRef, useCallback, useMemo, useDeferredValue } from 'react';
import Link from 'next/link';
import { parseValueHandoff, VALUE_HANDOFF_EVENT, type ValueHandoff } from '@/lib/chat/value-handoff';
import { createPortal } from 'react-dom';
import { Video, VideoOff, Phone, PhoneOff, Mic, MicOff, Volume2, Paperclip, BarChart2, Wallet, Flame, Heart, Image as ImageIcon, Map as MapIcon, Bot } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import type Peer from 'peerjs';
import { useSystemAccount } from '@/hooks/useSystemAccount';
import { useSignMessage, useReconnect } from 'wagmi';
import { useSystemSignOut } from '@/hooks/useSystemSignOut';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { callDurationSeconds, callRecordStatus, monotonicMs, wasAnswered } from '@/lib/calls/finish';
import { diag, short } from '@/lib/xmtp/diag';
import { reportDelivery } from '@/lib/xmtp/client';
import { pqTransformList } from '@/lib/xmtp/pq-bridge';
import { MOVED_EVENT } from '@/lib/xmtp/settle';
import { OTHER_TAB_NOTICE, PAUSED_TAB_PATH, watchTabLease } from '@/lib/xmtp/tab-presence';
import { messageDbWiped } from '@/lib/xmtp/db-lock';
import { getXMTPClient, peerRegistration, sendMessage, getMessages, destroyXMTPClient, nsToDate, discoverNewPeers, scanDmsForActivity, scanGroupsForActivity, forgetResolvedPeer, streamMessages, streamGroupCreations, streamDmCreations, resolveSenderAddress, extractPeerAddress, revokeXMTPInstallations, syncOfflineQueue, installPublishFlushListeners, flushPendingPublishes, recentDmMessages, recentDmMessagesFull, getOpenXmtpClient, outboxPass, waitsToPublish } from '@/lib/xmtp/client';
import { classifyStreamConversation, isGroupConversation, isXmtpConversationId, loadCachedCommunityGroupIds, saveCachedCommunityGroupIds } from '@/lib/xmtp/group-routing';
import { hasSyncGroupName } from '@/lib/sync/xmtpSyncChannel';
import { expiredMutes, muteEnd, type MuteChoice } from '@/lib/chat/mute';
import { undoToastOptions } from '@/lib/chat/swipe-undo';
import { lastSeenText } from '@/lib/chat/presence';
import { MuteSheet } from '@/components/chat/MuteSheet';
import { SaveContactSheet } from '@/components/chat/SaveContactSheet';
import { contactSheetMode } from '@/lib/chat/contact-name';
import { PermissionSheet, type PermissionAsk } from '@/components/chat/PermissionSheet';
import { isCommunityGroup, isLegacyCommunityGroupName } from '@/lib/communities/group-marker';
import { encodeDraft, inputAfterRemoteDraft } from '@/lib/chat/draft-sync';
import { syncCommunitiesMlsMembership } from '@/lib/communities/mls';
import { JoinRequestSentSheet, requestedCommunityName } from '@/components/communities/JoinRequestSentSheet';
import { completeSessionHandshake } from '@/lib/scan/sessionHandshake';
import { PadlockLoader } from '@/components/terminal/PadlockLoader';
import { engineErrorText, INIT_ERROR, initErrorKind, passkeyClosed } from '@/lib/chat/init-errors';
import { HLLogo } from '@/components/shared/HLLogo';
import { TuringShieldGate } from '@/components/auth/TuringShieldGate';
import type { ChatClient as Client } from '@/lib/xmtp/contract';
import { useSettingsStore } from '@/lib/store/useSettingsStore';
import { useWalletStore } from '@/lib/store/wallet-store';
import { toast } from 'sonner';
import { chatTextPx, DEFAULT_TEXT_SIZE_LEVEL } from '@/lib/chat/textSize';
import { loadBlockList, BLOCK_LIST_EVENT } from '@/lib/chat/blockList';
import { applyPeerBlock, applySyncedBlocks, hydrateServerBlocks, callPreflight } from '@/lib/chat/blockActions';
import { resolveChatFont } from '@/lib/chat/fonts';
import { BoundedLRU } from '@/lib/core/BoundedLRU';
import { every } from '@/lib/perf/clock';
import { idleStorage } from '@/lib/perf/idle-storage';
import { contentText } from '@/lib/chat/normalizeContent';
import { isControlContent, isControlMessage, isHlPayload, isSealedPqEnvelope } from '@/lib/xmtp/message-kind';
import { isGroupActiveFor, readGroupRoster } from '@/lib/xmtp/groups';
import { groupMembersLine, type GroupRoster, type GroupSummary } from '@/lib/chat/group-roster';
import { createChatMessageRecord } from '@/lib/chat/messageRecord';
import { frameBudget } from '@/lib/perf/scheduler';
import { sendBurnSeconds } from '@/lib/chat/autoDelete';
import { deriveCallLog, callLogMessages, decodeCallEntry, callEntryLabel, isCallSignal, CALL_LOG_PREFIX, latestCall, callEntryAt, encodeCallEntry, type CallSignal } from '@/lib/chat/callLog';
import { startDeviceSync, stopDeviceSync, handleDeviceSyncMessage, syncDeviceSync, setSynced, getSynced, getDeviceStore, DEVICE_SYNC_EVENT, type DeviceSyncEventDetail } from '@/lib/sync/runtime';
import { bellCount } from '@/lib/notifications/inbox';
import { backoffDelay } from '@/lib/net/retry';
import { HISTORY_RELAYED_EVENT, type HistoryRelayedDetail } from '@/lib/sync/history-relay-runtime';
import { vault } from '@/lib/core/SecureVault';
import { getLocalContacts, saveLocalContact, resolveContactName, LocalContact } from '@/lib/wallet/localAddressBook';
import { collapseCallRecords, getCallHistory, saveCallRecord, CallRecord } from '@/lib/wallet/callHistory';
// Rarely shown: fetched on first use, not parsed with /chat.
const LedgerChatOnboarding = dynamic(() => import('@/components/chat/LedgerChatOnboarding').then(m => ({ default: m.LedgerChatOnboarding })), { ssr: false });
import { LedgerChatStatusBar } from '@/components/chat/LedgerChatStatusBar';
import { SafeErrorBoundary } from '@/components/ui/SafeErrorBoundary';
import { useLedgerChatPresence } from '@/hooks/useLedgerChatPresence';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { useCommunityWelcomer } from '@/hooks/useCommunityWelcomer';
import { useOwnDevicesCoverage } from '@/hooks/useOwnDevicesCoverage';
import { useOwnNameWatch } from '@/hooks/useOwnNameWatch';
import { useNamesTalk } from '@/hooks/useNamesTalk';
import { hearHead as hearNames } from '@/lib/transparency/gossip';
import { useViewingTalk } from '@/hooks/useViewingTalk';
import { hearViewing } from '@/lib/payments/viewing-signals';
import { countRender } from '@/lib/perf/render-count';
import { useUserEvents } from '@/hooks/useUserEvents';
import { pacedWhileLive, userEvents } from '@/lib/events/client';
import { PrivateNotesRow, PrivateNotesView } from '@/components/chat/PrivateNotesView';
import { MediaViewer } from '@/components/chat/MediaViewer';
import { viewerHeading } from '@/lib/chat/media-viewer';
import { CameraIcon, MicIcon, PlusIcon as ComposerPlusIcon, StickerIcon } from '@/components/chat/ComposerIcons';
import { useCompactLayout } from '@/lib/layout/mobileViewport';
import { extensionForRecording, pickRecordingMimeType } from '@/lib/chat/recording';
import { moderateContent, sanitizeFilename, isAllowedMimeType, checkRateLimit } from '@/lib/utils/contentFilter';
import { ledgerAnalytics, trackMessageSent, trackCallStarted, trackCallAnswered, trackAttachmentSent, trackFeatureUsed } from '@/lib/utils/ledgerAnalytics';
import { notificationEngine } from '@/lib/wallet/NotificationEngine';
import { Search, Phone as PhoneIcon, Clock as ClockIcon } from 'lucide-react';
// Rarely shown: fetched on first use, not parsed with /chat.
const EncryptionInfoSheet = dynamic(() => import('@/components/chat/EncryptionInfoSheet').then(m => ({ default: m.EncryptionInfoSheet })), { ssr: false });
import { callNotification, hidesNotificationContent, messageNotification, pushRelayText } from '@/lib/privacy/defaults';
import { chatAlwaysNotifies, quietForChat } from '@/lib/chat/notify-exceptions';
import { editTimeLeft, mayEdit, mayRevoke, sentAtMs, withinEditWindow } from '@/lib/chat/message-authority';
import { wasVerified } from '@/lib/chat/verified-contacts';
import { parseArticle } from '@/lib/chat/article';

import { useLedgerSettings } from '@/lib/hooks/useLedgerSettings';
import { pxeEngine } from '@/lib/wallet/SettingsEnginePXE';
import { useSettingsEffect, playMessageSound, playKeyboardClick, getChatBgStyle } from '@/lib/hooks/useSettingsEffect';
import '@/app/ledger-chat-settings.css';
import { VirtualizedMessageList } from '@/components/chat/VirtualizedMessageList';
import { revealMessage } from '@/lib/chat/reveal-message';
import { canLinkMessage, isMessageLink, messageLink, parseMessageLinkHash, resolveMessageLink, type LinkContext, type LinkTarget } from '@/lib/chat/message-link';
import { Link2 } from 'lucide-react';
import { isOwnMessage, messageTimeMs, threadIndex, threadOf } from '@/lib/chat/reply-thread';
import { ReplyThreadSheet } from '@/components/chat/conversation/ReplyThreadSheet';
import { hasQuote } from '@/lib/chat/unwrap-message';
import { parseStoryReplyId, storyReplyContext } from '@/lib/chat/story-reply';
import { StoryReplyBanner } from '@/components/chat/status/StoryQuote';
import { CrystalNavBar, NavTab } from '@/components/chat/CrystalNavBar';
import { GlassTabs } from '@/components/ui/GlassTabs';
import SwipeableConversationRow from '@/components/chat/SwipeableConversationRow';
import { ThemePickerSheet, chatThemeStyle, canvasStyle, canvasTone, type AppearanceTab } from '@/components/chat/ThemePickerSheet';
import { chromeTone, findChatTheme, isChatThemeId, type ChatTheme } from '@/lib/chat/themes';
import { isBubbleStyleId } from '@/lib/chat/bubbleStyles';
import { resolveWallpaper } from '@/lib/chat/wallpapers';
import { StickerSceneHost } from '@/components/chat/StickerSceneHost';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { previewWords } from '@/lib/i18n/preview';
import { moneyInApp } from '@/lib/edition/play';
import { isMoneyMessage } from '@/lib/edition/money-messages';
import { moneyOnly, useMoneyInApp, useMoneySheet } from '@/components/edition/useMoneyInApp';
// Panels, sheets and tabs that open on demand load on demand: less JavaScript to parse and keep
// in memory when the chat opens (the emoji picker and QR scanner alone are several hundred KB).
const ScanCodeSheet = dynamic(() => import('@/components/scan/ScanCodeSheet').then(m => m.ScanCodeSheet), { ssr: false });
const LedgerSettingsFull = dynamic(() => import('@/components/chat/LedgerSettingsFull').then(m => m.LedgerSettingsFull), { ssr: false });
const LedgerChatProfile = dynamic(() => import('@/components/chat/LedgerChatProfile').then(m => m.LedgerChatProfile), { ssr: false });
const LedgerChatVaultManager = dynamic(() => import('@/components/chat/LedgerChatVaultManager').then(m => m.LedgerChatVaultManager), { ssr: false });
const ProfileSharePanel = dynamic(() => import('@/components/chat/profile/ProfileShare').then(m => m.ProfileSharePanel), { ssr: false });
const WalletAddressPanel = dynamic(() => import('@/components/chat/profile/ProfileShare').then(m => m.WalletAddressPanel), { ssr: false });
const UsernameEditor = dynamic(() => import('@/components/chat/profile/ProfileShare').then(m => m.UsernameEditor), { ssr: false });
const LedgerChatUserSearch = dynamic(() => import('@/components/chat/LedgerChatUserSearch').then(m => m.LedgerChatUserSearch), { ssr: false });
const ContactRequestsPanel = dynamic(() => import('@/components/chat/ContactRequestsPanel').then(m => m.ContactRequestsPanel), { ssr: false });
const ContactInfoPanel = dynamic(() => import('@/components/chat/ContactInfoPanel').then(m => m.ContactInfoPanel), { ssr: false });
const LedgerUpdatesTab = dynamic(() => import('@/components/chat/LedgerUpdatesTab').then(m => m.LedgerUpdatesTab), { ssr: false });
const BurnTimerSheet = dynamic(() => import('@/components/chat/BurnTimerSheet').then(m => m.BurnTimerSheet), { ssr: false });
const NativeCryptoSendModal = moneyOnly(dynamic(() => import('@/components/chat/NativeCryptoSendModal').then(m => m.NativeCryptoSendModal), { ssr: false }));
const SendTipModal = moneyOnly(dynamic(() => import('@/components/chat/SendTipModal').then(m => m.SendTipModal), { ssr: false }));
const ScheduleMessageSheet = dynamic(() => import('@/components/chat/ScheduleMessageSheet').then(m => m.ScheduleMessageSheet), { ssr: false });
const ChatDetailsPanel = dynamic(() => import('@/components/chat/ChatDetailsPanel').then(m => m.ChatDetailsPanel), { ssr: false });
const ScheduleMeetingSheet = dynamic(() => import('@/components/chat/ScheduleMeetingSheet').then(m => m.ScheduleMeetingSheet), { ssr: false });
const InChatSearch = dynamic(() => import('@/components/chat/InChatSearch').then(m => m.InChatSearch), { ssr: false });
const LedgerCallsTab = dynamic(() => import('@/components/chat/LedgerCallsTab').then(m => m.LedgerCallsTab), { ssr: false });
const LedgerCommunitiesTab = dynamic(() => import('@/components/chat/LedgerCommunitiesTab').then(m => m.LedgerCommunitiesTab), { ssr: false });
const CommunityManage = dynamic(() => import('@/components/communities/CommunityManage').then(m => m.CommunityManage), { ssr: false });
const CommunityReader = dynamic(() => import('@/components/communities/CommunityReader').then(m => m.CommunityReader), { ssr: false });
const ExpressionPicker = dynamic(() => import('@/components/chat/ExpressionPicker').then(m => m.ExpressionPicker), { ssr: false });
const ZkMoneyModal = moneyOnly(dynamic(() => import('@/components/chat/ZkMoneyModal').then(m => m.ZkMoneyModal), { ssr: false }));
const ZkWalletPanel = moneyOnly(dynamic(() => import('@/components/zk/PrivateWalletPanel').then(m => m.PrivateWalletPanel), { ssr: false }));
const ZkStreamManager = moneyOnly(dynamic(() => import('@/components/zk/ZkStreamManager').then(m => m.ZkStreamManager), { ssr: false }));
const ZkInvoiceModal = moneyOnly(dynamic(() => import('@/components/zk/ZkInvoiceModal').then(m => m.ZkInvoiceModal), { ssr: false }));
import { encodeStreamPayload, type ZkPaymentStream } from '@/lib/zk/zkStreaming';
import { giftsConfig, giftsOn, giftsShown } from '@/lib/gifts/config';
import { agreementMessageKind, agreementPreview, isAgreementMessage } from '@/lib/aztec/agreement-message';
import { PAY_REQUEST_EVENT, isPayPrefill, requestNamedInHistory, type PayPrefill } from '@/lib/payments/request-draft';
import { parsePaymentMessage } from '@/lib/payments/payment-message';
import { paymentNoticeDeduper } from '@/lib/payments/notice-outbox';
import { usePaymentNoticeOutbox } from '@/hooks/usePaymentNoticeOutbox';
import { PaymentNoticePending } from '@/components/chat/PaymentNoticePending';
import { showsComposerPay } from '@/lib/payments/pay-entry';
import { AZTEC_WALLET_CONFIG, networkLabel } from '@/lib/aztec/wallet/config';
import { AlphaNetworkBanner as AlphaNetworkBannerWeb } from '@/components/zk/AlphaNetworkBanner';
const AlphaNetworkBanner = moneyOnly(AlphaNetworkBannerWeb);
import { SyncStatusStrip } from '@/components/chat/SyncStatusStrip';
import { StoriesRow } from '@/components/chat/list/StoriesRow';
import { SharedTextBanner } from '@/components/chat/SharedTextBanner';
import { isTombstone, REVOKED_MARK, tombstoneOf } from '@/lib/chat/revoked-tombstone';
import { ScamShieldBanner } from '@/components/chat/safety/ScamShieldBanner';
import { detectSecret, loadWordlist, SECRET_TEXT, type SecretKind } from '@/lib/safety/secret-guard';
import { useAgentEntry } from '@/lib/assistant/pilot';
import { askableFile, messagesBefore, quotable } from '@/lib/assistant/handoff';
import type { Quote } from '@/lib/assistant/types';
import { loadAttachment } from '@/components/chat/RemoteAttachmentBubble';
import { AgentRow } from '@/components/assistant/AgentRow';
import { mergeIntoDraft } from '@/lib/chat/share-target';
import { RevokedDeviceBanner } from '@/components/chat/RevokedDeviceBanner';
import { attachmentPreview, isAttachmentMessage, parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import { formatBytes, parseLargeFileMessage } from '@/lib/chat/large-file';
import { isRecordMessage, legacyPreview, parseLegacyMessage, parseRecordMessage, recordPreview } from '@/vendor/ledger-record/src/index';
import { AVATAR_RADIUS, UserAvatar } from '@/components/chat/UserAvatar';
import { RecordSendError, sealFileMessage, sealNoteInsideMessage, sealNoteMessage } from '@/lib/chat/seal-record';
import { epochForPeer, RecordEpochError, setRecordEpochProvider } from '@/lib/chat/record-epoch';
import { installRecordWorker } from '@/lib/chat/record-worker';
import { prepareAttachmentMessage, AttachmentError } from '@/lib/chat/send-attachment';
const AgreementComposer = moneyOnly(dynamic(() => import('@/components/chat/AgreementComposer').then(m => m.AgreementComposer), { ssr: false }));
const GiftShop = dynamic(() => import('@/components/gifts/GiftShop').then(m => m.GiftShop), { ssr: false });
const GiftLook = dynamic(() => import('@/components/gifts/GiftLook').then(m => m.GiftLook), { ssr: false });
const GiftOwed = dynamic(() => import('@/components/gifts/GiftOwed').then(m => m.GiftOwed), { ssr: false });
const GiftWallet = dynamic(() => import('@/components/gifts/GiftWallet').then(m => m.GiftWallet), { ssr: false });
const PaymentRequestComposer = moneyOnly(dynamic(() => import('@/components/chat/PaymentRequestComposer').then(m => m.PaymentRequestComposer), { ssr: false }));
const IncomingPaymentNotifier = moneyOnly(dynamic(() => import('@/components/chat/IncomingPaymentNotifier').then(m => m.IncomingPaymentNotifier), { ssr: false }));
import { encodeInvoicePayload, parseInvoicePayload, type ZkInvoice } from '@/lib/zk/zkInvoice';
import { commandMenu, parseComposerCommand, type ComposerCommandId } from '@/lib/chat/composerCommands';
import { SHARE_ADDRESS_EVENT, buildAddressRequest } from '@/lib/payments/address-request';
import { AGENT_REPLY_EVENT, type AgentReplyDetail } from '@/lib/agents/linked-agents';
import { usePushNotifications } from '@/lib/push/usePushNotifications';
import { getSelfLink, remoteSign, RemoteSignError, remoteSignText } from '@/lib/link/channel';
import type { ExpressionTab } from '@/components/chat/ExpressionPicker';
import { LinkedDeviceApprover } from '@/components/link/LinkedDeviceApprover';
import { HistoryRequestSheet } from '@/components/link/HistoryRequestSheet';
import { DeviceKeyApprover } from '@/components/link/DeviceKeyApprover';
import { NewDeviceNotice } from '@/components/link/NewDeviceNotice';
import { LottieSendButton } from '@/components/chat/LottieSendButton';
import { NewConversationLottie, SendConfirmationBurst, preloadSendConfirmation } from '@/components/chat/ChatLottie';
import { useActivities } from '@/lib/activities/store';
import { useCallMedia } from '@/lib/activities/call-media';
import { notifyMessage, notifyMissedCall, notifyPaymentReceived, useCallActivitySync, useRecordingActivitySync } from '@/lib/activities/hooks';
import { showsInAppNotice } from '@/lib/activities/in-app-notice';
import { chatDB } from '@/lib/chat/indexeddb';
// Rarely shown: fetched on first use, not parsed with /chat.
const AskSheet = dynamic(() => import('@/components/assistant/AskSheet').then(m => ({ default: m.AskSheet })), { ssr: false });
const SavedMessagesModal = dynamic(() => import('@/components/chat/SavedMessagesModal').then(m => ({ default: m.SavedMessagesModal })), { ssr: false });
// Rarely shown: fetched on first use, not parsed with /chat.
const KeyboardShortcutsModal = dynamic(() => import('@/components/chat/KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal })), { ssr: false });
import { hiddenIds, isHidden, markDeletedForMe, markRevoked, shouldHonourRevoke } from '@/lib/chat/deleted-messages';
import { getPeerProfile, requestPeerProfile, setPeerProfile, subscribePeerProfile } from '@/lib/chat/peerProfiles';
import { canMove as canMoveCall } from '@/lib/calls/machine';
import { coldContactDecision, quarantinePeer, setAdmittedPeers } from '@/lib/g8/quarantine';
import { compareChats, newerLastAt, orderChats, uniqueChats } from '@/lib/chat/chat-order';
import type { ListFilter } from '@/components/chat/list/ChatListChrome';
import { ChatFolderEditor, ChatFoldersSheet } from '@/components/chat/list/ChatFolders';
import { canFileChat, createFolder, deleteFolder, editFolder, folderChatCount, folderFilter, folderIdOfFilter, folderProblemText, inFolder, type FolderProblem } from '@/lib/chat/chat-folders';
import { useChatFolders } from '@/lib/chat/use-chat-folders';
import { clipPreview, groupDmEntriesByPeer, isEmptyChatLine, normalizeChatList, peerKey, profileNameOrNull, queueMessageId, readMarkMs } from '@/lib/chat/chat-list';
import { isPasskeySession, signWithPasskey } from '@/lib/g8/passkeyAccount';
import { IdentityWelcome } from '@/components/personhood/IdentityWelcome';
import { EthereumAccessNotice as EthereumAccessNoticeWeb } from '@/components/personhood/EthereumAccessNotice';
const EthereumAccessNotice = moneyOnly(EthereumAccessNoticeWeb);
import { GoldTick } from '@/components/personhood/GoldTick';
import { ContactsList } from '@/components/chat/list/ContactsList';
import { NewChatSheet } from '@/components/chat/list/NewChatSheet';
import { startTarget } from '@/lib/chat/new-chat';
import { prefetchVerifiedNames, useVerifiedNamesVersion, verifiedNameOf } from '@/lib/personhood/verified-names';

/** Per-message stream logs cost main-thread time on busy accounts: off unless asked for. */
const STREAM_DEBUG = typeof window !== 'undefined' && (() => { try { return window.localStorage.getItem('hl_debug_stream') === '1'; } catch { return false; } })();
import { redeemPendingInvite } from '@/lib/g8/inviteClient';
import { RequestBanner } from '@/components/g8/RequestBanner';
import { deletionWatermark, decideIncoming, streamGate, isPreDeleteId, saveDeleteSnapshot, reviveDeletedChat, collectPreDeleteHistory } from '@/lib/chat/incoming-revival';
import { createSingleFlightRunner } from '@/lib/chat/poll-runner';
import { clearedAtMs, clearRescuedMessages, deletedAtMs, hiddenAfterDelete, isRescuedMessage, lineWasCleared, markCleared, markDeleted, markRescuedMessage, previewAfterClear, previewAfterDelete, survivesClear, toMs, unmarkDeleted } from '@/lib/chat/cleared-chats';










interface ConversationMeta {
  peerAddress: string;
  lastMessage?: string;
  lastAt?: Date;
  unreadCount?: number;
}

/** Attach-menu entries hidden when Settings → Payments → "Payments in chats" is off. */
const PAYMENT_DRAWER_IDS = new Set(['zkmoney', 'zkstream', 'agreement', 'zkinvoice', 'payment', 'tip']);

/** forceAutoInit=true: always auto-init XMTP even on mobile (used by /chat route) */
export interface LedgerChatProps {
  forceAutoInit?: boolean;
  /** False while the chat is kept alive off /chat for a live call (ChatKeepAlive): the call then
   *  leaves the full-screen stage for the floating window or the island. */
  surfaceVisible?: boolean;
  /** Brings the user back to /chat (used when "Open the full call" is pressed elsewhere). */
  onRequestVisible?: () => void;
}

// The article editor (with KaTeX) loads only when someone writes an article.
const ArticleEditor = React.lazy(() => import('@/components/chat/article/ArticleEditor'));

/** Signal-style quick reactions. The emoji are the content being picked (user content, not chrome). */
const QUICK_EMOJIS = ['❤️', '👍', '👎', '😂', '😮', '😢', '🙏'];

function Avatar({ address, isMe = false, size = 44 }: { address: string; isMe?: boolean; size?: number }) {
  // One avatar everywhere (components/chat/UserAvatar.tsx): your photo on you, a contact's photo,
  // else the 10 × 10 mosaic of the address.
  return <UserAvatar address={address} isMe={isMe || undefined} size={size} />;
}

const shortAddr = (addr: string) => formatAddress(addr);

/**
 * Width from which the chat list and the conversation sit side by side (1024 px until 9 December
 * 2026). From 900 to 1023 px the list ends at the middle of the window, which on the inner display
 * of iPhone Duo (951 px) is the fold; from 1024 px it is 384 px wide, as before. A phone
 * (html[data-hl-device="phone"], app/glassmorphism.css) keeps one pane whatever width it reports.
 * docs/design/IPHONE_DUO.md.
 */
const TWO_PANES_FROM = 900;
const twoPanesNow = () =>
  typeof window !== 'undefined' && window.innerWidth >= TWO_PANES_FROM && document.documentElement.getAttribute('data-hl-device') !== 'phone';
/**
 * Typing signals are real XMTP messages: each one is published, stored by the network and by both
 * devices. One every 5 s (was 3 s) is 40 % fewer of them while someone types; the receiver keeps
 * "typing…" for 7 s after the last one, so it stays on without flicker.
 */
const TYPING_SIGNAL_EVERY_MS = 5_000;
const TYPING_SHOWN_MS = 7_000;

export const isSystemSignal = (content: any): boolean => {
  if (typeof content !== 'string') return false;
  return content.startsWith('__CALL_') ||
         content.startsWith('__REACT__') ||
         content.startsWith('__PIN__') ||
         content.startsWith('__UNPIN__') ||
         content.startsWith('__REVOKE__') ||
         content.startsWith('__EDIT__') ||
         content.startsWith('__READ__') ||
         content.startsWith('__DELIVERED__') ||
         content.startsWith('__VOTE__') ||
         content.startsWith('__TYPING__') ||
         content.startsWith('__KEY_') ||
         content.startsWith('__SIGNAL_') ||
         content.startsWith('__CLEAR__') ||
         // Community history capsules and requests (lib/communities/mls-history-backfill.ts): data, never a message.
         content.startsWith('__HL_HIST_') ||
         // Post-quantum key exchange, device sync, history relays and XMTP control payloads
         // (lib/xmtp/message-kind.ts): never a preview, never a bubble (23 Dec 2026).
         isControlContent(content);
};

/**
 * Messages whose text carries secrets: agreement invitations (escrow secrets)
 * and encrypted attachments (the file key). They are only ever shown through
 * formatMessagePreview(): never copied, quoted in a reply or notified as text.
 */
/** What may be stored or shown as a conversation's last message: never the text of a secret-bearing message. */
// Scheduled-call invitations are stored as their label too: the list keeps only the first 30 characters, which would cut the JSON.
// Articles too: the list would show the start of their JSON.
const lastMessageOf = (content: string): string => (carriesSecret(content) || (typeof content === 'string' && (content.includes('__MEETING__::') || content.includes('__ARTICLE__::'))) ? formatMessagePreview(content) : content);

const carriesSecret = (content: unknown): boolean => {
  if (typeof content !== 'string') return false;
  // Reply, burn, thread and forward wrappers all end in "__::".
  const inner = content.startsWith('__') && content.includes('__::') ? (content.split('__::').pop() || '') : content;
  return isAgreementMessage(content) || isAgreementMessage(inner) || isAttachmentMessage(inner) || isRecordMessage(content) || isRecordMessage(inner);
};

export const formatMessagePreview = (content: string): string => {
  if (typeof content !== 'string') return 'Message';
  if (content === REVOKED_MARK) return 'This message was deleted';
  if (isSystemSignal(content)) return '';
  // Replies, disappearing, thread and forward wrappers off, in one pass (lib/chat/unwrap-message.ts).
  const { text: unwrapped, burn: isBurn } = unwrapMessage(content);
  // Forwarded: what it is counts, and a plain text keeps its mark.
  const cleanContent = unwrapped.replace(/^\[Forwarded\] /, '');

  // Agreement invitations carry secrets: never preview or notify their text.
  const agreementKind = agreementMessageKind(cleanContent);
  if (agreementKind) return agreementPreview(agreementKind);
  // Encrypted attachments carry their decryption key: never preview or notify their text.
  const remoteAttachment = parseAttachmentMessage(cleanContent) ?? parseLargeFileMessage(cleanContent);
  if (remoteAttachment) return attachmentPreview(remoteAttachment);
  // A large-file message that does not parse still carries a key: never show its text.
  if (isAttachmentMessage(cleanContent)) return 'File';
  if (isRecordMessage(cleanContent)) {
    const modern = parseRecordMessage(cleanContent);
    if (modern) return recordPreview(modern);
    const older = parseLegacyMessage(cleanContent);
    if (older) return legacyPreview(older);
    return 'Sealed note';
  }
  // Scheduled calls: a short label, never the JSON.
  const meeting = parseMeeting(cleanContent);
  if (meeting) return meetingPreview(meeting);

  if (!moneyInApp() && isMoneyMessage(cleanContent)) return 'Message';

  // Handle system messages and metadata
  if (cleanContent.startsWith(CALL_LOG_PREFIX)) {
    const entry = decodeCallEntry(cleanContent);
    return entry ? callEntryLabel(entry) : 'Call';
  }
  if (cleanContent.startsWith('__CALL_OFFER__:')) {
    return cleanContent.includes(':video') ? 'Video call' : 'Voice call';
  }
  if (cleanContent.startsWith('__AUDIO__')) return 'Voice message';
  if (/^\[(?:LIVE)?LOCATION\]/.test(cleanContent)) return 'Location';
  if (cleanContent.startsWith('__MEDIA__')) return 'Photo';
  if (cleanContent.startsWith('[ATTACHMENT')) return 'Attachment';
  if (cleanContent.startsWith('[GIF]')) return 'GIF';
  if (cleanContent.startsWith('__STICKER__')) return 'Sticker';
  if (cleanContent.startsWith('__POLL__')) return 'Poll';
  if (cleanContent.startsWith('__ARTICLE__::')) {
    const a = parseArticle(cleanContent);
    return a?.title ? `Article: ${a.title}` : 'Article';
  }
  if (cleanContent.startsWith('__PAYMENT__')) return 'Payment';
  if (isSystemSignal(cleanContent)) {
    return '';
  }

  // ZK payment / structured message previews — never leak raw payload to sidebar
  if (cleanContent.startsWith('__ZK_INVOICE__')) {
    try {
      const inv = parseInvoicePayload(cleanContent);
      if (inv && inv.totalAmount) {
        return `Invoice: ${inv.totalAmount} ${inv.token || 'USDC'}`;
      }
    } catch {
      // fallback
    }
    return 'Invoice';
  }
  if (cleanContent.startsWith('__ZK_TIP__')) return 'Private tip (legacy message)';
  if (cleanContent.startsWith('__ZK_STREAM__')) return 'Payment stream';
  if (cleanContent.startsWith('__ZK_MONEY_PAYMENT__')) return 'Private payment (legacy message)';
  if (cleanContent.startsWith('__ZK_ESCROW__')) return 'Escrow (legacy message)';
  if (cleanContent.startsWith('__REACT__')) return '';
  if (cleanContent.startsWith('__EDIT__')) return 'Message updated';
  // Our own JSON never shows raw under a chat's name (23 Dec 2026): a sealed post-quantum message
  // not opened here says so; any other `hl.` payload not recognised above is just "Message".
  if (isSealedPqEnvelope(cleanContent)) return 'Encrypted message';
  if (isHlPayload(cleanContent)) return 'Message';

  return isBurn ? `Disappearing: ${unwrapped}` : unwrapped;
};

export const parseMessageText = (text: string, isMe: boolean) => {
  if (typeof text !== 'string') return text;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, i) => {
    if (part.match(urlRegex)) {
      return (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className={`underline break-all ${isMe ? 'text-white' : 'text-black hover:text-black'}`}>
          {part}
        </a>
      );
    }
    const boldParts = part.split(/\*\*(.*?)\*\*/g);
    const parsedBold = boldParts.map((bp, j) => j % 2 === 1 ? <strong key={`b-${i}-${j}`}>{bp}</strong> : bp);
    return <React.Fragment key={i}>{parsedBold}</React.Fragment>;
  });
};

import { playReceiveSound } from '../../lib/utils/sounds';
import { MessageBubble } from '../chat/MessageBubble';
import { PinPrompt } from '@/components/chat/pin/PinPrompt';
import { IncomingCallScreen, OutgoingCallScreen, AudioCallStage, CallClock } from '@/components/chat/call/CallScreens';
import { CallFailedSheet } from '@/components/chat/call/CallFailedSheet';
import { CallWaitingCard } from '@/components/chat/call/CallWaitingCard';
import { WAITING_RING_MS, endsWaiting, waitingCallFrom, waitingExpired, type WaitingCall } from '@/lib/calls/call-waiting';
import { callActionTarget, openCallNotification, parseCallAction, type CallNoteHandle } from '@/lib/calls/call-notification';
import { callFailureFrom, type CallFailure } from '@/lib/calls/connect-failure';
import { applyStartCamera, callStartConstraints, callStartPrefs } from '@/lib/calls/start-prefs';
import { CallDock, CallMoreSheet, ScreenShareBar, SelfView, SelfViewOff, SignalOrb, StageTag, StageVideo, framedStageClass, FloatingReactions, AnimatePresence as CallPresence, useAutoHide, orbClass, chromeClass, hiddenTopClass, type Corner, type FloatingReaction, type MoreRow } from '@/components/chat/call/CallChrome';
import { CALL_REACTION_GAP_MS, callReactionSignal, parseCallReaction } from '@/lib/calls/reactions';
import { flushOutbox, leaveParked, localOutbox, park, unpark } from '@/lib/chat/outbox';
import { callIdentity, type CallIdentity } from '@/lib/calls/seal/identity';
import { OFFER_COMING_MS, useCallSeal } from '@/components/chat/call/useCallSeal';
import { EndedCalls, newCallId, newerCallRings } from '@/lib/calls/call-ids';
import { afterWait, destroyPeerOnPurpose, destroyedOnPurpose, peerInitRetryDelay, peerNeedsRebuild, reinitOnError, SIGNALLING_PING_MS, signallingRetryMs, wantedIcePolicy, type IcePolicy } from '@/lib/calls/peer-lifecycle';
import { CALL_END_SIGNAL_MAX_AGE_MS, CALL_ID, SIGNAL_SCAN_WINDOW, callAnswerText, callEndText, callOfferText, callSignalBucket, CALL_OFFER_LIMIT, CALL_REACTION_LIMIT, isCallSignalText, isEndSignal, parseCallSignal, signalAgeMs } from '@/lib/calls/signals';
import { callVideo, tuneSenders, iceConfigFor, pickPeerServer, relayIsBack, RELAY_RETURN_MS } from '@/lib/calls/media';
import { adoptOptimistic, confirmOptimistic, createSendQueue, failOptimistic, insertOptimistic, newOptimisticId, optimisticMessage, reconcileIncomingBatch, reconcileIncomingMessage, renderKey, strongerStatus } from '@/lib/chat/optimistic-send';
import { moveStored } from '@/lib/chat/moved-message';
import { callMetricsDetail, callMetricsLabel, finishCallMetrics, markFirstAudio, markSetup, callQualityFromStats, routeFromStats, sampleHeap, startCallMetrics, type CallMetrics, type CallRoute, type LossCounters } from '@/lib/calls/metrics';
import { CLEAN_CLOSE_GRACE_MS, closeWithBye, closedWhileUp, idleVideoSender, listenControl, mediaStateOf, sendControl, trackPath, type MediaState } from '@/lib/calls/control';
import { callAdaptOn, createSendController, sendReading, type SendLevel } from '@/lib/calls/adapt';
import { RECLAIM_ID_MS, UNANSWERED_MS, arrivals, createSilenceMeter, onNetworkChange, signallingToken, stallLimit, whenUp } from '@/lib/calls/network';
import { recoverMicrophone, setDataSaverOn, setNoiseSuppression, turnCamera } from '@/lib/calls/devices';
import { callBytesDelta, callBytesFromStats, recordDataUsage } from '@/lib/chat/data-usage';
import { DISCONNECTED_GRACE_MS, RESUME_ATTEMPT_MS, RESUME_DEADLINE_MS, acceptResume, glareKeepsMine, BOTH_CALLED_MS, isResumeMeta, resumeDelay, shouldDialResume } from '@/lib/calls/resume';
/** Opus tuned for speech on every offer and answer (lib/calls/media.ts). */
/** How long an answered call may look for a network path before it is reported as failed. */
// 40 s (it was 20 s): on a weak mobile signal the relay path can take longer than 20 s, and a call that was
// about to connect was ended. A path that ICE itself gives up on still ends at once.
const ICE_CONNECT_MS = 40_000;

/**
 * Puts a call stream on a <video> and starts it. Setting srcObject alone left iOS Safari and some
 * Android browsers on a black frame until something else asked the element to play. Muted: the
 * voice plays through the one <audio> element.
 */
function attachVideo(el: HTMLVideoElement | null, stream: MediaStream | null) {
  if (!el) return;
  if (el.srcObject !== stream) el.srcObject = stream;
  el.muted = true;
  if (stream && el.paused) el.play().catch(() => {});
}
import { Archive, ArchiveRestore, ChevronUp, ChevronDown, MessageSquare, MessageCircleQuestion, Plus, ArrowUp, WifiOff, Pin, Check, ScanQrCode, Camera, FileText, Sticker, ListChecks, CreditCard, Receipt, Waves, Navigation, Timer, Info, Minimize2, Mail, ShieldCheck, Reply, Forward, Pencil, Flag, MessagesSquare, Globe, Gift } from 'lucide-react';
import { MonitorUp, SwitchCamera } from 'lucide-react';
import { SquarePen, Palette, BellOff, Keyboard, CalendarClock, CalendarPlus, CircleDot, CheckCheck, PinOff, QrCode, AtSign, BookOpen, CheckSquare } from 'lucide-react';
import { MEETING_JOIN_EVENT, MEETINGS_EVENT, loadMeetings, meetingPreview, parseMeeting, rememberMeeting, upcomingMeetings, type StoredMeeting } from '@/lib/chat/meeting';
import { forgetReceivedInvite, ownInviteHosts, rememberInvitesFrom } from '@/lib/communities/received-invites';
import { SCHEDULED_EVENT, addScheduled, describeSendTime, dueScheduled, loadScheduled, markAttempt, removeScheduled, scheduleTimeError, scheduledForPeer, thisDeviceId, type ScheduledMessage } from '@/lib/chat/scheduled';
import { shortAddress as formatAddress } from '@/lib/ui/format';
import { looksLikeUsername, parseProfileLink } from '@/lib/chat/usernames';
import { lookupUsername, openProfileLink } from '@/lib/chat/useUsername';
import { linkPreviewsEnabled } from '@/lib/chat/link-previews';
import { holdWalletConnectAutoOpen, isIOSBrowser, peerWalletLinks, signRequestLink, watchSentSignRequest, type WalletOpenLink } from '@/lib/auth/wc-sign-request';
import { relayDidNotTakeRequest } from '@/lib/auth/wallet-sign';
import { detectConnectedMobileWallet } from '@/lib/wallet/mobileWallet';


function isMessageExpired(msgTimestamp: number, timerSetting: string | undefined) {
  if (!timerSetting || timerSetting === 'off') return false;
  const now = Date.now();
  const diff = now - msgTimestamp;
  if (timerSetting === '24 hours' && diff > 86400000) return true;
  if (timerSetting === '1 week' && diff > 604800000) return true;
  if (timerSetting === '1 month' && diff > 2592000000) return true;
  return false;
}


// Burn-on-Read PXE Engine: schedules message removal N seconds after reading
function scheduleBurnOnRead(msgId: string, seconds: number, onBurn: (id: string) => void) {
  setTimeout(() => {
    onBurn(msgId);
  }, seconds * 1000);
}

export function LedgerChat({ forceAutoInit = false, surfaceVisible = true, onRequestVisible }: LedgerChatProps) {
  // False in the Android app 1.0: no wallet and no payments anywhere (lib/edition/play.ts).
  const money = useMoneyInApp();
  countRender('LedgerChatV2'); // perf baseline only (NEXT_PUBLIC_PERF_PROBE=1); nothing in production
  const tr = useT();
  const { address, isConnected, isSystemHandshake, isChecking, connector, isZkVerified, isLocalSystemWallet, chainId: walletChainId } = useSystemAccount();
  // Email-authenticated users have address like 'email_user@gmail.com' — they have no wallet signer
  // so XMTP is not available. We detect this and route them to server-relay messaging.
  const isEmailUser = typeof address === 'string' && (address as string).startsWith('email_');
  const { signMessageAsync } = useSignMessage();
  const { reconnectAsync } = useReconnect();
  const { open: openAppKit } = useWalletWindow();
  const { nuclearDisconnect } = useSystemSignOut();
  const effectiveAddress = (address || '0x0') as string;
  const { settings: ledgerSettings, isLoaded: pxeLoaded, updateBatch } = useLedgerSettings(effectiveAddress);
  // SETTINGS ENGINE: Apply all settings as real side effects (CSS vars, localStorage, audio, etc.)
  useSettingsEffect(ledgerSettings);


  // [PHASE 2 - SILOING] Consume the sandboxed PXE context for Chat Operations
  // This strictly isolates Chat from the Portfolio state to prevent cross-contamination.

  // Mechanical keyboard click sound
  // One AudioContext for every click: browsers cap how many a page may open.
  const keyClickCtxRef = useRef<AudioContext | null>(null);
  const playKeyClick = () => {
    try {
      if (!keyClickCtxRef.current || keyClickCtxRef.current.state === 'closed') {
        keyClickCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = keyClickCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'square'; osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
      osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.03);
    } catch {}
  };

  // Haptic feedback
  const triggerHaptic = (intensity: number) => {
    if (typeof navigator.vibrate !== 'function' || !intensity) return;
    const pattern = intensity === 1 ? [10] : intensity === 2 ? [20, 10, 20] : [30, 10, 30, 10, 30];
    navigator.vibrate(pattern);
  };
  const { setSettingsOpen } = useSettingsStore();
  const chatName = ledgerSettings?.displayName || '';
  const chatBio = ledgerSettings?.bio || '';
  const soundEffects = ledgerSettings?.notification_sound ?? true;
  const chatBackground = ledgerSettings?.chat_background || 'default';
  const chatBackgroundCustomUrl = '';
  const bubbleStyle = ledgerSettings?.bubble_style || 'default';
  const accentColor = ledgerSettings?.accent_color || '#141900';
  // Font and size from settings (with sensible defaults)
  const chatFont = ledgerSettings?.font_family || 'geist';
  const textSize = ledgerSettings?.text_size ?? DEFAULT_TEXT_SIZE_LEVEL;

  // Conversation wallpaper. Every option stays light and quiet so messages
  // keep their contrast; the default is the app's neutral background.
  const bgStyle = useMemo((): React.CSSProperties => {
    // Saved settings may hold wallpaper ids older than the current settings type.
    switch (String(chatBackground)) {
      case 'minimal': return { background: '#fff9f2' };
      case 'dots': return {
          backgroundColor: '#f9f3ea',
          backgroundImage: 'radial-gradient(rgba(20,25,0,0.07) 1px, transparent 1px)',
          backgroundSize: '18px 18px'
        };
      case 'circuit': return {
          backgroundColor: '#f9f3ea',
          backgroundImage: 'linear-gradient(rgba(20,25,0,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(20,25,0,0.035) 1px, transparent 1px)',
          backgroundSize: '28px 28px'
        };
      case 'waves': return { background: 'linear-gradient(180deg, #fff9f2 0%, #f2ede4 100%)' };
      case 'default':
      default:
          return { backgroundColor: '#f9f3ea' };
    }
  }, [chatBackground, chatBackgroundCustomUrl]);

  // One typeface list for Settings, the thread and the CSS variables (lib/chat/fonts.ts).
  const fontFamily = resolveChatFont(chatFont).stack;
  const fontSizePx = chatTextPx(textSize);


  // MASTER RECOVERY: If wallet is connected but connector is missing (zombie session after mobile deep-link)
  // Run a retry loop instead of a single instant attempt — the WalletConnect relay
  // needs time to re-establish after the user returns from the wallet app.
  useEffect(() => {
    // A passkey account has no wallet to bring back. Without this, whoever opened one saw "Active wallet connection lost" after four
    // seconds if the messages were still opening, on a slow phone the first time (25 Dec 2026).
    if (!isConnected || connector || isSystemHandshake || isPasskeySession(address)) return;
    let cancelled = false;
    (async () => {
      // Session says signed in, wagmi has no connector: try to rehydrate it, then stop with a clear choice.
      for (let i = 0; i < 3 && !cancelled; i++) {
        await new Promise(r => setTimeout(r, 800 + i * 600)); // 800ms, 1400ms, 2000ms
        if (cancelled) return;
        try {
          const restored = await reconnectAsync();
          if (restored.length > 0) return;
        } catch (e) {
          console.warn(`[Ledger Chat] Reconnect attempt ${i + 1} failed:`, e);
        }
      }
      if (!cancelled) setInitError(tr(INIT_ERROR.walletLostEarly));
    })();
    return () => { cancelled = true; };
  }, [isConnected, connector, isSystemHandshake, reconnectAsync]);

  const [client, setClient] = useState<Client | null>(null);
  // Latest client for listeners registered once (device-sync block changes).
  const clientRef = useRef<Client | null>(null);
  clientRef.current = client;
  const [isInitializing, setIsInitializing] = useState(false);
  const [isWaitingForSignature, setIsWaitingForSignatureState] = useState(false);
  /** The exact text XMTP asks the wallet to sign to unlock this device, shown before approval (SignaturePreview). */
  const [unlockText, setUnlockText] = useState<string | null>(null);
  // Read by the start-up safety timer: time spent waiting for a signature (wallet app, or the
  // phone approving for a linked computer) does not count as a hang.
  const waitingSigRef = useRef(false);
  const setIsWaitingForSignature = useCallback((v: boolean) => { waitingSigRef.current = v; setIsWaitingForSignatureState(v); }, []);
  const [initError, setInitError] = useState('');
  const [mendTries, setMendTries] = useState(0);
  const [holdRetry, setHoldRetry] = useState(false);
  // The link that opens the wallet on the pending signature request (WalletConnect on a phone).
  // undefined: not a phone WalletConnect request; null: the request has not reached the relay yet.
  const [signLink, setSignLink] = useState<WalletOpenLink | null | undefined>(undefined);
  
  // BIOMETRIC LOCK STATE
  const [isBiometricallyUnlocked, setIsBiometricallyUnlocked] = useState(false);
  // The app lock (Settings › Security) is the PIN screen below and nothing else. It used to
  // unlock by itself: a WebAuthn prompt with a fixed challenge whose result was ignored, and a
  // 2.5 s timer that opened the chat whatever happened, so the lock protected nothing.
  
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
    notificationEngine.init();
  }, []);

  useEffect(() => {
    const onHandoff = (e: Event) => {
      const h = parseValueHandoff((e as CustomEvent).detail);
      if (!h) return;
      setSidebarTab('chats');
      setActiveCommunity(null);
      setPendingValue(h);
      void handleStartConversationWithPeerRef.current?.(h.peer);
    };
    window.addEventListener(VALUE_HANDOFF_EVENT, onHandoff);
    return () => window.removeEventListener(VALUE_HANDOFF_EVENT, onHandoff);
  }, []);

  // Design 134: an invite link that needs approval opens "Request sent" (was a toast).
  const [joinRequestSent, setJoinRequestSent] = useState<{ name: string | null } | null>(null);

  // [FEATURE] Auto-open chat from URL (simpler contact addition)
  useEffect(() => {
    if (!isMounted || !address || !client) return;
    // A profile link (https://ledgerchat.org/u#token) arrives here as /chat#u=<token> (app/u).
    const hashToken = window.location.hash.match(/^#u=([A-Za-z0-9_-]{22})$/)?.[1];
    if (hashToken) {
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
      setSidebarTab('chats');
      setActiveCommunity(null);
      void handleStartConversationWithPeerRef.current?.(`/u#${hashToken}`);
    }
    const params = new URLSearchParams(window.location.search);
    const to = params.get('to');
    if (to && !activePeerRef.current) {
       const connectToPeer = async () => {
         let peerAddr = to;
         if (!to.startsWith('0x') || to.length !== 42) {
           try {
             const res = await fetch(`/api/chat/users/search?q=${encodeURIComponent(to)}`);
             const data = await res.json();
             if (data.users && data.users.length > 0) {
               peerAddr = data.users[0].address;
             } else {
               toast.error(tr("No one found for {to}", { to }));
               return;
             }
           } catch {
             return;
           }
         }
         handleStartConversationWithPeer(peerAddr);
       };
       connectToPeer();
       // Clear URL so it doesn't reopen on refresh
       window.history.replaceState({}, '', window.location.pathname);
    }

    // ── [FIX] ?join=CODE — auto-join a community from the public landing page ──
    // When the user is redirected from /join/[code], we read the code here,
    // call the join API, and open the community view automatically.
    const joinCode = params.get('join');
    if (joinCode) {
      const doJoin = async () => {
        try {
          const res = await fetch('/api/chat/communities/join', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-web3-address': address },
            body: JSON.stringify({ joinCode }),
          });
          const data = await res.json();
          // Design 142: an invitation you joined with leaves Communities › Invitations.
          if (res.ok) forgetReceivedInvite(address, joinCode);
          if (res.ok && data.status === 'PENDING_APPROVAL') {
            setJoinRequestSent({ name: requestedCommunityName(data) });
          } else if (res.ok && data.community) {
            setActivePeer(null);
            setActiveCommunity(data.community.id);
            setSidebarTab('communities');
            setShowList(false);
            if (data.status === 'ALREADY_MEMBER') {
              toast.success(tr("Opened {name}", { name: data.community.name }));
            } else {
              toast.success(tr("You joined {name}", { name: data.community.name }));
            }
          } else if (data.code === 'GROUP_CLOSED') {
            toast.error(tr("This group is private. Ask an admin to add you directly."));
          } else if (data.code === 'LINK_EXPIRED') {
            toast.error(tr("This invite link has expired or was revoked."));
          } else {
            toast.error(serverWords(data.error, tr("Could not join this community."), tr));
          }
        } catch {
          toast.error(tr("Could not join. Check your connection and try again."));
        }
      };
      doJoin();
      // Clear param from URL to prevent re-triggering on refresh
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [isMounted, address, client]);

  // Design 097: a message link (/chat#m=<id>, lib/chat/message-link.ts) opens that message, only on a
  // device that already holds it (chatDB) and only if the chat would show it. The id is after «#»,
  // so opening the link sends it to no server. messageLinkRef is filled by the chat screen below
  // with the list's own rules (listableChats), each render.
  const messageLinkRef = useRef<{ ctx: () => LinkContext; open: (t: LinkTarget) => void } | null>(null);
  useEffect(() => {
    if (!isMounted || !address || !client) return;
    let cancelled = false;
    const follow = async () => {
      const id = parseMessageLinkHash(window.location.hash);
      if (!id) return;
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
      const record = await chatDB.getMessage(id).catch(() => null);
      // The chat list may still be loading after sign-in: a few tries before «not on this device».
      for (let i = 0; record && i < 8 && !cancelled; i++) {
        const link = messageLinkRef.current;
        const target = link ? resolveMessageLink(id, record, link.ctx()) : null;
        if (link && target && target.kind !== 'missing') { link.open(target); return; }
        await new Promise((r) => window.setTimeout(r, 1000));
      }
      if (!cancelled) toast(tr("This message is not on this device. A message link only opens for the people in its chat, on a device that has the message."));
    };
    void follow();
    window.addEventListener('hashchange', follow);
    return () => { cancelled = true; window.removeEventListener('hashchange', follow); };
  }, [isMounted, address, client]);

  const [conversations, setConversationsRaw] = useState<ConversationMeta[]>([]);
  // S1 (18 Dec 2026): every write to the chat list goes through here, so the list in state always has
  // one line per person and lower-case addresses, whichever of the ~20 update paths wrote it (A01-A03,
  // A10, A34: the counters counted duplicate lines).
  const setConversations = useCallback((next: React.SetStateAction<ConversationMeta[]>) => {
    setConversationsRaw((prev) => normalizeChatList(typeof next === 'function' ? (next as (p: ConversationMeta[]) => ConversationMeta[])(prev) : next));
  }, []);
  // Gold tick (29 Nov 2026): verified names of the people in the list, re-rendered as they arrive.
  const verifiedNamesVersion = useVerifiedNamesVersion();
  useEffect(() => { prefetchVerifiedNames(conversations.map((c) => c.peerAddress)); }, [conversations]);
  // Read by effects that must not re-run whenever the list changes.
  const conversationsRef = useRef<ConversationMeta[]>([]);
  conversationsRef.current = conversations;
  const [activePeer, setActivePeer] = useState<string | null>(null);
  const activePeerState = activePeer; // read by executeSend, which may be told another recipient

  useEffect(() => { installRecordWorker(); }, []);

  useEffect(() => {
    setRecordEpochProvider(async () => {
      if (!client || !activePeer || !address) return null;
      try { return await epochForPeer(client, activePeer, address); } catch { return null; }
    });
    return () => setRecordEpochProvider(null);
  }, [client, activePeer, address]);
  // The address of the person in the current call: call signals go to them even if another chat is open.
  const callPeerAddrRef = useRef<string | null>(null);
  // The wallet address of the person in the current call, for the call screens. It is the call's
  // own peer, never the open chat: a call can ring while another chat, or none, is open.
  const [callPeer, setCallPeerState] = useState<string | null>(null);
  const setCallPeer = useCallback((addr: string | null) => {
    callPeerAddrRef.current = addr;
    setCallPeerState(addr);
  }, []);
  const [activeCommunity, setActiveCommunity] = useState<string | null>(null);
  // Opening a community shows the reading and writing screen; members, channels, apps,
  // settings, analytics, governance and the treasury are behind its "Manage" button.
  const [communityManage, setCommunityManage] = useState(false);
  // Another community opens on its posts, unless it was opened with right click > Manage.
  const manageOnOpen = useRef<string | null>(null);
  // Manage → Channels → Open: the reading screen opens on that channel.
  const [communityChannel, setCommunityChannel] = useState<string | null>(null);
  useEffect(() => {
    setCommunityManage(activeCommunity !== null && manageOnOpen.current === activeCommunity);
    manageOnOpen.current = null;
    setCommunityChannel(null);
  }, [activeCommunity]);
  const [localContacts, setLocalContacts] = useState<LocalContact[]>([]);
  // Saved contacts too: the Contacts tab, Status and Calls show the gold tick for them.
  useEffect(() => { prefetchVerifiedNames(localContacts.map((c) => c.peerAddress)); }, [localContacts]);
  const push = usePushNotifications(address || undefined);
  const [replyingTo, setReplyingTo] = useState<any | null>(null); // Phase 2: Message Quoting
  const [threadParentId, setThreadParentId] = useState<string | null>(null);
  // Design 081: the thread open over the chat (the id of the message that starts it).
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  // A thread belongs to one chat: changing chat closes it and leaves a reply-in-thread unarmed.
  useEffect(() => { setOpenThreadId(null); setThreadParentId(null); }, [activePeer]);
  
  // Mattermost-grade Saved Messages & Shortcuts
  // Delete for everyone waits for a yes (design 076).
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  // The message being reported (design 090).
  const [reporting, setReporting] = useState<{ id: string; content: string } | null>(null);
  /** Design 195: the account being reported from Contact info (App Store 1.2). */
  const [reportingAccount, setReportingAccount] = useState<string | null>(null);
  // Blocking from contact info asks first (design 194).
  const [confirmBlockPeer, setConfirmBlockPeer] = useState<string | null>(null);
  // Delete chat and Leave group from the list ask first (design 111).
  // Every message scheduled in this chat (design 089).
  const [showScheduledList, setShowScheduledList] = useState(false);
  // Several messages at once (design 078): ids selected, null when not selecting.
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [forwardMany, setForwardMany] = useState<string[] | null>(null);
  const toggleSelected = (id: string) => setSelection(prev => {
    const next = new Set(prev ?? []);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const [listConfirm, setListConfirm] = useState<{ kind: 'delete' | 'leave'; peer: string } | null>(null);
  // Several chats at once in the list (design 056): chat keys, null when not selecting
  // (lib/chat/list-selection.ts). The chats asked about before deleting, and those the mute sheet is for.
  const [chatSelection, setChatSelection] = useState<Set<string> | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<string[] | null>(null);
  const [muteManyPeers, setMuteManyPeers] = useState<string[] | null>(null);
  const [savedMessages, setSavedMessages] = useState<{ id: string; content: string; savedAt: number }[]>([]);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  useEffect(() => {
    if (address) {
      try {
        const raw = localStorage.getItem(`ledger_saved_msgs_${address.toLowerCase()}`);
        if (raw) setSavedMessages(JSON.parse(raw));
      } catch {}
    }
  }, [address]);

  const toggleSaveMessage = useCallback((msgId: string, msgContent: string) => {
    if (!address) return;
    setSavedMessages(prev => {
      const exists = prev.some(m => m.id === msgId);
      let next;
      if (exists) {
        next = prev.filter(m => m.id !== msgId);
        toast.success(tr("Removed from saved messages"));
      } else {
        // A bookmark is plain localStorage: an invitation or attachment key is saved as its preview, never its text.
        next = [{ id: msgId, content: lastMessageOf(msgContent), savedAt: Date.now() }, ...prev];
        toast.success(tr("Message saved to bookmarks"));
      }
      try {
        idleStorage.set(`ledger_saved_msgs_${address.toLowerCase()}`, () => JSON.stringify(next));
      } catch {}
      // ── Sync saved-message toggle to other devices ──
      try {
        const saving = !exists;
        setSynced(address, {
          [`savedmsg:${msgId}`]: saving ? JSON.stringify({ id: msgId, content: lastMessageOf(msgContent), savedAt: Date.now() }) : null,
        });
      } catch {}
      return next;
    });
  }, [address]);
  
  // High-End Feature States
  const [showCallHistory, setShowCallHistory] = useState(false);
  const [showVoiceNote, setShowVoiceNote] = useState(false);
  const { peerStatus, broadcastTyping } = useLedgerChatPresence(address || '', activePeer);

  // ── v2: Telegram-Parity state ──────────────────────────────────────────
  const [callHistoryList, setCallHistoryList] = useState<CallRecord[]>([]);
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'calls' | 'contacts' | 'updates' | 'communities'>('chats');
  // Design 040: "Your story" in the stories row opens the Stories tab with its composer.
  const [storyComposeOnOpen, setStoryComposeOnOpen] = useState(false);
  const storyComposerStarted = useCallback(() => setStoryComposeOnOpen(false), []);
  // Design 054: «New community» in the New chat sheet opens the Communities tab with its create sheet.
  const [communityCreateOnOpen, setCommunityCreateOnOpen] = useState(false);
  const communityCreateStarted = useCallback(() => setCommunityCreateOnOpen(false), []);
  const [showSaveContactModal, setShowSaveContactModal] = useState(false);
  const [saveContactName, setSaveContactName] = useState('');
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [showFullSettings, setShowFullSettings] = useState(false);
  // /chat?settings=1 opens Settings: where /settings now leads (6 Dec 2026, one settings screen).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('settings') !== '1') return;
    params.delete('settings');
    const rest = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    setShowFullSettings(true);
  }, []);

  const loadContacts = useCallback(() => {
    if (address) {
      setLocalContacts(getLocalContacts(address));
    }
  }, [address]);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // Design 045: with no chat open, Ctrl/⌘ K goes to the list search (it used to arm the
        // in-chat search, unseen, for the next chat opened).
        if (!activePeerRef.current) {
          const field = document.getElementById('ledger-new-chat-input') as HTMLInputElement | null;
          field?.focus();
          field?.select();
          return;
        }
        setShowSearch(prev => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        setShowShortcutsModal(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, []);

  useEffect(() => {
    loadContacts();
    const handler = (e: any) => {
      if (e.detail?.walletAddress?.toLowerCase() === address?.toLowerCase()) {
        setLocalContacts(e.detail.contacts);
      }
    };
    window.addEventListener('ledger_contacts_updated', handler);
    return () => window.removeEventListener('ledger_contacts_updated', handler);
  }, [loadContacts, address]);

  useEffect(() => {
    if (address) {
      setCallHistoryList(getCallHistory(address));
      const handler = (e: any) => {
        if (e.detail.walletAddress.toLowerCase() === address.toLowerCase()) {
          setCallHistoryList(e.detail.history);
        }
      };
      window.addEventListener('ledger_calls_updated', handler);
      return () => window.removeEventListener('ledger_calls_updated', handler);
    }
  }, [address]);

  const communityGroupIdsRef = useRef<Set<string>>(new Set());
  const standaloneGroupIdsRef = useRef<Set<string>>(new Set());
  const [groupSenderAddrs, setGroupSenderAddrs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!address) return;
    const cached = loadCachedCommunityGroupIds(address);
    if (cached.size > 0) {
      for (const id of cached) communityGroupIdsRef.current.add(id);
    }
  }, [address]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(localStorage.getItem('ledger_profile_names') || '{}');
    } catch { return {}; }
  });

  const getDisplayName = useCallback((peerAddr: string) => {
    if (!peerAddr) return 'Unknown Peer';
    const lower = peerAddr.toLowerCase();
    // A person verified with ZKPassport is always shown with the name of their document (given name +
    // surname initial), whatever nickname is saved for them.
    const verified = verifiedNameOf(lower);
    if (verified) return verified;
    const c = localContacts.find(c => c.peerAddress.toLowerCase() === lower);
    if (c?.name && !c.name.startsWith('0x') && !c.name.includes('…')) return c.name;
    if (profileNames[lower]) return profileNames[lower];

    try {
      const localCustom = localStorage.getItem(`ledger_username_${lower}`) || localStorage.getItem(`ledger_display_name_${lower}`);
      if (localCustom && !localCustom.startsWith('0x')) return localCustom;

      const cached = localStorage.getItem(`peer_profile_${lower}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        const name = parsed.displayName || parsed.nickname || parsed.name || parsed.username;
        if (name && !name.startsWith('0x') && !name.includes('…')) return name;
      }
    } catch {}

    if (c?.name && !c.name.startsWith('0x')) return c.name;
    return shortAddr(peerAddr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localContacts, profileNames, verifiedNamesVersion]);

  useEffect(() => { prefetchVerifiedNames([activePeer, address, callPeer]); }, [activePeer, address, callPeer]);

  // Auto-resolve remote user profile display name
  useEffect(() => {
    if (!activePeer || activePeer === '0x0' || /^[0-9a-f]{32}$/i.test(activePeer)) return;
    const lower = activePeer.toLowerCase();
    if (profileNames[lower]) return;

    fetch(`/api/user/profile?walletAddress=${encodeURIComponent(lower)}`)
      .then(r => r.ok ? r.json() : null)
      .then(raw => {
        const data = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
        // The same answer feeds every avatar of this person (lib/chat/peerProfiles.ts).
        if (data && typeof data === 'object' && !data.error) setPeerProfile(lower, { avatarUrl: data.avatarUrl, displayName: data.displayName || data.chatName });
        // A18: the default "Ledger User" names nobody: never shown or saved as this person's name.
        const name = profileNameOrNull(data?.displayName) ?? profileNameOrNull(data?.chatName) ?? profileNameOrNull(data?.nickname) ?? profileNameOrNull(data?.name) ?? profileNameOrNull(data?.username);
        if (name) {
          setProfileNames(prev => {
            const next = { ...prev, [lower]: name };
            idleStorage.set('ledger_profile_names', () => JSON.stringify(next));
            return next;
          });
          const myAddr = (effectiveAddress || address || '').toLowerCase();
          // A17: the profile fills in a contact only when there is none or it has no name yet. It used
          // to replace the name (and photo) the person gave the contact, on every new device.
          const mine = myAddr ? getLocalContacts(myAddr).find((c) => c.peerAddress.toLowerCase() === lower) : undefined;
          if (myAddr && !(mine && profileNameOrNull(mine.name))) {
            saveLocalContact(myAddr, { peerAddress: lower, name, avatar: mine?.avatar || data?.avatarUrl || '' });
          }
        }
      })
      .catch(() => {});
  }, [activePeer, effectiveAddress, address, profileNames]);

  const [reactionMenu, setReactionMenu] = useState<string | null>(null); // Phase 2: Emoji Reactions
  const [pinnedMessageId, setPinnedMessageId] = useState<string | null>(null); // Phase 3: Pinned
  const [burnTimer, setBurnTimer] = useState<number | null>(null); // Phase 3: Self-Destruct TTL
  const [isFetchingChat, setIsFetchingChat] = useState<boolean>(false);
  // The "Loading messages" line appears only when opening a chat takes longer than 400 ms: the
  // cached messages usually arrive sooner. It is the only thing shown while loading: the two
  // bubble shapes of design 092 read as two empty see-through messages and are gone (16/12/2026).
  const [showLoadingLine, setShowLoadingLine] = useState(false);
  useEffect(() => {
    if (!isFetchingChat) { setShowLoadingLine(false); return; }
    const t = setTimeout(() => setShowLoadingLine(true), 400);
    return () => clearTimeout(t);
  }, [isFetchingChat]);
  const [messages, setMessages] = useState<any[]>([]);
  // [CRITICAL FIX #3 SUPPORT] Ref kept in sync with messages state so that the
  // stream's for-await loop can read the latest snapshot without a stale closure.
  const messagesRef = useRef<any[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  // Phase 3: Self-Destruct Timer — runs only while a message on screen can burn, on the shared
  // visibility-gated clock (lib/perf/clock.ts); no 1 s timer for chats without disappearing messages.
  const hasBurning = useMemo(() => messages.some(m => !!m.burnAtNs), [messages]);
  // Sidebar fallback previews: the newest few non-system text messages per conversation, from ONE
  // pass over the working set (was a full filter of every message for every row, every render).
  const previewCandidates = useMemo(() => {
    const out = new Map<string, any[]>();
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (typeof m.content !== 'string' || isSystemSignal(m.content)) continue;
      const id = String(m.conversationId || '').toLowerCase();
      const list = out.get(id);
      if (!list) out.set(id, [m]); else if (list.length < 4) list.push(m);
    }
    return out;
  }, [messages]);

  // Single-conversation working set: switching chats drops other chats' messages from React state
  // (they live in the local store and reload by cursor), keeping only the last few visited chats
  // (2 on desktop, 1 on low-memory phones), each capped to its newest 80 messages.
  const recentConvsRef = useRef<string[]>([]);
  useEffect(() => {
    if (!activePeer) return;
    const active = `dm-${activePeer.toLowerCase()}`;
    const lowMem = typeof navigator !== 'undefined' && (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4);
    const keep = lowMem ? 1 : 2;
    recentConvsRef.current = [active, ...recentConvsRef.current.filter(c => c !== active)].slice(0, keep + 1);
    const allowed = new Set(recentConvsRef.current);
    setMessages(prev => {
      const perConv = new Map<string, number>();
      let dropped = false;
      const next: any[] = [];
      for (let i = prev.length - 1; i >= 0; i--) {
        const m = prev[i];
        const c = String(m.conversationId || '').toLowerCase();
        if (!allowed.has(c)) { dropped = true; continue; }
        const n = (perConv.get(c) ?? 0) + 1;
        perConv.set(c, n);
        if (c !== active && n > 80) { dropped = true; continue; }
        next.push(m);
      }
      return dropped ? next.reverse() : prev;
    });
  }, [activePeer]);
  useEffect(() => {
    if (!hasBurning) return;
    return every(1000, (now) => {
      setMessages(prev => {
        if (!prev.some(m => m.burnAtNs && m.burnAtNs <= now)) return prev;
        return prev.filter(m => !m.burnAtNs || m.burnAtNs > now);
      });
    });
  }, [hasBurning]);

  const [inputText, setInputText] = useState('');
  const [peerInput, setPeerInput] = useState('');
  // Designs 045/046: the list search (lib/chat/local-search.ts) runs on this device over what it has open.
  // The query is deferred so typing stays smooth; the kind (All, Chats, Messages, Files) starts at All.
  const [searchKind, setSearchKind] = useState<SearchKind>('all');
  const listQuery = useDeferredValue(peerInput);
  useEffect(() => { if (!peerInput.trim()) setSearchKind('all'); }, [peerInput]);
  // (The composer used to lock while a message was on its way, with a 30 s watchdog. Each
  // message now carries its own status instead: lib/chat/optimistic-send.ts.)
  const [sendAnimKey, setSendAnimKey] = useState(0);
  // The first send plays its confirmation at once: the files and the player are fetched now.
  useEffect(() => { preloadSendConfirmation(); }, []);
  // ── [FASE 16: Rate Limiting Anti-Spam] ───────────────────────────────
  // Prevents spam abuse: max 5 messages per 10 seconds (App Store Guideline 1.2)
  const rateLimitRef = useRef<{ timestamps: number[] }>({ timestamps: [] });
  // Guardián de secretos (lib/safety/secret-guard.ts): asks once before a recovery phrase or a private key goes out.
  const [secretGuard, setSecretGuard] = useState<SecretKind | null>(null);
  // The agent over the chat, with the one message picked in the menu (lib/assistant/handoff.ts).
  const [askAgent, setAskAgent] = useState<{ quote: Quote | null; file?: () => Promise<File> } | 'open' | null>(null);
  const agentEntry = useAgentEntry(address || null);
  const secretOkRef = useRef(false);
  const wordlistRef = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => { let live = true; loadWordlist().then((l) => { if (live) wordlistRef.current = l; }); return () => { live = false; }; }, []);
  const RATE_LIMIT_MAX = 5;
  const RATE_LIMIT_WINDOW_MS = 10_000;
  const [showList, setShowList] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [showMyQR, setShowMyQR] = useState(false);
  // The "My code" sheet: the username QR code and link (default), choosing a username, or the
  // wallet address code for someone who wants exactly that.
  const [myCodeView, setMyCodeView] = useState<'share' | 'username' | 'address'>('share');
  const [isMobile, setIsMobile] = useState(false);


  //  Audio recording state 
  const [isRecording, setIsRecording] = useState(false);
  const isRecordingCancelledRef = useRef(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  //  Playing audio messages 
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const recordFileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  // Design 087: a photo from the camera or the library opens the editor first, for the chat it was picked in.
  const [photoEdit, setPhotoEdit] = useState<{ file: File; peer?: string } | null>(null);
  // Design 086: the camera inside the chat, open for the chat it was opened from.
  const [cameraFor, setCameraFor] = useState<{ peer?: string } | null>(null);

  // Telegram-style features
  const [showProfile, setShowProfile] = useState(false);
  const [showVault, setShowVault] = useState(false);
  const [showScheduleCall, setShowScheduleCall] = useState(false);

  const [showUserSearch, setShowUserSearch] = useState(false);
  // Design 054: «Search Ledger Chat» in the New chat sheet opens «Add a contact» with what was typed.
  const [userSearchQuery, setUserSearchQuery] = useState('');
  // Design 054: every «New chat» opens this sheet (it used to focus the list search).
  const [showNewChat, setShowNewChat] = useState(false);
  const [showContactRequests, setShowContactRequests] = useState(false);
  // The bell (23 Dec 2026): incoming requests still waiting plus unread personal notifications, each
  // from its own source so one poll never overwrites the other (lib/notifications/inbox.ts).
  const [pendingIncomingCount, setPendingIncomingCount] = useState(0);
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0);
  const pendingRequestCount = bellCount(pendingIncomingCount, inboxUnreadCount);
  const refreshBellRef = useRef<() => void>(() => {});
  const refreshInboxRef = useRef<() => void>(() => {});
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  // Design 067: the message behind the open photo, with who sent it and when, for the viewer's header.
  const [lightboxFrom, setLightboxFrom] = useState<{ msg: any; title: string; meta: string } | null>(null);
  const [blockedPeers, setBlockedPeers] = useState<Set<string>>(new Set());
  // The stream callback reads this; state alone would be stale inside it.
  const blockedPeersRef = useRef<Set<string>>(new Set());

  // "Screen privacy": blur the open chat whenever the window loses focus or
  // the tab is hidden, so the app switcher, screen shares and shoulder
  // surfers see nothing. (A web page cannot block OS screenshots.)
  const [screenShielded, setScreenShielded] = useState(false);
  const antiScreenshotOn = !!ledgerSettings?.anti_screenshot;
  useEffect(() => {
    if (!antiScreenshotOn) { setScreenShielded(false); return; }
    const hide = () => setScreenShielded(true);
    const show = () => { if (!document.hidden) setScreenShielded(false); };
    const onVis = () => (document.hidden ? hide() : show());
    window.addEventListener('blur', hide);
    window.addEventListener('focus', show);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('focus', show);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [antiScreenshotOn]);
  useEffect(() => { blockedPeersRef.current = blockedPeers; }, [blockedPeers]);
  useEffect(() => {
    // The settings screen edits the same list; pick its changes up live.
    const onChange = (e: Event) => {
      const list = (e as CustomEvent).detail?.blocked;
      if (Array.isArray(list)) setBlockedPeers(new Set(list.map((x: string) => String(x).toLowerCase())));
    };
    window.addEventListener(BLOCK_LIST_EVENT, onChange);
    return () => window.removeEventListener(BLOCK_LIST_EVENT, onChange);
  }, []);

  const [contextMenu, setContextMenu] = useState<{ id: string, content: string, x: number, y: number } | null>(null);
  const [msgDetails, setMsgDetails] = useState<any | null>(null);

  // ─── Phase 4: Ecosystem Features ─────────────────────────────────────────────
  const [archivedPeers, setArchivedPeers] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false); // toggle archived section
  // Design 044: how many of the chats in the list are archived (an archived peer with no chat here is not counted).
  const archivedChatCount = useMemo(
    () => (archivedPeers.size === 0 ? 0 : conversations.filter(c => archivedPeers.has(String(c.peerAddress || '').toLowerCase())).length),
    [conversations, archivedPeers],
  );
  const [sidebarMenu, setSidebarMenu] = useState<{ peer: string; x: number; y: number } | null>(null); // right-click on sidebar
  const [editingMsg, setEditingMsg] = useState<{ id: string; content: string } | null>(null); // inline edit state
  const [showClearConfirm, setShowClearConfirm] = useState(false); // clear chat confirmation

  // ─── v2 + Phase 5: Chat Features ──────────────────────────────────────────────
  // Secret chat is per conversation and kept on this device (29 Nov 2026). It used to be one switch for
  // the whole app, so turning it on in one chat silently made every other chat secret too.
  const [secretPeers, setSecretPeers] = useState<Set<string>>(() => {
    try { return new Set<string>(JSON.parse(localStorage.getItem('hl_secret_chats_v1') || '[]')); } catch { return new Set<string>(); }
  });
  const isSecretChat = !!activePeer && secretPeers.has(activePeer.toLowerCase());
  const setIsSecretChat = useCallback((on: boolean) => {
    if (!activePeer) return;
    const k = activePeer.toLowerCase();
    setSecretPeers((prev) => {
      const next = new Set(prev);
      if (on) next.add(k); else next.delete(k);
      try { localStorage.setItem('hl_secret_chats_v1', JSON.stringify([...next])); } catch { /* storage unavailable */ }
      // ── Sync secret-chat toggle to other devices ──
      if (address) {
        try { setSynced(address, { [`secret:${k}`]: on ? true : null }); } catch {}
      }
      return next;
    });
  }, [activePeer, address]);
  const [showEncryptionInfo, setShowEncryptionInfo] = useState(false);
  // Design 083: the other person's devices changed since this chat was last opened on this device
  // (lib/chat/device-change.ts). Only their devices: one you add or remove raises nothing.
  const [deviceChanges, setDeviceChanges] = useState<DeviceChange[]>([]);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [showArticleEditor, setShowArticleEditor] = useState(false);
  const [showBurnSheet, setShowBurnSheet] = useState(false);
  const [showScheduleSheet, setShowScheduleSheet] = useState(false);
  const [showWalletTransfer, setShowWalletTransfer] = useMoneySheet();
  const [showTipModal, setShowTipModal] = useMoneySheet();
  const [showZkModal, setShowZkModal] = useMoneySheet();
  // C24: the chat a private payment was started in. Answering a call during the proof opens the
  // caller's chat; the receipt must still go to the person who was paid.
  const zkPeerRef = useRef<string | null>(null);
  // Community → DM handoff (lib/chat/value-handoff.ts): the modal opens once the DM with that member is active.
  const [pendingValue, setPendingValue] = useState<ValueHandoff | null>(null);
  const [showZkWallet, setShowZkWallet] = useMoneySheet();
  const [zkWalletInitialSheet, setZkWalletInitialSheet] = useState<'shield' | 'unshield' | 'send' | 'receive' | null>(null);
  const [showZkStreamModal, setShowZkStreamModal] = useMoneySheet();
  const [showAgreementComposer, setShowAgreementComposer] = useMoneySheet();
  // Payment requests (lib/payments/payment-message.ts): the composer, and the request being paid.
  const [showRequestComposer, setShowRequestComposer] = useMoneySheet();
  // Gifts on Base (docs/gifts/README.md): absent while deployments/gifts.json has none.
  const [showGifts, setShowGifts] = useState(false);
  const [requestAmount, setRequestAmount] = useState('');
  const [payPrefill, setPayPrefill] = useState<PayPrefill | null>(null);
  useEffect(() => {
    // "Pay privately" on a request card opens the payment form with its token and amount fixed.
    const onPay = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!isPayPrefill(detail)) return;
      // E-412: this device has no record of paying it, but the chat history (synced from the other
      // devices) may already hold a payment that names it; the form then asks before paying again.
      const maybePaidElsewhere = requestNamedInHistory(messagesRef.current.map((m) => m?.content), detail.requestId, parsePaymentMessage);
      setPayPrefill({ ...detail, maybePaidElsewhere });
      openPay();
    };
    window.addEventListener(PAY_REQUEST_EVENT, onPay);
    return () => window.removeEventListener(PAY_REQUEST_EVENT, onPay);
  }, []);
  // Declared after pendingValue, activePeer and the modal state: the deps array is read during render (TDZ otherwise).
  useEffect(() => {
    if (!pendingValue || !activePeer || activePeer.toLowerCase() !== pendingValue.peer.toLowerCase()) return;
    if (pendingValue.action === 'pay') openPay();
    else openAgreement();
    setPendingValue(null);
  }, [pendingValue, activePeer]);
  const [showZkInvoiceModal, setShowZkInvoiceModal] = useMoneySheet();
  const [selectedInvoice, setSelectedInvoice] = useState<ZkInvoice | null>(null);

  useEffect(() => {
    const handleOpenInvoice = (e: Event) => {
      const inv = (e as CustomEvent<{ invoice: ZkInvoice }>).detail?.invoice;
      if (inv) {
        setSelectedInvoice(inv);
        setShowZkInvoiceModal(true);
      }
    };
    window.addEventListener('ledger_open_invoice', handleOpenInvoice);
    return () => window.removeEventListener('ledger_open_invoice', handleOpenInvoice);
  }, []);
  // Phase 5: Poll creator form state (hoisted to satisfy React rules of hooks)
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  // Phase 5: Wallet transfer form state
  const [transferAmount, setTransferAmount] = useState('');
  const [transferSending, setTransferSending] = useState(false);

  // ─── Hito 4: Search, Forward, GIF, Scheduled ──────────────────────────────
  const [searchQuery, setSearchQuery] = useState(''); // in-chat search
  const [typingPeers, setTypingPeers] = useState<Set<string>>(new Set()); // typing indicators
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const clearPeerTyping = useCallback((sender: string) => {
    if (!sender) return;
    const t = typingTimersRef.current.get(sender);
    if (t) clearTimeout(t);
    typingTimersRef.current.delete(sender);
    setTypingPeers(prev => {
      if (!prev.has(sender)) return prev;
      const next = new Set(prev);
      next.delete(sender);
      return next;
    });
  }, []);
  useEffect(() => () => { typingTimersRef.current.forEach(clearTimeout); typingTimersRef.current.clear(); }, []);
  /**
   * Receipts that arrive before our own copy has its real id (fast networks: the peer's __DELIVERED__
   * can beat the send confirmation). Kept by real id and applied when the message is confirmed.
   */
  const earlyReceiptsRef = useRef<Map<string, string>>(new Map());
  const noteReceipt = useCallback((id: string, status: 'delivered' | 'read') => {
    const m = earlyReceiptsRef.current;
    m.set(id, strongerStatus(m.get(id), status) as string);
    if (m.size > 200) m.delete(m.keys().next().value as string);
  }, []);
  const applyEarlyReceipt = useCallback(<T extends { id: string; status?: string }>(msg: T): T => {
    const early = earlyReceiptsRef.current.get(msg.id);
    if (!early) return msg;
    earlyReceiptsRef.current.delete(msg.id);
    return { ...msg, status: strongerStatus(msg.status, early) };
  }, []);

  // ─── UI Maturity: Theme picker, pin, mute, per-conv wallpaper ────────────
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [themePickerTab, setThemePickerTab] = useState<AppearanceTab>('theme');
  const openAppearance = useCallback((tab: AppearanceTab = 'theme') => {
    setThemePickerTab(tab);
    setShowThemePicker(true);
  }, []);
  // /chat?appearance=wallpaper opens the studio: where Overlap (/play) sends you to use what you won.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('appearance');
    if (tab !== 'wallpaper' && tab !== 'theme') return;
    params.delete('appearance');
    const rest = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    openAppearance(tab);
  }, [openAppearance]);
  // One source of truth: the `chat_theme` setting (synced across devices by
  // pxeEngine). A theme picked with the old picker lived only in this
  // browser's localStorage; it is moved into the setting once, then removed.
  useEffect(() => {
    if (!pxeLoaded) return;
    let legacy: string | null = null;
    try { legacy = localStorage.getItem('ledger_chat_theme_id'); } catch {}
    if (!legacy) return;
    try { localStorage.removeItem('ledger_chat_theme_id'); } catch {}
    if (isChatThemeId(legacy) && (!ledgerSettings?.chat_theme || ledgerSettings.chat_theme === 'default')) {
      updateBatch({ chat_theme: legacy });
    }
  }, [pxeLoaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const chatThemeId = isChatThemeId(ledgerSettings?.chat_theme) ? ledgerSettings.chat_theme : 'default';
  const chatTheme = findChatTheme(chatThemeId);
  // Design 230: a dark theme also darkens the conversation's bar, composer and composer strips.
  const chromeDark = chromeTone(chatTheme, isSecretChat);
  const [pinnedPeers, setPinnedPeers] = useState<Set<string>>(new Set());
  const [mutedPeers, setMutedPeers] = useState<Set<string>>(new Set());
  // Design 112: the open group no longer counts this device as a member (removed by an admin).
  const [removedFromGroup, setRemovedFromGroup] = useState<string | null>(null);
  // Design 186: the person whose request you just accepted, for one card in their chat.
  const [justAccepted, setJustAccepted] = useState<string | null>(null);
  // Microphone or camera refused by the browser (designs 085 and 174).
  const [permissionAsk, setPermissionAsk] = useState<PermissionAsk | null>(null);
  const lastCallAskRef = useRef<{ type: 'audio' | 'video'; peer: string } | null>(null);

  // Per-conversation wallpaper: peerAddress.toLowerCase() -> CSS background value
  const [convWallpapers, setConvWallpapers] = useState<Record<string, string>>(() => {
    try {
      const stored = localStorage.getItem('ledger_conv_wallpapers');
      return stored ? JSON.parse(stored) : {};
    } catch { return {}; }
  });

  const setConvWallpaper = useCallback((peer: string, bg: string) => {
    const pLower = peer.toLowerCase();
    setConvWallpapers(prev => {
      const next = { ...prev, [pLower]: bg };
      if (bg === 'default') delete next[pLower];
      idleStorage.set('ledger_conv_wallpapers', () => JSON.stringify(next));
      return next;
    });
    if (address) {
      try { setSynced(address, { [`wallpaper:${pLower}`]: bg === 'default' ? null : bg }); } catch {}
    }
  }, [address]);

  useEffect(() => {
    const handleWpChange = (e: any) => {
      if (e?.detail?.peer && e?.detail?.bg) {
        setConvWallpapers(prev => ({ ...prev, [e.detail.peer.toLowerCase()]: e.detail.bg }));
      }
    };
    window.addEventListener('ledger_wallpaper_changed', handleWpChange);
    return () => window.removeEventListener('ledger_wallpaper_changed', handleWpChange);
  }, []);

  const [showWallpaperPicker, setShowWallpaperPicker] = useState(false);
  // The wallpaper on the canvas: this chat's own if one was picked for it, else the one for all
  // chats (Settings → Chat appearance), else the colour theme's canvas. Stored values are ids
  // (lib/chat/wallpapers.ts); CSS stored by older builds resolves to its id or to nothing.
  const activeWallpaper = useMemo(() => {
    const own = activePeer ? resolveWallpaper(convWallpapers[activePeer.toLowerCase()]) : null;
    return own ?? resolveWallpaper(chatBackground);
  }, [activePeer, convWallpapers, chatBackground]);

  // Pinned and muted chats live in the per-account device store
  // (lib/sync/deviceState.ts): saved across reloads, synced to the account's
  // other devices, and written through to `ledger_muted_<peer>`, which is the
  // key the notification code actually checks. Before this, the swipe actions
  // only changed React state, so a muted chat still rang and pins vanished on reload.
  const readMutedFallback = useCallback((): Set<string> => {
    const out = new Set<string>();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith('ledger_muted_')) out.add(k.slice('ledger_muted_'.length).toLowerCase());
      }
    } catch {}
    return out;
  }, []);
  const refreshPinMute = useCallback(() => {
    const store = address ? getDeviceStore(address) : null;
    setPinnedPeers(new Set(store ? store.peersWhere('pinned') : []));
    setMutedPeers(store ? new Set(store.peersWhere('muted')) : readMutedFallback());
  }, [address, readMutedFallback]);
  useEffect(() => { refreshPinMute(); }, [refreshPinMute]);
  useEffect(() => {
    if (!address) return;
    const me = address.toLowerCase();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (d?.account === me && d.keys.some(k => k.startsWith('pinned:') || k.startsWith('muted:'))) refreshPinMute();
      const blockKeys = d?.account === me ? d.keys.filter(k => k.startsWith('blocked:')) : [];
      if (blockKeys.length) {
        const changes = blockKeys.map(k => [k.slice(8), getSynced(me, k) === true] as [string, boolean]);
        applySyncedBlocks(changes, clientRef.current).then(list => {
          if (!list) return;
          const next = new Set(list);
          blockedPeersRef.current = next;
          setBlockedPeers(next);
        }).catch(() => {});
      }
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [address, refreshPinMute]);
  // 23 Dec 2026: messages another device of the person sent this one (lib/sync/history-relay.ts). One line
  // per answer, when its last chunk is in, and only when something new was saved here.
  useEffect(() => {
    let restored = 0;
    const onRelayed = (e: Event) => {
      const d = (e as CustomEvent<HistoryRelayedDetail>).detail;
      if (!d) return;
      restored += d.count || 0;
      if (!d.done) return;
      if (restored > 0) {
        toast.success(restored === 1 ? tr("1 earlier message arrived from your other device.") : tr("{count} earlier messages arrived from your other device.", { count: restored }));
      }
      restored = 0;
    };
    window.addEventListener(HISTORY_RELAYED_EVENT, onRelayed);
    return () => window.removeEventListener(HISTORY_RELAYED_EVENT, onRelayed);
  }, [tr]);

  const applyPin = useCallback((key: string, on: boolean) => {
    setPinnedPeers(prev => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next; });
    if (address) setSynced(address, { [`pinned:${key}`]: on ? true : null });
  }, [address]);
  // Design 043: pin, mute and archive can be taken back for 4 seconds from the notice that confirms
  // them (lib/chat/swipe-undo.ts). Undo writes the flag back; it never toggles whatever is there then.
  const togglePin = useCallback((peer: string) => {
    const key = peer.toLowerCase();
    const on = !pinnedPeers.has(key);
    applyPin(key, on);
    toast.success(on ? tr("Pinned") : tr("Unpinned"), undoToastOptions(tr("Undo"), () => applyPin(key, !on)));
  }, [pinnedPeers, applyPin]);

  // Blocks a peer on this account (synced block list), closes their chat and says so.
  const blockPeer = (peer: string) => {
    if (!peer) return;
    setShowContactInfo(false);
    const next = new Set(blockedPeersRef.current);
    next.add(peer.toLowerCase());
    blockedPeersRef.current = next;
    setBlockedPeers(next);
    applyPeerBlock(peer, true, { account: address, client }).catch(() => {});
    setActivePeer(null);
    toast.success(tr("{getDisplayName} is blocked", { getDisplayName: getDisplayName(peer) }));
  };

  // Contact info: on screens wide enough for the details column it is already on screen, so the
  // header and the menu bring it into view; narrower screens open the sheet.
  const openContactInfo = () => {
    const column = typeof document !== 'undefined' ? document.getElementById('chat-details-column') : null;
    if (column && column.offsetParent !== null) {
      column.scrollTo({ top: 0, behavior: 'smooth' });
      column.focus({ preventScroll: true });
      return;
    }
    setShowContactInfo(true);
  };

  // Mute for a while (design 116): `muted:<peer>` stays the flag every reader checks, and
  // `muteuntil:<peer>` holds the end, if there is one (lib/chat/mute.ts).
  const [muteSheetPeer, setMuteSheetPeer] = useState<string | null>(null);
  const applyMute = useCallback((peer: string, on: boolean, until: number | null = null) => {
    const key = peer.toLowerCase();
    setMutedPeers(prev => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next; });
    if (address && getDeviceStore(address)) {
      setSynced(address, { [`muted:${key}`]: on ? true : null, [`muteuntil:${key}`]: on && until ? until : null });
    } else {
      try {
        if (on) localStorage.setItem(`ledger_muted_${key}`, '1'); else localStorage.removeItem(`ledger_muted_${key}`);
        if (on && until) localStorage.setItem(`ledger_muteuntil_${key}`, String(until)); else localStorage.removeItem(`ledger_muteuntil_${key}`);
      } catch {}
    }
  }, [address]);
  // The end of a mute, read where applyMute writes it: Undo after unmuting brings the mute back with it.
  const muteUntilOf = useCallback((key: string): number | null => {
    let raw: unknown;
    if (address && getDeviceStore(address)) raw = getSynced(address, `muteuntil:${key}`);
    else { try { const v = localStorage.getItem(`ledger_muteuntil_${key}`); raw = v ? Number(v) : undefined; } catch { raw = undefined; } }
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null;
  }, [address]);
  const toggleMute = useCallback((peer: string) => {
    const key = peer.toLowerCase();
    const until = muteUntilOf(key);
    if (mutedPeers.has(key)) {
      applyMute(key, false);
      toast.success(tr("Unmuted"), undoToastOptions(tr("Undo"), () => applyMute(key, true, until)));
    } else {
      setMuteSheetPeer(key);
    }
  }, [mutedPeers, applyMute, muteUntilOf]);
  const muteFor = useCallback((choice: MuteChoice) => {
    const key = muteSheetPeer;
    setMuteSheetPeer(null);
    if (!key) return;
    applyMute(key, true, muteEnd(choice));
    toast.success(tr("Muted"), undoToastOptions(tr("Undo"), () => applyMute(key, false)));
  }, [muteSheetPeer, applyMute]);
  // A mute with an end is lifted when the end passes: checked now and once a minute.
  useEffect(() => {
    if (mutedPeers.size === 0) return;
    const me = address ? address.toLowerCase() : '';
    const untilOf = (p: string): unknown => {
      if (me && getDeviceStore(me)) return getSynced(me, `muteuntil:${p}`);
      try { const v = localStorage.getItem(`ledger_muteuntil_${p}`); return v ? Number(v) : undefined; } catch { return undefined; }
    };
    const sweep = () => { for (const p of expiredMutes(mutedPeers, untilOf)) applyMute(p, false); };
    sweep();
    const iv = setInterval(sweep, 60_000);
    return () => clearInterval(iv);
  }, [address, mutedPeers, applyMute]);
  // The roster of the open group (lib/chat/group-roster.ts), only while that group is open.
  const [groupRosterState, setGroupRoster] = useState<{ id: string; roster: GroupRoster } | null>(null);
  const activeGroupRoster = activePeer && groupRosterState?.id === activePeer.toLowerCase() ? groupRosterState.roster : null;
  const activeGroup = useMemo<GroupSummary | undefined>(() => (activePeer && isXmtpConversationId(activePeer)
    ? { roster: activeGroupRoster, membersLine: groupMembersLine(activeGroupRoster, (a) => getDisplayName(a), tr) }
    : undefined), [activePeer, activeGroupRoster, getDisplayName, tr]);
  // Design 112: when a group opens, ask XMTP whether this device is still a member. Only a clear
  // "no" changes the screen; an unknown answer leaves the composer as it is.
  useEffect(() => {
    setRemovedFromGroup(null);
    const id = activePeer && isXmtpConversationId(activePeer) ? activePeer.toLowerCase() : null;
    if (!id || !client) return;
    let alive = true;
    // Designs 106 and 107: then who is in it, from the member list the sync just brought.
    void isGroupActiveFor(client as any, activePeer as string).then((active) => {
      if (alive && active === false) setRemovedFromGroup(id);
      return readGroupRoster(client as any, id);
    }).then((roster) => { if (alive && roster) setGroupRoster({ id, roster }); }).catch(() => {});
    return () => { alive = false; };
  }, [activePeer, client]);
  const lastTypingTimeRef = useRef<number>(0);
  const [isLocked, setIsLocked] = useState(false); // Inactivity lock
  const [showSearch, setShowSearch] = useState(false); // search bar toggle
  const [searchIndex, setSearchIndex] = useState(0); // current match index
  const [forwardMsg, setForwardMsg] = useState<any | null>(null); // message to forward
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null); // scheduled send time
  // Messages waiting to be sent later (lib/chat/scheduled.ts) and scheduled calls (lib/chat/meeting.ts).
  const [scheduledList, setScheduledList] = useState<ScheduledMessage[]>([]);
  const [showMeetingSheet, setShowMeetingSheet] = useState(false);
  const [meetings, setMeetings] = useState<StoredMeeting[]>([]);
  // Emojis, stickers and GIFs (components/chat/ExpressionPicker.tsx).
  const [expression, setExpression] = useState<ExpressionTab | null>(null);
  const [showAppDrawer, setShowAppDrawer] = useState(false); // iMessage style + menu
  const [liveLocationWatchId, setLiveLocationWatchId] = useState<number | null>(null); // watchPosition ID for live location
  const [isLiveLocationActive, setIsLiveLocationActive] = useState(false); // whether live location is broadcasting
  // A conversation the user locked: opening it asks for the PIN first.
  const [lockedChatPeer, setLockedChatPeer] = useState<string | null>(null);
  // The overflow menu in the conversation header.
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showSidebarMore, setShowSidebarMore] = useState(false);
  // Chat list filter chips (All, Unread, Groups, Payments).
  // Design 052: or one of your folders (`folder:<id>`).
  const [chatFilter, setChatFilter] = useState<ListFilter>('all');
  const [linkPreview, setLinkPreview] = useState<{ url: string, title: string, description: string, image?: string } | null>(null);

  // ─── WebRTC Call State Machine ───────────────────────────────────────────────
  // States: idle → calling (outgoing) → ringing (incoming) → active → idle
  const [peerInstance, setPeerInstance] = useState<Peer | null>(null);
  // [ANDROID FIX] peerInstanceRef — always holds the current peer, avoids stale closures
  // in answerCall/startCall which are async and can capture stale state.
  const peerInstanceRef = useRef<Peer | null>(null);
  const [myPeerId, setMyPeerId] = useState<string>('');
  const myPeerIdRef = useRef<string>(''); // [ANDROID FIX] ref mirrors state for async safety
  // [WEBRTC RE-INIT FIX] peerInitKey is a counter that forces the PeerJS useEffect
  // to re-execute when the peer is destroyed (network drop, ID conflict, etc.).
  // Without this, once peerInstance is destroyed and nulled, the useEffect never
  // re-runs because 'address' hasn't changed — leaving calls permanently broken.
  const [peerInitKey, setPeerInitKey] = useState(0);
  // From the tap on "call" until it is really dialled: the microphone is opened and the other side checked,
  // up to 1.5 s and more on a slow network. The screen shows at the tap; callState stays 'idle' (24 Dec 2026).
  const [callPreparing, setCallPreparing] = useState<{ type: 'audio' | 'video'; cancelled: boolean } | null>(null);
  const callPreparingRef = useRef<{ type: 'audio' | 'video'; cancelled: boolean } | null>(null);
  const peerInitKeyRef = useRef(0); // ref for use inside peer callbacks
  const signallingTokenRef = useRef('');
  const reclaimsRef = useRef(0);
  /** L04: the ICE policy the live PeerJS connection was built with, and the one the setting asks for. */
  const icePolicyBuiltRef = useRef<IcePolicy | null>(null);
  const ipMaskingWantedRef = useRef(false);
  /** L07: failed attempts to load PeerJS in a row. */
  const peerInitFailuresRef = useRef(0);
  /** Times in a row that the signalling server was lost; when this device last changed network; and the build under way. */
  const signallingLossesRef = useRef(0);
  const networkChangedAtRef = useRef(0);
  const peerBuildingRef = useRef<number | null>(null);
  /** L34: the account the live PeerJS connection was registered for. */
  const peerBuiltForRef = useRef<string | null>(null);

  const [callState, _setCallState] = useState<'idle'|'calling'|'ringing'|'connecting'|'active'>('idle');
  const callStateRef = useRef<'idle'|'calling'|'ringing'|'connecting'|'active'>('idle');
  const setCallState = useCallback((s: 'idle'|'calling'|'ringing'|'connecting'|'active') => {
    // Every change is checked against the call's state machine (lib/calls/machine.ts). B11 (18 Dec
    // 2026): a jump it does not allow is refused, not only reported: a late signal could bring a
    // finished call back (idle -> connecting/active) or replace a ringing call with a new one.
    if (!canMoveCall(callStateRef.current, s)) {
      console.warn(`[calls] refused state change ${callStateRef.current} -> ${s}`);
      return;
    }
    if (callStateRef.current === 'idle' && s !== 'idle') callNoRef.current += 1;
    callStateRef.current = s;
    _setCallState(s);
  }, []);
  // Who is on the other side of a call, and the keys that seal its sound and picture (lib/calls/seal).
  const callRefusedRef = useRef<(why: string) => void>(() => {});
  /** The certificate of the connection to the signalling server in use: the one our offers and answers name. */
  const peerIdentityRef = useRef<CallIdentity | null>(null);
  const callSeal = useCallSeal(address, () => (peerInstanceRef.current ? Promise.resolve(peerIdentityRef.current) : callIdentity()), (why) => callRefusedRef.current(why));
  /** Which call this is, counted on this page. When it began is no name for it: the signed offer corrects that time. */
  const callNoRef = useRef(0);
  /** The name both devices give this call ('' with an app that does not send it), and the calls that are over. */
  const callIdRef = useRef('');
  /** When both call each other at once it is one call with two names. */
  const callAliasRef = useRef('');
  const endedCallsRef = useRef(new EndedCalls());
  const endedDirectlyRef = useRef(false);
  const callOverAtRef = useRef(0);
  /** When the message with the offer of this call was sent; 0 until it comes. */
  const offerAtRef = useRef(0);



  // When the call connected (set once it is active, cleared when it ends): the call's timers and
  // its length in the call log count from here.
  const callStartedAtRef = useRef<number | null>(null);
  // When the call on screen began (the offer we ring for, or our own dial). A hang-up, decline or
  // answer older than this belongs to an earlier call and never ends or silences this one (B34, B35).
  const callBeganAtRef = useRef<number>(0);
  // A dial that arrived while we were busy (B18), and the system alert for a call that rings in a
  // hidden tab (B21). Set further down, where the names and settings they use are known.
  const noteBusyDialRef = useRef<(connection: any) => void>(() => {});
  const notifyIncomingCallRef = useRef<(peer: string | null | undefined, kind: 'audio' | 'video') => void>(() => {});
  const incomingCallNoteRef = useRef<CallNoteHandle | null>(null);
  // B31: our own microphone or camera can stop in a call (another app takes it, a headset is unplugged,
  // iOS interrupts): the call went on in silence. Now it says so.
  // The microphone is opened again by itself (lib/calls/devices.ts); a camera that stopped shows as off, on
  // both sides, and is turned on again with its button.
  const watchLocalTracksRef = useRef<(stream: MediaStream) => void>(() => {});
  const watchedTracksRef = useRef<WeakSet<MediaStreamTrack>>(new WeakSet());
  const stopMicRecoveryRef = useRef<() => void>(() => {});
  watchLocalTracksRef.current = (stream: MediaStream) => {
    for (const track of stream.getTracks()) {
      if (watchedTracksRef.current.has(track)) continue;
      watchedTracksRef.current.add(track);
      track.addEventListener('ended', () => {
        const ours = () => callStateRef.current !== 'idle' && !!localStreamRef.current?.getTracks().includes(track);
        if (!ours()) return;
        if (track.kind === 'video') { cameraStoppedRef.current(track); return; }
        sayMediaStateRef.current();
        stopMicRecoveryRef.current();
        stopMicRecoveryRef.current = recoverMicrophone({
          media: navigator.mediaDevices,
          noiseSuppression: () => voiceIsolationRef.current,
          wanted: ours,
          got: (next) => putLocalTrackRef.current(track, next),
          failed: () => toast.error(tr("Your microphone stopped working in this call. Check it, or hang up and call again."), { duration: 7000 }),
        });
      });
    }
  };
  const cameraStoppedRef = useRef<(track: MediaStreamTrack) => void>(() => {});
  cameraStoppedRef.current = (track) => {
    track.enabled = false;
    setIsCamOff(true);
    sayMediaStateRef.current();
    if (peerSaysRef.current) releaseCameraRef.current();
    toast.error(tr("Your camera stopped working in this call."), { duration: 7000 });
  };
  /** Puts `next` where `old` was: in the connection, in our own picture and under the same watch. */
  const putLocalTrackRef = useRef<(old: MediaStreamTrack, next: MediaStreamTrack) => Promise<void>>(async () => {});
  putLocalTrackRef.current = async (old, next) => {
    if (old === next) return;
    const stream = localStreamRef.current;
    const pc: RTCPeerConnection | undefined = activeConnectionRef.current?.peerConnection;
    const sender = pc?.getSenders().find((x) => x.track === old);
    try {
      if (!stream || !sender || callStateRef.current === 'idle') throw new Error('The call is over');
      next.enabled = old.enabled;
      await sender.replaceTrack(next);
      // Only now: muted or hung up while it was being put in place.
      if ((callStateRef.current as string) === 'idle') throw new Error('The call is over');
      next.enabled = old.enabled;
    } catch (e) { try { next.stop(); } catch {} throw e; }
    try { old.stop(); } catch {}
    const latest = localStreamRef.current ?? stream;
    const whole = new MediaStream([...latest.getTracks().filter((x) => x !== old), next]);
    setLocalStream(whole);
    watchLocalTracksRef.current(whole);
    sayMediaStateRef.current();
  };
  // L30: the same moment on a monotonic clock, for the call's length (the wall clock can jump).
  const callStartedMonoRef = useRef<number | null>(null);
  useEffect(() => {
    if (callState === 'active') {
      if (!callStartedAtRef.current) callStartedAtRef.current = Date.now();
      if (callStartedMonoRef.current == null) callStartedMonoRef.current = monotonicMs();
    } else if (callState === 'idle') { callStartedAtRef.current = null; callStartedMonoRef.current = null; }
  }, [callState]);
  // When the voice note started; the live-activity sync below shows it with its own timer.
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  useEffect(() => { setRecordingStartedAt(isRecording ? Date.now() : null); }, [isRecording]);

  const [callType, setCallType] = useState<'audio'|'video'|null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, _setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  // WeakSet to track answered PeerJS calls — avoids mutating MediaConnection type
  const answeredCallsRef = useRef<WeakSet<object>>(new WeakSet());
  const setLocalStream = useCallback((s: MediaStream | null) => {
    localStreamRef.current = s;
    _setLocalStream(s);
  }, []);
  
  // The PeerJS MediaConnection object (from peerInstance.call() or Peer.on('call'))
  const [activeConnection, setActiveConnectionState] = useState<any>(null);
  // The ref is the one the PeerJS callbacks read; it is set at once, not after the next render. Read
  // through a useEffect, it still held the previous connection when the other person's stream and ICE
  // "connected" arrived a moment after answering, so the call never left "Connecting": the voice played
  // (it does not wait for that state) but both videos stayed hidden and screen sharing refused to start.
  const setActiveConnection = (conn: any) => {
    activeConnectionRef.current = conn;
    if (conn) callSeal.current.current?.main(conn);
    setActiveConnectionState(conn);
    if (conn && callPeerAddrRef.current) sealLateRef.current(callPeerAddrRef.current.toLowerCase());
  };
  // [ARCH-FIX] Pending PeerJS connection queued by peer.on('call') — used by answerCall()
  const pendingConnectionRef = useRef<any>(null);
  // Design 175 (wave 82): a dial from someone else during a live call waits here with its connection
  // until you answer it, decline it or its caller stops ringing (lib/calls/call-waiting.ts). Before,
  // it was closed at once and logged as missed (B18). Set further down, where the names are known.
  const [waitingCall, setWaitingCall] = useState<WaitingCall | null>(null);
  const waitingCallRef = useRef<{ call: WaitingCall; connection: any; timer: ReturnType<typeof setTimeout> | null; offerAt?: number } | null>(null);
  const holdWaitingCallRef = useRef<(connection: any) => boolean>(() => false);
  const dropWaitingCallRef = useRef<(how: 'missed' | 'declined' | 'taken') => void>(() => {});
  // Caller stores the remotePeerId — now derived deterministically, not from XMTP
  const remotePeerIdRef = useRef<string>('');
  // Caller stores the call type sent to peer
  const callTypeRef = useRef<'audio'|'video'>('audio');
  // isCalling: true if we INITIATED the call (to know whether to call or answer)
  const isCallerRef = useRef<boolean>(false);

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  // What the other person's app says about its microphone and camera (lib/calls/control.ts). Null with an
  // app that does not say: the call is drawn from the tracks alone, as before.
  const [peerMedia, setPeerMedia] = useState<MediaState | null>(null);
  const peerSaysRef = useRef(false);
  // What we send on a weak network: everything, a small picture, or only the voice (lib/calls/adapt.ts).
  const sendLevelRef = useRef<SendLevel>('full');
  const [pictureHeld, setPictureHeld] = useState(false);
  const [activeCamera, setActiveCamera] = useState<'user'|'environment'>('user');
  const [cameraTurning, setCameraTurning] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [showCallSettings, setShowCallSettings] = useState(false);
  // In-call chrome (components/chat/call/CallChrome.tsx): the self view's corner, a swap of the two
  // pictures, the "More" sheet and the reactions floating up.
  const [callSwapped, setCallSwapped] = useState(false);
  const [pipCorner, setPipCorner] = useState<Corner>('tr');
  const [callMoreOpen, setCallMoreOpen] = useState(false);
  const [callReactions, setCallReactions] = useState<FloatingReaction[]>([]);
  const reactionSeqRef = useRef(0);
  const lastReactionAtRef = useRef(0);
  const pushCallReaction = useCallback((emoji: string, theirs: boolean) => {
    const id = ++reactionSeqRef.current;
    setCallReactions((r) => [...r.slice(-11), { id, emoji, theirs }]);
    setTimeout(() => setCallReactions((r) => r.filter((x) => x.id !== id)), 2800);
  }, []);
  const pushCallReactionRef = useRef(pushCallReaction); pushCallReactionRef.current = pushCallReaction;
  const [voiceIsolation, setVoiceIsolation] = useState(true);
  const voiceIsolationRef = useRef(true); voiceIsolationRef.current = voiceIsolation;
  const [dataSaver, setDataSaver] = useState(false);
  const dataSaverRef = useRef(false); dataSaverRef.current = dataSaver;
  // Design 180: how a call starts, from Settings › Calls. The defaults are what every call did before
  // (HD, camera on, noise suppression on); More › Call settings still changes the running call.
  const readCallStartPrefs = () => callStartPrefs({
    call_data_saver: ledgerSettings?.call_data_saver,
    call_camera_off: ledgerSettings?.call_camera_off,
    call_noise_suppression: ledgerSettings?.call_noise_suppression,
  });
  // Design 164: an answered call that never found a network path closes on this sheet.
  const [callFailure, setCallFailure] = useState<CallFailure | null>(null);
  // A new call (placed or ringing) takes the place of the last one's failure sheet.
  useEffect(() => { if (callState === 'calling' || callState === 'ringing') setCallFailure(null); }, [callState]);
  const [showE2EE, setShowE2EE] = useState(false);

  // ── Back stack (phones and narrow screens): swipe-back / Android Back close one layer at a time ──
  // Level 1: the open conversation or community. Level 2: side panels. Level 3: sheets and modals.
  // Members waiting for a community's encrypted channel are welcomed from here within seconds.
  // An owner or admin hears when nobody can let them in: only they can recreate the channel.
  useCommunityWelcomer(client, address, (c) => {
    toast.warning(tr("Nobody can enter {name}", { name: c.name || tr("Community") }), {
      id: `locked-${c.id}`,
      duration: 20_000,
      description: c.apart
        ? tr("People who join see nothing, because the owner of the community does not run its encrypted channel. Open it and, in Manage, Channels, sync or restore the channel.")
        : tr("No open device holds its encrypted channel, so people who join see nothing. Open it to recreate the channel."),
      action: { label: tr("Open"), onClick: () => { setSidebarTab('communities'); setActivePeer(null); setActiveCommunity(c.id); } },
    });
  });
  // A new phone or computer of this person joins every conversation this device holds (1 Dec 2026).
  useOwnDevicesCoverage(client);
  useOwnNameWatch(address);
  const namesTalk = useNamesTalk(client);
  const viewingTalk = useViewingTalk(client); // G7 v3, off unless the build asks for it
  // Phase 3 (NEXT_PUBLIC_EVENTS_SSE): one server event stream per tab replaces the background polls.
  useUserEvents(address, {
    settings: () => { if (address) pxeEngine.refresh(address, { force: true }).catch(() => {}); },
  });
  const compactLayout = useCompactLayout();
  // Private Notes: a local, encrypted chat with yourself, pinned first in Chats. It is never an
  // activePeer, so no XMTP lookup, profile fetch or receipt can ever be made for it.
  const [privateNotesOpen, setPrivateNotesOpen] = useState(false);
  useEffect(() => { if (activePeer) setPrivateNotesOpen(false); }, [activePeer]);
  // Changing chat closes the photo editor: nothing was sent, and the photo belongs to the chat it was picked in.
  useEffect(() => { setPhotoEdit(null); }, [activePeer]);
  useEffect(() => { setCameraFor(null); }, [activePeer]);
  useEffect(() => { if (sidebarTab !== 'chats') setPrivateNotesOpen(false); }, [sidebarTab]);
  useBackLayer(privateNotesOpen, () => setPrivateNotesOpen(false), compactLayout);
  useBackLayer(!!askAgent, () => setAskAgent(null), compactLayout);
  useBackLayer(sidebarTab !== 'communities' && !showList, () => setShowList(true), compactLayout);
  useBackLayer(sidebarTab === 'communities' && !!activeCommunity, () => setActiveCommunity(null), compactLayout);
  useBackLayer(showContactInfo, () => setShowContactInfo(false), compactLayout);
  // Design 056: selecting chats ends with Back, Escape, or when the list being shown changes.
  useBackLayer(!!chatSelection, () => setChatSelection(null), compactLayout);
  useEffect(() => { setChatSelection(null); }, [sidebarTab, showArchived, chatFilter]);
  useEffect(() => {
    if (!chatSelection || confirmBulkDelete || muteManyPeers) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setChatSelection(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [chatSelection, confirmBulkDelete, muteManyPeers]);
  useBackLayer(showFullSettings, () => setShowFullSettings(false), compactLayout);
  useBackLayer(showContactRequests, () => setShowContactRequests(false), compactLayout);
  useBackLayer(showEncryptionInfo, () => setShowEncryptionInfo(false), compactLayout);
  // "Is it still the same person?" (docs/design/SAME_PERSON.md). Paying waits while nobody has vouched for their new device.
  const samePerson = useSamePerson(client, address, activePeer, getDisplayName);
  const [checkingPerson, setCheckingPerson] = useState<string | null>(null);
  const checkSamePerson = samePerson.check;
  /** Everything that gives value to the person of the open chat starts here, never straight from the modal's state. */
  const openPay = () => samePerson.guard(activePeerRef.current || activePeer || '', () => { zkPeerRef.current = activePeerRef.current || activePeer; setShowZkModal(true); });
  const openTransfer = () => samePerson.guard(activePeerRef.current || activePeer || '', () => setShowWalletTransfer(true));
  const openAgreement = () => samePerson.guard(activePeerRef.current || activePeer || '', () => setShowAgreementComposer(true));
  const openGifts = () => samePerson.guard(activePeerRef.current || activePeer || '', () => setShowGifts(true));
  useEffect(() => {
    const peer = activePeer;
    const owner = address || '';
    // Groups and your own notes have no other person; the guard narrows its argument, hence String().
    if (!peer || !owner || isXmtpConversationId(String(peer)) || peer.toLowerCase() === owner.toLowerCase()) { setDeviceChanges([]); return; }
    setDeviceChanges(deviceChangesFor(owner, peer));
    if (!client) return;
    let alive = true;
    // One read of their inbox when the chat opens, the same lookup as the safety number.
    void readPeerDevices(client, peer).then((d) => {
      if (!alive || !d) return;
      checkSamePerson(peer, d, lastSeenDevices(owner, peer));
      namesTalk.opened(d.inboxId);
      viewingTalk.opened(d.inboxId);
      if (observePeerDevices(owner, peer, d.inboxId, d.ids)) setDeviceChanges(deviceChangesFor(owner, peer));
    });
    return () => { alive = false; };
  }, [activePeer, client, address, checkSamePerson, namesTalk, viewingTalk]);
  useBackLayer(showWallpaperPicker, () => setShowWallpaperPicker(false), compactLayout);
  useBackLayer(showThemePicker, () => setShowThemePicker(false), compactLayout);
  useBackLayer(showBurnSheet, () => setShowBurnSheet(false), compactLayout);
  useBackLayer(showScheduleSheet, () => setShowScheduleSheet(false), compactLayout);
  useBackLayer(showMeetingSheet, () => setShowMeetingSheet(false), compactLayout);
  useBackLayer(showSearch, () => setShowSearch(false), compactLayout);
  useBackLayer(showAppDrawer, () => setShowAppDrawer(false), compactLayout);
  useBackLayer(showUserSearch, () => setShowUserSearch(false), compactLayout);
  useBackLayer(showNewChat, () => setShowNewChat(false), compactLayout);
  useBackLayer(showPollCreator, () => setShowPollCreator(false), compactLayout);
  useBackLayer(showCallSettings, () => setShowCallSettings(false), compactLayout);
  useEffect(() => {
    if (!showCallSettings && !showE2EE) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); if (showE2EE) setShowE2EE(false); else setShowCallSettings(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCallSettings, showE2EE]);
  useBackLayer(showE2EE, () => setShowE2EE(false), compactLayout);
  useBackLayer(showProfile, () => setShowProfile(false), compactLayout);

  // ── Design 052: chat folders. Only between your own devices (lib/chat/chat-folders.ts). ──
  const { folders: chatFolders, write: writeFolders } = useChatFolders(address);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [folderEdit, setFolderEdit] = useState<string | null>(null); // a folder id, or 'new'
  const activeFolder = useMemo(() => {
    const id = folderIdOfFilter(chatFilter);
    return id ? chatFolders.find(f => f.id === id) ?? null : null;
  }, [chatFilter, chatFolders]);
  // The folder on screen was deleted (here or on another device): back to All.
  useEffect(() => { if (folderIdOfFilter(chatFilter) && !activeFolder) setChatFilter('all'); }, [chatFilter, activeFolder]);
  useBackLayer(foldersOpen, () => setFoldersOpen(false), compactLayout);
  useBackLayer(!!folderEdit, () => setFolderEdit(null), compactLayout);
  const openFolderFilter = (f: ListFilter) => { setChatFilter(f); setShowArchived(false); setFoldersOpen(false); };

  // [ARCH-FIX] Deterministic PeerID derivation — mirrors the logic in PeerJS initialization.
  // Both caller and receiver can compute each other's PeerID from the wallet address alone.
  // This eliminates the need for XMTP to carry the PeerID in CALL_ANSWER.
  const derivePeerId = useCallback((walletAddress: string): string => {
    return `ledger${walletAddress.slice(2, 12).toLowerCase()}`;
  }, []);
  
  // ── Telegram/WhatsApp Parity States ──
  // Where the call is drawn is one app-wide value (lib/activities): 'stage' is the full-screen call
  // below; 'window' and 'island' are drawn by the live-activity layer. Never two at once.
  const callPresentation = useActivities((st) => st.presentation);
  const isCallMinimized = callPresentation !== 'stage';
  const setIsCallMinimized = useCallback((minimised: boolean) => {
    useActivities.getState().setPresentation(minimised ? 'window' : 'stage');
  }, []);
  const [networkQuality, setNetworkQuality] = useState<'good' | 'poor' | 'disconnected'>('good');
  const [callRoute, setCallRoute] = useState<CallRoute>({ kind: 'unknown', path: null, rttMs: null });
  // Setup time and first audio of the current call (lib/calls/metrics.ts), shown in the minimized call.
  const [callTiming, setCallTiming] = useState<{ setupMs?: number; firstAudioMs?: number }>({});

  const myVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  // Where the other person's voice plays (speakers, headset, Bluetooth). Browsers that let a page pick
  // the output (setSinkId: Chrome, Edge, Firefox, recent Safari on a Mac) list them in Call settings;
  // on phones the system's own audio route button decides, so the row is not shown there.
  const [audioOutputs, setAudioOutputs] = useState<{ id: string; label: string }[]>([]);
  const [audioOutputId, setAudioOutputId] = useState<string>('default');
  const canPickOutput = typeof window !== 'undefined' && typeof (HTMLMediaElement.prototype as any).setSinkId === 'function';
  const loadAudioOutputs = async () => {
    if (!canPickOutput || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setAudioOutputs(list.filter((d) => d.kind === 'audiooutput').map((d, i) => ({ id: d.deviceId, label: d.label || `Output ${i + 1}` })));
    } catch { /* no list: the default output stays */ }
  };
  const chooseAudioOutput = async (id: string) => {
    const el = remoteAudioRef.current as any;
    if (!el?.setSinkId) return;
    try { await el.setSinkId(id); setAudioOutputId(id); } catch { toast.error(tr("That output cannot be used right now.")); }
  };
  // Call Duration State
  // When the call was answered. The running clock is <CallClock>, which ticks on its own.
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  // callStartedAtRef (declared above, also read by the live activities) holds the same time.
  const callElapsedSeconds = () => callDurationSeconds(callStartedMonoRef.current);

  // Auditor Fixes: Refs
  const isComponentMountedRef = useRef(true);
  const callTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isComponentMountedRef.current = true;
    return () => {
      isComponentMountedRef.current = false;
      // Auditor Fix: Stop rogue timeouts and active streams on unmount
      if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
      if (localStreamRef.current) localStreamRef.current.getTracks().forEach(t => t.stop());
      // Leaving the chat mid-recording discards the note: stop() alone would send it.
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        isRecordingCancelledRef.current = true;
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Ringtone refs — all three must be declared here (before the safety useEffect at ~L860)
  // to avoid Temporal Dead Zone (TDZ) crashes.
  const ringtoneRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringtoneCtxRef = useRef<AudioContext | null>(null);
  const ringtoneStopped = useRef(true);
  // Other windows of this browser (a tab and the installed app): who is in a call with whom.
  const busyPeersRef = useRef<Map<string, number>>(new Map());
  const callTabsRef = useRef<BroadcastChannel | null>(null);
  // ─── Backward compat shims so existing JSX works unchanged ──────────────────
  const callActive = callState === 'active' || callState === 'calling' || callState === 'connecting';
  const incomingCall = callState === 'ringing';

  // Offline Queue State
  const [isOffline, setIsOffline] = useState(false);
  const [isOnboarded, setIsOnboarded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      if (localStorage.getItem('ledger_onboarded_global') === 'true') return true;
      if (localStorage.getItem('ledger_account_already_created') === 'true') return true;
      const addr = localStorage.getItem('system_wallet_addr') || '';
      if (addr && (
        localStorage.getItem('ledger_onboarded_' + addr) === 'true' ||
        localStorage.getItem('ledger_onboarded_' + addr.toLowerCase()) === 'true' ||
        localStorage.getItem('ledger_account_created_' + addr.toLowerCase()) === 'true'
      )) return true;
      const hasChats = Object.keys(localStorage).some(k =>
        k.startsWith('ledger_chat_') || k.startsWith('chat_v2_') || k.startsWith('chat_history_') || k.includes('xmtp') || k.startsWith('conversation_')
      );
      if (hasChats) return true;
    } catch {}
    return false;
  });
  useEffect(() => {
    if (typeof window !== 'undefined' && effectiveAddress && effectiveAddress !== '0x0') {
      const lower = effectiveAddress.toLowerCase();
      const isKnown = Boolean(
        localStorage.getItem('ledger_onboarded_' + effectiveAddress) === 'true' ||
        localStorage.getItem('ledger_onboarded_' + lower) === 'true' ||
        localStorage.getItem('ledger_onboarded_global') === 'true' ||
        localStorage.getItem('ledger_account_already_created') === 'true'
      );
      if (isKnown) {
        setIsOnboarded(true);
        try {
          localStorage.setItem('ledger_onboarded_' + effectiveAddress, 'true');
          localStorage.setItem('ledger_onboarded_' + lower, 'true');
          localStorage.setItem('ledger_onboarded_global', 'true');
          localStorage.setItem('ledger_account_already_created', 'true');
        } catch {}
      }
    }
  }, [effectiveAddress]);
  const [hasMediaPermission, setHasMediaPermission] = useState(false);


  useEffect(() => {
    const loadBlocked = async () => {
      try {
        setBlockedPeers(new Set(await loadBlockList()));
        // Server block list (a fresh device, or blocks made elsewhere), reconciled with local tombstones.
        void hydrateServerBlocks({ account: effectiveAddress, client: clientRef.current }).then(list => {
          if (!list) return;
          const next = new Set(list);
          blockedPeersRef.current = next;
          setBlockedPeers(next);
        });
        const perm = await vault.getItem('ledger_media_perm');
        if (perm === 'true') setHasMediaPermission(true);

        // [BUG FIX]
        if (typeof window !== 'undefined') {
          const flagOnboarded = localStorage.getItem('ledger_onboarded_' + effectiveAddress) === 'true';
          const hasProfile = !!(ledgerSettings?.displayName && ledgerSettings.displayName.trim().length > 0);
          if (hasProfile && !flagOnboarded) { 
            try { localStorage.setItem("ledger_onboarded_" + effectiveAddress, "true"); } catch {} 
          } 
          if (flagOnboarded || hasProfile) {
            setIsOnboarded(true);
          }
          // Always reconcile settings/profile with server when address is valid, so that
          // changes made on the other device (mobile ↔ PC) arrive without overwriting newer edits.
          if (effectiveAddress && effectiveAddress !== "0x0") {
            try { await pxeEngine.refresh(effectiveAddress, { force: true }); } catch {}
            try {
              const res = await fetch(`/api/user/profile?walletAddress=${effectiveAddress}`);
              if (res.ok) {
                const resJson = await res.json();
                const profile = resJson.data || resJson; // Handle both wrapped and unwrapped responses just in case
                if (profile && (profile.displayName || profile.chatName || profile.walletAddress || profile.id)) {
                  if (!flagOnboarded && !hasProfile) {
                    localStorage.setItem("ledger_onboarded_" + effectiveAddress, "true");
                    setIsOnboarded(true);
                  }
                  const cur = pxeEngine.get(effectiveAddress);
                  const patch: Record<string, any> = {};
                  const remoteName = profile.displayName || profile.chatName || "";
                  if (!cur.displayName && remoteName) patch.displayName = remoteName;
                  if (profile.chatName && !cur.username) patch.username = profile.chatName;
                  if (profile.bio && !cur.bio) patch.bio = profile.bio;
                  if (profile.avatarUrl && !cur.avatar_url) patch.avatar_url = profile.avatarUrl;
                  if (Object.keys(patch).length > 0) updateBatch(patch);
                  const finalAvatar = patch.avatar_url ?? cur.avatar_url ?? "";
                  try {
                    if (finalAvatar) localStorage.setItem('ledger_avatar', finalAvatar);
                    else localStorage.removeItem('ledger_avatar');
                  } catch {}
                  window.dispatchEvent(new CustomEvent('ledger_settings_update', { detail: { avatarUrl: finalAvatar } }));
                }
              }
            } catch (e) {}
          }
        }
      } catch {}
    };
    loadBlocked();

    // Poll for contact requests count (visible tabs only, staggered jitter)
    if (address && !isSystemHandshake) {
      const pollRequests = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        fetch('/api/notifications/inbox', { credentials: 'same-origin' })
          .then(r => r.json())
          .then(data => {
            if (typeof data?.unreadCount === 'number') setInboxUnreadCount(data.unreadCount);
          })
          .catch(() => {});
      };
      const inbox = pacedWhileLive(pollRequests, 'inbox');
      refreshInboxRef.current = inbox.now;
      const onVis = () => { if (document.visibilityState === 'visible') inbox.now(); };
      inbox.now();
      document.addEventListener('visibilitychange', onVis);
      const offInbox = userEvents.on('inbox', inbox.now);
      const offContacts = userEvents.on('contacts', inbox.now);
      const jitterMs = 60000 + Math.floor(Math.random() * 10000); // 2 Dec 2026: ~60 s (was ~30 s), scale
      const interval = setInterval(inbox.poll, jitterMs); // phase 3: every 10 min while the event stream is live
      return () => {
        clearInterval(interval);
        offInbox();
        offContacts();
        document.removeEventListener('visibilitychange', onVis);
      };
    }
    // Phase 5: Request push notifications
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, [ledgerSettings?.displayName, effectiveAddress]);


  useEffect(() => {
    if (address) {
      // The device-sync store already imports legacy localStorage and merges
      // remote un-archives, so use it as source of truth even when empty.
      const store = getDeviceStore(address);
      if (store) {
        setArchivedPeers(new Set(store.peersWhere('archived')));
      } else {
        try {
          const a = localStorage.getItem(`ledger_archived_${address}`) || localStorage.getItem(`ledger_archived_${address.toLowerCase()}`);
          if (a) setArchivedPeers(new Set(JSON.parse(a).map((p: string) => String(p).toLowerCase())));
        } catch {}
      }
    }
  }, [address]);

  // Phase 5: Reset polls when changing peer. Secret chat is kept per chat (secretPeers).
  useEffect(() => {
    setShowPollCreator(false);
    setShowWalletTransfer(false);
  }, [activePeer]);

  // ─── Call Timer Effect ────────────────────────────────────────────────────────
  useEffect(() => {
    if (callState === 'active') {
      if (!callStartedAtRef.current) callStartedAtRef.current = Date.now();
      setCallStartedAt(callStartedAtRef.current);
    } else if (callState === 'idle') {
      setCallStartedAt(null);
    }
  }, [callState]);

  // ─── Safety: stop ringtone whenever callState leaves 'ringing' ───────────────
  // IMPORTANT: Cannot call stopRingtone() here — it's declared below with useCallback (TDZ).
  // Instead, directly set the shared ref flag + clear the interval ref.
  // This is safe because refs are initialized synchronously before any effects run.
  useEffect(() => {
    if (callState !== 'ringing') {
      // Set flag first so any in-flight playRing() that fires before clearInterval returns early
      ringtoneStopped.current = true;
      if (ringtoneRef.current) {
        clearInterval(ringtoneRef.current);
        ringtoneRef.current = null;
      }
      if (ringtoneCtxRef.current) {
        ringtoneCtxRef.current.close().catch(() => {});
        ringtoneCtxRef.current = null;
      }
    }
  }, [callState]);

  // ─── Windows of this browser (lib/calls/ring-guard.ts) ───────────────────────
  // A window in a call says so every 10 s; the others do not ring for that caller, and stop if
  // they are ringing. A decline in one window stops the others too.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CALL_TABS_CHANNEL);
    callTabsRef.current = ch;
    ch.onmessage = (e) => {
      const m = readCallTabsMessage(e.data);
      if (!m) return;
      if (m.t === 'busy') busyPeersRef.current.set(m.peer, Date.now() + BUSY_TTL_MS);
      if (callStateRef.current === 'ringing' && !isCallerRef.current && callPeerAddrRef.current?.toLowerCase() === m.peer) {
        performEndCallRef.current(); // local only: stops the ring and drops the pending connection
        toast(m.t === 'busy' ? tr("Answered in another window") : tr("Declined in another window"));
      }
    };
    return () => { ch.close(); callTabsRef.current = null; };
  }, []);

  // B30 (18 Dec 2026): closing or leaving the page in a call hangs up, so the other person is not left
  // waiting until the connection times out. Both paths are tried: the direct PeerJS signal (fast,
  // while the page still runs) and the XMTP hang-up.
  useEffect(() => {
    if (callState === 'idle') return;
    const onLeave = (ev: PageTransitionEvent) => {
      if (ev.persisted) return; // kept in the back/forward cache: the call may resume
      sendControl(activeConnectionRef.current, { t: 'bye' });
      try { sendDirectHangupRef.current(); } catch {}
      executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
    };
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, [callState]);

  // B32: the screen stays on during a video call (it dimmed and locked, and some phones then paused
  // the camera). Released when the call ends or turns to audio.
  useEffect(() => {
    if (callState !== 'active' || callType !== 'video') return;
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (!nav.wakeLock) return;
    let lock: { release(): Promise<void> } | null = null;
    let gone = false;
    const take = () => { nav.wakeLock!.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }).catch(() => {}); };
    take();
    const onVis = () => { if (document.visibilityState === 'visible' && !gone) take(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { gone = true; document.removeEventListener('visibilitychange', onVis); void lock?.release().catch(() => {}); };
  }, [callState, callType]);

  useEffect(() => {
    if (callState !== 'connecting' && callState !== 'active') return;
    const say = () => {
      const peer = callPeerAddrRef.current?.toLowerCase();
      if (peer) callTabsRef.current?.postMessage({ t: 'busy', peer });
    };
    say();
    const id = setInterval(say, BUSY_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [callState]);

  const toggleBlock = (peer: string) => {
    const p = peer.toLowerCase();
    const next = new Set(blockedPeersRef.current);
    const wasBlocked = next.has(p);
    if (wasBlocked) next.delete(p); else next.add(p);
    blockedPeersRef.current = next;
    setBlockedPeers(next);
    applyPeerBlock(p, !wasBlocked, { account: address, client }).catch(() => {});
    toast.success(wasBlocked ? tr("Unblocked") : tr("Blocked. Their messages and calls will no longer reach you."));
  };

  // Report (design 090): a SHA-256 fingerprint and the reason go to moderation, never the text.
  const reportMessage = async (msgId: string, content: string, reason: string, reportedAddress?: string, includeText = false) => {
    setMessages(prev => prev.filter(m => m.id !== msgId));
    setContextMenu(null);
    try {
      const msgHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content))))
        .map(b => b.toString(16).padStart(2, '0')).join('');
      const r = await fetch('/api/moderation/report', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // The text only when the person chose to attach it (ReportMessageSheet, off by default).
        body: JSON.stringify({ messageHash: msgHash, timestamp: Date.now(), reason, reportedAddress, ...(includeText ? { evidence: content.slice(0, 2000) } : {}) }),
      });
      if (!r.ok) throw new Error(String(r.status));
      toast.success(tr("Reported. Thank you."));
    } catch {
      toast.error(tr("The report did not go through. Try again in a moment."));
    }
  };

  // Report an account (design 195): its address, the reason and, only when written, the details.
  const reportAccount = async (address: string, reason: string, details = '') => {
    try {
      const r = await fetch('/api/moderation/report', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(accountReportBody(address, reason, details, Date.now())),
      });
      if (!r.ok) throw new Error(String(r.status));
      toast.success(tr("Reported. Thank you."));
    } catch {
      toast.error(tr("The report did not go through. Try again in a moment."));
    }
  };

  const exportChat = () => {
    if (!activePeer) return;
    const dmId = `dm-${activePeer.toLowerCase()}`;
    const msgs = messages.filter(m => m.conversationId === dmId);
    const text = msgs.map(m => {
      const sender = m.senderInboxId === client?.inboxId ? 'Me' : 'Peer';
      const sentTime = typeof m.sentAtNs === 'number' ? new Date(m.sentAtNs) : (m.sent || m.sentAt || new Date());
      return `[${sentTime.toLocaleString()}] ${sender}: ${m.content}`;
    }).join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Chat_Export_${activePeer.slice(0,6)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setShowProfile(false);
  };

  // Phase 4: clearChat — shows confirmation modal first
  const clearChat = () => {
    setShowProfile(false);
    setShowClearConfirm(true);
  };

  const executeClearChat = () => {
    if (!activePeer) return;
    const peerLower = activePeer.toLowerCase();
    const dmId = `dm-${peerLower}`;
    const myAddr = (effectiveAddress || address || '').toLowerCase();
    // Cut-off: now, or the newest message on screen if its clock is ahead.
    // No margin into the future: a reply sent a moment later must show.
    // The list line counts as shown: its message may not be in the thread (not loaded yet) and,
    // with this device's clock behind the network's, it would otherwise come back after the clear.
    const listLine = conversationsRef.current.find(c => c.peerAddress.toLowerCase() === peerLower);
    const peerMsgs = messages.filter(m => (m.conversationId || '').toLowerCase() === dmId);
    const maxShown = peerMsgs.reduce((acc, m) => Math.max(acc, toMs(m.sentAtNs)), listLine?.lastMessage && listLine.lastAt ? toMs(listLine.lastAt) : 0);
    // Network times actually seen, never this device's clock (lib/chat/incoming-revival.ts).
    const clearTs = deletionWatermark(
      Date.now(),
      [
        ...peerMsgs.map(m => m.sentAtNs),
        listLine?.lastMessage ? listLine.lastAt : undefined,
      ],
    );

    if (!markCleared(peerLower, [myAddr, address], clearTs)) {
      // Nothing was recorded, so the messages would come back on reload: say so and keep them.
      setShowClearConfirm(false);
      toast.error(tr("Could not clear this chat on this device. Nothing was removed."));
      return;
    }
    preClearMaxMsgMsRef.current.set(peerLower, maxShown);
    peerMsgs.forEach(m => { if (m.id) preClearIdsRef.current.add(String(m.id)); });
    saveDeleteSnapshot(peerLower, [myAddr, address], peerMsgs.map(m => String(m.id || '')));
    clearRescuedMessages(peerLower, [myAddr, address]);
    if (myAddr) {
      try { setSynced(myAddr, { [`cleared:${peerLower}`]: clearTs }); } catch {}
    }

    // Immediately remove all messages of this active chat from React state
    setMessages(prev => prev.filter(m => {
      const cId = (m.conversationId || '').toLowerCase();
      if (!cId || cId === dmId || cId === peerLower || cId.includes(peerLower) || dmId.includes(cId)) return false;
      return true;
    }));

    // Reset pinned message
    setPinnedMessageId(null);
    try { localStorage.removeItem(`ledger_pinned_${peerLower}`); } catch {}
    if (myAddr) { try { setSynced(myAddr, { [`pinmsg:${peerLower}`]: null }); } catch {} }

    // Clear sidebar conversation preview
    setConversations(prev => {
      const updated = prev.map(c =>
        c.peerAddress.toLowerCase() === peerLower
          ? { ...c, lastMessage: '', unreadCount: 0 }
          : c
      );
      persistToLocal(updated);
      return updated;
    });

    // Wipe persistent local IndexedDB records for this conversation
    // The cut-off above already hides these rows if this fails; the next
    // load of the chat filters them by time.
    import('@/lib/chat/indexeddb').then(({ chatDB }) => {
      chatDB.clearConversation(dmId).catch(() => {});
      chatDB.clearConversation(peerLower).catch(() => {});
    }).catch(() => {});

    setShowClearConfirm(false);
    setShowHeaderMenu(false);
    toast.success(tr("Chat cleared"));
  };

  // Phase 4: Archive/Unarchive a conversation (persisted to localStorage)
  const applyArchive = (key: string, on: boolean) => {
    setArchivedPeers(prev => {
      const next = new Set(prev);
      if (on) next.add(key); else next.delete(key);
      if (address) {
        setSynced(address, { [`archived:${key}`]: next.has(key) ? true : null }); // all devices
      }
      try { localStorage.setItem(`ledger_archived_${address}`, JSON.stringify([...next])); } catch {}
      return next;
    });
  };
  const toggleArchive = (peer: string) => {
    const key = peer.toLowerCase();
    const isArchived = archivedPeers.has(key);
    applyArchive(key, !isArchived);
    // Design 043: Undo for 4 seconds puts the chat back where it was.
    const undo = undoToastOptions(tr("Undo"), () => applyArchive(key, isArchived));
    if (isArchived) {
      toast.success(tr("Moved to your inbox"), undo);
      setShowArchived(false);
    } else {
      toast.success(tr("Archived"), undo);
    }
    setSidebarMenu(null);
  };

  // Delete a conversation on this device (and on your other devices, through the synced state).
  // It stays hidden until a newer message arrives or you start messaging that peer again.
  const deleteConversation = (peer: string, quiet = false): boolean => {
    const peerLower = peer.toLowerCase();
    const dmId = `dm-${peerLower}`;
    const myAddr = (effectiveAddress || address || '').toLowerCase();
    const listLine = conversationsRef.current.find(c => c.peerAddress.toLowerCase() === peerLower);
    const peerMsgs = messagesRef.current.filter(m => (m.conversationId || '').toLowerCase() === dmId);
    const maxShown = peerMsgs.reduce((acc, m) => Math.max(acc, toMs(m.sentAtNs)), listLine?.lastAt ? toMs(listLine.lastAt) : 0);
    // Watermark of network times seen, not Date.now(): a peer's reply right after the
    // deletion must revive the chat even with clock skew (lib/chat/incoming-revival.ts).
    const cut = deletionWatermark(Date.now(), [
      ...peerMsgs.map(m => m.sentAtNs),
      listLine?.lastAt,
    ]);
    if (!markDeleted(peerLower, [myAddr, address], cut)) {
      setSidebarMenu(null);
      if (!quiet) toast.error(tr("Could not delete this chat on this device. Nothing was removed."));
      return false;
    }
    preClearMaxMsgMsRef.current.set(peerLower, maxShown);
    peerMsgs.forEach(m => { if (m.id) preClearIdsRef.current.add(String(m.id)); });
    saveDeleteSnapshot(peerLower, [myAddr, address], peerMsgs.map(m => String(m.id || '')));
    clearRescuedMessages(peerLower, [myAddr, address]);
    knownPeersRef.current.delete(peerLower);
    // XMTP consent is left untouched: Delete is not Block (Denied is reserved for blocking).
    forgetResolvedPeer(client, peerLower);
    if (myAddr) {
      try { setSynced(myAddr, { [`cleared:${peerLower}`]: cut, [`deleted:${peerLower}`]: cut }); } catch {}
    }
    setConversations(prev => {
      const next = prev.filter(c => c.peerAddress.toLowerCase() !== peerLower);
      persistToLocal(next);
      return next;
    });
    setMessages(prev => prev.filter(m => (m.conversationId || '').toLowerCase() !== dmId));
    try { localStorage.removeItem(`ledger_pinned_${peerLower}`); } catch {}
    // Before the local store is cleared: remember up to 256 pre-delete ids (as digests) from the
    // store and the XMTP DM (≤300 ms, off the UI path), and raise the cut to the newest persisted
    // time, so an unopened or busy chat never falls back to the 5-minute grace window.
    import('@/lib/chat/indexeddb').then(async ({ chatDB }) => {
      const hist = await collectPreDeleteHistory({
        db: () => chatDB.getMessagesForConversation(dmId, 128),
        xmtp: () => recentDmMessages(client, peerLower, 32),
      });
      saveDeleteSnapshot(peerLower, [myAddr, address], hist.ids);
      if (hist.maxPersistedMs > cut && markDeleted(peerLower, [myAddr, address], hist.maxPersistedMs) && myAddr) {
        try { setSynced(myAddr, { [`cleared:${peerLower}`]: hist.maxPersistedMs, [`deleted:${peerLower}`]: hist.maxPersistedMs }); } catch {}
      }
      chatDB.clearConversation(dmId).catch(() => {});
      chatDB.clearConversation(peerLower).catch(() => {});
      chatDB.removeConversation(peerLower).catch(() => {});
      chatDB.removeConversation(dmId).catch(() => {});
    }).catch(() => {});
    if (activePeer?.toLowerCase() === peerLower) {
      activeXmtpDmIdRef.current = null;
      activePeerInboxIdRef.current = '';
      setActivePeer(null);
    }
    setSidebarMenu(null);
    if (!quiet) toast.success(tr("Chat deleted"));
    return true;
  };

  // ── Design 056: several chats at once. The same actions as one chat, applied to each one. ──
  const selectedChatKeys = (): string[] => {
    const listed = new Set(conversations.map(c => String(c.peerAddress || '').toLowerCase()));
    return liveSelection(chatSelection, k => listed.has(k) && (showArchived ? archivedPeers.has(k) : !archivedPeers.has(k)));
  };
  const chatSelectionPlan = () => planSelection(selectedChatKeys(), {
    muted: mutedPeers,
    unreadOf: k => conversations.find(c => c.peerAddress.toLowerCase() === k)?.unreadCount || 0,
    archivedView: showArchived,
  });
  const noticeOf = (action: BulkAction, count: number) => { const [key, params] = bulkNotice(action, count); return tr(key, params); };
  const bulkArchive = () => {
    const keys = selectedChatKeys();
    if (!keys.length) return;
    const on = !showArchived;
    for (const k of keys) applyArchive(k, on);
    setChatSelection(null);
    toast.success(noticeOf(on ? 'archive' : 'unarchive', keys.length), undoToastOptions(tr("Undo"), () => { for (const k of keys) applyArchive(k, !on); }));
  };
  const bulkMute = () => {
    const plan = chatSelectionPlan();
    if (!plan.count) return;
    if (plan.mute === 'unmute') {
      const keys = selectedChatKeys();
      const ends = keys.map(k => [k, muteUntilOf(k)] as const);
      for (const k of keys) applyMute(k, false);
      setChatSelection(null);
      toast.success(noticeOf('unmute', keys.length), undoToastOptions(tr("Undo"), () => { for (const [k, until] of ends) applyMute(k, true, until); }));
      return;
    }
    setMuteManyPeers(plan.toMute);
  };
  const muteManyFor = (choice: MuteChoice) => {
    const keys = muteManyPeers ?? [];
    setMuteManyPeers(null);
    setChatSelection(null);
    if (!keys.length) return;
    const until = muteEnd(choice);
    for (const k of keys) applyMute(k, true, until);
    toast.success(noticeOf('mute', keys.length), undoToastOptions(tr("Undo"), () => { for (const k of keys) applyMute(k, false); }));
  };
  const bulkMarkRead = () => {
    const { unread } = chatSelectionPlan();
    if (!unread.length) return;
    for (const k of unread) markConversationAsRead(k, true);
    setChatSelection(null);
    toast.success(noticeOf('read', unread.length));
  };
  const bulkDelete = () => {
    const keys = confirmBulkDelete ?? [];
    setConfirmBulkDelete(null);
    setChatSelection(null);
    let done = 0;
    for (const k of keys) if (deleteConversation(k, true)) done++;
    if (done > 0) toast.success(noticeOf('delete', done));
    if (done < keys.length) toast.error(tr("Some chats could not be deleted on this device. They are still in your list."));
  };

  const markConversationAsRead = useCallback((peer: string, quiet = false) => {
    const p = peer.toLowerCase();
    setConversations(prev => prev.map(c => c.peerAddress.toLowerCase() === p ? { ...c, unreadCount: 0 } : c));
    if (address) {
      // A23: never earlier than the newest message seen (a sender whose clock runs ahead stayed unread).
      try { setSynced(address, { [`read:${p}`]: readMarkMs(conversationsRef.current.find(c => c.peerAddress.toLowerCase() === p)?.lastAt) }); } catch {}
    }
    if (!quiet) toast.success(tr("Marked as read"));
  }, [address]);

  // Phase 4: Submit edited message — sends XMTP signal __EDIT__id__::newContent
  const submitEditMessage = async () => {
    if (!editingMsg || !editingMsg.content.trim()) return;
    const signal = `__EDIT__${editingMsg.id}__::${editingMsg.content.trim()}`;
    // Optimistic local update
    setMessages(prev => prev.map(m => m.id === editingMsg.id ? { ...m, content: editingMsg.content.trim(), edited: true } : m));
    setEditingMsg(null);
    // Persist signal over XMTP so peer sees the edit too
    if (executeSendRef.current) await executeSendRef.current(signal);
  };


  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activePeerRef = useRef<string | null>(null);
  /** Per chat, the last draft this device took from another one (lib/chat/draft-sync.ts). */
  const lastRemoteDraftRef = useRef<Record<string, string>>({});
  const activePeerDmIdRef = useRef<string | null>(null);
  const peerToConvId = useRef<Map<string, string>>(new Map());
  // Last time the global scan fetched messages the stream missed, per chat (bounds that work).
  const missedFetchAtRef = useRef<Map<string, number>>(new Map());
  const pendingMissedRef = useRef<Map<string, number>>(new Map());
  const processedPollSignalIdsRef = useRef<Set<string>>(new Set());
  const forceFullSyncRef = useRef<boolean>(false);
  const convIdToPeer = useRef<Map<string, string>>(new Map());
  // Stores the native XMTP DM convo ID (UUID) for the currently active peer.
  // Used as fallback when inboxId→address resolution fails in the stream loop.
  const activeXmtpDmIdRef = useRef<string | null>(null);
  // [BUG FIX] Dedicated ref for the active peer's inboxId — MUST be a separate ref, NOT a
  // property on activeXmtpDmIdRef, because setting .current = null would wipe sibling props.
  const activePeerInboxIdRef = useRef<string>('');
  
  // Track last direct message poll time to avoid re-delivering
  const directMsgSinceRef = useRef(Date.now() - 7 * 24 * 60 * 60 * 1000);
  // Legacy server-stored direct messages are read once per session (see syncGlobal).
  const legacyDirectReadRef = useRef(false);
  // Cache canReceiveMessages result per address to skip redundant network lookups
  const canReceiveCache = useRef<Map<string, boolean>>(new Map());
  // Track if initClient is already in-flight to prevent double-calls on mobile
  const initInFlight = useRef(false);
  // Persistent known-peers set  survives across sync cycles (fixes mobile-to-mobile)
  const knownPeersRef = useRef<Set<string>>(new Set());
  // G8 privacy shield (lib/g8/quarantine.ts): strangers' first contact waits in Requests.
  const g8ShieldRef = useRef(false);
  g8ShieldRef.current = !!(ledgerSettings as any)?.g8_privacy_shield;
  useEffect(() => {
    if (!g8ShieldRef.current) return;
    let live = true;
    fetch('/api/g8/invite', { credentials: 'include', cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (live && Array.isArray(j?.admitted)) setAdmittedPeers(j.admitted); }).catch(() => {});
    return () => { live = false; };
  }, [(ledgerSettings as any)?.g8_privacy_shield, effectiveAddress]);
  // A G8 invite opened on /connect is redeemed once the chat is signed in (single use, server-side).
  useEffect(() => {
    if (!effectiveAddress) return;
    redeemPendingInvite().then(r => {
      if (!r) return;
      if (r.ok) toast.success(tr("Invite accepted. You can now write to {who}.", { who: formatAddress(r.issuer || '') }));
      else toast.error(serverWords(r.error, tr("This invite could not be used."), tr));
    }).catch(() => {});
  }, [effectiveAddress]);
  /** True when this peer's contact must be held (shield on, stranger); records it in Requests. */
  const g8Hold = (peerLower: string): boolean => {
    const owner = (effectiveAddress || address || '').toLowerCase();
    if (!owner || !g8ShieldRef.current) return false;
    const d = coldContactDecision({ owner, peer: peerLower, shieldOn: true, known: knownPeersRef.current.has(peerLower) || conversationsRef.current.some(c => c.peerAddress?.toLowerCase() === peerLower), blocked: false });
    if (d !== 'quarantine') return false;
    quarantinePeer(owner, peerLower);
    return true;
  };
  /**
   * DEDUPLICATION ENGINE
   * confirmedMsgIds: the single source of truth for all real XMTP message IDs.
   * Once a real ID is registered here, no path (stream, poll, fetch) can insert it twice.
   * optimisticContentMap: maps content string -> optimistic message ID so the stream
   * can perform an atomic swap even if the XMTP echo ID differs from our local id.
   */
  const confirmedMsgIds = useRef<Set<string>>(new Set());
  const optimisticContentMap = useRef<Map<string, string>>(new Map()); // content -> optimisticId
  const preClearMaxMsgMsRef = useRef<Map<string, number>>(new Map());
  const preClearIdsRef = useRef<Set<string>>(new Set());
  // A revived (previously deleted) chat is announced to the account's other devices.
  const announceRevive = (peerLower: string) => {
    if (address) { try { setSynced(address.toLowerCase(), { [`deleted:${peerLower}`]: null }); } catch {} }
  };
  // Prune confirmedMsgIds to prevent unbounded growth in long sessions.
  // [FIX] Raised from 500/250 to 2000/1000 — fetchHistorical bulk-inserts all history IDs.
  // In conversations with 300-500 messages, the old threshold would prune IDs that are still
  // in view, causing the next poll to re-insert them as "new" (phantom duplicate messages).
  const pruneConfirmedIds = useCallback(() => {
    if (confirmedMsgIds.current.size > 2000) {
      const arr = Array.from(confirmedMsgIds.current);
      confirmedMsgIds.current = new Set(arr.slice(arr.length - 1000));
    }
  }, []);
  // Prune optimisticContentMap — entries lingering >60s were never echoed back (failed send)
  // and should be cleared to prevent unbounded growth.
  const pruneOptimisticMap = useCallback(() => {
    // [BUG FIX] Don't clear() the entire map — that would destroy in-flight optimistic
    // entries for messages that haven't been echoed back yet, causing duplicates.
    // Instead, evict only the OLDEST half when the map exceeds the threshold.
    if (optimisticContentMap.current.size > 100) {
      const entries = Array.from(optimisticContentMap.current.entries());
      // Keep the newest 50 entries (most likely still in-flight)
      const toKeep = entries.slice(entries.length - 50);
      optimisticContentMap.current = new Map(toKeep);
    }
  }, []);
  // Always-fresh ref to executeSend — avoids stale closure in event listeners
  const executeSendRef = useRef<((content: string, opts?: { to?: string }) => Promise<boolean>) | null>(null);
  // E-314: payment notices that must not be lost when their send fails (lib/payments/notice-outbox.ts).
  const noticeOutbox = usePaymentNoticeOutbox(!!client, (content, to) => executeSendRef.current?.(content, { to }) ?? Promise.resolve(false));
  // "Share my Aztec address" on an address request (components/chat/AgreementCard.tsx): signed for
  // this chat (G7) and posted here. A closed wallet opens first: the address comes from it.
  useEffect(() => {
    const onShare = async () => {
      // Loaded on demand: the chat screen never pulls the Aztec code in by itself.
      const [{ getPrivateWallet, humanError }, { addressAnnouncement }] = await Promise.all([import('@/lib/aztec/wallet/client'), import('@/lib/payments/address-share')]);
      const wallet = getPrivateWallet();
      if (wallet.state.phase !== 'ready' || !wallet.state.aztecAddress) {
        toast.message(tr("Open your private wallet, then tap Share my Aztec address again."));
        setShowZkWallet(true);
        return;
      }
      try {
        const ann = await addressAnnouncement(wallet, (client as any)?.inboxId, activePeerInboxIdRef.current || activePeerState || undefined);
        const ok = await executeSendRef.current?.(ann);
        if (ok === false) toast.error(tr("Your address was not shared. Check your connection and try again."));
        else toast.success(tr("Your Aztec address was shared in this chat."));
      } catch (e) {
        toast.error(humanError(e));
      }
    };
    const h = () => { void onShare().catch(() => toast.error(tr("Your address was not shared. Check your connection and try again."))); };
    window.addEventListener(SHARE_ADDRESS_EVENT, h);
    return () => window.removeEventListener(SHARE_ADDRESS_EVENT, h);
  }, [client, activePeerState, tr, setShowZkWallet]);
  // An answer tapped on an agent's question card (components/agents/AgentMessageCard.tsx): sent as
  // ordinary text in this chat, and only when the card belongs to the open conversation.
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<AgentReplyDetail>).detail;
      const peer = String(activePeerState || '').toLowerCase();
      if (!d || typeof d.text !== 'string' || !d.text.trim() || !peer || d.peerAddress !== peer) return;
      void Promise.resolve(executeSendRef.current?.(d.text))
        .then((ok) => { if (ok === false) toast.error(tr("Your answer was not sent. Check your connection and try again.")); })
        .catch(() => toast.error(tr("Your answer was not sent. Check your connection and try again.")));
    };
    window.addEventListener(AGENT_REPLY_EVENT, h);
    return () => window.removeEventListener(AGENT_REPLY_EVENT, h);
  }, [activePeerState, tr]);
  // Network sends of messages, one after the other in typing order (lib/chat/optimistic-send.ts).
  const sendQueueRef = useRef(createSendQueue());

  // Detect physical device type (touch + narrow screen = mobile)
  useEffect(() => {
    const check = () => {
      const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setIsMobile(isTouchDevice && window.innerWidth < 768);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Keep activePeer ref in sync (used by async callbacks)
  useEffect(() => {
    activePeerRef.current = activePeer;
    if (activePeer) {
      const dmId = `dm-${activePeer.toLowerCase()}`;
      activePeerDmIdRef.current = dmId;
      peerToConvId.current.set(activePeer.toLowerCase(), dmId);
    } else {
      activePeerDmIdRef.current = null;
    }
  }, [activePeer]);

  // Scrolling to new messages is done by the list itself (VirtualizedMessageList): a second,
  // smooth scroll of this non-scrolling wrapper on every change of `messages` made the list shift
  // after each send (part of the "double jump", 15 Nov 2026).

  // MASTER-FIX: Auto-scroll on resize (keyboard open/close) to maintain stability
  useEffect(() => {
    if (typeof window === 'undefined' || !isMobile) return;
    const handleResize = () => {
      if (messagesEndRef.current) {
        const container = messagesEndRef.current.parentElement;
        if (container) {
          container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
        }
      }
      
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize);
    // Also track visualViewport if available for more precision
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
      window.visualViewport.addEventListener('scroll', handleResize);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
        window.visualViewport.removeEventListener('scroll', handleResize);
      }
    };
  }, [isMobile]);

  // Handle wallet disconnect
  useEffect(() => {
    if (!isConnected && client && address) {
      destroyXMTPClient(address);
      setClient(null);
      setConversations([]);
      setActivePeer(null);
      setMessages([]);
      canReceiveCache.current.clear();
      initInFlight.current = false;
      stopDeviceSync();
    }
  }, [isConnected, address, client]);

  // ── Device sync (lib/sync) ────────────────────────────────────────────────
  // Mute, lock, archive, favourites, timers, "clear chat", read state and
  // settings follow the account across its devices, end-to-end encrypted over
  // an XMTP group that only this account's own devices belong to.
  useEffect(() => {
    if (!address) return;
    getDeviceStore(address); // create it with this exact spelling of the address
    if (client) startDeviceSync(client, address).catch(() => {});
  }, [client, address]);

  useEffect(() => {
    if (!address) return;
    const me = address.toLowerCase();
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (!detail || detail.account !== me || detail.source !== 'remote') return;
      const store = getDeviceStore(address);
      if (!store) return;
      const { keys } = detail;
      if (keys.some(k => k.startsWith('archived:'))) {
        setArchivedPeers(new Set(store.peersWhere('archived')));
      }
      const readPeers = keys.filter(k => k.startsWith('read:')).map(k => k.slice(5));
      if (readPeers.length) {
        setConversations(prev => prev.map(c =>
          readPeers.includes(c.peerAddress.toLowerCase()) && c.unreadCount ? { ...c, unreadCount: 0 } : c
        ));
      }
      // A chat deleted (or revived by a newer message) on another device: mirror locally.
      // FIX (mobile↔PC sync): pass both [me, address] as owners so the keys written by
      // deleteConversation (which uses [myAddr, address]) are found on the receiving device.
      const owners: [string, string] = [me, address];
      const deleted = keys.filter(k => k.startsWith('deleted:'));
      for (const k of deleted) {
        const peerKey = k.slice(8);
        const val = store.get(k);
        if (val === null) {
          unmarkDeleted(peerKey, owners);
        } else {
          const ts = Number(val || 0);
          // Mirror cleared cut-off too — mobile deletes write both keys together.
          if (ts > 0) {
            markDeleted(peerKey, owners, ts);
            // Also apply the clear cut-off so messages stay hidden on this device.
            markCleared(peerKey, owners, ts);
          }
        }
      }
      if (deleted.length) {
        setConversations(prev => prev.filter(c => !hiddenAfterDelete(c, deletedAtMs(c.peerAddress, owners))));
        // If the active chat was deleted on the other device, close it here too.
        const active = activePeerRef.current?.toLowerCase();
        if (active && deleted.includes(`deleted:${active}`)) {
          const delAt = deletedAtMs(active, owners);
          if (delAt > 0) {
            activeXmtpDmIdRef.current = null;
            activePeerInboxIdRef.current = '';
            setActivePeer(null);
            setMessages(prev => prev.filter(m => (m.conversationId || '').toLowerCase() !== `dm-${active}`));
          }
        }
      }
      // A chat cleared on another device: its list line is re-checked against the cut-off.
      const clearedKeys = keys.filter(k => k.startsWith('cleared:'));
      if (clearedKeys.length) {
        // Apply the cut-off locally using the same owner pair so the keys are found.
        for (const k of clearedKeys) {
          const peerKey = k.slice(8);
          const val = store.get(k);
          const ts = Number(val || 0);
          if (ts > 0) markCleared(peerKey, owners, ts);
        }
        setConversations(prev => [...prev]);
      }
      const active = activePeerRef.current?.toLowerCase();
      if (active && clearedKeys.includes(`cleared:${active}`)) {
        const ts = Number(store.get(`cleared:${active}`) || 0);
        // sentAtNs holds milliseconds after mapping (see the clear filter in fetchHistorical).
        if (ts > 0) setMessages(prev => prev.filter(m => m.conversationId !== `dm-${active}` || (m.sentAtNs || 0) > ts));
      }
      // Wallpapers synced from another device.
      const wallpaperKeys = keys.filter(k => k.startsWith('wallpaper:'));
      if (wallpaperKeys.length) {
        setConvWallpapers(prev => {
          const next = { ...prev };
          for (const k of wallpaperKeys) {
            const peer = k.slice('wallpaper:'.length);
            const val = store.get(k);
            if (typeof val === 'string' && val) next[peer] = val;
            else delete next[peer];
          }
          idleStorage.set('ledger_conv_wallpapers', () => JSON.stringify(next));
          return next;
        });
      }
      // "Delete for me" synced from another device.
      const delmsgKeys = keys.filter(k => k.startsWith('delmsg:'));
      if (delmsgKeys.length) {
        const delIdsList: string[] = [];
        for (const k of delmsgKeys) {
          const val = store.get(k);
          if (val !== true && typeof val !== 'string') continue;
          const msgId = k.slice('delmsg:'.length);
          if (typeof val === 'string' && val !== 'global') markDeletedForMe(val, msgId);
          markDeletedForMe(null, msgId);
          delIdsList.push(msgId);
        }
        if (delIdsList.length) {
          const delIds = new Set(delIdsList);
          const activeP = activePeerRef.current?.toLowerCase();
          if (activeP && messagesRef.current.some(m => delIds.has(m.id))) {
            const activeThread = messagesRef.current.filter(m => (m.conversationId || '').toLowerCase() === `dm-${activeP}`);
            // Apply preview fallback for the last deleted message that matches the tail of the active thread.
            for (const delId of delIdsList) {
              const next = previewAfterDelete(activeThread, delId, isSystemSignal);
              if (next.kind !== 'unchanged') {
                setConversations(prev => {
                  const updated = prev.map(c => c.peerAddress.toLowerCase() !== activeP ? c
                    : next.kind === 'previous'
                      ? { ...c, lastMessage: clipPreview(lastMessageOf(next.content), 80), lastAt: next.atMs ? new Date(next.atMs) : c.lastAt }
                      : { ...c, lastMessage: '' });
                  persistToLocal(updated);
                  return updated;
                });
                break;
              }
            }
          }
          setMessages(prev => prev.filter(m => !delIds.has(m.id)));
          chatDB.deleteMessages(delIdsList).catch(() => {});
        }
      }
      // ── Pinned messages synced from another device ──
      const pinKeys = keys.filter(k => k.startsWith('pinmsg:'));
      if (pinKeys.length) {
        for (const k of pinKeys) {
          const peer = k.slice('pinmsg:'.length);
          const val = store.get(k);
          // Update localStorage so it persists across page reloads
          if (typeof val === 'string' && val) {
            try { localStorage.setItem(`ledger_pinned_${peer}`, val); } catch {}
          } else {
            try { localStorage.removeItem(`ledger_pinned_${peer}`); } catch {}
          }
          // If this is the active chat, update React state
          if (activePeerRef.current?.toLowerCase() === peer) {
            setPinnedMessageId(typeof val === 'string' && val ? val : null);
          }
        }
      }
      // ── Secret chats synced from another device ──
      const secretKeys = keys.filter(k => k.startsWith('secret:'));
      if (secretKeys.length) {
        setSecretPeers(prev => {
          const next = new Set(prev);
          for (const k of secretKeys) {
            const peer = k.slice('secret:'.length);
            const val = store.get(k);
            if (val === true) next.add(peer); else next.delete(peer);
          }
          try { localStorage.setItem('hl_secret_chats_v1', JSON.stringify([...next])); } catch {}
          return next;
        });
      }
      // ── Saved messages synced from another device ──
      const savedKeys = keys.filter(k => k.startsWith('savedmsg:'));
      if (savedKeys.length) {
        setSavedMessages(prev => {
          let next = [...prev];
          for (const k of savedKeys) {
            const msgId = k.slice('savedmsg:'.length);
            const val = store.get(k);
            if (typeof val === 'string' && val) {
              // Add or update
              try {
                const parsed = JSON.parse(val);
                const idx = next.findIndex(m => m.id === msgId);
                if (idx >= 0) next[idx] = parsed;
                else next = [parsed, ...next];
              } catch {}
            } else {
              // Remove
              next = next.filter(m => m.id !== msgId);
            }
          }
          try { idleStorage.set(`ledger_saved_msgs_${me}`, () => JSON.stringify(next)); } catch {}
          return next;
        });
      }
      // ── Drafts synced from another device ──
      const draftKeys = keys.filter(k => k.startsWith('draft:'));
      if (draftKeys.length) {
        for (const k of draftKeys) {
          const peer = k.slice('draft:'.length);
          const val = store.get(k);
          const draftLsKey = `ledger_draft_${me}_${peer}`;
          if (typeof val === 'string' && val) {
            try { localStorage.setItem(draftLsKey, encodeDraft(val)); } catch {}
          } else {
            try { localStorage.removeItem(draftLsKey); } catch {}
          }
          // The open chat follows the other device: typing, changing and deleting, unless this
          // device typed since (lib/chat/draft-sync.ts).
          if (activePeerRef.current?.toLowerCase() === peer) {
            const lastFromRemote = lastRemoteDraftRef.current[peer] ?? '';
            lastRemoteDraftRef.current[peer] = typeof val === 'string' ? val : '';
            setInputText(cur => inputAfterRemoteDraft(cur, lastFromRemote, typeof val === 'string' ? val : null));
          } else {
            lastRemoteDraftRef.current[peer] = typeof val === 'string' ? val : '';
          }
        }
      }

      // ── Contacts, Call history, Scheduled meetings, Scheduled messages & Peer names ──
      if (keys.some(k => k.startsWith('contact:'))) {
        setLocalContacts(getLocalContacts(me));
      }
      if (keys.some(k => k.startsWith('callrec:'))) {
        setCallHistoryList(getCallHistory(me));
      }
      if (keys.some(k => k.startsWith('meeting:'))) {
        setMeetings(upcomingMeetings(loadMeetings(me)));
      }
      if (keys.some(k => k.startsWith('sched:'))) {
        setScheduledList(loadScheduled(me));
      }
      const peerNameKeys = keys.filter(k => k.startsWith('peername:'));
      if (peerNameKeys.length) {
        setProfileNames(prev => {
          const next = { ...prev };
          let changed = false;
          for (const k of peerNameKeys) {
            const p = k.slice('peername:'.length);
            try {
              const raw = localStorage.getItem(`peer_profile_${p}`);
              if (!raw) continue;
              let resolved = raw;
              try {
                const parsed = JSON.parse(raw);
                resolved = parsed?.displayName || parsed?.nickname || parsed?.name || parsed?.username || '';
              } catch { /* raw plain display string */ }
              if (resolved && next[p] !== resolved) {
                next[p] = resolved;
                changed = true;
              }
            } catch {}
          }
          return changed ? next : prev;
        });
      }
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [address]);

  // ── Call log in the chat (lib/chat/callLog.ts) ────────────────────────────
  // Every call signal of a conversation (from history and from the live
  // stream) is kept here, and the conversation's call bubbles are rebuilt from
  // them. Both people hold the same signals, so both see the same calls.
  // Call signals for the 8 most recent peers, 200 each (was every peer ever visited, 500 each).
  const callSignalsRef = useRef(new BoundedLRU<string, CallSignal[]>({ max: 8, name: 'chat.callSignals' }));
  const addCallSignalsRef = useRef<(peer: string, sigs: CallSignal[]) => void>(() => {});
  addCallSignalsRef.current = (peer: string, sigs: CallSignal[]) => {
    // An empty `sigs` just re-derives (the clock may have turned Ringing into Missed).
    const p = (peer || '').toLowerCase();
    if (!p) return;
    const list = callSignalsRef.current.get(p) || [];
    const known = new Set(list.map(s => s.id));
    for (const s of sigs) if (!known.has(s.id)) { list.push(s); known.add(s.id); }
    callSignalsRef.current.set(p, list.slice(-200));
    if (p !== activePeerRef.current?.toLowerCase()) return;
    const clearedAt = clearedAtMs(p, [effectiveAddress, address]);
    const msgs = callLogMessages(deriveCallLog(callSignalsRef.current.get(p) || []), {
      conversationId: `dm-${p}`,
      selfInboxId: (client as any)?.inboxId || '',
      peerInboxId: activePeerInboxIdRef.current,
    }).filter(m => m.sentAtNs > clearedAt); // "Clear chat" clears its calls too
    if (!msgs.length) return;
    setMessages(prev => {
      const byId = new Map(msgs.map(m => [m.id, m]));
      let changed = false;
      const next = prev.map(m => {
        const u = byId.get(m.id);
        if (!u) return m;
        byId.delete(m.id);
        if (u.content === m.content) return m;
        changed = true;
        return { ...m, ...u };
      });
      if (byId.size) { changed = true; next.push(...byId.values()); }
      return changed ? next.sort((a, b) => a.sentAtNs - b.sentAtNs) : prev;
    });
  };
  // An unanswered call turns from "Ringing" into "Missed" with time alone.
  useEffect(() => {
    const id = setInterval(() => {
      const p = activePeerRef.current?.toLowerCase();
      if (p && callSignalsRef.current.get(p)?.length) addCallSignalsRef.current(p, []);
    }, 15000);
    return () => clearInterval(id);
  }, []);

  // Publish "read up to now" for a chat, at most every 5 s per chat, so a busy
  // open conversation does not turn every incoming message into a sync message.
  const lastReadPublishRef = useRef<Map<string, number>>(new Map());
  const publishReadRef = useRef<(peer: string) => void>(() => {});
  publishReadRef.current = (peer: string) => {
    const p = (peer || '').toLowerCase();
    if (!address || (!/^0x[0-9a-f]{40}$/.test(p) && !isXmtpConversationId(p))) return;
    const now = Date.now();
    if (now - (lastReadPublishRef.current.get(p) || 0) < 5000) return;
    lastReadPublishRef.current.set(p, now);
    setSynced(address, { [`read:${p}`]: readMarkMs(conversationsRef.current.find(c => c.peerAddress.toLowerCase() === p)?.lastAt, now) }); // A23
  };

  // Opening a chat marks it read here and on the account's other devices.
  useEffect(() => {
    if (!address || !activePeer) return;
    const peer = activePeer.toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(peer) && !isXmtpConversationId(peer)) return;
    setConversations(prev => prev.map(c =>
      c.peerAddress.toLowerCase() === peer && c.unreadCount ? { ...c, unreadCount: 0 } : c
    ));
    setSynced(address, { [`read:${peer}`]: readMarkMs(conversationsRef.current.find(c => c.peerAddress.toLowerCase() === peer)?.lastAt) }); // A23
  }, [activePeer, address]);

  // [QUANTUM WEBSOCKET RESURRECTION] iOS Safari suspends WebSocket connections when the
  // user switches to their wallet app to sign. When they return, XMTP stream may be dead.
  // We listen for the ClientFortress wakeup signal and force a conversations.sync() 
  // to resurrect the stream without requiring a full page reload.
  useEffect(() => {
    if (!client || !address) return;
    let resurrecting = false;
    const handleWakeup = async () => {
      if (resurrecting || document.visibilityState !== 'visible') return;
      resurrecting = true;
      try {
        await client.conversations.sync();
      } catch (e) {
        console.warn('[Ledger Chat:Quantum] Sync failed, stream may self-recover:', e);
      } finally {
        resurrecting = false;
      }
    };
    window.addEventListener('quantum_wakeup_signal', handleWakeup);
    document.addEventListener('visibilitychange', handleWakeup);
    
    // Offline Queue listener
    const handleOfflineMsg = async (e: any) => {
      const { sender, content, id, createdAt } = e.detail || {};
      if (!sender || !content) return;
      const senderLower = sender.toLowerCase();
      const dmId = `dm-${senderLower}`;
      const ts = createdAt ? new Date(createdAt).getTime() : Date.now();
      const msgData = {
        id: queueMessageId({ id, sender, createdAt, content }), // A14: stable
        senderInboxId: '',
        senderAddress: senderLower,
        content,
        sentAtNs: ts, // A12: milliseconds, like every other message
        conversationId: dmId,
        status: 'delivered' as const,
        fromPeer: true,
      };

      try {
        const { chatDB } = await import('@/lib/chat/indexeddb');
        const myAddr = address || (typeof window !== 'undefined' && (window as any)._active_ledger_client?.address) || '';
        if (myAddr) {
          await chatDB.saveMessage(myAddr, senderLower, msgData).catch(() => {});
          await chatDB.saveConversation({
            peerAddress: senderLower,
            lastAt: ts,
            lastMessage: lastMessageOf(content),
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('[Offline Queue] Error saving to chatDB:', err);
      }

      // If this conversation is currently open, inject into active messages immediately
      if (activePeerRef.current?.toLowerCase() === senderLower) {
        setMessages(prev => {
          if (prev.some(m => m.id === msgData.id)) return prev;
          return [...prev, msgData].sort((a, b) => a.sentAtNs - b.sentAtNs);
        });
      }

      loadConversations();
    };
    window.addEventListener('ledger_offline_msg', handleOfflineMsg);
      const handleForceMsg = (e: any) => {
         setMessages(prev => {
           if (prev.find(m => m.id === e.detail.id)) return prev;
           return [...prev, e.detail].sort((a,b) => a.sentAtNs - b.sentAtNs);
         });
      };
      window.addEventListener('ledger_force_msg_render', handleForceMsg);
      // A message that XMTP had left behind was written again (lib/xmtp/settle.ts): its bubble is that of the copy now.
      const handleMoved = (e: any) => {
        const { from, to, by } = e.detail;
        setMessages(prev => {
          // Only a bubble of whoever wrote both (settle.ts checked them): nothing of anybody else changes.
          const first = prev.find(m => m.id === from);
          if (first?.senderInboxId && String(first.senderInboxId).toLowerCase() !== String(by).toLowerCase()) return prev;
          return confirmOptimistic(prev, from, to);
        });
        void moveStored(chatDB, from, to, by).catch(() => {});
      };
      window.addEventListener(MOVED_EVENT, handleMoved);

    return () => {
      window.removeEventListener('quantum_wakeup_signal', handleWakeup);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('ledger_offline_msg', handleOfflineMsg);
        window.removeEventListener('ledger_force_msg_render', handleForceMsg);
      window.removeEventListener(MOVED_EVENT, handleMoved);
    };
  }, [client, address]);

  // AUTO-INITIALIZE: When wallet is connected and XMTP not yet started, auto-init.
  // XMTP v3 stores session keys in IndexedDB  after the first sign,
  // subsequent loads are silent (no wallet prompt needed).
  // We always attempt auto-init on both desktop and mobile. If WASM fails on mobile,
  // the error boundary surfaces a manual "Retry" button. This is better than
  // silently blocking mobile users from ever seeing the Activate button.


  // Detect Offline Status & Process Queue
  // Uses executeSendRef to avoid stale closure — safe for production at scale
  useEffect(() => {
    let alive = true;
    // Sends what waits in the outbox (lib/chat/outbox.ts, D20/D21/L25): an entry leaves the list only once
    // it was sent; failures stay for the next try; call signals and entries without a recipient are never
    // sent late; entries for a contact blocked since wait. One tab at a time.
    const flushWaiting = async (reconnected: boolean) => {
      if (!address || !client) return;
      const store = localOutbox(address);
      const items = store.read();
      if (!items.length) return;
      const run = async () => {
        // The list on this device too: at start the screen may not have read it yet.
        const blocked = new Set((await loadBlockList().catch(() => [] as string[])).map((x) => x.toLowerCase()));
        if (!alive) return;
        // Counted as the person sees them: call signals are dropped unsent, not "waiting messages".
        const pending = items.filter((it) => !isCallSignalText(typeof it === 'string' ? it : String(it?.content || ''))).length;
        if (reconnected && pending > 0) toast.info(pending === 1 ? tr("Back online. Sending 1 waiting message.") : tr("Back online. Sending {count} waiting messages.", { count: pending }));
        const pass = outboxPass(client, address, (send) => sendQueueRef.current.run(send));
        try {
          const r = await flushOutbox(store, {
            send: async (peer, text, id) => {
              const realId = await pass.send(peer, text);
              // The bubble that said "Not sent" becomes the message that went out.
              if (id && realId) setMessages(prev => confirmOptimistic(prev, id, realId).map((m: any) => (m.id === realId && m.failed ? { ...m, failed: false, error: undefined, status: 'sent' } : m)));
              if (id && waitsToPublish(client, peer)) throw new Error('not published yet'); // stays, and is found next time
            },
            alreadySent: pass.alreadySent,
            toDraft: (peer, text) => {
              const key = `ledger_draft_${address.toLowerCase()}_${peer.toLowerCase()}`;
              if (idleStorage.read(key) || activePeerRef.current?.toLowerCase() === peer.toLowerCase()) return false;
              idleStorage.set(key, btoa(encodeURIComponent(text)));
              return true;
            },
            isBlocked: (peer) => blocked.has(peer) || blockedPeersRef.current.has(peer),
            isStale: (text) => isCallSignalText(text),
            pause: () => new Promise((res) => setTimeout(res, 300)),
          });
          const total = r.sent + r.failed + r.held;
          if (r.returned) toast(tr("A message that could not be sent is a draft in its chat again."));
          if (total === 0) return;
          if (r.failed === 0 && r.held === 0) toast.success(tr("All waiting messages were sent"));
          else if (reconnected) toast(tr("{sent} of {total} waiting messages were sent. The others stay and are tried again.", { sent: r.sent, total }));
        } catch (e) {
          console.warn('[Outbox] Failed to flush queue:', e);
        }
      };
      const locks = (navigator as any).locks;
      if (locks?.request) await locks.request(`hl-outbox-${address.toLowerCase()}`, { ifAvailable: true }, async (lock: unknown) => { if (lock) await run(); });
      else await run();
    };
    const handleOnline = () => { setIsOffline(false); void flushWaiting(true); };
    const handleOffline = () => {
      setIsOffline(true);
      toast.warning(tr("You are offline. Messages will be sent when you reconnect."));
    };
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOffline(!navigator.onLine);
    // Opening the app also sends what waits: closed offline and opened with a connection, there is no
    // "online" event. A few seconds later, so it does not compete with opening the chats.
    const atStart = setTimeout(() => { if (navigator.onLine) void flushWaiting(false); }, 4_000);
    
    return () => {
      alive = false;
      clearTimeout(atStart);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, client]); // the flush sends with the open XMTP client (it was read stale before)

  
  // [4G/5G RESILIENCE] Network change handler - re-sync XMTP when connection changes
  useEffect(() => {
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (!conn) return;
    const handleNetworkChange = () => {
      console.log('[Network] Type changed to:', conn.effectiveType, '| downlink:', conn.downlink, 'Mbps');
      if (client && address) {
        try { (client as any).conversations?.sync?.().catch(() => {}); } catch {}
      }
    };
    conn.addEventListener('change', handleNetworkChange);
    return () => conn.removeEventListener('change', handleNetworkChange);
  }, [client, address]);

  // Extreme Security: Draft Persistence & Typing Telemetry
  useEffect(() => {
    if (!activePeer || !address) return;
    const draftKey = `ledger_draft_${address.toLowerCase()}_${activePeer.toLowerCase()}`;
    
    if (inputText.trim()) {
      idleStorage.set(draftKey, btoa(encodeURIComponent(inputText))); // every keystroke: batched
    } else {
      localStorage.removeItem(draftKey);
    }

    // ── Sync draft to other devices (debounced: fires on every inputText change,
    // but setSynced merges and batches internally) ──
    // Text that just arrived from another device is not sent back: an echo could bring back
    // what that device has deleted since (lib/chat/draft-sync.ts).
    const fromOtherDevice = lastRemoteDraftRef.current[activePeer.toLowerCase()];
    if (fromOtherDevice !== undefined && fromOtherDevice === inputText) return;
    try {
      setSynced(address, {
        [`draft:${activePeer.toLowerCase()}`]: inputText.trim() ? inputText.slice(0, 4000) : null,
      });
    } catch {}

    // Typing is signalled end-to-end over XMTP (`__TYPING__`, see the input's
    // onChange). The old server telemetry wrote to Redis on every keystroke
    // and nobody read it, so it is gone.
  }, [inputText, activePeer, address]);

  const stopTypingSignal = () => {};

  // ─── Ringtone Generator ──────────────────────────────────────────────────────
  // Note: ringtoneCtxRef and ringtoneStopped are declared above (hoisted)
  // to avoid TDZ with the safety useEffect. Do NOT re-declare them here.

  const startRingtone = useCallback(() => {
    // One ring at a time: a second start used to leave the first timer and AudioContext running.
    if (ringtoneRef.current) { clearInterval(ringtoneRef.current); ringtoneRef.current = null; }
    if (ringtoneCtxRef.current) { ringtoneCtxRef.current.close().catch(() => {}); ringtoneCtxRef.current = null; }
    ringtoneStopped.current = false;
    let ctx: AudioContext | null = null;
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      ringtoneCtxRef.current = ctx;
      // B20 (18 Dec 2026): a context made outside a tap starts "suspended" on iOS and Android and rang
      // in silence. Asking to resume works wherever the page already had a tap; where it does not, the
      // system alert (notifyIncomingCall) and the vibration still say a call is ringing.
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    } catch { return; }
    const playRing = () => {
      // Plays only while the call is ringing (lib/calls/ring-guard.ts). Answered, declined, ended
      // or in a call: the ring stops itself at the next beat, even if a stop was missed.
      if (!ctx || !ringMayPlay(ringtoneStopped.current, callStateRef.current)) {
        ringtoneStopped.current = true;
        if (ringtoneRef.current) { clearInterval(ringtoneRef.current); ringtoneRef.current = null; }
        if (ringtoneCtxRef.current === ctx && ctx) { ctx.close().catch(() => {}); ringtoneCtxRef.current = null; }
        return;
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(480, ctx.currentTime);
      osc.frequency.setValueAtTime(380, ctx.currentTime + 0.5);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1);
      // "Vibrate on incoming call" (Settings > Calls) shares the vibration
      // setting; useSettingsEffect mirrors it to ledger_haptics.
      try {
        const haptics = Number(localStorage.getItem('ledger_haptics') ?? '1');
        if (haptics > 0 && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate([400, 200, 400]);
      } catch {}
    };
    playRing();
    const id = setInterval(playRing, 2000);
    ringtoneRef.current = id;
  }, []);

  const stopRingtone = useCallback(() => {
    // Mark stopped FIRST so any in-flight playRing() that is about to execute returns early
    ringtoneStopped.current = true;
    try { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(0); } catch {}
    if (ringtoneRef.current) {
      clearInterval(ringtoneRef.current);
      ringtoneRef.current = null;
    }
    if (ringtoneCtxRef.current) {
      ringtoneCtxRef.current.close().catch(() => {});
      ringtoneCtxRef.current = null;
    }
  }, []);


  /** The server said our PeerJS id is taken: the next peer uses a suffix. */
  const peerIdTakenRef = useRef(false);
  // ─── PeerJS Initialisation ───────────────────────────────────────────────────
  // [WEBRTC RE-INIT FIX] This effect now depends on BOTH address AND peerInitKey.
  // When the peer dies (disconnect, error, ID conflict), we increment peerInitKey
  // to force this effect to re-run and create a fresh peer instance.
  // Previously, only 'address' was in the dependency array — so a dead peer could
  // NEVER be re-created, leaving the user permanently stuck with "WebRTC not ready".
  useEffect(() => {
    if (!address) return;
    // If we already have a live (non-destroyed) peer for this account, don't re-create. One built for
    // another account (L34: the account changed without a reload) is destroyed: it would keep ringing
    // for the previous account and announce its id.
    if (peerInstanceRef.current && !peerInstanceRef.current.destroyed) {
      if (peerBuiltForRef.current === address.toLowerCase()) return;
      destroyPeerOnPurpose(peerInstanceRef.current);
      peerInstanceRef.current = null;
      setPeerInstance(null);
      myPeerIdRef.current = '';
      setMyPeerId('');
      icePolicyBuiltRef.current = null;
    }

    let destroyed = false; // guard for async import cleanup
    const thisKey = peerInitKey; // capture for closure
    peerBuildingRef.current = thisKey;

    // ICE servers from the server (short-lived TURN credentials) while PeerJS loads.
    Promise.all([import('peerjs'), iceConfigFor(address.toLowerCase()), pickPeerServer(), callIdentity()]).then(([peerjsModule, ice, peerServer, identity]) => {
      peerInitFailuresRef.current = 0;
      const iceServers = ice.iceServers;
      ownTurnRef.current = ice.own;
      if (!ice.own) console.warn('[Call] No TURN relay configured (/api/calls/ice source: none): calls between strict NATs or mobile carriers cannot connect. See docs/CALLS.md.');
      if (destroyed) return; // component unmounted before import resolved
      const Peer = (peerjsModule as any).default?.Peer || (peerjsModule as any).Peer || (peerjsModule as any).default;

      // ─── DETERMINISTIC PEERID — CRITICAL FOR REVERSE-DIAL ARCHITECTURE ───
      // Both peers derive each other's ID from the wallet address alone.
      // This means: Caller computes derivePeerId(activePeer) → dials the receiver.
      // No XMTP signaling of PeerID needed. Connection is instantaneous.
      const basePeerId = derivePeerId(address);
      // The suffix is used only right after the server said the id is taken (another device of this
      // account, or our previous session still registered). It used to be added on every re-init, so one
      // lost socket (common on a weak signal) left this device at an id nobody dials: its calls came in
      // only through the slower XMTP path (24 Dec 2026). The token below is this page's: with it the server
      // gives the id back to a socket that dropped before it noticed, so "taken" means someone else.
      const suffixed = peerIdTakenRef.current;
      const stablePeerId = suffixed ? `${basePeerId}-r${thisKey}` : basePeerId;
      peerIdTakenRef.current = false;

      // L04: the setting as it is now (a ref, not this effect's first render), remembered with the peer.
      const icePolicy = wantedIcePolicy(ipMaskingWantedRef.current);
      const peer = new Peer(stablePeerId, {
        debug: 0,
        token: (signallingTokenRef.current ||= signallingToken()),
        pingInterval: SIGNALLING_PING_MS,
        // Our own PeerServer when NEXT_PUBLIC_PEERJS_HOST is set, else the public PeerJS cloud.
        // Our relay when it is switched on and healthy, else the public PeerJS cloud (pickPeerServer).
        ...peerServer,
        config: {
          iceTransportPolicy: icePolicy as RTCIceTransportPolicy,
          // Few servers: every extra STUN/TURN server slows candidate gathering. Our TURN (from
          // /api/calls/ice) first, a public relay as last resort (lib/calls/media.ts).
          iceServers,
          // One certificate for this page, whose fingerprint our signed offers and answers name (lib/calls/seal).
          ...(identity ? { certificates: [identity.certificate] } : {}),
          sdpSemantics: 'unified-plan',
          // iceTransportPolicy is set once, above, from the "Hide my IP address
          // in calls" setting. A second key here used to override it to 'all',
          // which silently disabled IP hiding.
          // [4G/5G] Pre-gather 10 ICE candidates, bundle all media on one port, require RTCP mux
          bundlePolicy: 'max-bundle',
          rtcpMuxPolicy: 'require',
          iceCandidatePoolSize: 2,
        },
      });

      // Helper to destroy this peer and schedule a re-init
      icePolicyBuiltRef.current = icePolicy;

      // One loss tells of itself twice ("network", then "disconnected"): the second changes nothing.
      let rebuilding = false;
      const schedulePeerReinit = (delayMs = 1500) => {
        if (rebuilding) return;
        rebuilding = true;
        destroyPeerOnPurpose(peer);
        setPeerInstance(null);
        peerInstanceRef.current = null;
        setMyPeerId('');
        myPeerIdRef.current = '';
        // Incrementing peerInitKey triggers the useEffect to re-run
        const nextKey = peerInitKeyRef.current + 1;
        peerInitKeyRef.current = nextKey;
        afterWait(delayMs, () => { if (!destroyed) setPeerInitKey(nextKey); });
      };
      /** The server was lost, or could not be reached: come back in a while, not all at once (lib/calls/peer-lifecycle.ts). */
      const comeBack = () => {
        if (rebuilding) return;
        signallingLossesRef.current += 1;
        schedulePeerReinit(signallingRetryMs({ losses: signallingLossesRef.current, ownNetwork: Date.now() - networkChangedAtRef.current < 15_000 }));
      };

      peer.on('open', (id: string) => {
        if (destroyed) return;
        console.log('[Ledger Chat:PeerJS] Open — PeerID:', id, '(key:', thisKey, ')');
        // Reached and kept for a while: the next loss is the first again. A server that lets in and drops is not that.
        const steady = setTimeout(() => { signallingLossesRef.current = 0; }, 30_000);
        peer.on('disconnected', () => clearTimeout(steady)); peer.on('close', () => clearTimeout(steady));
        // Sync both state and ref immediately so calls can start without waiting
        setMyPeerId(id);
        myPeerIdRef.current = id;
        setPeerInstance(peer);
        peerInstanceRef.current = peer;
        reconnectNowRef.current();
        // Not our plain id: ask for it again later, between calls. Twice, and no more: another tab may own it.
        const wait = suffixed ? RECLAIM_ID_MS[reclaimsRef.current] : undefined;
        if (wait && !reclaimTimer) {
          reclaimTimer = setTimeout(() => {
            reclaimTimer = null;
            if (destroyed || peer.destroyed || callStateRef.current !== 'idle' || callPreparingRef.current) return;
            reclaimsRef.current += 1;
            schedulePeerReinit(0);
          }, wait);
        }
      });
      let reclaimTimer: ReturnType<typeof setTimeout> | null = null;
      peer.on('close', () => { if (reclaimTimer) clearTimeout(reclaimTimer); });

      // ─── Direct hang-up ──────────────────────────────────────────────────
      // A hang-up or a decline also comes straight from the other device as a PeerJS connection
      // whose metadata says so. It is relayed by the signalling server, so it arrives even when the
      // media path is already gone (which is when the call used to sit on "Reconnecting…"). It is
      // taken only from the PeerJS id of the call in progress, or of the caller while ringing.
      peer.on('connection', (dc: any) => {
        const kind = dc?.metadata?.kind;
        if (kind !== 'hangup' && kind !== 'decline') { try { dc.close(); } catch {} return; }
        const st = callStateRef.current;
        const from = String(dc.peer || '');
        const ours = from && (from === callRemoteIdRef.current || from === remotePeerIdRef.current || from === activeConnectionRef.current?.peer || from === pendingConnectionRef.current?.peer);
        try { dc.close(); } catch {}
        if (st === 'idle' || !ours || ofAnotherCall(dc)) return;
        endedByPeerRef.current(kind);
      });

      // ─── Universal Incoming Call Handler ─────────────────────────────────
      // With the deterministic architecture, EITHER party can receive an incoming
      // PeerJS connection. The Caller dials the receiver directly, so the receiver
      // gets peer.on('call') in 'ringing' state BEFORE they have a localStream.
      // In that case, save the connection in pendingConnectionRef so answerCall()
      // can answer it after obtaining the stream (user-gesture on Android).
      peer.on('call', (connection: any) => {
        console.log('[Ledger Chat:PeerJS] Incoming PeerJS connection from:', connection.peer, '| callState:', callStateRef.current);

        // A shared screen arrives as its own connection, only from the person we are in a call with.
        if (connection.metadata?.kind === 'screen') {
          const current = activeConnectionRef.current;
          const fromCall = !!current && (connection.peer === current.peer || connection.peer === callRemoteIdRef.current);
          if ((callStateRef.current === 'active' || callStateRef.current === 'connecting') && fromCall && !notTheirs(connection)) {
            try { screenInRef.current?.close(); } catch {}
            screenInRef.current = connection;
            connection.answer(undefined, callSeal.sdp());
            if (callSeal.current.current) callSeal.current.current.wire(connection, { screen: true }); else callSeal.dress(connection, true);
            connection.on('stream', (st: MediaStream) => {
              if (screenInRef.current !== connection) return;
              setRemoteScreen(st);
              // The sharer stopping sends no "close" through PeerJS: the track tells. "ended" ends the
              // share; "mute" (no frames for a moment) hides it until frames come back.
              const t = st.getVideoTracks()[0];
              let hide: ReturnType<typeof setTimeout> | null = null;
              t?.addEventListener('ended', () => { if (screenInRef.current === connection) { screenInRef.current = null; setRemoteScreen(null); try { connection.close(); } catch {} } });
              t?.addEventListener('mute', () => { if (hide) clearTimeout(hide); hide = setTimeout(() => { if (screenInRef.current === connection) setRemoteScreen(null); }, 1500); });
              t?.addEventListener('unmute', () => { if (hide) { clearTimeout(hide); hide = null; } if (screenInRef.current === connection) setRemoteScreen(st); });
            });
            const done = () => { if (screenInRef.current === connection) { screenInRef.current = null; setRemoteScreen(null); } };
            connection.on('close', done);
            connection.on('error', done);
          } else {
            try { connection.close(); } catch {}
          }
          return;
        }

        // A resume (network change) or an upgrade to video: a new connection for the SAME call.
        if (isResumeMeta(connection.metadata)) {
          if (ofAnotherCall(connection) || !acceptResume({ callState: callStateRef.current, remoteId: callRemoteIdRef.current, fromId: connection.peer, hasLocalStream: !!localStreamRef.current })
            || notTheirs(connection)) { // the id can be taken by anyone; the certificate of the person in the call cannot
            try { connection.close(); } catch {}
            return;
          }
          const mine = pendingResumeRef.current;
          if (mine) {
            // Both sides dialled at once: one connection survives, chosen the same way on both.
            if (glareKeepsMine(myPeerIdRef.current, connection.peer)) { try { connection.close(); } catch {} return; }
            pendingResumeRef.current = null;
            // Our own upgrade lost the tie: the camera is already in our stream, so it goes on theirs.
            if (upgradeRef.current === mine) { upgradeRef.current = null; preUpgradeRef.current = null; }
            try { mine.close(); } catch {}
          }
          if (connection.metadata.callType === 'video' && callTypeRef.current !== 'video') {
            callTypeRef.current = 'video';
            setCallType('video');
          }
          connection.answer(localStreamRef.current!, callSeal.sdp());
          wireCallRef.current(connection, { resume: true });
          return;
        }

        // The callee's answer dial (answerCall's fallback). Only a caller who is still calling takes
        // it; after a hang-up it used to ring the caller's device as if for a new call.
        if (isAnswerDial(connection.metadata) && (ofAnotherCall(connection) || (callStateRef.current !== 'calling' && callStateRef.current !== 'connecting'))) {
          try { connection.close(); } catch {}
          return;
        }

        if (callStateRef.current === 'ringing' || callStateRef.current === 'idle') {
          // B04 (18 Dec 2026): while a call rings, only its caller may hand us the connection to answer.
          // A second dial from someone else used to replace it, and answering connected that person while
          // the screen showed the first.
          if (callStateRef.current === 'ringing') {
            const ringingId = remotePeerIdRef.current || (callPeerAddrRef.current ? derivePeerId(callPeerAddrRef.current) : '');
            if (ringingId && !fromCalledPeer(connection.peer, ringingId)) {
              noteBusyDialRef.current(connection);
              try { connection.close(); } catch {}
              return;
            }
          }
          // The same for a dial the server had kept: its call is over on this phone, and it does not ring again.
          if (callIdOf(connection) && endedCallsRef.current.offerIsOver({ peer: '', callId: callIdOf(connection), now: Date.now() })) { try { connection.close(); } catch {} return; }
          // They call again while the first call still rings: this is the one to answer, by its own name.
          if (callStateRef.current === 'ringing' && newerCallRings({ ringingId: callIdRef.current, ringingOfferAt: offerAtRef.current, id: callIdOf(connection), sentAt: null })) {
            endedCallsRef.current.ended({ peer: null, callId: callIdRef.current, directly: false, now: Date.now() });
            callIdRef.current = callIdOf(connection); offerAtRef.current = 0;
            callTypeRef.current = connection.metadata?.callType === 'video' ? 'video' : 'audio';
            setCallType(callTypeRef.current);
            ringForRef.current(OFFER_FRESH_MS);
          }
          // Receiver gets the call before clicking Answer — store it for answerCall()
          // If we were idle, the WebRTC packet beat the XMTP packet. Trigger ringing.
          console.log('[Ledger Chat:PeerJS] Storing pending connection for answerCall()');
          pendingConnectionRef.current = connection;

          if (callStateRef.current === 'idle') {
             // Fallback trigger ringing state if XMTP is lagging
             const inCallType = connection.metadata?.callType === 'video' ? 'video' : 'audio';
             // Who is calling: the address the caller put in the connection (a hint, shown until the
             // signed XMTP offer arrives and confirms it). Never the chat that happens to be open.
             // It is taken only if it matches the PeerJS id the call came from (ids are derived from
             // the address); a blocked wallet does not ring.
             const hintedRaw = typeof connection.metadata?.from === 'string' && /^0x[0-9a-fA-F]{40}$/.test(connection.metadata.from)
               ? connection.metadata.from.toLowerCase()
               : null;
             const baseId = hintedRaw ? derivePeerId(hintedRaw) : '';
             const hinted = hintedRaw && (connection.peer === baseId || String(connection.peer).startsWith(`${baseId}-r`)) ? hintedRaw : null;
             if (hinted && blockedPeersRef.current.has(hinted)) {
               pendingConnectionRef.current = null;
               try { connection.close(); } catch {}
               return;
             }
             if (busyElsewhere(busyPeersRef.current, hinted)) {
               pendingConnectionRef.current = null;
               try { connection.close(); } catch {}
               return;
             }
             if (hinted && g8Hold(String(hinted).toLowerCase())) {
               pendingConnectionRef.current = null;
               try { connection.close(); } catch {}
               return;
             }
             // B19: no usable hint, no ring: the screen would ring for nobody. The signed XMTP offer that
             // the caller sends with every dial rings (ringForOffer), and answering uses this connection.
             // Kept for one ring at most, so it is never answered for a later call.
             if (!hinted) {
               setTimeout(() => { if (pendingConnectionRef.current === connection && callStateRef.current === 'idle') { pendingConnectionRef.current = null; try { connection.close(); } catch {} } }, OFFER_FRESH_MS);
               return;
             }
             setCallPeer(hinted); // also over the name of someone we were about to call
             remotePeerIdRef.current = String(connection.peer);
             callBeganAtRef.current = Date.now();
             callIdRef.current = callIdOf(connection); offerAtRef.current = 0;
             setCallType(inCallType);
             callTypeRef.current = inCallType;
             setCallState('ringing');
             startRingtone();
             notifyIncomingCallRef.current(hinted, inCallType);

             ringForRef.current(OFFER_FRESH_MS); // B09: logged like a ring that started from the XMTP offer
          }
        } else if (
          (callStateRef.current === 'calling' || callStateRef.current === 'connecting')
          && localStreamRef.current
          && fromCalledPeer(connection.peer, remotePeerIdRef.current || (callPeerAddrRef.current ? derivePeerId(callPeerAddrRef.current) : ''))
        ) {
          // A dial from the person we are calling (or, on the answering side, the caller whose offer we
          // answered), and only from them — answer immediately.
          if (isCallerRef.current && callStateRef.current === 'calling' && !isAnswerDial(connection.metadata)) { bothCalledRef.current(connection); return; }
          // Once we know which certificate is theirs, a dial with another is somebody with their id: it neither joins the call nor ends it.
          if (notTheirs(connection)) { try { connection.close(); } catch {} return; }
          connection.answer(localStreamRef.current!, callSeal.sdp());
          setActiveConnection(connection);
          // B06: "active" only once media flows (ICE connected), like every other path: the stream
          // handler in wireCall runs goLiveWhenConnected, which says "Connecting…" until then and ends
          // the call with a clear message if no path is found. Setting "active" here gave a running
          // clock over silence.
          wireCallRef.current(connection);
        } else {
          // Design 175: during a live call, one dial from someone else waits (call waiting) instead.
          if (!isAnswerDial(connection.metadata) && holdWaitingCallRef.current(connection)) return;
          console.warn('[Call] Received peer.on(call) in unexpected state:', callStateRef.current, '— rejecting.');
          // B18: someone called while you were in another call: logged as missed, with a quiet notice.
          if (!isAnswerDial(connection.metadata)) noteBusyDialRef.current(connection);
          connection.close();
        }
      });

      peer.on('error', (err: any) => {
        console.warn('[Ledger Chat:PeerJS] Error:', err.type, err.message);
        if (err.type === 'unavailable-id') {
          // The ID is taken by a lingering previous session (happens when quickly
          // reconnecting). Re-init with a suffix after a short delay, but never during a call (L06):
          // destroying the peer would close the call's media; 'disconnected' keeps reconnecting.
          // Unless no connection of the call hangs on it yet: a phone that rings by message only, while another
          // device of this account holds the id, could never answer (26 Dec 2026).
          const carriesCall = !!activeConnectionRef.current || !!pendingConnectionRef.current;
          if (!reinitOnError(err.type, callStateRef.current) && carriesCall) return;
          console.warn('[Ledger Chat:PeerJS] ID unavailable — re-init with session suffix');
          peerIdTakenRef.current = true;
          schedulePeerReinit(0);
        } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed') {
          // Only the signalling socket failed. During a call, destroying the peer would close the
          // call's media connections too: 'disconnected' below reconnects the socket instead.
          if (callStateRef.current !== 'idle') return;
          console.warn('[Ledger Chat:PeerJS] Network error — scheduling re-init');
          comeBack();
        } else if (err.type === 'peer-unavailable') {
          // Remote peer is not connected on their base PeerID.
          // DO NOT terminate the call here! The receiver may be on a -rX suffixed ID
          // and will reverse-dial us back via the XMTP __CALL_OFFER__ signal.
          // The 60-second caller timeout will clean up if they truly don't connect.
          if (callStateRef.current === 'calling') {
            console.warn('[Ledger Chat:PeerJS] Peer unavailable on base ID — waiting for XMTP reverse-dial fallback...');
          }
        }
        // Other errors (e.g. 'disconnected') are handled by peer.on('disconnected')
      });

      let drops = 0; // since the last 'open'
      peer.on('open', () => { drops = 0; });
      peer.on('disconnected', () => {
        // During a call the media keeps flowing peer to peer without the signalling socket (a
        // network change drops it first). Destroying the peer would end the call, so reconnect the
        // socket, every 3 s, keeping the same id; a clean re-init waits until the call is over.
        if (callStateRef.current !== 'idle') {
          console.warn('[Ledger Chat:PeerJS] Signalling dropped during a call — reconnecting, call kept');
          const retry = () => {
            if (destroyed || peer.destroyed || !peer.disconnected) return;
            if (callStateRef.current === 'idle') { schedulePeerReinit(500); return; }
            try { peer.reconnect(); } catch {}
          };
          // At once the first time, then every second and later every 3: a recovery waits for this after a
          // change of network. A try that fails comes back here through 'disconnected'.
          drops += 1;
          if (drops === 1) retry(); else setTimeout(retry, drops < 8 ? 1000 : 3000);
          return;
        }
        console.warn('[Ledger Chat:PeerJS] Disconnected — destroying and scheduling re-init');
        // Outside a call: peer.reconnect() can hang on mobile WebViews when the server connection
        // is fully lost, so destroy and re-init cleanly via peerInitKey.
        comeBack();
      });

      // TURN credentials are short-lived: refresh them before they expire. PeerJS reads its config
      // for every new connection, so the next call (or resume) uses the fresh ones.
      let iceTimer: ReturnType<typeof setTimeout> | null = null;
      const refreshIce = (inMs: number) => {
        iceTimer = setTimeout(async () => {
          if (destroyed || peer.destroyed) return;
          // A page open for a month: its certificate ends, and a connection made with it would not start.
          if (identity && identity.certificate.expires - Date.now() < 24 * 3600_000 && callStateRef.current === 'idle') { schedulePeerReinit(0); return; }
          const next = await iceConfigFor(address.toLowerCase());
          if (destroyed || peer.destroyed) return;
          ownTurnRef.current = next.own;
          try { (peer as any).options.config = { ...(peer as any).options.config, iceServers: next.iceServers }; } catch {}
          refreshIce(next.refreshInMs);
        }, inMs);
      };
      refreshIce(ice.refreshInMs);
      peer.on('close', () => { if (iceTimer) clearTimeout(iceTimer); });

      // On the public cloud because the relay was down when this started (it restarts with every deploy):
      // go back as soon as it answers and no call is running, or the people on the relay cannot reach us.
      if (!peerServer.host) {
        const back = setInterval(async () => {
          if (destroyed || peer.destroyed) { clearInterval(back); return; }
          if (callStateRef.current !== 'idle' || !(await relayIsBack(peerServer))) return;
          if (destroyed || peer.destroyed || callStateRef.current !== 'idle') return;
          clearInterval(back);
          console.warn('[Ledger Chat:PeerJS] Relay is back — moving to it');
          schedulePeerReinit(0);
        }, RELAY_RETURN_MS);
        peer.on('close', () => clearInterval(back));
      }

      peer.on('close', () => {
        console.warn('[Ledger Chat:PeerJS] Peer closed');
        // L05: a destroy of our own (a rebuild already under way) must not schedule a second one.
        if (!destroyed && !destroyedOnPurpose(peer)) comeBack();
      });

      // Set state+ref synchronously before 'open' fires (avoids race on fast networks)
      peerInstanceRef.current = peer;
      peerIdentityRef.current = identity;
      peerBuiltForRef.current = address.toLowerCase();
      if (peerBuildingRef.current === thisKey) peerBuildingRef.current = null;
    }).catch((err) => {
      if (peerBuildingRef.current === thisKey) peerBuildingRef.current = null;
      // L07: PeerJS (a code chunk), the ICE list or the PeerServer check could not load (a deploy
      // swapped the chunks, the network dropped). Nothing retried, so calls stayed off until someone
      // pressed Call. Try again after 1 s, 5 s, then every 30 s.
      if (destroyed) return;
      peerInitFailuresRef.current += 1;
      const wait = peerInitRetryDelay(peerInitFailuresRef.current);
      console.warn('[Ledger Chat:PeerJS] Could not start calling; retrying in', wait, 'ms:', String((err as Error)?.message ?? err).slice(0, 120));
      setTimeout(() => {
        if (destroyed) return;
        const nextKey = peerInitKeyRef.current + 1;
        peerInitKeyRef.current = nextKey;
        setPeerInitKey(nextKey);
      }, wait);
    });

    return () => {
      destroyed = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, peerInitKey]);

  // B23 (main) is covered by L04 below: the policy PeerJS was built with is compared with the
  // setting whenever a call ends, and startCall refuses a peer built with another policy. Two
  // effects re-creating PeerJS for the same change rebuilt it twice.

  // [ANDROID FIX] Keep peerInstanceRef and myPeerIdRef in sync with state
  useEffect(() => { peerInstanceRef.current = peerInstance; }, [peerInstance]);
  useEffect(() => { myPeerIdRef.current = myPeerId; }, [myPeerId]);
  useEffect(() => { peerInitKeyRef.current = peerInitKey; }, [peerInitKey]);

  // Cleanup PeerJS on unmount
  useEffect(() => {
    return () => {
      if (peerInstanceRef.current && !peerInstanceRef.current.destroyed) {
        try { peerInstanceRef.current.destroy(); } catch {}
      }
      stopRingtone();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);



  // ─── XMTP Signaling Listener ─────────────────────────────────────────────────
  // Monitors XMTP messages for call control signals.
  // Protocol:
  //   CALL_OFFER:<callerPeerId>:<callType>   — caller announces intent + its PeerID
  //   CALL_ANSWER:<receiverPeerId>           — receiver sends back its PeerID
  //   CALL_DECLINE                           — receiver declines
  //   CALL_HANGUP                            — either party ends the call
  // NOTE: performEndCallRef is wired below after performEndCall is defined.
  // performEndCallRef is wired after performEndCall is defined below
  const processedSignalIds = useRef<Set<string>>(new Set());
  const processedCallOfferIds = useRef<Set<string>>(new Set());
  // AUDIT FIX: Prune processedSignalIds set to avoid unbounded memory growth.
  // Keep only the last 200 IDs to prevent memory leak over long sessions.
  const pruneSignalIds = useCallback(() => {
    if (processedSignalIds.current.size > 200) {
      const arr = Array.from(processedSignalIds.current);
      processedSignalIds.current = new Set(arr.slice(arr.length - 100));
    }
  }, []);

  useEffect(() => {
    if (!messages.length) return;
    const selfInbox = String((client?.inboxId as string) || '').toLowerCase();
    const now = Date.now();
    // L02: every signal not seen yet among the newest messages, not only the last one (a hang-up
    // followed by any other message in the same render used to be skipped here).
    for (let i = Math.max(0, messages.length - SIGNAL_SCAN_WINDOW); i < messages.length; i++) {
      const msg = messages[i];
      const content: string = typeof msg?.content === 'string' ? msg.content : '';
      if (!msg?.id || !content.startsWith('__CALL_') || processedSignalIds.current.has(msg.id)) continue;
      if (String(msg.senderInboxId || '').toLowerCase() === selfInbox) continue; // our own signals
      processedSignalIds.current.add(msg.id);
      const sig = parseCallSignal(content);
      if (!sig) continue;
      // The person this signal came from: the message's own conversation, else the open chat.
      const conv = String(msg.conversationId || '').toLowerCase();
      const fromPeer = conv.startsWith('dm-') ? conv.slice(3) : String(activePeerRef.current || '').toLowerCase();
      const withPeer = String(callPeerAddrRef.current || '').toLowerCase();
      const fromCallPeer = !withPeer || fromPeer === withPeer;
      // L03 / B34: a signal sent before this call began belongs to an earlier call (history read when
      // the chat opens). One rule with the live stream: main's signalBelongsToCall, with its clock
      // tolerance (lib/calls/ring-guard.ts).
      const sentAtMs = toMs(msg.sentAtNs);
      const ofThisCall = signalBelongsToCall(sentAtMs, callBeganAtRef.current, isCallerRef.current ? SIGNAL_SKEW_CROSS_DEVICE_MS : SIGNAL_SKEW_SAME_CLOCK_MS)
        && signalAgeMs(sig, sentAtMs, now) < CALL_END_SIGNAL_MAX_AGE_MS;

      if (sig.type === 'reaction') {
        // A reaction during the call (lib/calls/reactions.ts): drawn only from the person on the call.
        const reaction = parseCallReaction(content);
        if (reaction && ofThisCall && (callStateRef.current === 'active' || callStateRef.current === 'connecting') && fromCallPeer) pushCallReactionRef.current(reaction, true);
      } else if (sig.type === 'answer') {
        // The caller does not wait for this ack (it dials directly); kept for older clients. Of a call that can be
        // sealed it names the certificate of the person who answered.
        if (isCallerRef.current && fromCallPeer && !endedCallsRef.current.isOver(sig.callId)) void callSeal.noteAnswer(sig);
        console.log('[Ledger Chat:Signal] CALL_ANSWER (ack) received — WebRTC already initiated directly.');
      } else if (sig.type === 'decline' || sig.type === 'hangup' || sig.type === 'failed' || sig.type === 'busy') {
        console.log('[Ledger Chat:Signal]', sig.type, 'received');
        if (callStateRef.current !== 'idle' && fromCallPeer && ofThisCall && !endedCallsRef.current.isOfEarlierCall({ sig, messageId: String(msg.id), peer: fromPeer, callIds: [callIdRef.current, callAliasRef.current], now })) {
          performEndCallRef.current();
          toast(sig.type === 'decline' ? tr("Call declined") : tr("Call ended"));
        }
      }
    }
    // AUDIT FIX: Prune signal IDs to prevent memory leak
    pruneSignalIds();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // ─── WebRTC DOM Binding for Mobile (iOS/Android) ───────────────────────────
  // Ensure video elements receive the stream once React actually mounts them
  useEffect(() => {
    if (myVideoRef.current && localStream && myVideoRef.current.srcObject !== localStream) {
      myVideoRef.current.srcObject = localStream;
    }
  }, [callState, localStream, isCamOff]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream && remoteVideoRef.current.srcObject !== remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream && remoteAudioRef.current.srcObject !== remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      playRemoteAudio();
    }
  }, [callState, remoteStream]);

  // ─── WebRTC Advanced Telemetry & Telegram-Parity Visuals ─────────────────
  
  // The voice pulse of a voice call lives in AudioCallStage (CallScreens.tsx): it used to set
  // state here on every animation frame, re-rendering the whole chat 60 times a second.

  // Network quality, every 2 s while a call is active. State changes only when the reading does,
  // so a steady call does not re-render the chat. A dropped path reads as weak until ICE recovers.
  useEffect(() => {
    if (callState !== 'active' || !activeConnectionRef.current) {
      setNetworkQuality('good');
      setCallRoute({ kind: 'unknown', path: null, rttMs: null });
      return;
    }
    let stopped = false;
    let lastRoute = '';
    let lossCounters: LossCounters = new Map();
    const check = async () => {
      const peerConn: RTCPeerConnection | undefined = activeConnectionRef.current?.peerConnection;
      if (!peerConn || stopped || document.visibilityState === 'hidden') return;
      try {
        const stats = await peerConn.getStats();
        // Design 222: the call's bytes since the last reading, counted on this device only.
        const used = callBytesDelta(peerConn, callBytesFromStats(stats));
        if (used > 0) recordDataUsage('calls', used);
        // L13: loss since the last reading, round trip of the selected pair (lib/calls/metrics.ts).
        const q = callQualityFromStats(stats, lossCounters, peerConn.iceConnectionState);
        lossCounters = q.counters;
        const isPoor = q.poor;
        if (stopped) return;
        setNetworkQuality(isPoor ? 'poor' : 'good');
        // Selected candidate pair → direct (host / srflx / prflx) or relay, and the round trip.
        const route = routeFromStats(stats);
        if (route) {
          const key = `${route.path}:${route.rttMs}`;
          if (key !== lastRoute) {
            lastRoute = key;
            setCallRoute(route);
            if (callMetricsRef.current) { callMetricsRef.current.route = route.kind; callMetricsRef.current.path = route.path ?? undefined; callMetricsRef.current.rttMs = route.rttMs; }
          }
        }
      } catch {}
    };
    void check();
    const id = setInterval(check, 2000);
    return () => { stopped = true; clearInterval(id); };
  }, [callState]);

  // ─── performEndCall: Universal cleanup ── uses refs to avoid stale closures ──
  // AUDIT FIX: All mutable values accessed via refs, not closure captures.
  // This ensures that when called from async contexts (timeouts, PeerJS events),
  // we always clean up the CURRENT stream/connection, not a stale captured one.
  const activeConnectionRef = useRef<any>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  // Screen sharing: its own PeerJS connection next to the call, in voice and video calls alike.
  const screenOutRef = useRef<{ conn: any; stream: MediaStream } | null>(null);
  const screenInRef = useRef<any>(null);
  const [remoteScreen, setRemoteScreen] = useState<MediaStream | null>(null);
  const stopScreenShareRef = useRef<() => void>(() => {});
  stopScreenShareRef.current = () => {
    const out = screenOutRef.current;
    screenOutRef.current = null;
    if (out) {
      try { out.conn?.close(); } catch {}
      try { out.stream.getTracks().forEach(t => t.stop()); } catch {}
    }
    setIsScreenSharing(false);
  };
  // The other device ended this call: over the call's own channel ("bye", lib/calls/control.ts) or as a
  // direct PeerJS signal. Whichever arrives first ends it here; the rest find no call and do nothing.
  const endedByPeerRef = useRef<(kind: 'hangup' | 'decline') => void>(() => {});
  endedByPeerRef.current = (kind) => {
    const st = callStateRef.current;
    if (st === 'idle') return;
    const peerAddr = callPeerAddrRef.current;
    if (address && peerAddr) {
      saveCallRecord(address, {
        peerAddress: peerAddr,
        type: callTypeRef.current || 'audio',
        direction: isCallerRef.current ? 'outgoing' : 'incoming',
        status: callRecordStatus(st, { declined: kind === 'decline', isCaller: isCallerRef.current }),
        durationSeconds: st === 'active' ? callElapsedSeconds() : 0,
      });
    }
    const media = callTypeRef.current || 'audio';
    endedDirectlyRef.current = true;
    performEndCallRef.current();
    if (st === 'ringing' && announceMissedCallRef.current(peerAddr, media)) return;
    toast(st === 'ringing' ? tr("Missed call") : kind === 'decline' ? tr("Call declined") : tr("Call ended"));
  };
  // Connections whose call is over. They close a moment later (closeWithBye), when another call may already
  // ring here ("End and answer"): that close must not touch it.
  const overRef = useRef<WeakSet<object>>(new WeakSet());
  /** Tells the other person's app how our microphone and camera are. */
  const sayMediaStateRef = useRef<(conn?: any) => void>(() => {});
  sayMediaStateRef.current = (conn = activeConnectionRef.current) => {
    const ours = mediaStateOf(localStreamRef.current);
    const hold = ours.cam && sendLevelRef.current === 'voice';
    sendControl(conn, { t: 'state', ...ours, ...(hold ? { cam: false, hold } : {}) });
  };
  // One way to wire every call connection (outgoing, answered, reverse-dialled): the other
  // person's stream plays through the single <audio> element, and sending is tuned once connected.
  const callIdOf = (connection: any): string => { const id = connection?.metadata?.callId; return typeof id === 'string' && CALL_ID.test(id) ? id : ''; };
  /**
   * A dial, or a direct hang-up, of a call that is not this one. The signalling server keeps what it could not
   * deliver for a few seconds: someone back on it got the hang-up of the call before, and the ring of the next
   * one stopped under their finger (26 Dec 2026).
   */
  const ofAnotherCall = (connection: any): boolean => { const id = callIdOf(connection); return !!id && !!callIdRef.current && id !== callIdRef.current && id !== callAliasRef.current; };
  /** Somebody with their id, and a certificate that is not the one they signed. Of the person we call nothing is known before they answer. */
  const notTheirs = (connection: any): boolean => {
    const s = callSeal.current.current;
    return s ? !s.allows(connection) : !isCallerRef.current && callSeal.stranger(callPeerAddrRef.current, connection);
  };
  const wireCallRef = useRef<(conn: any, opts?: { resume?: boolean }) => void>(() => {});
  // New connections of this call on their way, dialled here or answered, and since when.
  const resumingRef = useRef<Map<any, number>>(new Map());
  wireCallRef.current = (conn: any, opts: { resume?: boolean } = {}) => {
    trackPath(conn);
    if (callSeal.current.current) callSeal.current.current.wire(conn); else callSeal.dress(conn);
    const began = callBeganAtRef.current; // the call this connection belongs to
    if (opts.resume) {
      resumingRef.current.set(conn, Date.now());
      conn.on('close', () => { resumingRef.current.delete(conn); });
    }
    listenControl(conn, {
      open: () => { callSeal.current.current?.opened(conn); sayMediaStateRef.current(conn); },
      text: (t) => { callSeal.current.current?.heard(conn, t); },
      message: (m) => {
        if (m.t === 'state') {
          // Said by the call's connection, or by the one about to replace it.
          if (activeConnectionRef.current !== conn && pendingResumeRef.current !== conn && !opts.resume) return;
          peerSaysRef.current = true;
          setPeerMedia((was) => (was && was.mic === m.mic && was.cam === m.cam && !!was.hold === !!m.hold ? was : { mic: m.mic, cam: m.cam, hold: m.hold }));
        } else if (m.t === 'bye') {
          sendControl(conn, { t: 'bye-ack' });
          // Any connection of this call may carry it: during a recovery each side can hold a different one.
          const over = overRef.current.has(conn) || callBeganAtRef.current !== began;
          overRef.current.add(conn);
          if (!over) endedByPeerRef.current('hangup');
        }
      },
    });
    conn.on('stream', (rStream: MediaStream) => {
      // Two devices of the same person may both answer: the call stays with the one it is on, sound and picture too.
      if (!opts.resume && activeConnectionRef.current && activeConnectionRef.current !== conn) return;
      const take = () => {
        // A resume connection becomes the call's connection once it has a path; the old one (still
        // playing until now) is then closed: make before break.
        if (opts.resume && activeConnectionRef.current !== conn) {
          if (callStateRef.current !== 'active') return;
          adoptConnectionRef.current(conn);
          if (callMetricsRef.current) callMetricsRef.current.resumes += 1;
        }
        if (activeConnectionRef.current === conn || !activeConnectionRef.current) {
          callRemoteIdRef.current = conn.peer;
          if (!callMyIdRef.current) callMyIdRef.current = myPeerIdRef.current;
        }
        watchIceRef.current(conn);
        setRemoteStream(rStream);
        stopRingtone();
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = rStream;
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = rStream;
          // Call audio always plays (never gated on a notification setting).
          playRemoteAudio();
        }
        goLiveWhenConnectedRef.current(conn);
        void tuneSenders(conn.peerConnection, { saver: dataSaverRef.current, level: sendLevelRef.current });
      };
      // PeerJS gives the stream when the answer arrives, before there is a path (ICE). Taking it then
      // dropped a connection that worked for one that did not yet: the voice was cut each time a camera
      // was turned on, and a recovery that found no path left the call on a dead one.
      if (opts.resume) conn.on('close', whenUp(conn.peerConnection, take)); else take();
    });
    conn.on('close', () => endCallIfCurrentRef.current(conn));
    conn.on('error', () => endCallIfCurrentRef.current(conn));
  };
  // ── "Connected" means media flows ─────────────────────────────────────────────
  // PeerJS hands over the other person's stream as soon as the answer arrives, BEFORE the two
  // devices have found a network path (ICE). Showing the call as connected at that point gave a
  // running clock over silence and a black video whenever no path exists (no TURN relay, strict
  // NAT, mobile carrier). The call is "active" only once ICE connects; until then the call screen
  // says "Connecting…", and if no path is found it ends with a clear message instead.
  const ownTurnRef = useRef(false);
  // L11 (18 Dec 2026): a call that ends because the network failed is recorded too (it never
  // reached the Calls tab). Answered if it was answered (lib/calls/finish.ts), otherwise missed.
  const recordFailedCallRef = useRef<() => void>(() => {});
  recordFailedCallRef.current = () => {
    const peerAddr = callPeerAddrRef.current;
    if (!address || !peerAddr) return;
    const st = callStateRef.current;
    saveCallRecord(address, {
      peerAddress: peerAddr,
      type: callTypeRef.current || 'audio',
      direction: isCallerRef.current ? 'outgoing' : 'incoming',
      status: callRecordStatus(st),
      durationSeconds: st === 'active' ? callElapsedSeconds() : 0,
    });
  };
  const connectFailedRef = useRef<() => void>(() => {});
  connectFailedRef.current = () => {
    if (callStateRef.current !== 'connecting') return;
    console.warn('[Call] No network path to the other device (ICE).', ownTurnRef.current ? 'TURN relay was offered.' : 'No TURN relay configured.');
    // Design 164: the call closes on a sheet that says what happened, with «Call again» and «Write».
    // Read before performEndCall, which clears the peer. Without a peer to call back, the old notice.
    const failure = callFailureFrom({ peer: callPeerAddrRef.current, kind: callTypeRef.current, relayOffered: ownTurnRef.current });
    if (failure) setCallFailure(failure);
    else toast.error(tr("The call couldn't connect through this network. Try again, or switch one side to Wi-Fi or mobile data."), { duration: 7000 });
    sendDirectHangupRef.current(); executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
    recordFailedCallRef.current();
    performEndCallRef.current();
  };
  // The device on the other side proved to be somebody else's: nothing more is said to it.
  callRefusedRef.current = (why) => {
    if (callStateRef.current === 'idle') return;
    console.warn('[Call] ended, the other side is not who it says:', why);
    executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
    recordFailedCallRef.current();
    performEndCallRef.current();
    toast.error(tr("The call was ended: the device that answered could not be confirmed as your contact's. Try again, or write to them."), { duration: 9000 });
  };
  /**
   * Both called each other at the same moment: two dials cross and neither phone rings. Each side used to answer
   * the other's and wait for its own, and both stayed on "Connecting" until they gave up (26 Dec 2026). One dial
   * is kept, the same on both sides: the choice of a recovery (glareKeepsMine). An app that sends no call id
   * answers ours in any case, so with it ours is the one.
   */
  const bothCalledRef = useRef<(theirs: any) => void>(() => {});
  /** The answer in the chat, with the certificate of this page: the caller compares it with the one on the line. */
  const sayAnswered = (callId: string, field?: string) => {
    const to = callPeerAddrRef.current || undefined; const peerId = myPeerIdRef.current || derivePeerId(address!);
    void Promise.resolve(field ?? (callId ? callSeal.answerField() : undefined)).then((seal) => executeSendRef.current?.(callAnswerText({ peerId, callId, seal }), { to })).catch(() => {});
  };
  bothCalledRef.current = (theirs) => {
    const own = activeConnectionRef.current; const call = callNoRef.current; const theirId = callIdOf(theirs);
    if (theirId) callAliasRef.current = theirId;
    const takeTheirs = async () => {
      const still = () => callNoRef.current === call && callStateRef.current === 'calling' && activeConnectionRef.current === own && !!localStreamRef.current;
      if (!still()) return;
      if (callSeal.stranger(callPeerAddrRef.current, theirs) && !(await callSeal.accounted(callPeerAddrRef.current, theirs))) { try { theirs.close(); } catch {} return; }
      const sealed = await callSeal.callee(callPeerAddrRef.current, theirs);
      if (!still()) { sealed?.end(); return; }
      if (own) overRef.current.add(own); // its end is not the end of the call
      isCallerRef.current = false;
      if (theirId) { callAliasRef.current = callIdRef.current; callIdRef.current = theirId; }
      callSeal.begin(sealed);
      theirs.answer(localStreamRef.current, callSeal.sdp());
      setActiveConnection(theirs);
      wireCallRef.current(theirs);
      try { own?.close(); } catch {}
      sayAnswered(theirId, sealed?.answerField()); // if their offer is not here yet, it is sealed when it comes (setActiveConnection)
    };
    if (theirId && !glareKeepsMine(myPeerIdRef.current, String(theirs.peer))) { void takeTheirs(); return; }
    // Ours is the one. If it never reached them, theirs is still here.
    setTimeout(takeTheirs, BOTH_CALLED_MS);
  };
  const goLiveWhenConnectedRef = useRef<(conn: any) => void>(() => {});
  const goLiveDetachRef = useRef<(() => void) | null>(null);
  goLiveWhenConnectedRef.current = (conn: any) => {
    if (callStateRef.current === 'active') return; // a resume of a running call: nothing to wait for
    if (activeConnectionRef.current && activeConnectionRef.current !== conn) return; // not the connection of this call
    const pc: RTCPeerConnection | undefined = conn?.peerConnection;
    const up = () => !!pc && (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed' || pc.connectionState === 'connected');
    const live = () => {
      if (callStateRef.current === 'active' || callStateRef.current === 'idle') return;
      const cur = activeConnectionRef.current;
      if (cur && cur !== conn) return;
      if (callTimeoutRef.current) { clearTimeout(callTimeoutRef.current); callTimeoutRef.current = null; }
      setCallState('active');
      markSetup(callMetricsRef.current);
      setCallTiming((t) => ({ ...t, setupMs: callMetricsRef.current?.setupMs }));
      playRemoteAudio();
    };
    if (!pc || up()) { live(); return; }
    setCallState('connecting');
    // B17 (18 Dec 2026): the listeners go away on success, failure and hang-up alike (they stayed on
    // the connection after a failed or ended call).
    const detach = () => {
      pc.removeEventListener('iceconnectionstatechange', onChange);
      pc.removeEventListener('connectionstatechange', onChange);
      if (goLiveDetachRef.current === detach) goLiveDetachRef.current = null;
    };
    const onChange = () => {
      if (up()) {
        detach();
        live();
      } else if (pc.iceConnectionState === 'failed' || pc.connectionState === 'failed') {
        detach();
        connectFailedRef.current();
      }
    };
    goLiveDetachRef.current?.();
    goLiveDetachRef.current = detach;
    pc.addEventListener('iceconnectionstatechange', onChange);
    pc.addEventListener('connectionstatechange', onChange);
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (callStateRef.current === 'connecting' && !up()) connectFailedRef.current();
    }, ICE_CONNECT_MS);
  };
  // ── Keeping the call alive (lib/calls/resume.ts) ──────────────────────────────
  // The remote peer id of the call and our own id when it connected: a resume goes to the
  // first, and is dialled by us if the second changed.
  const callRemoteIdRef = useRef<string>('');
  const callMyIdRef = useRef<string>('');
  const pendingResumeRef = useRef<any>(null);
  const pendingResumeAtRef = useRef(0);
  const reconnectRef = useRef<{ deadline: number; attempt: number; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const [callReconnecting, setCallReconnecting] = useState(false);
  // Measurements of this call, on this device only (lib/calls/metrics.ts).
  const callMetricsRef = useRef<CallMetrics | null>(null);
  // iOS can refuse to play the other person's voice without a tap on this page: then a button says so,
  // instead of a silent call.
  const [audioBlocked, setAudioBlocked] = useState(false);
  const playRemoteAudio = () => {
    const el = remoteAudioRef.current;
    if (!el) return;
    // The voice actually playing is "first audio" (the element is the one always-mounted <audio>).
    el.onplaying = () => {
      markFirstAudio(callMetricsRef.current);
      const firstAudioMs = callMetricsRef.current?.firstAudioMs;
      setCallTiming((t) => (t.firstAudioMs === firstAudioMs ? t : { ...t, firstAudioMs }));
    };
    el.play().then(() => setAudioBlocked(false)).catch((err: any) => {
      if (err?.name === 'NotAllowedError') setAudioBlocked(true);
      else console.warn('[Audio] play() failed:', err);
    });
  };
  // The other person's camera is shown when its frames arrive, read from the track itself (unmute),
  // not from the call state: a stream gains its video track after the first render on some
  // browsers, and the same MediaStream object never re-rendered the call screen.
  const [remoteVideoLive, setRemoteVideoLive] = useState(false);
  useEffect(() => {
    const st = remoteStream;
    if (!st) { setRemoteVideoLive(false); return; }
    const update = () => setRemoteVideoLive(st.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted));
    const bound = new Set<MediaStreamTrack>();
    const bind = (t: MediaStreamTrack) => {
      if (bound.has(t)) return;
      bound.add(t);
      t.addEventListener('unmute', update);
      t.addEventListener('mute', update);
      t.addEventListener('ended', update);
    };
    st.getVideoTracks().forEach(bind);
    const onAdd = (e: MediaStreamTrackEvent) => { if (e.track.kind === 'video') bind(e.track); update(); };
    st.addEventListener('addtrack', onAdd as EventListener);
    st.addEventListener('removetrack', update);
    update();
    // Track events drive this. Only Safari, which may not fire 'unmute' on remote tracks, gets a
    // light visibility-gated check (2 s), and only until video is live.
    const isSafari = typeof navigator !== 'undefined' && /^((?!chrome|chromium|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    let stopPoll = isSafari ? every(2000, () => {
      st.getVideoTracks().forEach(bind); update();
      if (st.getVideoTracks().some(t => t.readyState === 'live' && !t.muted)) { stopPoll(); stopPoll = () => {}; }
    }) : () => {};
    return () => {
      stopPoll();
      st.removeEventListener('addtrack', onAdd as EventListener);
      st.removeEventListener('removetrack', update);
      bound.forEach((t) => { t.removeEventListener('unmute', update); t.removeEventListener('mute', update); t.removeEventListener('ended', update); });
    };
  }, [remoteStream]);
  // A camera turned off keeps sending black frames and its track stays live, so the picture alone cannot
  // tell: when the other person's app says its camera is off, their photo and name show instead.
  const remoteHasVideo = peerMedia?.cam !== false && (remoteVideoLive || !!remoteStream?.getVideoTracks().some((t) => t.readyState === 'live'));
  const peerMuted = peerMedia?.mic === false;
  // While it turns around, one camera is closed and the other is on its way: that is not «Camera off».
  const localHasVideo = !!localStream?.getVideoTracks().some((t) => t.readyState === 'live' || cameraTurning);
  // The other person's camera fills the screen; the call's chrome then hides after a few seconds
  // without a touch and comes back on a tap (CallChrome.useAutoHide).
  const remoteVideoOn = callType === 'video' && remoteHasVideo && (callState === 'active' || remoteVideoLive);
  // Design 170 (wave 50): on a computer the other person's camera is a framed tile between the top
  // bar and the dock, so the chrome covers nothing and stays on screen (CallChrome.FRAMED_INSET).
  const callFramed = remoteVideoOn && callState === 'active' && !compactLayout;
  const callChrome = useAutoHide(remoteVideoOn && callState === 'active' && !callFramed, 4500, callMoreOpen || showCallSettings);
  // The two pictures swap only while both are cameras.
  const callViewsSwapped = callSwapped && remoteVideoOn && localHasVideo && !isCamOff;
  const sendCallReaction = useCallback((emoji: string) => {
    const now = Date.now();
    if (now - lastReactionAtRef.current < CALL_REACTION_GAP_MS) return;
    const signal = callReactionSignal(emoji);
    if (!signal) return;
    lastReactionAtRef.current = now;
    pushCallReaction(emoji, false);
    executeSendRef.current?.(signal, { to: callPeerAddrRef.current || undefined }).catch(() => {});
  }, [pushCallReaction]);
  // The audio outputs are listed once the call is up, so the dock can offer the key only where it works.
  useEffect(() => { if (callState === 'active' && canPickOutput) void loadAudioOutputs(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState]);
  const stopReconnectRef = useRef<() => void>(() => {});
  stopReconnectRef.current = () => {
    const r = reconnectRef.current;
    reconnectRef.current = null;
    if (r?.timer) clearTimeout(r.timer);
    setCallReconnecting(false);
  };
  /** The connection in use replaced one whose path was lost (not a switch to video). */
  const pathWasLostRef = useRef(false);
  const adoptConnectionRef = useRef<(conn: any) => void>(() => {});
  adoptConnectionRef.current = (conn: any) => {
    const old = activeConnectionRef.current;
    if (reconnectRef.current) pathWasLostRef.current = true;
    activeConnectionRef.current = conn;
    setActiveConnection(conn);
    if (pendingResumeRef.current === conn) pendingResumeRef.current = null;
    resumingRef.current.delete(conn);
    // The switch to video is done, and nothing of it is undone any more.
    if (upgradeRef.current === conn) { upgradeRef.current = null; preUpgradeRef.current = null; }
    stopReconnectRef.current();
    if (old && old !== conn) { try { old.close(); } catch {} }
  };
  /** Dials a new connection for the running call. False when it cannot right now (signalling down). */
  const dialResumeRef = useRef<(reason: 'network' | 'upgrade') => any>(() => null);
  dialResumeRef.current = (reason) => {
    const livePeer = peerInstanceRef.current;
    const remote = callRemoteIdRef.current;
    const stream = localStreamRef.current;
    if (!livePeer || livePeer.destroyed || livePeer.disconnected || !remote || !stream) return null;
    if (pendingResumeRef.current) { try { pendingResumeRef.current.close(); } catch {} }
    const conn = livePeer.call(remote, stream, {
      metadata: { kind: 'resume', callType: callTypeRef.current === 'video' ? 'video' : 'audio', reason, callId: callIdRef.current },
      ...callSeal.sdp(),
    });
    if (!conn) return null;
    pendingResumeRef.current = conn;
    pendingResumeAtRef.current = Date.now();
    wireCallRef.current(conn, { resume: true });
    return conn;
  };
  const beginReconnectRef = useRef<() => void>(() => {});
  /** The next try of a recovery under way, now: the signalling is back. */
  const reconnectNowRef = useRef<() => void>(() => {});
  /** Closes the signalling socket; 'disconnected' (above) opens another with the same id. Media is not touched. */
  const cycleSignallingRef = useRef<() => void>(() => {});
  cycleSignallingRef.current = () => {
    const p = peerInstanceRef.current;
    if (p && !p.destroyed && !p.disconnected) { try { p.disconnect(); } catch {} }
  };
  beginReconnectRef.current = () => {
    if (reconnectRef.current || callStateRef.current !== 'active') return;
    const began = Date.now();
    reconnectRef.current = { deadline: began + RESUME_DEADLINE_MS, attempt: 0, timer: null };
    setCallReconnecting(true);
    const tick = () => {
      const r = reconnectRef.current;
      if (!r || callStateRef.current !== 'active') return;
      if (Date.now() > r.deadline) {
        stopReconnectRef.current();
        toast.error(tr("The call lost its connection."));
        sendDirectHangupRef.current(); executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
        recordFailedCallRef.current();
        performEndCallRef.current();
        return;
      }
      // A new attempt only when none is under way: ICE over a relay can take a few seconds, and a
      // retry must not cut an attempt that was about to connect.
      const pending = pendingResumeRef.current;
      const age = Date.now() - pendingResumeAtRef.current;
      // Nobody answered: our signalling socket says it is open and carries nothing. A new one, same id.
      const unheard = !!pending && age >= UNANSWERED_MS && pending.peerConnection?.signalingState === 'have-local-offer';
      if (unheard) { try { pending.close(); } catch {} pendingResumeRef.current = null; cycleSignallingRef.current(); }
      const busy = [...resumingRef.current].some(([c, at]) => c !== (unheard ? pending : null) && Date.now() - at < RESUME_ATTEMPT_MS);
      if (!busy && shouldDialResume({ isCaller: isCallerRef.current, myId: myPeerIdRef.current, myIdAtStart: callMyIdRef.current, waitedMs: Date.now() - began })) {
        dialResumeRef.current('network');
      }
      r.attempt += 1;
      r.timer = setTimeout(tick, Math.max(1_000, resumeDelay(r.attempt)));
    };
    reconnectNowRef.current = () => { const r = reconnectRef.current; if (!r) return; if (r.timer) clearTimeout(r.timer); tick(); };
    tick();
  };
  /** ICE "disconnected" for a moment starts recovery at once; PeerJS itself waits for "failed". */
  const watchIceRef = useRef<(conn: any) => void>(() => {});
  const watchedRef = useRef<WeakSet<object>>(new WeakSet());
  watchIceRef.current = (conn: any) => {
    const pc: RTCPeerConnection | undefined = conn?.peerConnection;
    if (!pc || watchedRef.current.has(pc)) return;
    watchedRef.current.add(pc);
    let grace: ReturnType<typeof setTimeout> | null = null;
    pc.addEventListener('iceconnectionstatechange', () => {
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        if (grace) { clearTimeout(grace); grace = null; }
        // The old path came back by itself before a resume did: keep it.
        if (activeConnectionRef.current === conn && reconnectRef.current) {
          stopReconnectRef.current();
          if (pendingResumeRef.current) { try { pendingResumeRef.current.close(); } catch {} pendingResumeRef.current = null; }
        }
      } else if (st === 'disconnected' && !grace) {
        grace = setTimeout(() => {
          grace = null;
          if (activeConnectionRef.current === conn && pc.iceConnectionState !== 'connected' && pc.iceConnectionState !== 'completed') beginReconnectRef.current();
        }, DISCONNECTED_GRACE_MS);
      }
    });
  };

  const sendAtRef = useRef<(level: SendLevel) => void>(() => {});
  sendAtRef.current = (level) => {
    if (level === sendLevelRef.current) return;
    const held = level === 'voice'; const was = sendLevelRef.current === 'voice';
    sendLevelRef.current = level;
    void tuneSenders(activeConnectionRef.current?.peerConnection, { saver: dataSaverRef.current, level });
    if (held === was) return;
    sayMediaStateRef.current();
    setPictureHeld(held);
    if (held && mediaStateOf(localStreamRef.current).cam) toast.warning(tr("Weak network: your video is paused"), { duration: 5000 });
  };
  // The path of the call, listened to every half second (lib/calls/network.ts): silence on it, or a change
  // of network, starts the recovery seconds before ICE says "disconnected". It runs with the page hidden too.
  useEffect(() => {
    if (callState !== 'active') return;
    let meter = createSilenceMeter(); let of: any = null; let changedAt = 0; let reading = false; let heard = 0;
    const sending = callAdaptOn(address) ? createSendController(Date.now()) : null; let turn = 0;
    const id = setInterval(async () => {
      const conn = activeConnectionRef.current;
      const pc: RTCPeerConnection | undefined = conn?.peerConnection;
      if (!pc || reading) return;
      if (of !== conn) { of = conn; meter = createSilenceMeter(); heard = 0; if (sending) sendAtRef.current(sending.moved(Date.now(), pathWasLostRef.current)); pathWasLostRef.current = false; }
      reading = true;
      try {
        const now = Date.now();
        const stats = await pc.getStats();
        const silent = meter.read(now, arrivals(stats));
        if (activeConnectionRef.current !== conn) return;
        // Every second, what this side sends (never while the path itself is being recovered).
        turn += 1;
        if (sending && turn % 2 === 0 && !reconnectRef.current) sendAtRef.current(sending.read(now, sendReading(stats), mediaStateOf(localStreamRef.current).cam));
        heard = silent === 0 ? heard + 1 : 0;
        if (!reconnectRef.current) { if (silent >= stallLimit(now, changedAt)) beginReconnectRef.current(); }
        // Heard again for two seconds before a new connection was ready: the old way is back, keep it.
        else if (heard >= 4 && pendingResumeRef.current?.peerConnection?.connectionState !== 'connected') {
          stopReconnectRef.current();
          if (pendingResumeRef.current && upgradeRef.current !== pendingResumeRef.current) { try { pendingResumeRef.current.close(); } catch {} pendingResumeRef.current = null; }
        }
      } catch { /* closed while it was read */ } finally { reading = false; }
    }, 500);
    const off = onNetworkChange(() => { changedAt = Date.now(); cycleSignallingRef.current(); });
    return () => { clearInterval(id); off(); };
  }, [callState]);

  useEffect(() => {
    if (callState !== 'active') return;
    sampleHeap(callMetricsRef.current);
    const id = setInterval(() => sampleHeap(callMetricsRef.current), 30_000);
    return () => clearInterval(id);
  }, [callState]);

  // Keep refs in sync with state
  useEffect(() => { remoteStreamRef.current = remoteStream; }, [remoteStream]);

  const performEndCall = useCallback(() => {
    stopRingtone();
    incomingCallNoteRef.current?.close(); incomingCallNoteRef.current = null;
    stopMicRecoveryRef.current();
    callBeganAtRef.current = 0;
    goLiveDetachRef.current?.();
    callSeal.end();
    stopScreenShareRef.current();
    if (screenInRef.current) { try { screenInRef.current.close(); } catch {} screenInRef.current = null; }
    setRemoteScreen(null);
    if (callTimeoutRef.current) { clearTimeout(callTimeoutRef.current); callTimeoutRef.current = null; }
    // Use refs — never captured closure values
    const ls = localStreamRef.current;
    const rs = remoteStreamRef.current;
    const ac = activeConnectionRef.current;
    finishCallMetrics(callMetricsRef.current);
    callMetricsRef.current = null;
    setAudioBlocked(false);
    // Its messages may still be on their way: none of them touches the next call (lib/calls/call-ids.ts).
    if (callPeerAddrRef.current || callIdRef.current) endedCallsRef.current.ended({ peer: callPeerAddrRef.current, callId: callIdRef.current, directly: endedDirectlyRef.current, offerOwed: !isCallerRef.current && !offerAtRef.current, now: Date.now() });
    if (callStateRef.current !== 'idle') callOverAtRef.current = Date.now();
    endedDirectlyRef.current = false;
    if (callAliasRef.current) endedCallsRef.current.ended({ peer: null, callId: callAliasRef.current, directly: false, now: Date.now() });
    callIdRef.current = ''; callAliasRef.current = ''; offerAtRef.current = 0;
    // Forget the call before closing its connections: their 'close' must not start a recovery.
    setCallPeer(null);
    activeConnectionRef.current = null;
    callStateRef.current = 'idle';
    stopReconnectRef.current();
    pendingResumeRef.current = null;
    for (const c of [...resumingRef.current.keys()]) { overRef.current.add(c); try { c.close(); } catch {} }
    resumingRef.current.clear();
    callRemoteIdRef.current = '';
    callMyIdRef.current = '';
    if (ls) { try { ls.getTracks().forEach(t => t.stop()); } catch {} }
    if (rs) { try { rs.getTracks().forEach(t => t.stop()); } catch {} }
    // "bye" first, so the other side ends the call instead of trying to recover it.
    if (ac) {
      const theyEndedIt = overRef.current.has(ac);
      overRef.current.add(ac);
      if (theyEndedIt) { try { ac.close(); } catch {} } else closeWithBye(ac);
    }
    setLocalStream(null);
    setRemoteStream(null);
    setActiveConnection(null);
    setCallState('idle');
    setCallType(null);
    setIsMicMuted(false);
    setIsCamOff(false);
    setIsCallMinimized(false); // [AUDIT FIX] Always reset minimized state so next call starts full-screen
    setCallSwapped(false); setCallMoreOpen(false); setCallReactions([]);
    // The sheets of a call go with it: left open, "End call" stayed over the chat after the other person
    // had hung up. The next call starts on the front camera, so its flip and its mirror do too.
    setShowCallSettings(false); setShowE2EE(false);
    setActiveCamera('user');
    setPeerMedia(null); peerSaysRef.current = false;
    sendLevelRef.current = 'full'; setPictureHeld(false);
    setIsScreenSharing(false); // [AUDIT FIX] Reset screen sharing state
    setNetworkQuality('good'); // [AUDIT FIX] Reset network quality indicator
    isCallerRef.current = false;
    remotePeerIdRef.current = '';
    // [CALL FIX] Clear any stored pending connection to prevent stale state across calls
    if (pendingConnectionRef.current) {
      try { pendingConnectionRef.current.close(); } catch {}
      pendingConnectionRef.current = null;
    }
    // Detach and reset each media element: WebKit keeps the decoder pipeline (and on iOS the
    // camera/mic indicator) alive until the element is reloaded with no source.
    for (const el of [myVideoRef.current, remoteVideoRef.current, remoteAudioRef.current] as Array<HTMLMediaElement | null>) {
      if (!el) continue;
      try { el.pause(); } catch {}
      el.srcObject = null;
      try { el.load(); } catch {}
    }
  }, []);

  // [CRITICAL FIX] Wire the ref immediately after performEndCall is created.
  // Without this, performEndCallRef.current stays as the empty initializer and
  // the hang-up button and PeerJS close events do nothing.
  const performEndCallRef = useRef<() => void>(performEndCall);
  useEffect(() => { performEndCallRef.current = performEndCall; }, [performEndCall]);

  // A PeerJS connection closing ends the call only if it is the call's
  // connection. With several devices on one account, a caller can hold two:
  // the one that reached the callee's PC (never answered) and the reverse
  // dial from the phone that did answer. Closing the first must not end the
  // second. With no active connection yet, any close ends the attempt as before.
  /** Tells the other device at once that this call is over (see peer.on('connection')). */
  const sendDirectHangupRef = useRef<(kind?: 'hangup' | 'decline') => void>(() => {});
  sendDirectHangupRef.current = (kind = 'hangup') => {
    const livePeer = peerInstanceRef.current;
    const targets = new Set(
      [callRemoteIdRef.current, activeConnectionRef.current?.peer, pendingConnectionRef.current?.peer, remotePeerIdRef.current]
        .filter((x): x is string => typeof x === 'string' && x.length > 0),
    );
    if (!livePeer || livePeer.destroyed || livePeer.disconnected) return;
    for (const id of targets) {
      try {
        const dc = livePeer.connect(id, { metadata: { kind, callId: callIdRef.current }, reliable: false });
        // The metadata travels with the offer; the channel itself is not needed. Close it soon.
        setTimeout(() => { try { dc?.close(); } catch {} }, 4000);
      } catch {}
    }
  };
  const endCallIfCurrentRef = useRef<(conn: any) => void>(() => {});
  endCallIfCurrentRef.current = (conn: any) => {
    if (overRef.current.has(conn)) return; // its call has already ended here
    const active = activeConnectionRef.current;
    if (active && active !== conn) {
      // A resume attempt that failed: an upgrade to video the other app could not take is undone.
      if (pendingResumeRef.current === conn) {
        pendingResumeRef.current = null;
        if (upgradeRef.current === conn) undoUpgradeRef.current();
      }
      return;
    }
    // The connection of a running call dropped (network change, ICE failed): recover. A hang-up
    // arrives as __CALL_HANGUP__ over XMTP and ends the call; the recovery has a deadline anyway.
    if (active === conn && callStateRef.current === 'active') {
      // Closed by the other device, not by the network: its hang-up, or the connection that replaces this
      // one, is on its way. Recovery starts only if neither arrives.
      if (closedWhileUp(conn)) {
        setTimeout(() => { if (activeConnectionRef.current === conn && callStateRef.current === 'active') beginReconnectRef.current(); }, CLEAN_CLOSE_GRACE_MS);
        return;
      }
      beginReconnectRef.current();
      return;
    }
    // Answered, but no network path was ever found (PeerJS closes on ICE "failed"): say so.
    if (callStateRef.current === 'connecting') { connectFailedRef.current(); return; }
    performEndCallRef.current();
  };

  // The ring that comes straight from the other device can beat the message with the offer, and the person can be
  // quicker than both. The call is then already running, and is sealed when its offer arrives.
  const sealLateRef = useRef<(from: string, waited?: boolean) => void>(() => {});
  /** The call whose name is being waited for. */
  const unnamedRef = useRef(0);
  const sealingLateRef = useRef(false);
  sealLateRef.current = (from, waited) => {
    const conn = activeConnectionRef.current; const call = callNoRef.current;
    // 'calling' too: both called at once and we took their dial.
    const running = () => callStateRef.current !== 'idle' && callStateRef.current !== 'ringing' && !isCallerRef.current && callNoRef.current === call && !callSeal.current.current;
    if (!conn || callPeerAddrRef.current?.toLowerCase() !== from || !running()) return;
    const named = callSeal.isSigned(from, conn);
    if (!named && !waited) {
      // They signed offers, and this call has a name that is in none of them: its offer is on the way, or somebody
      // changed the name. After a moment it is taken for the last call they signed, with the certificate they signed.
      if (!callSeal.lastOffer(from) || unnamedRef.current === call) return;
      unnamedRef.current = call;
      setTimeout(() => { if (callNoRef.current === call) { unnamedRef.current = 0; sealLateRef.current(from, true); } }, OFFER_COMING_MS);
      return;
    }
    if (sealingLateRef.current) return; // the offer and the connection both ask for it: once
    sealingLateRef.current = true;
    void callSeal.callee(from, named ? conn : null, true).then((s) => {
      if (!s) return;
      if (!running()) { s.end(); return; }
      const conn = activeConnectionRef.current; // it may have moved to a new network meanwhile
      if (callIdRef.current !== s.callId) { callAliasRef.current = callIdRef.current; callIdRef.current = s.callId; }
      callSeal.begin(s);
      s.main(conn);
      s.wire(conn, { running: callStateRef.current === 'active' });
      if (conn.dataChannel?.readyState === 'open') s.opened(conn);
      sayAnswered(s.callId, s.answerField());
    }).finally(() => { sealingLateRef.current = false; });
  };

  // ─── A connection to the signalling server, now ──────────────────────────────
  // After losing the server the app comes back in its own time (signallingRetryMs). Someone who calls or
  // answers does not wait for that turn: the connection is made at once. Until 26 Dec 2026 a call placed in
  // that gap was refused ("Try again in a moment"), and one answered in it ended here without a word to the
  // caller, whose phone kept ringing for 45 s.
  const usablePeer = () => {
    const p = peerInstanceRef.current;
    // L04: a connection built with another ICE policy than "Hide my IP address" asks for is not used.
    return p && !p.destroyed && icePolicyBuiltRef.current === wantedIcePolicy(ipMaskingWantedRef.current) ? p : null;
  };
  const rebuildPeerNow = () => {
    if (peerBuildingRef.current !== null) return; // on its way already
    const stale = peerInstanceRef.current;
    if (stale && !stale.destroyed) destroyPeerOnPurpose(stale);
    icePolicyBuiltRef.current = null;
    peerInstanceRef.current = null;
    setPeerInstance(null);
    const nextKey = peerInitKeyRef.current + 1;
    peerInitKeyRef.current = nextKey;
    peerBuildingRef.current = nextKey;
    setPeerInitKey(nextKey);
  };
  /** The connection, open; or the one there is when `ms` runs out; or null. */
  const peerSoon = async (ms: number): Promise<any> => {
    if (!usablePeer()) rebuildPeerNow();
    for (const until = Date.now() + ms; Date.now() < until; await new Promise((r) => setTimeout(r, 50))) {
      if (usablePeer()?.open) break;
    }
    return usablePeer();
  };
  const rebuildPeerNowRef = useRef(rebuildPeerNow); rebuildPeerNowRef.current = rebuildPeerNow;
  const usablePeerRef = useRef(usablePeer); usablePeerRef.current = usablePeer;
  // The phone rings, or the app is looked at again: the connection is there before it is needed.
  useEffect(() => {
    const need = () => { if (address && !usablePeerRef.current() && (callStateRef.current === 'idle' || callStateRef.current === 'ringing')) rebuildPeerNowRef.current(); };
    if (callState === 'ringing') need();
    const seen = () => { if (document.visibilityState === 'visible') need(); };
    document.addEventListener('visibilitychange', seen);
    const off = onNetworkChange(() => { networkChangedAtRef.current = Date.now(); });
    return () => { document.removeEventListener('visibilitychange', seen); off(); };
  }, [address, callState]);

  // ─── startCall: Initiates an outgoing call ───────────────────────────────────
  // ANDROID FIX: This function MUST be called directly from a user-gesture handler
  // (onClick). Android Chrome enforces that getUserMedia() is only callable from
  // a trusted user-gesture context. Any async indirection breaks this.
  // CRITICAL: We do NOT await anything before getUserMedia, otherwise
  // Android WebViews will strip the transient user-activation token.
  const startCall = async (type: 'audio' | 'video', targetPeerOverride?: string) => {
    // B02: one call at a time. A second tap, or a call started while another rings, used to send a
    // second offer and overwrite the state of the first.
    if (callStateRef.current !== 'idle' || callPreparingRef.current) return;
    const targetPeer = targetPeerOverride || activePeer;
    lastCallAskRef.current = targetPeer ? { type, peer: targetPeer } : null;
    if (!targetPeer) return;
    if (blockedPeersRef.current.has(targetPeer.toLowerCase())) {
      toast.error(tr("You blocked this contact. Unblock to call."));
      return;
    }
    // B02 (18 Dec 2026): one call at a time. A double tap started two calls, and a call that rang
    // while this one asked for the microphone was overwritten.
    if (callStateRef.current !== 'idle') {
      toast(tr("You are already in a call."));
      return;
    }
    // B24: "Hide my IP address in calls" sends every call through a relay; without one no call can
    // connect, so it says so instead of ringing for nothing.
    if ((ledgerSettings as any)?.webrtc_ip_masking && !ownTurnRef.current) {
      toast.error(tr("Hiding your IP address in calls needs a relay, and none is available right now. Turn it off in Settings, Calls, to call."), { duration: 7000 });
      return;
    }
    // A block on their side ends here at once, neutrally, instead of 45 s of ringing. B01: checked
    // while the microphone is asked for, not before: awaiting the network first could use up the
    // tap's permission to open the microphone (iOS, in-app browsers) and the call failed.
    const preflight = callPreflight(targetPeer);
    setCallPeer(targetPeer.toLowerCase());
    callMetricsRef.current = startCallMetrics('caller', type);
    setCallTiming({});
    
    // Ensure state updates if called from history list
    if (targetPeerOverride && activePeer?.toLowerCase() !== targetPeerOverride.toLowerCase()) {
      setActivePeer(targetPeerOverride);
    }

    const connecting = peerSoon(8_000);
    const sealing = callSeal.caller();
    let sealTaken = false;

    // [ARCH-FIX] Derive receiver PeerID deterministically — no XMTP round-trip needed
    const receiverPeerId = derivePeerId(targetPeer);
    console.log('[Call:ARCH-FIX] Derived receiver PeerID:', receiverPeerId, 'for address:', targetPeer);

    // The calling screen, now: a tap that shows nothing gets a second tap. "Cancel" there stops it here.
    const prep = { type, cancelled: false };
    callPreparingRef.current = prep;
    setCallPreparing(prep);
    const prepared = () => { if (callPreparingRef.current === prep) { callPreparingRef.current = null; setCallPreparing(null); } };
    /** The person we were about to call is calling us: we talk. Not with more than was asked for: their video call rings if ours was a voice call. */
    const theirsInstead = () => {
      if (callStateRef.current !== 'ringing' || callPeerAddrRef.current !== targetPeer.toLowerCase() || (callTypeRef.current === 'video' && type !== 'video')) return;
      prepared();
      void answerCallRef.current();
    };
    let stream: MediaStream | null = null;
    try {
      // ─── ROBUST SINGLE-CALL WEBRTC (Android Fix) ─────────────────────────
      // We must NEVER use nested try-catch fallbacks for getUserMedia on Android.
      // If the first request fails, the transient user-activation token is lost,
      // and all subsequent fallbacks will automatically throw NotAllowedError.
      // Therefore, we make exactly ONE robust request with minimal safe constraints.
      // One request, `ideal` hints only (never fails on a device that cannot meet them).
      const startPrefs = readCallStartPrefs();
      stream = await navigator.mediaDevices.getUserMedia(callStartConstraints(type, startPrefs));

      // Prevent state inconsistency if unmounted while waiting for permissions, or cancelled meanwhile
      if (!isComponentMountedRef.current || prep.cancelled) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      rememberMediaPermission();
      // B02: a call that started ringing while we asked for the microphone keeps the screen.
      if (callStateRef.current !== 'idle') {
        stream.getTracks().forEach(t => t.stop());
        theirsInstead();
        return;
      }
      const available = await preflight;
      const [reached, sealed] = available ? await Promise.all([connecting, sealing]) : [null, null];
      if (prep.cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
      // Someone called while this waited: that call keeps the screen, and nothing here ends it.
      if (callStateRef.current !== 'idle') {
        stream.getTracks().forEach(t => t.stop());
        theirsInstead();
        return;
      }
      setCallPeer(targetPeer.toLowerCase()); // a call that rang and ended meanwhile took the name away
      if (!available) {
        stream.getTracks().forEach(t => t.stop());
        toast.error(tr("This user is unavailable."));
        performEndCallRef.current();
        return;
      }
      if (!reached) {
        stream.getTracks().forEach(t => t.stop());
        toast.error(tr("Calling is reconnecting. Try again in a moment."));
        // L08: nothing of this call stays behind (person, metrics), or the next ring shows this name.
        performEndCallRef.current();
        return;
      }
      setLocalStream(stream);
      watchLocalTracksRef.current(stream);
      setDataSaver(startPrefs.saver); setVoiceIsolation(startPrefs.noiseSuppression);
      if (applyStartCamera(stream, type, startPrefs)) setIsCamOff(true);
      setCallType(type);
      callTypeRef.current = type;
      isCallerRef.current = true;
      remotePeerIdRef.current = receiverPeerId;
      callBeganAtRef.current = Date.now();
      setCallState('calling');
      if (myVideoRef.current) myVideoRef.current.srcObject = stream;
      callSeal.begin(sealed); sealTaken = true;

      // ─── DETERMINISTIC CALL ARCHITECTURE (Caller Side) ────────────────────
      // With deterministic PeerIDs, the Caller dials the receiver DIRECTLY using
      // derivePeerId(activePeer). We also send CALL_OFFER via XMTP so the receiver's
      // UI shows the ringing screen. The CALL_OFFER carries the caller's stable PeerID.
      // [CRITICAL RECIPROCITY FIX] Use the actual registered PeerID (which may have a -rX suffix
      // if the WebRTC session had to re-initialize). Using the base ID here would break the
      // receiver's reverse-dial fallback if the caller is on a suffixed ID.
      const myStablePeerId = myPeerIdRef.current || derivePeerId(address!);
      const callId = (callIdRef.current = sealed?.callId ?? newCallId());
      executeSend(callOfferText({ peerId: myStablePeerId, kind: type, callId, seal: sealed?.offerField() }), { to: targetPeer }).catch(() => {});

      // Directly dial the receiver via PeerJS — no XMTP round-trip needed
      const livePeerForStart = peerInstanceRef.current;
      if (!livePeerForStart || livePeerForStart.destroyed) {
        toast.error(tr("The call lost its connection. Please try again."));
        // B07: the offer is already out; without a hang-up the other phone rang for 45 s.
        executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: targetPeer }).catch(() => {});
        performEndCallRef.current();
        return;
      }
      
      const outConn = livePeerForStart.call(receiverPeerId, stream, {
          metadata: { callType: type, from: (address || '').toLowerCase(), callId },
          ...callSeal.sdp(),
        });
        if (outConn) {
          setActiveConnection(outConn);
          // The callee may answer on a different device than the one this
          // connection reached (multi-device). When that other device drops
          // this unanswered connection, the call that WAS answered must live on.
          wireCallRef.current(outConn);
        }
      // B33: it is not ringing yet, only being dialled.
      toast(tr("Calling…"));

      // Caller timeout: if no stream arrives in 45s, clean up
      callTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === 'calling') {
          if (address && targetPeer) {
            saveCallRecord(address, {
              peerAddress: targetPeer,
              type: type,
              direction: isCallerRef.current ? 'outgoing' : 'incoming',
              status: 'missed',
              durationSeconds: 0,
            });
          }
          toast.error(tr("No answer."));
          // Tell the callee to stop ringing; both call logs then read "missed".
          sendDirectHangupRef.current(); executeSendRef.current?.(callEndText('hangup', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
          performEndCallRef.current();
        }
      }, 45000);

    } catch (e: any) {
      if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch {} }
      if (prep.cancelled) return; // nobody is waiting for this any more
      setLocalStream(null);
      setCallState('idle');
      isCallerRef.current = false;
      // L08: the call never started: forget its person, metrics and dialled id.
      setCallPeer(null);
      callMetricsRef.current = null;
      remotePeerIdRef.current = '';
      const errName = e?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        // Design 174: a sheet that says where to allow it, with Try again (and Audio only for video).
        setPermissionAsk({ kind: 'call', video: type === 'video' });
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        toast.error(tr("No microphone or camera was found"));
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        toast.error(tr("Another app is using your microphone or camera. Close it and try again."), { duration: 6000 });
      } else {
        toast.error(tr("The call could not start. Please try again."));
      }
      console.error('[Call] getUserMedia error:', e);
    } finally { prepared(); if (!sealTaken) void sealing.then((x) => x?.end()); }
  };
  /** "Cancel" on the calling screen before anything was dialled: nothing left this device. */
  const cancelPreparing = () => {
    const prep = callPreparingRef.current;
    if (!prep) return;
    prep.cancelled = true;
    callPreparingRef.current = null;
    setCallPreparing(null);
    setCallPeer(null);
    callMetricsRef.current = null;
  };

  // ─── answerCall: Receiver accepts incoming call ──────────────────────────────
  // ANDROID FIX: Called directly from the "Answer" onClick — preserves user-gesture
  // context required by Android Chrome for getUserMedia.
  const answerCall = async () => {
    stopRingtone();
    incomingCallNoteRef.current?.close(); incomingCallNoteRef.current = null;
    // [ANDROID FIX] Use callStateRef.current instead of the stale React state closure.
    if (callStateRef.current !== 'ringing') return;
    // B03: the call this tap answers. If it ends while the microphone is being asked for (the caller
    // hung up), nothing is turned on and nothing is sent.
    // Named by its number (26 Dec 2026): it was named by its start time, which the offer changes when it
    // arrives after the direct ring; the tap on Answer was then lost, with the phone still ringing.
    const answering = callNoRef.current;
    const stillThisCall = () => callStateRef.current === 'ringing' && callNoRef.current === answering;
    if ((ledgerSettings as any)?.webrtc_ip_masking && !ownTurnRef.current) {
      toast.error(tr("Hiding your IP address in calls needs a relay, and none is available right now. Turn it off in Settings, Calls, to answer."), { duration: 7000 });
      return;
    }
    callMetricsRef.current = startCallMetrics('callee', callTypeRef.current === 'video' ? 'video' : 'audio');
    setCallTiming({});
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast.error(tr("This browser cannot use your microphone or camera. Try a current version of Chrome, Edge, Firefox or Safari."));
      // L09: the ring was already stopped; end the call here and tell the caller, instead of a silent
      // "incoming call" screen and a caller who keeps ringing.
      const to = callPeerAddrRef.current;
      if (to) executeSend(callEndText('decline', callIdRef.current), { to }).catch(() => {});
      performEndCallRef.current();
      return;
    }

    let stream: MediaStream | null = null;
    const rung = pendingConnectionRef.current; const rungId = callIdRef.current;
    const sealing = callSeal.callee(callPeerAddrRef.current, rung);
    let sealTaken = false;
    try {
      // ─── ROBUST SINGLE-CALL WEBRTC (Android Fix) ─────────────────────────
      // We must NEVER use nested try-catch fallbacks for getUserMedia on Android.
      // If the first request fails, the transient user-activation token is lost,
      // and all subsequent fallbacks will automatically throw NotAllowedError.
      // Therefore, we make exactly ONE robust request with minimal safe constraints.
      // [ANDROID FIX] We use callTypeRef.current to avoid stale closures.
      const answerKind: 'audio' | 'video' = callTypeRef.current === 'video' ? 'video' : 'audio';
      const startPrefs = readCallStartPrefs();
      stream = await navigator.mediaDevices.getUserMedia(callStartConstraints(answerKind, startPrefs));
      // Prevent state inconsistency if unmounted while waiting for permissions
      if (!isComponentMountedRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      rememberMediaPermission();
      if (!stillThisCall()) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
        if (callStateRef.current === 'ringing') return; // another call rings now: its own answer button
        toast(tr("The call ended before it was answered."));
        return;
      }
      setLocalStream(stream);
      watchLocalTracksRef.current(stream);
      setDataSaver(startPrefs.saver); setVoiceIsolation(startPrefs.noiseSuppression);
      if (applyStartCamera(stream, answerKind, startPrefs)) setIsCamOff(true);
      if (myVideoRef.current) myVideoRef.current.srcObject = stream;

      // ── AUDIO AUTOPLAY UNLOCK ─────────────────────────────────────────────────
      // Browsers require a user-gesture (the 'Answer' button click) to allow autoplay.
      // Create a silent AudioContext with the gesture to unlock audio on iOS/Android.
      try {
        const unlockCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const silentBuf = unlockCtx.createBuffer(1, 1, 22050);
        const src = unlockCtx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(unlockCtx.destination);
        src.start(0);
        await unlockCtx.resume();
        unlockCtx.close();
      } catch { /* ignore — best effort */ }
      let sealed = await sealing;
      // They called again while the microphone was being asked for: the seal is of the call that rings now.
      if (stillThisCall() && (pendingConnectionRef.current !== rung || callIdRef.current !== rungId)) { sealed?.end(); sealed = await callSeal.callee(callPeerAddrRef.current, pendingConnectionRef.current); }
      if (!stillThisCall()) {
        sealed?.end();
        stream.getTracks().forEach(t => t.stop());
        setLocalStream(null);
        return;
      }

      callSeal.begin(sealed); sealTaken = true;
      setCallState('connecting');
      // The call is with the caller, whatever chat was open when it rang: open theirs.
      const caller = callPeerAddrRef.current;
      if (caller && /^0x[0-9a-f]{40}$/i.test(caller) && caller !== activePeerRef.current?.toLowerCase()) setActivePeer(caller);
      // And bring that chat forward, so hanging up lands in it rather than in a list or a community.
      if (caller) { setSidebarTab('chats'); setShowList(false); }

      // ─── DETERMINISTIC ANSWER ARCHITECTURE ────────────────────────────────
      // PRIMARY PATH: If the Caller dialed us directly (deterministic architecture),
      // peer.on('call') already stored the pending connection in pendingConnectionRef.
      // We answer THAT connection with our stream — no outbound call needed.
      //
      // FALLBACK PATH: If pendingConnectionRef is empty (e.g., old session, XMTP-only),
      // we make an outbound call to the Caller's deterministic PeerID.
      // Only a connection from the caller of this call is answered (B04, B19): one kept from an earlier
      // dial, or from someone else, is closed and the fallback dials the caller.
      let pendingConn = pendingConnectionRef.current;
      const callerId = remotePeerIdRef.current || (callPeerAddrRef.current ? derivePeerId(callPeerAddrRef.current) : '');
      if (pendingConn && callerId && !fromCalledPeer(pendingConn.peer, callerId)) {
        try { pendingConn.close(); } catch {}
        pendingConnectionRef.current = null;
        pendingConn = null;
      }
      // Nor one that shows another certificate than the ones the caller signed: their page may have been loaded
      // again since, and its offer is waited for, or it is somebody else with their id. The fallback then dials the
      // device that signed the last offer, for the call that offer names.
      const asked = callPeerAddrRef.current;
      if (pendingConn && (sealed ? !sealed.allows(pendingConn) : callSeal.stranger(asked, pendingConn))) {
        const theirs = !sealed && (await callSeal.accounted(asked, pendingConn));
        if ((callStateRef.current as string) !== 'connecting' || callNoRef.current !== answering) return; // it ended meanwhile
        if (!theirs) {
          try { pendingConn.close(); } catch {}
          pendingConnectionRef.current = null;
          pendingConn = null;
          const signed = callSeal.lastOffer(asked);
          if (signed) {
            remotePeerIdRef.current = signed.peerId;
            if (callIdRef.current !== signed.callId) { callAliasRef.current = callIdRef.current; callIdRef.current = signed.callId; }
          }
        }
        if (theirs || sealed?.callId !== callIdRef.current) {
          sealed = await callSeal.callee(asked, pendingConn);
          if ((callStateRef.current as string) !== 'connecting' || callNoRef.current !== answering) { sealed?.end(); return; }
          callSeal.begin(sealed);
        }
      }

      if (pendingConn) {
        console.log('[Call:answerCall] Answering stored pending connection from Caller');
        pendingConnectionRef.current = null;
        pendingConn.answer(stream, callSeal.sdp());
        setActiveConnection(pendingConn);
        wireCallRef.current(pendingConn);
      } else {
        // FALLBACK: Outbound call to Caller's deterministic PeerID
        console.log('[Call:answerCall] No pending connection — falling back to outbound dial');
        const targetPeerId = remotePeerIdRef.current || (callPeerAddrRef.current ? derivePeerId(callPeerAddrRef.current) : null);
        if (!targetPeerId) {
          toast.error(tr("Could not identify the caller. Wait a moment and try again."));
          performEndCallRef.current();
          return;
        }
        
        const livePeer = await peerSoon(8_000);
        if ((callStateRef.current as string) !== 'connecting' || callNoRef.current !== answering) return; // it ended meanwhile
        if (!livePeer) {
          toast.error(tr("Calling is not ready yet. Refresh the page and try again."));
          executeSend(callEndText('decline', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
          performEndCallRef.current();
          return;
        }
        // The caller may have reached us directly while we connected: that connection is answered already.
        if (!activeConnectionRef.current) {
          const conn = livePeer.call(targetPeerId, stream, {
            metadata: { kind: 'answer', callType: callTypeRef.current, from: (address || '').toLowerCase(), callId: callIdRef.current },
            ...callSeal.sdp(),
          });
          if (!conn) {
            toast.error(tr("Could not start the call. Please try again."));
            performEndCallRef.current();
            return;
          }
          setActiveConnection(conn);
          wireCallRef.current(conn);
        }
      }

      // Send CALL_ANSWER as status update for chat UI
      // B08: our registered PeerJS id (with its "-rN" suffix after a re-registration), as in the offer:
      // the caller's reverse dial goes to it.
      sayAnswered(callIdRef.current, sealed?.answerField());

      // Failsafe: if the remote stream does not arrive within 45 s, abort. B10: the ring timer is
      // cleared first, never left running under a new handle.
      if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === 'connecting') {
          toast.error(tr("The call could not connect. Please try again."));
          recordFailedCallRef.current();
          performEndCallRef.current();
        }
      }, ICE_CONNECT_MS + 5_000);

    } catch (e: any) {
      if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch {} }
      setLocalStream(null);
      setCallState('idle');
      
      // Tell the caller immediately that we couldn't answer due to hardware/permission failure
      executeSend(callEndText('decline', callIdRef.current), { to: callPeerAddrRef.current || undefined }).catch(() => {});
      // L10: the call is over here: close the caller's pending PeerJS connection and forget the call
      // (person, dialled id, metrics), or the next call could answer this stale connection.
      performEndCallRef.current();

      const errName = e?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        toast.error(tr("Microphone or camera access is blocked. Allow it in your browser settings, or open this page in your normal browser instead of an in-app one."), { duration: 6000 });
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        toast.error(tr("No microphone or camera was found"));
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        toast.error(tr("Another app is using your microphone or camera. Close it and try again."), { duration: 6000 });
      } else {
        toast.error(tr("Could not answer the call. Please try again."));
      }
      console.error('[Call] answerCall error:', e);
    } finally { if (!sealTaken) void sealing.then((x) => x?.end()); }
  };

  // Straight to the call: startCall/answerCall make the one getUserMedia request and explain any
  // refusal. A separate "permission" request used to come first: it opened the microphone (and,
  // to answer a voice call, the camera) a second time, delayed every first call, and its stream
  // was never stopped, so the devices stayed in use after the call.
  const rememberMediaPermission = () => {
    if (!hasMediaPermission) {
      try { vault.setItem('ledger_media_perm', 'true'); } catch {}
      setHasMediaPermission(true);
    }
  };
  const handleStartCall = async (type: 'audio' | 'video', targetPeerOverride?: string) => {
    if (targetPeerOverride && activePeer?.toLowerCase() !== targetPeerOverride.toLowerCase()) {
      setActivePeer(targetPeerOverride);
    }
    startCall(type, targetPeerOverride);
  };
  const handleStartCallRef = useRef(handleStartCall);
  handleStartCallRef.current = handleStartCall;

  // ── Panels: Escape closes the top one, and the header menu opens one at a time ──
  const closeChatPanels = useCallback(() => {
    setShowContactInfo(false);
    setShowWallpaperPicker(false);
    setShowThemePicker(false);
    setShowSaveContactModal(false);
    setShowZkWallet(false);
    setShowScanner(false);
    setShowSavedModal(false);
    setShowShortcutsModal(false);
    setShowEncryptionInfo(false);
  }, [setShowZkWallet]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // Sheets from the chat kit close themselves.
      if (document.querySelector('[data-sheet]')) return;
      const layers: [boolean, () => void][] = [
        [showSaveContactModal, () => setShowSaveContactModal(false)],
        [showShortcutsModal, () => setShowShortcutsModal(false)],
        [showSavedModal, () => setShowSavedModal(false)],
        [showScanner, () => setShowScanner(false)],
        [showEncryptionInfo, () => setShowEncryptionInfo(false)],
        [showThemePicker, () => setShowThemePicker(false)],
        [showWallpaperPicker, () => setShowWallpaperPicker(false)],
        [showContactInfo, () => setShowContactInfo(false)],
        [showZkWallet, () => setShowZkWallet(false)],
        [showHeaderMenu, () => setShowHeaderMenu(false)],
        [showAppDrawer, () => setShowAppDrawer(false)],
      ];
      const top = layers.find(([open]) => open);
      if (top) top[1]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSaveContactModal, showShortcutsModal, showSavedModal, showScanner, showEncryptionInfo, showThemePicker, showWallpaperPicker, showContactInfo, showZkWallet, showHeaderMenu, showAppDrawer, setShowZkWallet]);

  // ── Scheduled messages ───────────────────────────────────────────────────
  // Kept on this device with the chat they belong to (lib/chat/scheduled.ts).
  useEffect(() => {
    if (!address) { setScheduledList([]); return; }
    setScheduledList(loadScheduled(address));
    const onUpdate = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.owner === address.toLowerCase() && Array.isArray(d.list)) setScheduledList(d.list);
    };
    window.addEventListener(SCHEDULED_EVENT, onUpdate);
    return () => window.removeEventListener(SCHEDULED_EVENT, onUpdate);
  }, [address]);

  // Sends what is due to the chat each message was written in, whichever chat is open.
  const sendingScheduledRef = useRef(false);
  const scheduledPausedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!client || !address) return;
    const sendDue = async () => {
      // D17: only what this device sends (its own, or another device's 10 min late), and re-read
      // right before each send, so an entry another tab or device already sent is not sent again.
      const due = dueScheduled(loadScheduled(address), Date.now(), thisDeviceId());
      for (const m of due) {
        if (!loadScheduled(address).some((x) => x.id === m.id)) continue;
        // D18: blocked after it was scheduled → it waits, and the person is told once.
        if (blockedPeersRef.current.has(m.peer)) {
          if (!scheduledPausedRef.current.has(m.id)) {
            scheduledPausedRef.current.add(m.id);
            toast.info(tr("A scheduled message to {getDisplayName} is paused because you blocked this contact.", { getDisplayName: getDisplayName(m.peer) }));
          }
          continue;
        }
        try {
          await sendMessage(client, m.peer, m.content, address);
          removeScheduled(address, m.id);
        } catch {
          const left = markAttempt(address, m.id).find((x) => x.id === m.id);
          if ((left?.attempts ?? 0) === 3) toast.error(tr("A scheduled message to {getDisplayName} has not gone yet. Ledger Chat keeps trying.", { getDisplayName: getDisplayName(m.peer) }));
        }
      }
    };
    const tick = async () => {
      if (sendingScheduledRef.current || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      if (!dueScheduled(loadScheduled(address), Date.now(), thisDeviceId()).length) return;
      sendingScheduledRef.current = true;
      try {
        // D17: one tab of this device at a time; the others skip this tick.
        const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
        if (locks?.request) await locks.request(`hl-send-scheduled-${address.toLowerCase()}`, { ifAvailable: true }, async (lock) => { if (lock) await sendDue(); });
        else await sendDue();
      } finally {
        sendingScheduledRef.current = false;
      }
    };
    tick();
    const id = setInterval(tick, 15_000);
    const wake = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [client, address, getDisplayName]);

  // ── Scheduled calls ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!address) { setMeetings([]); return; }
    const load = () => setMeetings(upcomingMeetings(loadMeetings(address)));
    load();
    window.addEventListener(MEETINGS_EVENT, load);
    const stopClock = every(60_000, load);
    return () => { window.removeEventListener(MEETINGS_EVENT, load); stopClock(); };
  }, [address]);

  // Join on a card in the open chat starts an ordinary call with that person.
  useEffect(() => {
    const onJoin = (e: Event) => {
      const kind = (e as CustomEvent).detail?.kind === 'voice' ? 'audio' : 'video';
      handleStartCallRef.current(kind);
    };
    window.addEventListener(MEETING_JOIN_EVENT, onJoin);
    return () => window.removeEventListener(MEETING_JOIN_EVENT, onJoin);
  }, []);

  // Remember the scheduled calls in the open chat, for the Calls tab and the reminder.
  useEffect(() => {
    if (!address || !activePeer) return;
    const conv = `dm-${activePeer.toLowerCase()}`;
    const selfId = client?.inboxId;
    for (const m of messages) {
      if (m.conversationId !== conv || typeof m.content !== 'string') continue;
      const at = m.content.indexOf('__MEETING__::');
      if (at < 0) continue;
      const invite = parseMeeting(m.content.slice(at));
      if (invite) rememberMeeting(address, activePeer, invite, !!selfId && m.senderInboxId === selfId);
    }
  }, [messages, activePeer, address, client]);

  // Design 142: the community links people send you in private chats are collected on this device for
  // Communities › Invitations (lib/communities/received-invites.ts). Nothing is sent anywhere.
  useEffect(() => {
    if (!address || messages.length === 0) return;
    rememberInvitesFrom(address, messages, ownInviteHosts([process.env.NEXT_PUBLIC_APP_URL, typeof window !== 'undefined' ? window.location.host : null]));
  }, [messages, address]);

  // A reminder when a scheduled call starts, with Join, once per call on this device.
  useEffect(() => {
    if (!address) return;
    const check = () => {
      const now = Date.now();
      for (const m of meetings) {
        const startsIn = m.invite.startsAt - now;
        if (startsIn > 60_000 || startsIn < -5 * 60_000) continue;
        const key = `ledger_meeting_reminded_${m.invite.id}`;
        try {
          if (localStorage.getItem(key)) continue;
          localStorage.setItem(key, '1');
        } catch { /* storage blocked: remind anyway */ }
        toast(tr(m.invite.title), {
          description: tr("{value} call with {getDisplayName} is starting.", { value: m.invite.kind === 'video' ? 'Video' : 'Voice', getDisplayName: getDisplayName(m.peer) }),
          duration: 60_000,
          action: {
            label: tr("Join"),
            onClick: () => {
              setActiveCommunity(null);
              setSidebarTab('chats');
              setShowList(false);
              handleStartCallRef.current(m.invite.kind === 'video' ? 'video' : 'audio', m.peer);
            },
          },
        });
      }
    };
    check();
    // Meeting reminders must fire with the tab in the background too.
    return every(20_000, check, { background: true });
  }, [meetings, address, getDisplayName]);

  const handleAnswerCall = async () => {
    answerCall();
  };

  // ─── declineCall: Receiver declines ─────────────────────────────────────────
  const declineCall = useCallback(async () => {
    sendDirectHangupRef.current('decline');
    if (callPeerAddrRef.current) callTabsRef.current?.postMessage({ t: 'handled', peer: callPeerAddrRef.current.toLowerCase() });
    // The ring and the screen stop first, as in endCall: they used to wait for the message below to be
    // sent, so on a weak network the phone kept ringing after the tap, under the word "Connecting".
    const declinedPeer = callPeerAddrRef.current;
    const said = callEndText('decline', callIdRef.current);
    const declinedType = callTypeRef.current as 'audio' | 'video' || 'audio';
    performEndCall();
    // Log declined call to sovereign history
    if (address && declinedPeer) {
      saveCallRecord(address, {
        peerAddress: declinedPeer,
        type: declinedType,
        direction: 'incoming',
        status: 'declined',
        durationSeconds: 0,
      });
    }
    try {
      if (executeSendRef.current) await executeSendRef.current(said, { to: declinedPeer || undefined });
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [performEndCall, address, activePeer]);

  // ─── endCall: Either party hangs up ─────────────────────────────────────────
  const endCall = useCallback(async () => {
    // Hanging up before the other side picked up is a call with no answer,
    // not an answered call of 0 seconds.
    // L12: hung up while connecting (after the answer) is an answered call of 0 seconds.
    const wasConnected = wasAnswered(callStateRef.current);
    const hangupTo = callPeerAddrRef.current || undefined;
    const said = callEndText('hangup', callIdRef.current);
    const durationSeconds = callStateRef.current === 'active' ? callElapsedSeconds() : 0;
    const wasCaller = isCallerRef.current; // performEndCall resets it
    // The other device hears it at once over PeerJS, then over XMTP (the record that also reaches
    // a device that was offline); both end the call there in any state.
    sendDirectHangupRef.current();
    // Camera and microphone are released first (performEndCall stops every track): the hang-up
    // message goes over the network after, so a slow send never leaves the camera light on.
    performEndCall();
    // Log completed call to sovereign history
    if (address && hangupTo) {
      saveCallRecord(address, {
        peerAddress: hangupTo,
        type: callType || 'audio',
        direction: wasCaller ? 'outgoing' : 'incoming',
        status: wasConnected ? 'answered' : 'missed',
        durationSeconds,
      });
    }
    try {
      if (executeSendRef.current) await executeSendRef.current(said, { to: hangupTo });
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [performEndCall, address, activePeer, callType]);

  // ── Hang up from outside the chat, call back from a call bubble ────────────
  // 'ledger_end_active_call' ends the call from anywhere in the app (the live-activity layer uses
  // the registered controls instead). It does what the in-call buttons do: decline while ringing,
  // hang up otherwise.
  //
  // "Hide my IP address in calls" is baked into the PeerJS connection when it
  // is created, so a change used to apply only after a reload. Rebuild the
  // connection when it changes (between calls, never during one).
  const ipMaskingOn = !!(ledgerSettings as any)?.webrtc_ip_masking;
  ipMaskingWantedRef.current = ipMaskingOn;
  // L04: compared with the policy the live connection was built with, and checked again whenever a
  // call ends. Compared with its own last value, a change made during a call was forgotten and the IP
  // kept leaking in every later call.
  useEffect(() => {
    if (!peerNeedsRebuild({ want: wantedIcePolicy(ipMaskingOn), built: icePolicyBuiltRef.current, callState, hasPeer: !!peerInstanceRef.current })) return;
    destroyPeerOnPurpose(peerInstanceRef.current);
    icePolicyBuiltRef.current = null;
    peerInstanceRef.current = null;
    setPeerInstance(null);
    const nextKey = peerInitKeyRef.current + 1;
    peerInitKeyRef.current = nextKey;
    setPeerInitKey(nextKey);
  }, [ipMaskingOn, callState]);

  const endCallRef = useRef(endCall);
  const answerCallRef = useRef(answerCall); answerCallRef.current = answerCall;
  endCallRef.current = endCall;
  const declineCallRef = useRef(declineCall);
  declineCallRef.current = declineCall;
  const startCallFromBubbleRef = useRef<(kind: 'audio' | 'video') => void>(() => {});
  startCallFromBubbleRef.current = (kind) => { if (callStateRef.current === 'idle') handleStartCall(kind); };
  useEffect(() => {
    const onIslandHangup = () => {
      const s = callStateRef.current;
      if (s === 'ringing') declineCallRef.current();
      else if (s !== 'idle') endCallRef.current();
    };
    const onCallBack = (e: Event) => {
      // Both hung up at once: the second finger was on its way to the call, which is no longer there, and falls on this key.
      if (Date.now() - callOverAtRef.current < 700) return;
      const kind = (e as CustomEvent<{ kind?: 'audio' | 'video' }>).detail?.kind === 'video' ? 'video' : 'audio';
      startCallFromBubbleRef.current(kind);
    };
    window.addEventListener('ledger_end_active_call', onIslandHangup);
    window.addEventListener('ledger_call_back', onCallBack);
    return () => {
      window.removeEventListener('ledger_end_active_call', onIslandHangup);
      window.removeEventListener('ledger_call_back', onCallBack);
    };
  }, []);

  // ─── toggleMic ───────────────────────────────────────────────────────────────
  const toggleMic = useCallback(() => {
    if (!localStream) return;
    const nextMuted = !isMicMuted;
    localStream.getAudioTracks().forEach(t => { t.enabled = !nextMuted; });
    setIsMicMuted(nextMuted);
    sayMediaStateRef.current();
  }, [localStream, isMicMuted]);

  // ─── toggleCamera ────────────────────────────────────────────────────────────
  const toggleCamera = useCallback(() => {
    if (!localStream) return;
    // No camera yet (a voice call, or the side that was upgraded to video): add one in place.
    if (!localStream.getVideoTracks().length) { void enableCameraRef.current(); return; }
    const nextOff = !isCamOff;
    localStream.getVideoTracks().forEach(t => { t.enabled = !nextOff; });
    setIsCamOff(nextOff);
    sayMediaStateRef.current();
    // Off means off: the camera is released (its light goes out) and no black picture is sent. Only when
    // the other person's app draws "camera off" by itself; an older one would keep the last frame.
    if (nextOff && peerSaysRef.current) releaseCameraRef.current();
  }, [localStream, isCamOff]);

  // ─── Live activities: the island and the floating window ─────────────────────
  // One 'call' activity mirrors the engine (lib/activities/hooks.ts). Only names and timers leave
  // this component: never a message.
  useCallActivitySync({
    engine: callState,
    reconnecting: callReconnecting,
    peerName: callPeer ? getDisplayName(callPeer) : tr("Unknown"),
    media: callType === 'video' ? 'video' : 'audio',
    connectedAt: callState === 'active' ? callStartedAt : null,
    micMuted: isMicMuted,
    cameraOff: isCamOff || !localHasVideo,
    remoteVideo: remoteHasVideo,
  });
  useRecordingActivitySync(isRecording, activePeer ? getDisplayName(activePeer) : 'this chat', recordingStartedAt);

  // The window and the island draw this call's streams and use these controls. Through refs, so
  // a control pressed in another surface always runs the current function.
  const toggleMicRef = useRef(toggleMic); toggleMicRef.current = toggleMic;
  const toggleCameraRef = useRef(toggleCamera); toggleCameraRef.current = toggleCamera;
  const surfaceVisibleRef = useRef(surfaceVisible); surfaceVisibleRef.current = surfaceVisible;
  const onRequestVisibleRef = useRef(onRequestVisible); onRequestVisibleRef.current = onRequestVisible;

  // A missed call goes to the island with Call back and Message, from wherever it was detected
  // (a timeout, or the caller hanging up while we rang). Through refs: those handlers are set up
  // once and must always reach the current startCall and chat state. Returns false when the
  // caller is not known yet, so the plain toast still says it.
  const startCallLatestRef = useRef(startCall); startCallLatestRef.current = startCall;
  const announceMissedCallRef = useRef<(peerAddr: string | null | undefined, media: 'audio' | 'video') => boolean>(() => false);
  /** Rings for `ms` at most. After that it is a missed call of whoever rings by then: they may have cancelled and called again, with video now. */
  const ringForRef = useRef<(ms: number) => void>(() => {});
  ringForRef.current = (ms) => {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (callStateRef.current !== 'ringing') return;
      const who = callPeerAddrRef.current; const kind = callTypeRef.current === 'video' ? 'video' : 'audio';
      if (address && who) saveCallRecord(address, { peerAddress: who, type: kind, direction: 'incoming', status: 'missed', durationSeconds: 0 });
      if (!announceMissedCallRef.current(who, kind)) toast.error(tr("Missed call."));
      performEndCallRef.current();
    }, ms);
  };
  noteBusyDialRef.current = (connection: any) => {
    const raw = typeof connection?.metadata?.from === 'string' ? connection.metadata.from.toLowerCase() : '';
    if (!/^0x[0-9a-f]{40}$/.test(raw)) return;
    const base = derivePeerId(raw);
    if (!(connection.peer === base || String(connection.peer).startsWith(`${base}-r`))) return;
    if (blockedPeersRef.current.has(raw) || g8Hold(raw) || raw === callPeerAddrRef.current?.toLowerCase()) return;
    const kind: 'audio' | 'video' = connection?.metadata?.callType === 'video' ? 'video' : 'audio';
    if (address) saveCallRecord(address, { peerAddress: raw, type: kind, direction: 'incoming', status: 'missed', durationSeconds: 0 });
    toast(tr("{name} called while you were in a call.", { name: getDisplayName(raw) }), { duration: 6000 });
  };
  // ── Call waiting (design 175, wave 82) ──────────────────────────────────────
  // One dial from someone else during a live call is kept open while its caller rings. «End and answer»
  // hangs up the call in progress the usual way, then answers this connection as a ringing call is
  // answered; «Decline» tells the caller. If the call in progress ends first, the waiting call rings as
  // any call does. Unanswered, it ends as before: missed, with the same notice (noteBusyDial).
  holdWaitingCallRef.current = (connection: any) => {
    const call = waitingCallFrom({
      meta: connection?.metadata,
      fromId: connection?.peer,
      state: callStateRef.current,
      callPeer: callPeerAddrRef.current,
      waiting: waitingCallRef.current?.call ?? null,
      derive: derivePeerId,
      blocked: (a) => blockedPeersRef.current.has(a),
      held: (a) => g8Hold(a),
      now: Date.now(),
    });
    if (!call) return false;
    const gone = () => { if (waitingCallRef.current?.connection === connection) dropWaitingCallRef.current('missed'); };
    waitingCallRef.current = { call, connection, timer: setTimeout(gone, WAITING_RING_MS) };
    try { connection.on('close', gone); connection.on('error', gone); } catch {}
    setWaitingCall(call);
    notifyIncomingCallRef.current(call.peer, call.kind);
    return true;
  };
  dropWaitingCallRef.current = (how) => {
    const w = waitingCallRef.current;
    if (!w) return;
    waitingCallRef.current = null;
    if (w.timer) clearTimeout(w.timer);
    setWaitingCall(null);
    incomingCallNoteRef.current?.close(); incomingCallNoteRef.current = null;
    if (how === 'taken') return; // the connection goes on to ring or to be answered
    if (how === 'missed') noteBusyDialRef.current(w.connection);
    endedCallsRef.current.ended({ peer: w.call.peer, callId: callIdOf(w.connection), directly: false, offerOwed: !w.offerAt, now: Date.now() });
    try { w.connection.close(); } catch {}
  };
  // The waiting call becomes the call that rings: the same state a dial from an idle line gets.
  const ringWaitingCall = (w: { call: WaitingCall; connection: any; offerAt?: number }, answerNow: boolean) => {
    const { call, connection } = w;
    pendingConnectionRef.current = connection;
    remotePeerIdRef.current = call.peerId;
    callBeganAtRef.current = call.since;
    callIdRef.current = callIdOf(connection); offerAtRef.current = w.offerAt ?? 0;
    setCallType(call.kind);
    callTypeRef.current = call.kind;
    isCallerRef.current = false;
    setCallPeer(call.peer);
    setCallState('ringing');
    if (callStateRef.current !== 'ringing') {
      pendingConnectionRef.current = null;
      try { connection.close(); } catch {}
      return;
    }
    if (answerNow) { void answerCallRef.current(); return; }
    startRingtone();
    notifyIncomingCallRef.current(call.peer, call.kind);
    ringForRef.current(Math.max(1_000, WAITING_RING_MS - (Date.now() - call.since)));
  };
  const answerWaitingCall = () => {
    const w = waitingCallRef.current;
    if (!w) return;
    dropWaitingCallRef.current('taken');
    // Hang up the call in progress exactly as its red key does (logged, the other side told); its
    // synchronous part frees the microphone and leaves the line idle before the answer starts.
    void endCallRef.current();
    if (callStateRef.current !== 'idle') { try { w.connection.close(); } catch {} return; }
    ringWaitingCall(w, true);
  };
  const declineWaitingCall = () => {
    const w = waitingCallRef.current;
    if (!w) return;
    void Promise.resolve(executeSendRef.current?.(callEndText('decline', callIdOf(w.connection)), { to: w.call.peer })).catch(() => {});
    if (address) saveCallRecord(address, { peerAddress: w.call.peer, type: w.call.kind, direction: 'incoming', status: 'declined', durationSeconds: 0 });
    dropWaitingCallRef.current('declined');
  };
  const declineWaitingCallRef = useRef(declineWaitingCall); declineWaitingCallRef.current = declineWaitingCall;
  // Design 291: «Decline» tapped on the call's system alert (public/sw.js posts CALL_ACTION). It
  // declines that person's waiting or ringing call as the screen's own button does; nothing otherwise.
  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const a = parseCallAction(e.data);
      if (!a) return;
      const target = callActionTarget(a.peer, {
        waitingPeer: waitingCallRef.current?.call.peer ?? null,
        ringingPeer: callPeerAddrRef.current,
        ringing: callStateRef.current === 'ringing',
      });
      if (target === 'waiting') declineWaitingCallRef.current();
      else if (target === 'ringing') void declineCallRef.current();
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);
  const ringWaitingCallRef = useRef(ringWaitingCall); ringWaitingCallRef.current = ringWaitingCall;
  // The call in progress ended (either side) while another one waited: that one now rings.
  useEffect(() => {
    if (callState !== 'idle') return;
    const w = waitingCallRef.current;
    if (!w) return;
    if (waitingExpired(w.call, Date.now())) { dropWaitingCallRef.current('missed'); return; }
    dropWaitingCallRef.current('taken');
    ringWaitingCallRef.current(w, false);
  }, [callState]);
  notifyIncomingCallRef.current = (peer, kind) => {
    try {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') return;
      if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
      const settings = ledgerSettings as any;
      const p = String(peer || '').toLowerCase();
      // Design 217: a chat marked "Always notify" is the one exception to Do not disturb.
      if (quietForChat(settings?.do_not_disturb, chatAlwaysNotifies(p, localStorage)) || settings?.notifications_private === false) return;
      if (p && localStorage.getItem('ledger_muted_' + p)) return;
      // Design 291: the rules of 290 (the name unless the alert shows only «New message»), and
      // «Decline» on the alert through the service worker (lib/calls/call-notification.ts).
      const note = callNotification(settings, p ? getDisplayName(p) : '', kind);
      // The same tag replaces the alert on screen: the old one is forgotten, not closed.
      incomingCallNoteRef.current?.detach();
      incomingCallNoteRef.current = openCallNotification(note.title, note.body, p, tr("Decline"), {
        getRegistration: () => (typeof navigator !== 'undefined' && navigator.serviceWorker ? navigator.serviceWorker.getRegistration('/sw.js') : Promise.resolve(undefined)),
        pageNotification: (title, o) => new Notification(title, o as NotificationOptions),
        focus: () => window.focus(),
      });
    } catch { /* a browser without notifications still rings in the page */ }
  };
  announceMissedCallRef.current = (peerAddr, media) => {
    const peerAddrLc = String(peerAddr || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(peerAddrLc)) return false;
    notifyMissedCall(getDisplayName(peerAddrLc), media, {
      callBack: () => { void startCallLatestRef.current(media, peerAddrLc); },
      open: () => {
        if (!surfaceVisibleRef.current) onRequestVisibleRef.current?.();
        setActiveCommunity(null); setSidebarTab('chats'); setActivePeer(peerAddrLc); setShowList(false);
      },
    });
    return true;
  };
  useEffect(() => {
    if (callState === 'idle') { useCallMedia.getState().clear(); return; }
    useCallMedia.getState().register({
      remote: remoteStream,
      local: localStream,
      controls: {
        answer: callState === 'ringing' ? () => { void answerCallRef.current(); } : undefined,
        decline: callState === 'ringing' ? () => { void declineCallRef.current(); } : undefined,
        end: () => { void endCallRef.current(); },
        toggleMic: () => toggleMicRef.current(),
        toggleCamera: () => toggleCameraRef.current(),
        openStage: () => {
          if (!surfaceVisibleRef.current) onRequestVisibleRef.current?.();
          useActivities.getState().setPresentation('stage');
        },
      },
    });
  }, [callState, remoteStream, localStream]);
  useEffect(() => () => useCallMedia.getState().clear(), []);

  // Off /chat the stage cannot be shown: the call moves to the floating window.
  useEffect(() => {
    if (!surfaceVisible && callState !== 'idle' && callPresentation === 'stage') {
      useActivities.getState().setPresentation('window');
    }
  }, [surfaceVisible, callState, callPresentation]);

  // ─── Voice → video without hanging up ────────────────────────────────────────
  // The camera is added to our stream and sent on a resume connection (lib/calls/resume.ts); the
  // voice keeps going on the old one until the new one carries the call.
  const upgradeRef = useRef<any>(null);
  const preUpgradeRef = useRef<{ stream: MediaStream; type: 'audio' | 'video'; track: MediaStreamTrack } | null>(null);
  const undoUpgradeRef = useRef<() => void>(() => {});
  undoUpgradeRef.current = () => {
    const prev = preUpgradeRef.current;
    preUpgradeRef.current = null;
    upgradeRef.current = null;
    if (!prev) return;
    try { prev.track.stop(); } catch {}
    setLocalStream(prev.stream);
    callTypeRef.current = prev.type;
    setCallType(prev.type);
    toast.error(tr("Your contact's app could not switch to video. The voice call goes on."));
  };
  const releaseCameraRef = useRef<() => void>(() => {});
  releaseCameraRef.current = () => {
    const stream = localStreamRef.current;
    const pc: RTCPeerConnection | undefined = activeConnectionRef.current?.peerConnection;
    if (!stream || !pc || callStateRef.current !== 'active' || upgradeRef.current) return;
    for (const track of stream.getVideoTracks()) {
      const sender = pc.getSenders().find((s) => s.track === track);
      if (!sender) continue; // sent by a connection still being made: stays disabled, as before
      sender.replaceTrack(null).then(() => {
        // Turned on again while it was being released: the same track goes back.
        if (track.enabled) return sender.replaceTrack(track);
        stream.removeTrack(track); track.stop();
      }).catch(() => {});
    }
  };
  const enableCameraRef = useRef<() => Promise<void>>(async () => {});
  enableCameraRef.current = async () => {
    const current = localStreamRef.current;
    if (!current || callStateRef.current !== 'active' || upgradeRef.current) return;
    let track: MediaStreamTrack | undefined;
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: callVideo(activeCamera, dataSaverRef.current) });
      track = cam.getVideoTracks()[0];
    } catch (e: any) {
      toast.error(e?.name === 'NotAllowedError' ? tr("Camera access is blocked. Allow it in your browser settings.") : tr("Could not turn on your camera."));
      return;
    }
    if (!track || !localStreamRef.current || callStateRef.current !== 'active') { try { track?.stop(); } catch {} return; }
    // The camera was turned off in this call: its place in the connection is still there.
    const place = idleVideoSender(activeConnectionRef.current?.peerConnection);
    if (place) {
      try {
        await place.replaceTrack(track);
        if (callStateRef.current !== 'active') { track.stop(); return; }
        const withCamera = new MediaStream([...current.getAudioTracks(), track]);
        setLocalStream(withCamera);
        watchLocalTracksRef.current(withCamera);
        setIsCamOff(false);
        void tuneSenders(activeConnectionRef.current?.peerConnection, { saver: dataSaverRef.current, level: sendLevelRef.current });
        sayMediaStateRef.current();
        return;
      } catch { /* this browser wants a new connection: the way below */ }
    }
    const prevType: 'audio' | 'video' = callTypeRef.current === 'video' ? 'video' : 'audio';
    const next = new MediaStream([...current.getAudioTracks(), track]);
    preUpgradeRef.current = { stream: current, type: prevType, track };
    setLocalStream(next);
    setIsCamOff(false);
    callTypeRef.current = 'video';
    setCallType('video');
    const conn = dialResumeRef.current('upgrade');
    if (!conn) { undoUpgradeRef.current(); return; }
    upgradeRef.current = conn;
  };

  // ─── toggleVoiceIsolation ────────────────────────────────────────────────────────
  // One change of device at a time: a second tap while the first is on its way would open two.
  const deviceBusyRef = useRef(false);
  const toggleVoiceIsolation = useCallback(async () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track || !activeConnectionRef.current || deviceBusyRef.current) return;
    const next = !voiceIsolation;
    deviceBusyRef.current = true;
    try {
      await putLocalTrackRef.current(track, await setNoiseSuppression(navigator.mediaDevices, track, next));
      setVoiceIsolation(next);
    } catch {
      toast.error(tr("Could not change noise suppression"));
    } finally { deviceBusyRef.current = false; }
  }, [voiceIsolation]);

  // ─── toggleDataSaver ──────────────────────────────────────────────────────────
  const toggleDataSaver = useCallback(async () => {
    if (!localStreamRef.current || !activeConnectionRef.current || callTypeRef.current !== 'video' || deviceBusyRef.current) return;
    const nextSaver = !dataSaver;
    // Camera off: there is no picture to change, and opening it here would leave it on. The choice is kept
    // for when it is turned on.
    const track = localStreamRef.current.getVideoTracks()[0];
    if (!track) { setDataSaver(nextSaver); return; }
    deviceBusyRef.current = true;
    try {
      await putLocalTrackRef.current(track, await setDataSaverOn(navigator.mediaDevices, track, activeCamera, nextSaver));
      // The bitrate cap follows the camera: 0.5 Mbps in data saver, 2.5 Mbps (HD) otherwise.
      void tuneSenders(activeConnectionRef.current?.peerConnection, { saver: nextSaver, level: sendLevelRef.current });
      setDataSaver(nextSaver);
    } catch {
      toast.error(tr("Could not change data saver"));
    } finally { deviceBusyRef.current = false; }
  }, [dataSaver, activeCamera]);

  // ─── Turning the camera around ──────────────────────────────────────────────
  const switchCamera = async () => {
    const old = localStreamRef.current?.getVideoTracks()[0];
    if (!old || !activeConnectionRef.current || deviceBusyRef.current) return;
    deviceBusyRef.current = true;
    setCameraTurning(true);
    try {
      const { track, facing, turned } = await turnCamera(navigator.mediaDevices, old, activeCamera, dataSaverRef.current);
      if (!track) throw new Error('No camera opens');
      await putLocalTrackRef.current(old, track);
      setActiveCamera(facing);
      if (!turned) toast.error(tr("Could not switch camera"));
    } catch {
      // The first camera was let go: without another one, the same as a camera that stopped.
      if (callStateRef.current !== 'idle') cameraStoppedRef.current(old);
    } finally { deviceBusyRef.current = false; setCameraTurning(false); }
  };

  // Screen sharing, as in Telegram and WhatsApp, in voice and video calls: the screen goes as a
  // second connection to the person we are in a call with; the camera and the voice carry on.
  const canShareScreen = typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof (navigator.mediaDevices as any).getDisplayMedia === 'function';
  const toggleScreenShare = async () => {
    if (screenOutRef.current) { stopScreenShareRef.current(); return; }
    const main = activeConnectionRef.current;
    const livePeer = peerInstanceRef.current;
    if (!canShareScreen) {
      // iPhone and iPad browsers, and Chrome on most Android phones, give web pages no way to capture
      // the screen (no getDisplayMedia). Said plainly instead of a button that does nothing.
      toast.error(tr("This browser cannot share your screen. Share it from Ledger Chat on a computer (Chrome, Edge, Firefox or Safari)."), { duration: 7000 });
      return;
    }
    if (!main || !livePeer || livePeer.destroyed || (callStateRef.current !== 'active' && callStateRef.current !== 'connecting')) {
      toast.error(tr("Wait until the call is connected, then share your screen."));
      return;
    }
    let stream: MediaStream | null = null;
    try {
      // The plainest request every browser accepts (Safari rejects some constraint shapes, and a
      // second try would no longer count as the tap that allows it). The frame rate is set after.
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error('No screen track');
      // The state may have changed while the picker was open (TypeScript narrowed it above).
      if (!activeConnectionRef.current || (callStateRef.current as string) === 'idle') {
        // The call ended while the picker was open.
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      track.applyConstraints?.({ frameRate: { max: 30 } }).catch(() => {});
      // Text and code stay sharp: the encoder favours detail over motion.
      try { (track as any).contentHint = 'detail'; } catch {}
      const conn = livePeer.call(activeConnectionRef.current?.peer || main.peer, stream, { metadata: { kind: 'screen' }, ...callSeal.sdp() });
      if (!conn) throw new Error('No connection');
      if (callSeal.current.current) callSeal.current.current.wire(conn, { screen: true }); else callSeal.dress(conn, true);
      screenOutRef.current = { conn, stream };
      // "Stop sharing" in the browser's own bar ends it too.
      track.onended = () => { if (screenOutRef.current?.conn === conn) stopScreenShareRef.current(); };
      const ended = () => { if (screenOutRef.current?.conn === conn) stopScreenShareRef.current(); };
      conn.on('close', ended);
      conn.on('error', ended);
      const pc: RTCPeerConnection | undefined = conn.peerConnection;
      pc?.addEventListener?.('connectionstatechange', () => {
        if (pc.connectionState === 'connected') void tuneSenders(pc as any, { screen: true });
      });
      setIsScreenSharing(true);
    } catch (e: any) {
      try { stream?.getTracks().forEach(t => t.stop()); } catch {}
      screenOutRef.current = null;
      setIsScreenSharing(false);
      const msg = String(e?.message || '');
      if (e?.name === 'NotAllowedError' && /system|permission denied by system/i.test(msg)) {
        // macOS: the browser itself has no Screen Recording permission.
        toast.error(tr("Your computer is not letting this browser share the screen. On a Mac: System Settings, Privacy & Security, Screen & System Audio Recording, then turn on your browser and reopen it."), { duration: 9000 });
      } else if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') {
        // The person closed the picker: nothing to say.
      } else if (e?.name === 'NotReadableError') {
        toast.error(tr("The screen could not be captured. Close other apps that are recording the screen, then try again."), { duration: 6000 });
      } else if (e?.name === 'InvalidAccessError' || e?.name === 'InvalidStateError') {
        toast.error(tr("Tap Share screen again: the browser needs it to come straight from a tap."));
      } else {
        toast.error(tr("Could not share your screen. Please try again."));
      }
      console.warn('[Call] Screen share failed:', e?.name, msg);
    }
  };

  //  Voice Recording: Hold-to-Record 
  const startRecording = useCallback(async () => {
    if (isRecording) return;
    try {
      let stream: MediaStream;
      try {
        // [iOS FIX] Safari requires explicit constraint hints to enable microphone.
        // echoCancellation and noiseSuppression are critical for call quality on iPhone.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 44100,
            channelCount: 1,
          }
        });
      } catch (initialErr) {
        console.warn('[Voice] Initial getUserMedia failed, trying fallback...', initialErr);
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      // One rule for every browser (lib/chat/recording.ts): AAC/MP4 first, which
      // plays everywhere including older iOS, then Opus/WebM, then plain MP4.
      const mimeType = pickRecordingMimeType(MediaRecorder.isTypeSupported?.bind(MediaRecorder));

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        // Stop all tracks to release mic
        stream.getTracks().forEach(t => t.stop());
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        setIsRecording(false);

        // Check if user cancelled
        if (isRecordingCancelledRef.current) {
          isRecordingCancelledRef.current = false;
          setRecordingSeconds(0);
          audioChunksRef.current = [];
          return;
        }

        if (audioChunksRef.current.length === 0) return;

        // The recorder reports what it actually produced (iOS records audio/mp4 even unasked).
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || mimeType || 'audio/mp4' });
        if (blob.size < 400) {
            console.warn('[Voice] Recording too short, ignoring.');
            setRecordingSeconds(0);
            return;
        }

        try {
          // [VOICE] Encrypted on this device before anything leaves it
          // (lib/chat/send-attachment.ts): only ciphertext goes to
          // /api/chat/attachments, and the XMTP message carries the URL, digest
          // and key. This replaced uploading the plaintext recording, which the
          // server echoed back as a base64 data URL inside the XMTP message, so
          // the server heard every voice note and the size limit did not change.
          // The recorder's own mimeType is used: iOS records audio/mp4 even when
          // no type was requested.
          const recordedType = (blob.type || 'audio/mp4').split(';')[0];
          const ext = extensionForRecording(recordedType);
          const voiceBlob = new Blob(audioChunksRef.current, { type: recordedType });
          const { message: audioMsg } = await prepareAttachmentMessage(voiceBlob, {
            filename: `voice_${Date.now()}.${ext}`,
            mimeType: recordedType,
            isVoiceNote: true,
          });
          if (executeSendRef.current) {
            await executeSendRef.current(audioMsg);
          } else {
            toast.error(tr("Open a conversation first"));
          }
        } catch (error) {
          console.error('[Voice] Audio send failed:', error instanceof Error ? error.message : error);
          toast.error(error instanceof AttachmentError ? error.message : tr("Could not send the voice message"));
        }

        setRecordingSeconds(0);
      };

      recorder.start(100); // collect chunks every 100ms
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      isRecordingCancelledRef.current = false; // Reset cancellation flag
      recordingTimerRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    } catch (err) {
      console.warn('[Voice] Microphone access denied or unavailable:', err);
      // Design 085: refused by the browser → the sheet that says where to allow it.
      if ((err as any)?.name === 'NotAllowedError' || (err as any)?.name === 'PermissionDeniedError') setPermissionAsk({ kind: 'voice' });
      else toast.error(tr("Microphone access is blocked or unavailable. Check browser settings."));
    }
  // [BUG FIX] Added 'address' to dependency array — was causing stale closure where
  // audio messages were sent with null/undefined address after wallet reconnect
  }, [isRecording, activePeer, client, address]);

  const stopRecording = useCallback(() => {
    if (!isRecording || !mediaRecorderRef.current) return;
    try { mediaRecorderRef.current.stop(); } catch {}
    if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
  }, [isRecording]);

  const cancelRecording = useCallback(() => {
    if (!isRecording || !mediaRecorderRef.current) return;
    isRecordingCancelledRef.current = true;
    try { mediaRecorderRef.current.stop(); } catch {}
    if (recordingTimerRef.current) { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
  }, [isRecording]);

  // A voice note belongs to the chat it was recorded in. Opening another chat
  // while recording discards it, so it can never be sent to the wrong person.
  const recordingPeerRef = useRef<string | null>(null);
  useEffect(() => {
    if (isRecording) {
      if (recordingPeerRef.current === null) recordingPeerRef.current = activePeer;
      else if (recordingPeerRef.current !== activePeer) {
        cancelRecording();
        toast.info(tr("Voice message discarded: you opened another chat."));
      }
    } else {
      recordingPeerRef.current = null;
    }
  }, [isRecording, activePeer, cancelRecording]);

  // Draft Loading on Peer Switch
  useEffect(() => {
    if (activePeer && address) {
      const draftKey = `ledger_draft_${address.toLowerCase()}_${activePeer.toLowerCase()}`;
      const saved = idleStorage.read(draftKey);
      if (saved) {
          try {
              setInputText(decodeURIComponent(atob(saved)));
          } catch {
              setInputText('');
          }
      } else {
          setInputText('');
      }
    }
  }, [activePeer, address]);

  const loadConversations = useCallback(async () => {
    try {
      let merged: ConversationMeta[] = [];
      const stored = idleStorage.read(`ledger_chat_history_${address}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        // A list saved with one line per duplicate DM (before 18 Dec 2026) is read back as one line per person.
        if (parsed.conversations) merged = uniqueChats(parsed.conversations as ConversationMeta[]);
      }

      // Paint cached conversations immediately on first frame while server sync runs in parallel.
      if (merged.length > 0) {
        const quick = merged
          .filter(c => !blockedPeersRef.current.has((c.peerAddress || '').toLowerCase()))
          .map(c => previewAfterClear(c, clearedAtMs(c.peerAddress, [effectiveAddress, address])))
          .filter(c => !hiddenAfterDelete(c, deletedAtMs(c.peerAddress, [effectiveAddress, address])))
          .sort((a, b) => compareChats(a, b));
        setConversations(quick);
      }
      
      // Sync from server (contacts + pending offline messages in parallel)
      if (address) {
        const authHeader = { 'x-web3-address': address };
        try {
          const [res, pRes] = await Promise.all([
            fetch(`/api/chat/contacts?address=${address}`, { headers: authHeader, cache: 'no-store' }),
            fetch(`/api/chat/queue?address=${encodeURIComponent(address)}`, {
              headers: authHeader,
              credentials: 'include',
              cache: 'no-store',
            }),
          ]);
          if (res.ok) {
            const data = await res.json();
            if (data.peers && Array.isArray(data.peers)) {
               const serverPeers = data.peers as string[];
               serverPeers.forEach(peer => {
                 const pLower = peer.toLowerCase();
                 // A peer deleted locally or on another device must not come back from the server contact list.
                 if (deletedAtMs(pLower, [address.toLowerCase(), address]) > 0 || Number(getDeviceStore(address)?.get(`deleted:${pLower}`) || 0) > 0) return;
                 if (!merged.find(c => c.peerAddress.toLowerCase() === pLower)) {
                   // No message known yet: no time. "Now" put every such contact at the top of the
                   // list on each load, above real conversations.
                   merged.push({ peerAddress: peer, lastMessage: '' });
                 }
               });
            }
          }
          
          // Process any offline queued messages in parallel response
          if (pRes.ok) {
             const pData = await pRes.json();
             if (pData.messages && Array.isArray(pData.messages) && pData.messages.length > 0) {
                 const { chatDB } = await import('@/lib/chat/indexeddb');
                 // A13: what was stored here is confirmed to the server afterwards, so the queue is not
                 // read again on every load (and never confirmed before it is stored).
                 const storedIds: string[] = [];
                 for (const p of pData.messages) {
                     const peer = (p.sender?.toLowerCase() === address.toLowerCase() ? p.recipient : p.sender)?.toLowerCase();
                     if (!peer || blockedPeersRef.current.has(peer)) continue;
                     const ts = p.createdAt ? new Date(p.createdAt).getTime() : Date.now();
                     // Cleared or deleted here: it must not come back into the thread or the list line.
                     if (p.id && isHidden(peer, String(p.id))) continue;
                     const peerDelAt = deletedAtMs(peer, [effectiveAddress, address]);
                     const qVerdict = decideIncoming({
                       blocked: false, msgMs: ts, deletedAt: peerDelAt,
                       cutMs: Math.max(peerDelAt, clearedAtMs(peer, [effectiveAddress, address])),
                       preDelete: isPreDeleteId(peer, p.id, [effectiveAddress, address]),
                       rescued: !!(p.id && isRescuedMessage(peer, String(p.id), [effectiveAddress, address])),
                     });
                     if (qVerdict === 'suppress' || qVerdict === 'drop') continue;
                     if (qVerdict === 'revive') reviveDeletedChat(peer, [effectiveAddress, address], announceRevive);
                     const at = merged.findIndex(c => c.peerAddress.toLowerCase() === peer);
                     if (at < 0) {
                         merged.push({ peerAddress: peer, lastMessage: clipPreview(lastMessageOf(p.content), 80), lastAt: new Date(ts) });
                     } else if (!merged[at].lastAt || new Date(ts) > new Date(merged[at].lastAt as Date)) {
                         // A35: a new object; the cached line is already in React state and is never changed in place.
                         merged[at] = { ...merged[at], lastMessage: clipPreview(lastMessageOf(p.content), 80), lastAt: new Date(ts) };
                     }

                     const offlineMsg = {
                       id: queueMessageId(p), // A14: stable, never random
                       senderInboxId: '',
                       senderAddress: p.sender.toLowerCase(),
                       content: p.content,
                       // A12: milliseconds, like every other message (nanoseconds put these after all others).
                       sentAtNs: ts,
                       conversationId: `dm-${peer}`,
                       status: 'delivered' as const,
                       fromPeer: p.sender.toLowerCase() !== address.toLowerCase(),
                       // Came from the server queue, not XMTP: not end to end encrypted.
                       viaServer: true,
                     };

                     const saved = await chatDB.saveMessage(address, peer, offlineMsg).then(() => true, () => false);
                     if (saved && typeof p.id === 'string' && p.id) storedIds.push(p.id);
                     await chatDB.saveConversation({
                       peerAddress: peer,
                       lastAt: ts,
                       lastMessage: lastMessageOf(p.content),
                     }).catch(() => {});

                     // If active chat is currently open with this peer, inject immediately
                     if (activePeerRef.current?.toLowerCase() === peer) {
                       setMessages(prev => {
                         if (prev.some(m => m.id === offlineMsg.id)) return prev;
                         return [...prev, offlineMsg].sort((a, b) => a.sentAtNs - b.sentAtNs);
                       });
                     }
                 }
                 if (storedIds.length) {
                   fetch('/api/chat/queue', {
                     method: 'DELETE',
                     credentials: 'include',
                     headers: { 'Content-Type': 'application/json' },
                     body: JSON.stringify({ ids: storedIds }),
                   }).catch(() => {});
                 }
             }
          }

          merged = merged
            .filter(c => !blockedPeersRef.current.has((c.peerAddress || '').toLowerCase()))
            .map(c => previewAfterClear(c, clearedAtMs(c.peerAddress, [effectiveAddress, address])))
            .filter(c => !hiddenAfterDelete(c, deletedAtMs(c.peerAddress, [effectiveAddress, address])));
          if (merged.length > 0) {
            idleStorage.set(`ledger_chat_history_${address}`, () => JSON.stringify({ conversations: merged.map((c: any) => (c.lastMessage ? { ...c, lastMessage: lastMessageOf(c.lastMessage) } : c)) }));
          }
        } catch (e) {
          console.error('[Ledger Chat] Failed to sync contacts/pending from server', e);
        }
      }
      
      merged = orderChats(uniqueChats(merged));

      setConversations(merged);
    } catch (e) {
      // A30: a list that could not load is said in the diagnostics, not swallowed.
      console.warn('[Ledger Chat] chat list could not load', e);
      diag('chat_list_load_failed', { reason: String((e as Error)?.message ?? e).slice(0, 80) });
    }
  }, [address, effectiveAddress]);

  // getDeterministicSeed removed as it produces invalid XMTP signatures.
  // The XMTP SDK automatically caches session keys in IndexedDB.

  // Initialize REAL XMTP Network
  const initClient = useCallback(async () => {
    if (!address) return;
    if (initInFlight.current) return;
    initInFlight.current = true;
    setIsInitializing(true);
    setInitError('');

    let attempts = 0;
    const maxAttempts = 2; // Extra attempt for post-revocation retry

    // [XMTP-FIX] Define wagmiSigner OUTSIDE the try-block so the catch handler
    // can access it when triggering automatic installation revocation.
    const wagmiSigner = {
      getAddress: async () => address as string,
      // Where a smart contract wallet is looked for first (lib/xmtp/wallet-kind.ts).
      getChainId: () => (connector ? (walletChainId as number | undefined) : undefined),
      signMessage: async (msg: string | Uint8Array) => {
        // A computer linked by QR has no wallet: its phone signs, after the person approves there
        // (lib/link/channel.ts). XMTP asks this once, to register this computer's installation.
        const linked = !connector && address ? getSelfLink(address) : null;
        if (linked) {
          const text = typeof msg === 'string' ? msg : new TextDecoder().decode(msg as Uint8Array);
          setIsWaitingForSignature(true);
          try {
            toast.message(tr("Approve on your phone"), { description: tr("Open Ledger Chat on your phone and tap Approve. If your account uses a wallet, accept the signature request in your wallet app and come back to Ledger Chat."), duration: 20_000 });
            return await remoteSign({ kind: 'xmtp', message: text }, { wallet: address });
          } catch (e: any) {
            if (e instanceof RemoteSignError) throw Object.assign(new Error(remoteSignText(e.message)), { name: 'RemoteSignError' });
            throw e;
          } finally {
            setIsWaitingForSignature(false);
          }
        }
        // G8 passkey account (lib/g8/passkeyAccount.ts): no wallet; one biometric check signs.
        if (!connector && address && isPasskeySession(address)) {
          setIsWaitingForSignature(true);
          try { return await signWithPasskey(address, msg); } finally { setIsWaitingForSignature(false); }
        }
        if (isLocalSystemWallet) {
            const wallet = await useWalletStore.getState().getConnectedWallet();
            if (wallet) {
                return await wallet.signMessage(msg);
            }
        }
        try {
          {
            const text = typeof msg === 'string' ? msg : new TextDecoder().decode(msg as Uint8Array);
            // Shown only when it is readable text; a binary challenge is described, not printed.
            setUnlockText(/^[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]{1,4000}$/.test(text) ? text : null);
          }
          let finalMsg = msg;
          if (typeof msg !== 'string') {
              const hex = Array.from(msg as Uint8Array).map((b: number) => b.toString(16).padStart(2, '0')).join('');
              finalMsg = ('0x' + hex) as any;
          }
          // On a phone over WalletConnect the wallet must be opened from a tap, after the request has
          // reached the relay; WalletConnect's own open (outside a tap) races the publish on iPhone and is
          // blocked on Android Chrome. Same flow as sign-in (lib/auth/wc-sign-request.ts, ConnectPage).
          const phone = typeof window !== 'undefined' && !(window as any).ethereum && (/Android/i.test(navigator.userAgent || '') || isIOSBrowser());
          let provider: any = null;
          if (phone) { try { provider = await connector?.getProvider?.(); } catch { provider = null; } }
          for (let attempt = 0; ; attempt++) {
            let held: { release: () => void; href: string | null } | null = null;
            let stop: (() => void) | null = null;
            let wentHidden = false;
            const onHidden = () => { if (document.visibilityState === 'hidden') wentHidden = true; };
            if (phone && provider) {
              if (isIOSBrowser()) held = holdWalletConnectAutoOpen(provider) as any;
              const peer = peerWalletLinks(provider);
              const bases = [held?.href, peer.native, detectConnectedMobileWallet(connector?.name).deepLink, peer.universal];
              setSignLink(null);
              stop = watchSentSignRequest(provider, (req) => setSignLink(signRequestLink(bases, req) ?? undefined));
              if (!stop) setSignLink(undefined);
              document.addEventListener('visibilitychange', onHidden);
            }
            setIsWaitingForSignature(true);
            try {
              return await signMessageAsync({ message: finalMsg as any });
            } catch (e) {
              // Sent once more only if the wallet cannot have shown it: the relay never took it and
              // the person never left the page.
              if (attempt === 0 && phone && relayDidNotTakeRequest(e) && !wentHidden) {
                await new Promise((res) => setTimeout(res, 1500));
                continue;
              }
              throw e;
            } finally {
              stop?.(); held?.release();
              document.removeEventListener('visibilitychange', onHidden);
              setSignLink(undefined);
              setIsWaitingForSignature(false);
            }
          }
        } catch (sigErr: any) { setIsWaitingForSignature(false);
          const msg = sigErr?.message || '';
          if (msg.includes('connector') || msg.includes('not connected') || msg.includes('No connector') || msg.includes('signMessage')) {
              const hasVault = typeof window !== 'undefined' && !!localStorage.getItem('system_vault');
              if (isSystemHandshake && !hasVault) {
                console.warn('[Ledger Chat:Mobile] Signature requested on linked session without Vault.');
              }
              throw new Error('No active wallet connection detected. Please ensure your wallet app is open and connected to this terminal.');
          }
          throw sigErr;
        }
      }
    };

    while (attempts < maxAttempts) {
      try {
        if (attempts > 0) await new Promise(resolve => setTimeout(resolve, 2000 * Math.pow(1.5, attempts)));

        //  Step 1: Use standard wagmi signer (defined above, outside try)

        //  Step 2: Initialize XMTP client + load cached/server conversations in parallel
        // Messages not yet confirmed by the network are published again when the connection
        // returns or the page comes back (Safari restores tabs without reloading them).
        installPublishFlushListeners();
        const convPromise = attempts === 0 ? loadConversations() : Promise.resolve();
        const realClient = await getXMTPClient(wagmiSigner);
        setClient(realClient);
        if (typeof window !== 'undefined') (window as any)._active_ledger_client = { address };
        
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem('ledger_xmtp_initialized', 'true');
            // [ATOMIC INDEXING] Log session event (once per session)
            const chatLogKey = `provenance_chat_${address}_${new Date().toDateString()}`;
            if (!localStorage.getItem(chatLogKey)) {
                localStorage.setItem(chatLogKey, '1');
                fetch('/api/provenance/log', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ type: 'LEDGER_CHAT_SYNC', details: { address } })
                }).catch(() => {});
            }
        }
        await convPromise;
        
        // Sync Offline Queue and inject into local stream
        try {
            await syncOfflineQueue(realClient, address);
        } catch (e) {
            console.error('[LedgerChatV2] Offline queue sync failed', e);
        }

        setIsInitializing(false);
        initInFlight.current = false;
        return; // Success
      } catch (err: any) {
        attempts++;
        const errorMsg = err?.message || '';
        // "…on your phone" / "Your phone…": a linked computer's request was declined or timed out (lib/link/channel.ts).
        const isReject = err?.code === 4001 || errorMsg.toLowerCase().includes('reject') || errorMsg.toLowerCase().includes('deny')
          || err?.name === 'RemoteSignError' || passkeyClosed(err);

        // Another window holds the messages: said once, and tried again by itself (the effect below).
        if (err?.name === 'XmtpDbBusyError') {
          // Not another window: this device could not put its own copy in order yet. After a few times, a way out.
          if (err.unfinished) setMendTries((n) => n + 1);
          setInitError(tr(err.unfinished ? INIT_ERROR.notMended : INIT_ERROR.openElsewhere));
          setIsInitializing(false);
          initInFlight.current = false;
          return;
        }

        // Immediately stop retrying if user actively rejected the prompt
        if (isReject) {
          setInitError(tr(err?.name === 'RemoteSignError' ? errorMsg : passkeyClosed(err) ? INIT_ERROR.passkeyClosed : INIT_ERROR.signatureDeclined));
          setIsInitializing(false);
          initInFlight.current = false;
          return;
        }

        // Signed already (err.afterSignature): the person decides whether to sign again, not this loop.
        if (attempts >= maxAttempts || err?.afterSignature || errorMsg.includes('XMTP_LIMIT_REACHED')) {
          console.error('[Ledger Chat] Init Error:', err);
          
          if (errorMsg.includes('XMTP_LIMIT_REACHED')) {
            const parts = errorMsg.split(':');
            const inboxId = parts.length > 1 ? parts[1] : null;
            if (inboxId && attempts < maxAttempts) {
               try {
                  console.log('Freeing XMTP device slots (oldest installations) for', inboxId);
                  const revoked = await revokeXMTPInstallations(wagmiSigner, inboxId);
                  if (revoked > 0) toast(tr("Signed out {revoked} old device{value}. Your recent devices stay signed in.", { revoked, value: revoked === 1 ? '' : 's' }));
                  continue; // Retry initialization
               } catch (revokeErr) {
                  console.error('Revocation failed', revokeErr);
                  setInitError(tr(INIT_ERROR.limitRevokeFailed));
               }
            } else {
               setInitError(tr(INIT_ERROR.limitFull));
            }
          } else if (err?.name === 'ChunkLoadError' || errorMsg.includes('Loading chunk')) {
            setInitError(tr(INIT_ERROR.moduleFailed));
          } else if (errorMsg.includes('No active wallet') || errorMsg.includes('connector') || errorMsg.includes('signMessage') || errorMsg.toLowerCase().includes('unknown signer')) {
            if (isSystemHandshake) {
               setInitError(tr(INIT_ERROR.notSynced));
            } else {
               setInitError(tr(INIT_ERROR.walletLost));
            }
          } else if (errorMsg.includes('WASM') || errorMsg.includes('wasm')) {
            setInitError(tr(INIT_ERROR.engineBlocked));
          } else {
            setInitError(tr(engineErrorText(errorMsg)));
          }
          setIsInitializing(false);
          initInFlight.current = false;
        } else {
          console.warn(`[Ledger Chat] Init attempt ${attempts} failed due to inactivity/network timeout, retrying...`, err);
        }
      }
    }
  }, [address, isMobile, signMessageAsync, isSystemHandshake, loadConversations, isLocalSystemWallet, connector]);

  useEffect(() => {
    // Aggressive Auto-Init: Trigger for all connected users including mobile.
    // Skip email users — they don't have a wallet signer for XMTP.
    if (isConnected && address && !isEmailUser && !client && !initInFlight.current && !initError) {
      initClient();
      // [SAFETY TIMEOUT] 45 s of start-up work without an answer (not counting time waiting for a
      // signature) resets the state to unblock the UI.
      let busyMs = 0;
      const safetyTimer = setInterval(() => {
        if (!initInFlight.current) { clearInterval(safetyTimer); return; }
        if (waitingSigRef.current) return;
        busyMs += 1_000;
        if (busyMs >= 45_000) {
          clearInterval(safetyTimer);
          console.warn('[LedgerChat] Init safety timeout reached - resetting state');
          setIsInitializing(false);
          initInFlight.current = false;
          setInitError(tr("Connection timed out. Please tap \"Enter Ledger Chat\" to retry."));
        }
      }, 1_000);
      return () => clearInterval(safetyTimer);
    }
  }, [isConnected, address, isEmailUser, client, initError, initClient, forceAutoInit]);

  // The other window may close at any moment: this one takes over without a tap.
  useEffect(() => {
    if (!initError || !['busy', 'mending'].includes(initErrorKind(initError, tr))) return;
    if (holdRetry) return;
    const t = setTimeout(() => setInitError(''), initErrorKind(initError, tr) === 'mending' ? 12_000 : 3_000);
    return () => clearTimeout(t);
  }, [initError, tr, holdRetry]);

  // Wallet came back (AppKit reconnect, extension unlocked): clear a wallet error once so the auto-init effect retries.
  // Keyed on the connector, so a failing signer cannot loop.
  const connectorUid = connector?.uid;
  useEffect(() => {
    if (!connectorUid || !initError || initErrorKind(initError, tr) !== 'wallet') return;
    setInitError('');
  }, [connectorUid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync contacts to backend debounced
  const contactsSyncedRef = useRef('');
  const contactsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistToLocal = useCallback((arr: ConversationMeta[]) => {
    if (!address) return;
    // A36: the same owners as everywhere else (a clear or delete made under the effective account came back from storage).
    const owners = [effectiveAddress, address];
    const stored = uniqueChats(arr).map((c) => previewAfterClear(c, clearedAtMs(c.peerAddress, owners))).filter((c) => !hiddenAfterDelete(c, deletedAtMs(c.peerAddress, owners)));
    // Off the main thread's critical path: queued, serialized once per idle flush (lib/perf/idle-storage.ts).
    idleStorage.set(`ledger_chat_history_${address}`, () => JSON.stringify({ conversations: stored.map((c) => (c.lastMessage ? { ...c, lastMessage: lastMessageOf(c.lastMessage) } : c)) }));
    
    // Backup of the contact list to the server, debounced: this runs on every new message and
    // used to post the whole list (up to 200 rows written) each time. Now at most once every 5 s,
    // and only when the set of peers changed since the last successful post.
    const peers = Array.from(new Set(stored.map((c) => (c.peerAddress || '').toLowerCase()).filter(Boolean))).sort();
    const key = `${address.toLowerCase()}|${peers.join(',')}`;
    if (key === contactsSyncedRef.current) return;
    if (contactsTimerRef.current) clearTimeout(contactsTimerRef.current);
    contactsTimerRef.current = setTimeout(() => {
      contactsTimerRef.current = null;
      fetch('/api/chat/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-web3-address': address },
        body: JSON.stringify({ address, peers }),
      })
        .then((r) => { if (r.ok) contactsSyncedRef.current = key; })
        .catch(() => {});
    }, 5_000);
  }, [address, effectiveAddress]);

  // Load messages when active peer changes (handled by loadConversations but filtered in render)
  useEffect(() => {
    if (!client || !activePeer) return;
    // Local storage doesn't need to re-fetch on every peer change since we hold all messages in state
    // but we can set the activePeerDmIdRef so the UI logic works
    activePeerDmIdRef.current = `dm-${activePeer.toLowerCase()}`;
    peerToConvId.current.set(activePeer.toLowerCase(), activePeerDmIdRef.current);
    convIdToPeer.current.set(activePeerDmIdRef.current, activePeer);
    // Reset native XMTP dm id AND peer inboxId — will be resolved by fetchHistorical
    activeXmtpDmIdRef.current = null;
    activePeerInboxIdRef.current = '';
  }, [client, activePeer]);

  //  Global XMTP Stream 
  useEffect(() => {
    if (!client || !address) return;
    
    let cancelled = false;
    const selfInboxId = (client as any).inboxId ?? '';

    // An offer that should ring here: from the live stream, or found by the poll when this tab opened
    // while the other person was still calling (they rang for up to 45 s while Ledger Chat was closed).
    // One function, so both paths ring the same way and the same offer never rings twice.
    const ringForOffer = (content: string, msgConvPeer: string, sentAtNs: number, msgId: string | undefined) => {
      // L27: one reader for every shape of offer; a malformed one (unknown media word, a peer id
      // PeerJS never issues) never rings and its id is never dialled (lib/calls/signals.ts).
      const offer = parseCallSignal(content);
      if (!offer || offer.type !== 'offer' || !offer.peerId) return;
      callSeal.noteOffer(String(msgConvPeer || ''), offer, sentAtNs);
      sealLateRef.current(String(msgConvPeer || '').toLowerCase());
      const callerPeerId = offer.peerId;
      const offerCallType: 'audio'|'video' = offer.kind === 'video' ? 'video' : 'audio';
      // B05: the caller's PeerJS id is taken only below, once this offer is the call that rings.
      // Written here, before any check, an offer from someone else redirected the call in progress.

      const callAge = signalAgeMs(offer, sentAtNs, Date.now());
      // The two devices' clocks can differ by seconds or more: an offer stamped slightly in the
      // future is still fresh. (callAge >= 0 dropped every call from a caller whose clock was
      // ahead, and the call then rang only through PeerJS, attached to the open chat.)
      const isFreshCall = isFreshOffer(callAge);
      const offerId = offer.callId ? `call:${offer.callId}` : (msgId || `${callerPeerId}-${sentAtNs}`);

      // Prevent historical replay and duplicate ringing storms
      if (!isFreshCall || processedCallOfferIds.current.has(offerId)) {
        return;
      }
      processedCallOfferIds.current.add(offerId);
      // It rang straight from the other device, and that call is already over: its message does not ring again.
      if (endedCallsRef.current.offerIsOver({ peer: String(msgConvPeer || ''), callId: offer.callId, now: Date.now() })) return;
      
      if (offer.callId && callStateRef.current !== 'idle' && isCallerRef.current && callPeerAddrRef.current?.toLowerCase() === String(msgConvPeer || '').toLowerCase()) callAliasRef.current = offer.callId; // both called at once
      // The offer of a call that was answered before it came, or that waits while we talk to someone else: it has come, and none is owed.
      const isOf = (peer: string | null | undefined, id: string) => peer?.toLowerCase() === String(msgConvPeer || '').toLowerCase() && (!offer.callId || offer.callId === id);
      if (callStateRef.current !== 'idle' && callStateRef.current !== 'ringing' && !isCallerRef.current && !offerAtRef.current && isOf(callPeerAddrRef.current, callIdRef.current)) offerAtRef.current = sentAtNs;
      if (waitingCallRef.current && isOf(waitingCallRef.current.call.peer, callIdOf(waitingCallRef.current.connection))) waitingCallRef.current.offerAt = sentAtNs;
      // Already ringing from the PeerJS connection (it can beat XMTP): the signed offer now says
      // who is calling, and replaces the hint.
      if (callStateRef.current === 'ringing' && !isCallerRef.current && /^0x[0-9a-f]{40}$/i.test(String(msgConvPeer))) {
        const caller = String(msgConvPeer).toLowerCase();
        const ringingFor = callPeerAddrRef.current?.toLowerCase() || null;
        // 17 Dec 2026: an offer from someone else does not rename the call that is ringing.
        if (ringingFor && ringingFor !== caller) return;
        // Nor does the offer of another call of theirs: they cancelled, called again, and that one is what rings.
        // A later one is the call to answer; an earlier one is of a call they had cancelled.
        if (callIdRef.current && offer.callId && offer.callId !== callIdRef.current) {
          if (!newerCallRings({ ringingId: callIdRef.current, ringingOfferAt: offerAtRef.current, id: offer.callId, sentAt: sentAtNs })) return;
          endedCallsRef.current.ended({ peer: null, callId: callIdRef.current, directly: false, now: Date.now() });
          if (pendingConnectionRef.current && callIdOf(pendingConnectionRef.current) !== offer.callId) { try { pendingConnectionRef.current.close(); } catch {} pendingConnectionRef.current = null; }
          callTypeRef.current = offerCallType;
          setCallType(offerCallType);
          ringForRef.current(ringWindowMs(callAge));
        }
        // A PeerJS connection without a usable `from` hint rings before anyone is known, so the block
        // list and the G8 shield (checked only with a hint, above in the PeerJS handler) were never
        // consulted: a blocked or held contact could make the phone ring. The signed offer names the
        // caller; if they are blocked or held, the ring stops here, locally, with nothing sent back.
        if (blockedPeersRef.current.has(caller) || g8Hold(caller)) {
          performEndCallRef.current();
          return;
        }
        if (callerPeerId) remotePeerIdRef.current = callerPeerId;
        callBeganAtRef.current = sentAtNs;
        callIdRef.current = offer.callId ?? ''; offerAtRef.current = sentAtNs;
        setCallPeer(caller);
        remotePeerIdRef.current = callerPeerId;
      }
      if (callStateRef.current === 'idle' && busyElsewhere(busyPeersRef.current, msgConvPeer)) {
        return; // another window of this browser already has this call
      }
      if (callStateRef.current === 'idle' && /^0x[0-9a-f]{40}$/i.test(String(msgConvPeer)) && g8Hold(String(msgConvPeer).toLowerCase())) {
        return; // G8 shield: a stranger's call does not ring; it waits in Requests
      }
      if (callStateRef.current === 'idle' && blockedPeersRef.current.has(String(msgConvPeer || '').toLowerCase())) return;
      if (callStateRef.current === 'idle') {
        // The chat that is open stays open while it rings; answering opens the caller's chat.
        if (msgConvPeer && msgConvPeer !== 'unknown' && msgConvPeer.toLowerCase() !== activePeerRef.current?.toLowerCase()) {
          unmarkDeleted(msgConvPeer, [effectiveAddress, address]);
          if (address) { try { setSynced(address.toLowerCase(), { [`deleted:${msgConvPeer.toLowerCase()}`]: null }); } catch {} }
          setConversations(prev => {
            if (!prev.find(c => c.peerAddress.toLowerCase() === msgConvPeer.toLowerCase())) {
              // The chat list says what the chat will show: an incoming call, then missed or answered.
              const newConv = { peerAddress: msgConvPeer, lastMessage: encodeCallEntry({ id: offerId, callerIsMe: false, kind: offerCallType === 'video' ? 'video' : 'audio', status: 'ringing', startedAtMs: Date.now() - Math.max(0, callAge) }), lastAt: new Date() };
              const next = [newConv, ...prev];
              persistToLocal(next);
              return next;
            }
            return prev;
          });
        }
        if (callerPeerId) remotePeerIdRef.current = callerPeerId;
        callBeganAtRef.current = sentAtNs;
        callIdRef.current = offer.callId ?? ''; offerAtRef.current = sentAtNs;
        setCallType(offerCallType);
        callTypeRef.current = offerCallType;
        setCallPeer((msgConvPeer || '').toLowerCase() || null);
        remotePeerIdRef.current = callerPeerId;
        isCallerRef.current = false;
        setCallState('ringing');
        startRingtone();
        notifyIncomingCallRef.current(msgConvPeer, offerCallType);
      
        ringForRef.current(ringWindowMs(callAge)); // never longer than the caller still rings (lib/calls/pending-offer.ts)
      }
    };


    // Seed the persistent ref with already-known conversations
    conversations.forEach(c => knownPeersRef.current.add(c.peerAddress.toLowerCase()));

    
    let syncCount = 0;
    const syncStartedAt = Date.now();
    const syncGlobalOnce = async () => {
      if (cancelled) return;
      const runIndex = syncCount++;
      // The first 3 minutes after the client starts (a new device, or one back after a while): every
      // poll also pulls welcomes and all chats, so chats added by the person's other devices show at once.
      const wantFullSync = forceFullSyncRef.current || runIndex === 0 || runIndex % 3 === 0 || Date.now() - syncStartedAt < 180_000;
      forceFullSyncRef.current = false;
      const isTabVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
      // Device sync runs with full=true on EVERY visible-tab poll so ALL
      // per-chat state (archived, wallpapers, read marks, mute, lock, pins,
      // favourites, drafts, deleted messages, Private Notes, G8, contacts,
      // call history, scheduled, meetings, saved messages, blocks, settings
      // toggles) converge within one poll cycle (~10 s) across all devices.
      if (isTabVisible) {
        syncDeviceSync(true).catch(() => {});
      } else if (wantFullSync) {
        syncDeviceSync(true).catch(() => {});
      }
      if (isTabVisible && effectiveAddress && effectiveAddress !== '0x0') {
        pxeEngine.refresh(effectiveAddress).catch(() => {});
      }
      try {
        if (address) await syncOfflineQueue(client, address);
        if (address) {
          const commGids = await syncCommunitiesMlsMembership(client, address).catch(() => null);
          if (commGids && commGids.size > 0) {
            communityGroupIdsRef.current = commGids;
            saveCachedCommunityGroupIds(address, commGids);
          }
        }
        
        // /api/chat/direct no longer accepts new messages (POST answers 410:
        // direct messages go over MLS only). Its GET can only hand back
        // messages stored before that change, so it is read once per session
        // instead of every few seconds by every open client.
        if (!legacyDirectReadRef.current) try {
          legacyDirectReadRef.current = true;
          const directHeaders: Record<string, string> = {};
          const directRes = await fetch(`/api/chat/direct?since=${directMsgSinceRef.current}`, {
            credentials: 'include',
            headers: directHeaders
          });
          if (directRes.ok) {
            const { messages: directMsgs } = await directRes.json();
            directMsgSinceRef.current = Date.now() - 5000;
            if (directMsgs && directMsgs.length > 0) {
              for (const dm of directMsgs) {
                const dmId = `direct-${dm.id}`;
                if (confirmedMsgIds.current.has(dmId)) continue;
                confirmedMsgIds.current.add(dmId);
                
                const isMeMsg = dm.sender?.toLowerCase() === address?.toLowerCase();
                const peerAddress = isMeMsg ? dm.recipient : dm.sender;
                const peerLower = peerAddress?.toLowerCase() ?? '';
                if (!peerLower || isHidden(peerLower, dmId)) continue;
                const delAtDirect = deletedAtMs(peerLower, [effectiveAddress, address]);
                const dVerdict = decideIncoming({
                  blocked: blockedPeersRef.current.has(peerLower), msgMs: dm.createdAt, deletedAt: delAtDirect,
                  cutMs: Math.max(delAtDirect, clearedAtMs(peerLower, [effectiveAddress, address])),
                  preDelete: isPreDeleteId(peerLower, dmId, [effectiveAddress, address]),
                });
                if (dVerdict === 'drop' || dVerdict === 'suppress') continue;
                if (dVerdict === 'revive') reviveDeletedChat(peerLower, [effectiveAddress, address], announceRevive);
                const activePeerLower = activePeerRef.current?.toLowerCase() ?? '';
                const isFromActivePeer = peerLower === activePeerLower;
                
                const msgObj = {
                  id: dmId,
                  content: dm.content,
                  senderAddress: dm.sender,
                  sentAtNs: dm.createdAt,
                  conversationId: `dm-${peerLower}`,
                  isMe: isMeMsg,
                  status: 'delivered',
                  // Delivered by our server, not XMTP: not end to end encrypted.
                  viaServer: true,
                };
                
                // CRITICAL FIX: Persist fallback DB message to IndexedDB so it survives reloads
                if (typeof chatDB !== 'undefined' && chatDB.saveMessages) {
                  chatDB.saveMessages([msgObj]).catch(() => {});
                  chatDB.saveConversation({ peerAddress: peerAddress, lastAt: dm.createdAt }).catch(() => {});
                }
                
                setConversations(prev => {
                  const existing = prev.find(c => c.peerAddress?.toLowerCase() === peerLower);
                  const newEntry = { peerAddress: peerAddress, lastMessage: lastMessageOf(dm.content), lastAt: new Date(dm.createdAt) };
                  if (existing) {
                    return [newEntry, ...prev.filter(c => c.peerAddress?.toLowerCase() !== peerLower)];
                  }
                  return [newEntry, ...prev];
                });
                
                if (isFromActivePeer) {
                  setMessages(prev => {
                    if (prev.some(m => m.id === dmId)) return prev;
                    return [...prev, msgObj].sort((a, b) => (a.sentAtNs ?? 0) - (b.sentAtNs ?? 0));
                  });
                }
              }
            }
          }
        } catch (directErr) {
          console.warn('[LedgerChat] Direct poll error:', directErr);
        }
        
        // Discover new peers AND revive previously deleted chats when new messages arrive on XMTP.
        // Never resurrect chats from explicitly blocked peers.
        const visibleSet = new Set(conversationsRef.current.map(c => (c.peerAddress || '').toLowerCase()).filter(Boolean));
        // A09: one entry per person, however many DMs exist with them (a call's signals can be split).
        const dmEntries = groupDmEntriesByPeer(await scanDmsForActivity(client, address, {
          visiblePeers: visibleSet,
          blockedPeers: blockedPeersRef.current,
          fullSync: wantFullSync,
        }));

        if (!cancelled && dmEntries.length > 0) {
          const toRevive: Array<{ peerAddress: string; lastMessage: string; lastAt?: Date; unreadCount: number; msgsToSave: any[] }> = [];
          const previewUpdates = new Map<string, { lastMessage: string; lastAt: Date; bumpUnread: boolean; clearUnread: boolean }>();
          // Visible chats whose newest message the stream never delivered: peer -> what we had.
          const missedSince = new Map<string, number>();
          const myInboxId = String((client as any).inboxId ?? '').toLowerCase();

          // Yield to the main thread every ~8 ms of work so taps and typing stay responsive.
          const yieldIfDue = frameBudget(8);
          for (const entry of dmEntries) {
            await yieldIfDue();
            const pLower = entry.peerAddress.toLowerCase();
            if (!pLower || pLower === address?.toLowerCase() || blockedPeersRef.current.has(pLower)) continue;
            if (entry.dmId) convIdToPeer.current.set(entry.dmId, pLower);

            const delAt = deletedAtMs(pLower, [effectiveAddress, address]);
            const clearAt = clearedAtMs(pLower, [effectiveAddress, address]);
            const cutMs = Math.max(delAt, clearAt);

            // Someone called while Ledger Chat was closed and is still ringing: the stream never sees
            // that offer (it only delivers what arrives after it opens), so this poll rings for it,
            // through the same function (lib/calls/pending-offer.ts).
            if (callStateRef.current === 'idle') {
              const recent: any[] = entry.messages?.length ? entry.messages : entry.lastMessage ? [entry.lastMessage] : [];
              const pending = pendingCallOffer(recent.map((m: any) => ({
                id: String(m?.id ?? ''),
                content: contentText(m),
                sentAtMs: toMs(m?.sentAtNs ?? m?.sentAt ?? m?.sent),
                fromPeer: String(m?.senderInboxId ?? '').toLowerCase() !== myInboxId,
              })), Date.now());
              if (pending && pending.sentAtMs > cutMs && !(pending.id && isHidden(pLower, pending.id))) {
                ringForOffer(pending.content, pLower, pending.sentAtMs, pending.id || undefined);
              }
            }

            if (!visibleSet.has(pLower)) {
              const surviving = entry.messages
                .map((m: any) => {
                  const rawContent = contentText(m);
                  let mappedContent = rawContent;
                  let burnAtNs: number | undefined = undefined;
                  const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
                  if (rawContent.startsWith('__BURN_')) {
                    const parts = rawContent.split('__::');
                    if (parts.length >= 2) {
                      const seconds = parseInt(parts[0].replace('__BURN_', ''), 10);
                      mappedContent = parts.slice(1).join('__::');
                      burnAtNs = msgMs + seconds * 1000;
                    }
                  }
                  return { raw: m, rawContent, mappedContent, burnAtNs, msgMs };
                })
                .filter(({ raw, rawContent, burnAtNs, msgMs }) => {
                  if (!raw.id || isHidden(pLower, String(raw.id))) return false;
                  if (burnAtNs && burnAtNs <= Date.now()) return false;
                  if (isSystemSignal(rawContent) && !rawContent.startsWith('__CALL_OFFER__')) return false;
                  return decideIncoming({
                    blocked: false, msgMs, cutMs, deletedAt: delAt,
                    preDelete: isPreDeleteId(pLower, raw.id, [effectiveAddress, address]),
                    rescued: isRescuedMessage(pLower, String(raw.id), [effectiveAddress, address]),
                  }) !== 'suppress';
                });

              if (surviving.length > 0) {
                const latest = surviving[surviving.length - 1];
                if (delAt > 0) reviveDeletedChat(pLower, [effectiveAddress, address], announceRevive);
                if (!g8Hold(pLower)) knownPeersRef.current.add(pLower);

                const mappedMsgs = surviving.map(({ raw, mappedContent, burnAtNs, msgMs }) => createChatMessageRecord({
                  id: raw.id,
                  conversationId: `dm-${pLower}`,
                  senderAddress: String(raw.senderInboxId ?? '').toLowerCase() === myInboxId ? address.toLowerCase() : pLower,
                  senderInboxId: raw.senderInboxId ?? '',
                  content: mappedContent,
                  sentAtNs: msgMs,
                  status: 'delivered',
                  burnAtNs,
                }));
                const nonCallMsgs = mappedMsgs.filter(m => !String(m.content || '').startsWith('__CALL_'));
                if (nonCallMsgs.length > 0) {
                  chatDB.saveMessages(nonCallMsgs).catch(() => {});
                }
                // A call is listed as the line the chat shows for it ("Missed video call", "Outgoing
                // voice call"), from all its signals. It used to be "Incoming call..." for every offer,
                // in English, still there hours after the call had ended or been answered (17 Dec 2026).
                const lastCall = latestCall(entry.messages
                  .map((m: any) => ({ id: String(m?.id ?? ''), content: contentText(m), sentAtMs: toMs(m?.sentAtNs ?? m?.sentAt ?? m?.sent), fromMe: String(m?.senderInboxId ?? '').toLowerCase() === myInboxId, senderInboxId: m?.senderInboxId }))
                  .filter((s: CallSignal) => isCallSignal(s.content) && s.sentAtMs > cutMs && !(s.id && isHidden(pLower, s.id))));
                const texts = surviving.filter(x => !x.rawContent.startsWith('__CALL_'));
                const latestText = texts.length ? texts[texts.length - 1] : null;
                const callFirst = !!lastCall && (!latestText || lastCall.startedAtMs >= latestText.msgMs);
                const latestLabel = callFirst && lastCall
                  ? encodeCallEntry(lastCall)
                  : clipPreview(lastMessageOf((latestText ?? latest).mappedContent), 80);
                const latestMs = callFirst && lastCall ? lastCall.startedAtMs : (latestText ?? latest).msgMs;
                chatDB.saveConversation({ peerAddress: pLower, lastAt: latestMs }).catch(() => {});

                const readTs = address ? Number(getSynced(address, `read:${pLower}`) || 0) : 0;
                // Unread: their message, or a call of theirs nobody answered.
                const isFromPeer = callFirst && lastCall
                  ? !lastCall.callerIsMe && (lastCall.status === 'missed' || lastCall.status === 'ringing')
                  : String((latestText ?? latest).raw.senderInboxId ?? '').toLowerCase() !== myInboxId;
                const isActive = activePeerRef.current?.toLowerCase() === pLower;
                toRevive.push({
                  peerAddress: pLower,
                  lastMessage: latestLabel,
                  lastAt: new Date(latestMs || Date.now()),
                  unreadCount: isFromPeer && !isActive && readTs < latestMs ? 1 : 0,
                  msgsToSave: nonCallMsgs,
                });
              } else if (delAt === 0 && clearAt === 0 && !(entry.messages?.length)) {
                // A brand new XMTP DM with nothing in it yet (opened by the other person). It has no
                // time: it sorts below every chat with a message instead of jumping to the top on each
                // poll (A06). A DM holding only hidden signals (another device's set-up signal, a call
                // signal already shown elsewhere) adds no line at all (A05).
                if (!g8Hold(pLower)) knownPeersRef.current.add(pLower);
                toRevive.push({
                  peerAddress: pLower,
                  lastMessage: '',
                  unreadCount: 0,
                  msgsToSave: [],
                });
              }
            } else if (entry.lastMessage) {
              const m = entry.lastMessage;
              const rawContent = contentText(m);
              if (
                m.id &&
                !isHidden(pLower, String(m.id)) &&
                (!isSystemSignal(rawContent) || rawContent.startsWith('__CALL_OFFER__'))
              ) {
                const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
                const okClear = cutMs === 0 || survivesClear(msgMs, cutMs) || isRescuedMessage(pLower, String(m.id), [effectiveAddress, address]);
                const curConv = conversationsRef.current.find(c => c.peerAddress.toLowerCase() === pLower);
                const curMs = curConv?.lastAt ? new Date(curConv.lastAt).getTime() : 0;
                const prevUpd = previewUpdates.get(pLower);
                if (okClear && msgMs > curMs + 500 && (!prevUpd || msgMs > toMs(prevUpd.lastAt))) {
                  // The live stream missed this message (sleep, reconnect, or sent from our other
                  // device). Its preview is set here; its text is fetched and stored below.
                  if (!missedSince.has(pLower) || curMs < (missedSince.get(pLower) as number)) missedSince.set(pLower, curMs);
                  let mappedContent = rawContent;
                  if (rawContent.startsWith('__BURN_')) {
                    const parts = rawContent.split('__::');
                    if (parts.length >= 2) mappedContent = parts.slice(1).join('__::');
                  }
                  // An offer is a call line ringing or missed by its age (callLog.ts), never "Incoming call..." for good.
                  const offerEntry = rawContent.startsWith('__CALL_OFFER__')
                    ? latestCall([{ id: String(m.id), content: rawContent, sentAtMs: msgMs, fromMe: String(m.senderInboxId ?? '').toLowerCase() === myInboxId, senderInboxId: m.senderInboxId }])
                    : null;
                  const label = offerEntry ? encodeCallEntry(offerEntry) : clipPreview(lastMessageOf(mappedContent), 80);
                  const isFromPeer = String(m.senderInboxId ?? '').toLowerCase() !== myInboxId;
                  const readTs = address ? Number(getSynced(address, `read:${pLower}`) || 0) : 0;
                  const isActive = activePeerRef.current?.toLowerCase() === pLower;
                  const bumpUnread = isFromPeer && !isActive && readTs < msgMs;
                  previewUpdates.set(pLower, {
                    lastMessage: label,
                    lastAt: new Date(msgMs),
                    bumpUnread,
                    clearUnread: !bumpUnread,
                  });
                }
              }
            }
          }

          if (toRevive.length > 0 || previewUpdates.size > 0) {
            setConversations(prev => {
              const prevMap = new Map(prev.map(c => [c.peerAddress.toLowerCase(), c]));
              // One addition per person: every duplicate DM group with them is its own entry here.
              const additions: ConversationMeta[] = [];
              // An empty duplicate DM (no message, no time) never wins over the DM with the messages:
              // uniqueChats keeps the newest line, and an empty one has no time.
              for (const r of uniqueChats(toRevive)) {
                if (!prevMap.has(r.peerAddress)) {
                  additions.push({
                    peerAddress: r.peerAddress,
                    lastMessage: r.lastMessage,
                    lastAt: r.lastAt,
                    unreadCount: r.unreadCount,
                  });
                }
              }
              const updatedExisting = prev.map(c => {
                const p = c.peerAddress.toLowerCase();
                const upd = previewUpdates.get(p);
                if (!upd) return c;
                return {
                  ...c,
                  lastMessage: toMs(upd.lastAt) >= toMs(c.lastAt) ? (upd.lastMessage || c.lastMessage) : c.lastMessage,
                  lastAt: newerLastAt(c.lastAt, upd.lastAt) as Date,
                  unreadCount: upd.bumpUnread ? Math.max(c.unreadCount || 0, 1) : upd.clearUnread ? 0 : c.unreadCount,
                };
              });
              const updated = uniqueChats([...additions, ...updatedExisting]);
              persistToLocal(updated);
              return updated;
            });
          }

          // 28 Nov 2026: messages the stream missed in a visible chat only moved its preview; the
          // text reached the chat when it was opened and read from the network, and the unread
          // state could disagree with it. That is the case of a phone and a computer open on the
          // same account: what one sends often never streams to the other. Store them now (at most
          // eight chats per run; the open chat has its own poll below).
          const activeNow = activePeerRef.current?.toLowerCase() ?? '';
          const nowMs = Date.now();
          for (const [p, sinceMs] of missedSince.entries()) {
            if (p === activeNow) continue;
            const prevSince = pendingMissedRef.current.get(p);
            pendingMissedRef.current.set(p, prevSince !== undefined ? Math.min(prevSince, sinceMs) : sinceMs);
          }
          pendingMissedRef.current.delete(activeNow);
          // Process up to 20 missed-message peers per poll (was 8) so ALL background
          // conversations sync promptly, not just a rotating subset.
          const missedPeers = [...pendingMissedRef.current.entries()]
            .filter(([p]) => p !== activeNow && nowMs - (missedFetchAtRef.current.get(p) ?? 0) > 10_000)
            .sort((a, b) => (missedFetchAtRef.current.get(a[0]) ?? 0) - (missedFetchAtRef.current.get(b[0]) ?? 0))
            .slice(0, 20);
          for (const [peer, sinceMs] of missedPeers) {
            if (cancelled) break;
            missedFetchAtRef.current.set(peer, nowMs);
            try {
              const raw = await recentDmMessagesFull(client, peer, 30);
              const cutMs = clearedAtMs(peer, [effectiveAddress, address]);
              const recs = (raw || [])
                .map((m: any) => ({ m, text: contentText(m), msgMs: toMs(m.sentAtNs ?? m.sentAt ?? m.sent) }))
                .filter(({ m, text, msgMs }) =>
                  m?.id && msgMs > sinceMs - 1000 && !isHidden(peer, String(m.id)) &&
                  (m.deliveryStatus !== 2 && m.deliveryStatus !== 'failed') &&
                  !isSystemSignal(text) && !text.startsWith('__CALL_') && !text.startsWith('__HL_HIST_') &&
                  (cutMs === 0 || survivesClear(msgMs, cutMs) || isRescuedMessage(peer, String(m.id), [effectiveAddress, address])))
                .map(({ m, text, msgMs }) => {
                  let content = text;
                  let burnAtNs: number | undefined;
                  if (content.startsWith('__BURN_')) {
                    const parts = content.split('__::');
                    if (parts.length >= 2) {
                      burnAtNs = msgMs + parseInt(parts[0].replace('__BURN_', ''), 10) * 1000;
                      content = parts.slice(1).join('__::');
                    }
                  }
                  return createChatMessageRecord({
                    id: m.id,
                    conversationId: `dm-${peer}`,
                    senderAddress: String(m.senderInboxId ?? '').toLowerCase() === myInboxId ? address.toLowerCase() : peer,
                    senderInboxId: m.senderInboxId ?? '',
                    content,
                    sentAtNs: msgMs,
                    status: 'delivered',
                    burnAtNs,
                  });
                })
                .filter((r: any) => !r.burnAtNs || r.burnAtNs > Date.now());
              if (recs.length > 0) await chatDB.saveMessages(recs).catch(() => {});
              pendingMissedRef.current.delete(peer);
            } catch { /* next run tries again; remains in pendingMissedRef */ }
          }
        } else {
          // Keep discoverNewPeers cache warm if needed
          await discoverNewPeers(client, address, knownPeersRef.current);
        }

        // Discover standalone XMTP encrypted group chats (excluding community MLS channels) so
        // non-owner members automatically receive groups they were added to and their messages.
        try {
          const groupEntries = await scanGroupsForActivity(client, communityGroupIdsRef.current, {
            fullSync: wantFullSync,
          });
          if (!cancelled && groupEntries.length > 0) {
            const visibleGroupSet = new Set(conversationsRef.current.map(c => (c.peerAddress || '').toLowerCase()).filter(Boolean));
            const myInboxId = String((client as any).inboxId ?? '').toLowerCase();
            const newGroupNames: Record<string, string> = {};
            const groupAdds: ConversationMeta[] = [];
            const groupUpdates = new Map<string, { lastMessage: string; lastAt: Date; bumpUnread: boolean; clearUnread: boolean }>();

            for (const ge of groupEntries) {
              const gid = ge.groupId.toLowerCase();
              standaloneGroupIdsRef.current.add(gid);
              if (ge.name && ge.name !== 'Group Chat') newGroupNames[gid] = ge.name;

              const delAt = deletedAtMs(gid, [effectiveAddress, address]);
              const clearAt = clearedAtMs(gid, [effectiveAddress, address]);
              const cutMs = Math.max(delAt, clearAt);

              if (!visibleGroupSet.has(gid)) {
                const surviving = ge.messages.filter((m: any) => {
                  const rawC = contentText(m);
                  if (!m?.id || isHidden(gid, String(m.id))) return false;
                  if (isControlMessage(m)) return false;
                  if (isSystemSignal(rawC)) return false;
                  const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
                  return decideIncoming({
                    blocked: false, msgMs, cutMs, deletedAt: delAt,
                    preDelete: isPreDeleteId(gid, m.id, [effectiveAddress, address]),
                    rescued: isRescuedMessage(gid, String(m.id), [effectiveAddress, address]),
                  }) !== 'suppress';
                });
                if (surviving.length > 0 || (delAt === 0 && clearAt === 0)) {
                  const latest = surviving[surviving.length - 1];
                  const latestMs = latest ? toMs(latest.sentAtNs ?? latest.sentAt ?? latest.sent) : Date.now();
                  const latestLabel = latest ? clipPreview(lastMessageOf(contentText(latest)), 80) : (ge.name || 'Group Chat');
                  const readTs = address ? Number(getSynced(address, `read:${gid}`) || 0) : 0;
                  const isFromPeer = latest ? String(latest.senderInboxId ?? '').toLowerCase() !== myInboxId : false;
                  const isActive = activePeerRef.current?.toLowerCase() === gid;
                  // Persist group messages to IndexedDB so opening the group
                  // shows messages immediately, mirroring the DM scan behaviour.
                  if (surviving.length > 0) {
                    const groupRecs = surviving.map((m: any) => {
                      let content = contentText(m);
                      let burnAtNs: number | undefined;
                      const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
                      if (content.startsWith('__BURN_')) {
                        const parts = content.split('__::');
                        if (parts.length >= 2) {
                          burnAtNs = msgMs + parseInt(parts[0].replace('__BURN_', ''), 10) * 1000;
                          content = parts.slice(1).join('__::');
                        }
                      }
                      return createChatMessageRecord({
                        id: m.id,
                        conversationId: `dm-${gid}`,
                        senderAddress: String(m.senderInboxId ?? '').toLowerCase() === myInboxId ? (address || '').toLowerCase() : '',
                        senderInboxId: m.senderInboxId ?? '',
                        content,
                        sentAtNs: msgMs,
                        status: 'delivered',
                        burnAtNs,
                      });
                    }).filter((r: any) => !r.burnAtNs || r.burnAtNs > Date.now());
                    if (groupRecs.length > 0) chatDB.saveMessages(groupRecs).catch(() => {});
                  }
                  chatDB.saveConversation({ peerAddress: gid, lastAt: latestMs }).catch(() => {});
                  groupAdds.push({
                    peerAddress: gid,
                    lastMessage: latestLabel,
                    lastAt: new Date(latestMs || Date.now()),
                    unreadCount: isFromPeer && !isActive && readTs < latestMs ? 1 : 0,
                  });
                }
              } else if (ge.lastMessage) {
                const m = ge.lastMessage;
                const rawC = contentText(m);
                if (m.id && !isHidden(gid, String(m.id)) && !isSystemSignal(rawC) && !isControlMessage(m)) {
                  const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
                  const okClear = cutMs === 0 || survivesClear(msgMs, cutMs) || isRescuedMessage(gid, String(m.id), [effectiveAddress, address]);
                  const curConv = conversationsRef.current.find(c => c.peerAddress.toLowerCase() === gid);
                  const curMs = curConv?.lastAt ? new Date(curConv.lastAt).getTime() : 0;
                  if (okClear && msgMs > curMs + 500) {
                    const isFromPeer = String(m.senderInboxId ?? '').toLowerCase() !== myInboxId;
                    const readTs = address ? Number(getSynced(address, `read:${gid}`) || 0) : 0;
                    const isActive = activePeerRef.current?.toLowerCase() === gid;
                    const bumpUnread = isFromPeer && !isActive && readTs < msgMs;
                    // Persist the latest group message to IndexedDB for visible groups too,
                    // so multi-device convergence works for group chats.
                    let grpContent = rawC;
                    let grpBurnAtNs: number | undefined;
                    if (grpContent.startsWith('__BURN_')) {
                      const parts = grpContent.split('__::');
                      if (parts.length >= 2) {
                        grpBurnAtNs = msgMs + parseInt(parts[0].replace('__BURN_', ''), 10) * 1000;
                        grpContent = parts.slice(1).join('__::');
                      }
                    }
                    if (!grpBurnAtNs || grpBurnAtNs > Date.now()) {
                      chatDB.saveMessages([createChatMessageRecord({
                        id: m.id,
                        conversationId: `dm-${gid}`,
                        senderAddress: isFromPeer ? '' : (address || '').toLowerCase(),
                        senderInboxId: m.senderInboxId ?? '',
                        content: grpContent,
                        sentAtNs: msgMs,
                        status: 'delivered',
                        burnAtNs: grpBurnAtNs,
                      })]).catch(() => {});
                    }
                    groupUpdates.set(gid, {
                      lastMessage: clipPreview(lastMessageOf(rawC), 80),
                      lastAt: new Date(msgMs),
                      bumpUnread,
                      clearUnread: !bumpUnread,
                    });
                  }
                }
              }
            }

            if (Object.keys(newGroupNames).length > 0) {
              setProfileNames(prev => {
                const next = { ...prev, ...newGroupNames };
                idleStorage.set('ledger_profile_names', () => JSON.stringify(next));
                return next;
              });
            }
            if (groupAdds.length > 0 || groupUpdates.size > 0) {
              setConversations(prev => {
                const prevMap = new Map(prev.map(c => [c.peerAddress.toLowerCase(), c]));
                const adds = groupAdds.filter(a => !prevMap.has(a.peerAddress.toLowerCase()));
                const merged = prev.map(c => {
                  const u = groupUpdates.get(c.peerAddress.toLowerCase());
                  if (!u) return c;
                  return {
                    ...c,
                    lastMessage: toMs(u.lastAt) >= toMs(c.lastAt) ? (u.lastMessage || c.lastMessage) : c.lastMessage,
                    lastAt: newerLastAt(c.lastAt, u.lastAt) as Date,
                    unreadCount: u.bumpUnread ? Math.max(c.unreadCount || 0, 1) : u.clearUnread ? 0 : c.unreadCount,
                  };
                });
                const updated = [...adds, ...merged];
                persistToLocal(updated);
                return updated;
              });
            }
          }
        } catch (groupScanErr) {
          console.warn('[LedgerChat] Group scan error:', groupScanErr);
        }

        // Clear any remaining unread badges that were already read on another device.
        if (address && !cancelled) {
          setConversations(prev => {
            let changed = false;
            const next = prev.map(c => {
              if (!c.unreadCount) return c;
              const p = c.peerAddress.toLowerCase();
              const readTs = Number(getSynced(address, `read:${p}`) || 0);
              const lastMs = c.lastAt ? toMs(c.lastAt) : 0;
              if (readTs > 0 && (lastMs === 0 || readTs >= lastMs)) {
                changed = true;
                return { ...c, unreadCount: 0 };
              }
              return c;
            });
            if (changed) persistToLocal(next);
            return changed ? next : prev;
          });
        }
        
        // --- 10000% GUARANTEE FALLBACK POLL FOR ACTIVE PEER ---
        if (activePeerRef.current) {
           try {
              const peerNowAtStart = activePeerRef.current;
              const rawMsgs = await getMessages(client, peerNowAtStart);
              if (rawMsgs && rawMsgs.length > 0 && !cancelled && activePeerRef.current?.toLowerCase() === peerNowAtStart.toLowerCase()) {
                 const clearCutPoll = clearedAtMs(peerNowAtStart, [effectiveAddress, address]);
                 const toSaveInDb: any[] = [];
                 const selfIdLower = String((client as any).inboxId ?? '').toLowerCase();
                 const isGroupNow = isXmtpConversationId(peerNowAtStart);
                 const pollEdits = new Map<string, string>();
                 const pollRevokes = new Set<string>();
                 const pollReads = new Set<string>();
                 const pollDelivered = new Set<string>();
                 const pollReactions: Array<{ targetId: string; emoji: string; sender: string }> = [];
                 let pollPinUpdate: string | null | undefined = undefined;
                 const rawById = new Map<string, any>();
                 for (const m of rawMsgs) {
                   if (m?.id) rawById.set(String(m.id), m);
                 }
                 for (const m of rawMsgs) {
                   const mid = m?.id ? String(m.id) : '';
                   if (!mid || processedPollSignalIdsRef.current.has(mid)) continue;
                   const sig = contentText(m);
                   if (!sig) continue;
                   const isSig =
                     sig.startsWith('__EDIT__') || sig.startsWith('__REVOKE__') ||
                     sig.startsWith('__READ__') || sig.startsWith('__DELIVERED__') ||
                     sig.startsWith('__PIN__') || sig.startsWith('__UNPIN__') ||
                     sig.startsWith('__REACT__');
                   if (!isSig) continue;
                   processedPollSignalIdsRef.current.add(mid);
                   if (processedPollSignalIdsRef.current.size > 4000) {
                     const first = processedPollSignalIdsRef.current.values().next().value;
                     if (first) processedPollSignalIdsRef.current.delete(first);
                   }
                   if (sig.startsWith('__READ__')) {
                     pollReads.add(sig.replace('__READ__', ''));
                   } else if (sig.startsWith('__DELIVERED__')) {
                     pollDelivered.add(sig.replace('__DELIVERED__', ''));
                   } else if (sig.startsWith('__PIN__')) {
                     pollPinUpdate = sig.replace('__PIN__', '');
                   } else if (sig.startsWith('__UNPIN__')) {
                     pollPinUpdate = null;
                   } else if (sig.startsWith('__REVOKE__')) {
                     const revId = sig.replace('__REVOKE__', '');
                     const target = messagesRef.current.find((x: any) => x.id === revId) || rawById.get(revId);
                     if (mayRevoke(target, m.senderInboxId)) {
                       pollRevokes.add(revId);
                       markRevoked(revId);
                       chatDB.deleteMessages([revId]).catch(() => {});
                     }
                   } else if (sig.startsWith('__EDIT__')) {
                     const parts = sig.replace('__EDIT__', '').split('__::');
                     if (parts.length >= 2) {
                       const editTargetId = parts[0];
                       const editNewContent = parts.slice(1).join('__::');
                       const target = messagesRef.current.find((x: any) => x.id === editTargetId) || rawById.get(editTargetId);
                       const editAt = sentAtMs(m.sentAtNs ?? m.sentAt ?? m.sent) ?? Date.now();
                       if (mayEdit(target, m.senderInboxId, editAt)) {
                         pollEdits.set(editTargetId, editNewContent);
                       }
                     }
                   } else if (sig.startsWith('__REACT__')) {
                     const parts = sig.split('__::');
                     if (parts.length >= 2) {
                       pollReactions.push({
                         targetId: parts[0].replace('__REACT__', ''),
                         emoji: parts.slice(1).join('__::'),
                         sender: m.senderInboxId || 'unknown',
                       });
                     }
                   }
                 }
                 if (pollPinUpdate !== undefined) {
                   setPinnedMessageId(pollPinUpdate);
                   try {
                     if (pollPinUpdate) localStorage.setItem(`ledger_pinned_${peerNowAtStart.toLowerCase()}`, pollPinUpdate);
                     else localStorage.removeItem(`ledger_pinned_${peerNowAtStart.toLowerCase()}`);
                   } catch {}
                   if (address) { try { setSynced(address, { [`pinmsg:${peerNowAtStart.toLowerCase()}`]: pollPinUpdate || null }); } catch {} }
                 }
                 const hasSignalUpdates =
                   pollEdits.size > 0 || pollRevokes.size > 0 ||
                   pollReads.size > 0 || pollDelivered.size > 0 || pollReactions.length > 0;
                 const editedToSave: any[] = [];
                 let pollLastRealMsg: any = null;
                 const pollAppendRef = { count: 0 };
                 setMessages(prev => {
                    const peerNow = activePeerRef.current;
                    if (!peerNow || peerNow.toLowerCase() !== peerNowAtStart.toLowerCase()) return prev;
                    const existingIds = new Set(prev.map(m => m.id));
                    const newRaw = rawMsgs.filter(m => {
                        if (!m.id || existingIds.has(m.id)) return false;
                        if (pollRevokes.has(String(m.id))) return false;
                        if (m.deliveryStatus === 2 || m.deliveryStatus === 'failed') return false;
                        if (isHidden(peerNowAtStart, String(m.id))) return false;
                        const cStr = contentText(m);
                        if (isControlMessage(m)) return false;
                        if (clearCutPoll > 0 && !survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, clearCutPoll) && !isRescuedMessage(peerNowAtStart, String(m.id), [effectiveAddress, address])) {
                          return false;
                        }
                        return true;
                      });
                    if (newRaw.length === 0 && !hasSignalUpdates) return prev;

                    let changedPrev = false;
                    const applySignalsToList = (list: any[]) => {
                      if (!hasSignalUpdates) return list;
                      return list.reduce<any[]>((acc, msg) => {
                        if (pollRevokes.has(msg.id)) {
                          if (!isTombstone(msg)) changedPrev = true;
                          acc.push(isTombstone(msg) ? msg : tombstoneOf(msg));
                          return acc;
                        }
                        if (isTombstone(msg)) { acc.push(msg); return acc; } // no edit, read mark or reaction on a deleted message
                        let nextMsg = msg;
                        const ec = pollEdits.get(msg.id);
                        if (ec !== undefined && msg.content !== ec) {
                          nextMsg = { ...nextMsg, content: ec, edited: true };
                          changedPrev = true;
                          editedToSave.push(nextMsg);
                        }
                        if (pollReads.has(msg.id) && nextMsg.status !== 'read') {
                          nextMsg = { ...nextMsg, status: 'read' };
                          changedPrev = true;
                        } else if (pollDelivered.has(msg.id) && nextMsg.status !== 'read' && nextMsg.status !== 'delivered') {
                          nextMsg = { ...nextMsg, status: 'delivered' };
                          changedPrev = true;
                        }
                        for (const rx of pollReactions) {
                          if (rx.targetId === msg.id) {
                            const existingRx = nextMsg.reactions || {};
                            const emojiList = existingRx[rx.emoji] || [];
                            if (!emojiList.includes(rx.sender)) {
                              nextMsg = { ...nextMsg, reactions: { ...existingRx, [rx.emoji]: [...emojiList, rx.sender] } };
                              changedPrev = true;
                            }
                          }
                        }
                        acc.push(nextMsg);
                        return acc;
                      }, []);
                    };

                    const mapped = newRaw.map((m: any) => {
                       const senderLower = String(m.senderInboxId ?? '').toLowerCase();
                       const isFromPeer = senderLower !== selfIdLower;
                       let content = contentText(m);
                       let burnAtNs: number | undefined = undefined;
                       const msgMs = nsToDate(m.sentAtNs ?? m.sentAt).getTime();
                       if (typeof content === 'string' && content.startsWith('__BURN_')) {
                         const parts = content.split('__::');
                         if (parts.length >= 2) {
                           const seconds = parseInt(parts[0].replace('__BURN_', ''), 10);
                           content = parts.slice(1).join('__::');
                           burnAtNs = msgMs + seconds * 1000;
                         }
                       }
                       const editedContent = pollEdits.get(m.id);
                       return {
                          id: m.id,
                          content: editedContent !== undefined ? editedContent : content,
                          ...(editedContent !== undefined ? { edited: true } : {}),
                          burnAtNs,
                          senderInboxId: m.senderInboxId ?? '',
                          senderAddress: isFromPeer ? (isGroupNow ? '' : peerNow) : (address || ''),
                          sentAtNs: msgMs,
                          status: pollReads.has(m.id) ? 'read' : 'delivered',
                          conversationId: `dm-${peerNow.toLowerCase()}`
                       };
                    });

                    // Exclude system messages from rendering
                    const toAppend = mapped.filter(m => {
                       if (isSystemSignal(m.content)) return false;
                       return !m.burnAtNs || m.burnAtNs > Date.now();
                    });

                    if (toAppend.length === 0) {
                      const nextPrev = applySignalsToList(prev);
                      return changedPrev ? nextPrev : prev;
                    }
                    pollAppendRef.count = toAppend.length;
                    pollLastRealMsg = toAppend[toAppend.length - 1];
                    toAppend.forEach(m => { confirmedMsgIds.current.add(m.id); toSaveInDb.push(m); });
                    const merged = reconcileIncomingBatch(prev, toAppend, {
                      selfInboxId: selfIdLower,
                      onAdopt: applyEarlyReceipt as (msg: any) => any,
                    });
                    return applySignalsToList(merged);
                 });
                 if (toSaveInDb.length > 0 || editedToSave.length > 0) {
                   chatDB.saveMessages([...toSaveInDb, ...editedToSave]).catch(() => {});
                 }
                 if (pollAppendRef.count > 0 && pollLastRealMsg) {
                   const pLower = peerNowAtStart.toLowerCase();
                   const previewText = clipPreview(lastMessageOf(pollLastRealMsg.content), 80);
                   const lastMs = toMs(pollLastRealMsg.sentAtNs);
                   const fromSelf = String(pollLastRealMsg.senderInboxId ?? '').toLowerCase() === selfIdLower;
                   setConversations(prev => {
                     const exists = prev.some(c => c.peerAddress.toLowerCase() === pLower);
                     const updated = exists
                       ? prev.map(c => c.peerAddress.toLowerCase() === pLower && lastMs >= toMs(c.lastAt)
                           ? { ...c, lastMessage: previewText || c.lastMessage, lastAt: new Date(lastMs), ...(fromSelf ? { unreadCount: 0 } : {}) }
                           : c)
                       : [{ peerAddress: peerNowAtStart, lastMessage: previewText, lastAt: new Date(lastMs), unreadCount: 0 }, ...prev];
                     persistToLocal(updated);
                     return updated;
                   });
                 }
              }
           } catch (pollErr) {
              console.warn('[Ledger Chat] Active peer fallback poll failed:', pollErr);
           }
        }
        // --------------------------------------------------------

      } catch (e) {
        console.warn('[Ledger Chat] Global sync error:', e);
      }
    };
    // One global sync at a time (26 Nov 2026). A run syncs every conversation, every hidden DM one
    // by one and the open chat; with many chats it outlasts the 10 s interval, and the visibility
    // and online events start more. Runs piled up on the same conversations as the publishes of
    // messages being sent. A call during a run now asks for one more run after it, never a second
    // run alongside.
    const syncGlobal = createSingleFlightRunner(syncGlobalOnce, () => cancelled);

    syncGlobal();
    // Run immediate sync when network returns or user returns to tab (critical after offline/mobile sleep)
    const onResumeSync = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // Force a full sync on resume so messages missed during sleep/offline arrive immediately.
      forceFullSyncRef.current = true;
      syncCount = 0;
      // Immediately sync all XMTP conversations so cross-device messages land:
      (async () => {
        try {
          const convsAny = client.conversations as any;
          await convsAny.syncAll?.([0, 1]).catch(() => convsAny.sync?.());
        } catch {}
      })();
      syncGlobal();
      // Also pull device-sync state (archived, pinned, wallpapers, etc.) and
      // server-side settings so the other device's changes arrive immediately.
      syncDeviceSync().catch(() => {});
      if (effectiveAddress) pxeEngine.refresh(effectiveAddress, { force: true }).catch(() => {});
    };
    window.addEventListener('online', onResumeSync);
    document.addEventListener('visibilitychange', onResumeSync);
    // A tab in the background polls every 30 s instead of every few seconds.
    // Background tabs are most of the open tabs at any moment, and at the
    // foreground rate each one cost the database the same as an active user.
    // The XMTP stream below delivers messages in real time; this sync is the
    // safety net for a stream that dropped. Every 10 s in the foreground (was
    // 4 s) and every 60 s in the background (was 30 s).
    let lastHiddenSync = 0;
    const pollJitterMs = 8_000 + Math.floor(Math.random() * 2000);
    const globalPoll = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        if (Date.now() - lastHiddenSync < 60_000) return;
        lastHiddenSync = Date.now();
      }
      syncGlobal();
    }, pollJitterMs);

    // ─── GLOBAL XMTP STREAM ────────────────────────────────────────────────────
    // DEDUPLICATION CONTRACT:
    // 1. Every real XMTP message ID is registered in confirmedMsgIds on first sight.
    // 2. If the ID is already registered → skip (absolute deduplication).
    // 3. If the message is from SELF → look up the optimistic placeholder via
    //    optimisticContentMap (content-keyed) and swap it atomically.
    //    This prevents the "sender sees message twice" bug caused by XMTP echoing
    //    the sender's own message back through the stream.
    // 4. If no optimistic placeholder exists (e.g. opened in a second tab) →
    //    insert normally, but only after confirming the ID is not already present.
    // Self-healing stream loop: if GroupInactive kills the stream, restart it with backoff.
    let activeAbortController: AbortController | null = null;
    const groupAbortController = new AbortController();
    const dmAbortController = new AbortController();
    (async () => {
      while (!cancelled) {
        try {
          for await (const d of streamDmCreations(client, dmAbortController.signal) as any) {
            if (cancelled || !d?.id) continue;
            const selfIdNow = String((client as any).inboxId ?? '');
            const dmPeer = await extractPeerAddress(d, selfIdNow, address || '', client).catch(() => null);
            if (!dmPeer) continue;
            const pLower = dmPeer.toLowerCase();
            if (pLower === (address || '').toLowerCase() || blockedPeersRef.current.has(pLower)) continue;
            convIdToPeer.current.set(String(d.id), pLower);
            if (typeof d.sync === 'function') await d.sync().catch(() => {});
            const rawMsgs: any[] = typeof d.messages === 'function' ? await pqTransformList(client, (await d.messages({ limit: BigInt(15), direction: 1 } as any).catch(() => d.messages({ limit: BigInt(15) }).catch(() => []))) || []) : [];
            // direction:1 returns newest first; sort ascending for filter/display.
            if (rawMsgs.length > 1) rawMsgs.sort((a: any, b: any) => { try { const da = BigInt(a?.sentAtNs ?? 0), db = BigInt(b?.sentAtNs ?? 0); return da < db ? -1 : da > db ? 1 : 0; } catch { return 0; } });
            const myInboxLower = selfIdNow.toLowerCase();
            const delAt = deletedAtMs(pLower, [effectiveAddress, address]);
            const clearAt = clearedAtMs(pLower, [effectiveAddress, address]);
            const cutMs = Math.max(delAt, clearAt);
            const surviving = rawMsgs.filter((m: any) => {
              const txt = contentText(m);
              if (!m?.id || isHidden(pLower, String(m.id)) || isSystemSignal(txt) || isControlMessage(m)) return false;
              const msgMs = toMs(m.sentAtNs ?? m.sentAt ?? m.sent);
              return decideIncoming({
                blocked: false,
                msgMs,
                cutMs,
                deletedAt: delAt,
                preDelete: isPreDeleteId(pLower, String(m.id), [effectiveAddress, address]),
                rescued: isRescuedMessage(pLower, String(m.id), [effectiveAddress, address]),
              }) !== 'suppress';
            });
            if (surviving.length > 0) {
              const latest = surviving[surviving.length - 1];
              const latestMs = toMs(latest.sentAtNs ?? latest.sentAt ?? latest.sent);
              const latestTxt = contentText(latest);
              if (delAt > 0) reviveDeletedChat(pLower, [effectiveAddress, address], announceRevive);
              knownPeersRef.current.add(pLower);
              const isFromPeer = String(latest.senderInboxId ?? '').toLowerCase() !== myInboxLower;
              const readTs = address ? Number(getSynced(address, `read:${pLower}`) || 0) : 0;
              const recs = surviving.map((m: any) => createChatMessageRecord({
                id: m.id,
                conversationId: `dm-${pLower}`,
                senderAddress: String(m.senderInboxId ?? '').toLowerCase() === myInboxLower ? (address || '').toLowerCase() : pLower,
                senderInboxId: m.senderInboxId ?? '',
                content: contentText(m),
                sentAtNs: toMs(m.sentAtNs ?? m.sentAt ?? m.sent),
                status: 'delivered',
              }));
              chatDB.saveMessages(recs).catch(() => {});
              chatDB.saveConversation({ peerAddress: pLower, lastAt: latestMs }).catch(() => {});
              if (activePeerRef.current?.toLowerCase() === pLower) {
                recs.forEach(r => confirmedMsgIds.current.add(r.id));
                setMessages(prev => reconcileIncomingBatch(prev, recs, { selfInboxId: myInboxLower }));
              }
              const previewText = clipPreview(lastMessageOf(latestTxt), 80);
              setConversations(prev => {
                const exists = prev.find(c => c.peerAddress.toLowerCase() === pLower);
                const unread = isFromPeer && activePeerRef.current?.toLowerCase() !== pLower && readTs < latestMs;
                const updated = exists
                  ? prev.map(c => c.peerAddress.toLowerCase() === pLower && toMs(c.lastAt) < latestMs
                      ? { ...c, lastMessage: previewText || c.lastMessage, lastAt: new Date(latestMs), unreadCount: unread ? Math.max(c.unreadCount || 0, 1) : 0 }
                      : c)
                  : [{ peerAddress: pLower, lastMessage: previewText, lastAt: new Date(latestMs), unreadCount: unread ? 1 : 0 }, ...prev];
                persistToLocal(updated);
                return updated;
              });
            }
          }
        } catch {
          // transient stream close — restart after backoff
        }
        if (!cancelled) await new Promise(resolve => setTimeout(resolve, 4000));
      }
    })();
    (async () => {
      while (!cancelled) {
        try {
          for await (const g of streamGroupCreations(client, groupAbortController.signal) as any) {
            if (cancelled || !g?.id || hasSyncGroupName(g) || isCommunityGroup(g)) continue;
            const gid = String(g.id).toLowerCase();
            if (communityGroupIdsRef.current.has(gid)) continue;
            const latestComm = await syncCommunitiesMlsMembership(client, address, fetch, 20_000, true).catch(() => null);
            if (latestComm) {
              communityGroupIdsRef.current = latestComm;
              saveCachedCommunityGroupIds(address, latestComm);
            }
            if (communityGroupIdsRef.current.has(gid)) continue;
            standaloneGroupIdsRef.current.add(gid);
            const gName = typeof g.name === 'string' && g.name.trim() && g.name.trim() !== 'Group Chat' ? g.name.trim() : undefined;
            if (gName) {
              setProfileNames(prev => {
                if (prev[gid] === gName) return prev;
                const next = { ...prev, [gid]: gName };
                idleStorage.set('ledger_profile_names', () => JSON.stringify(next));
                return next;
              });
            }
            setConversations(prev => {
              if (prev.some(c => c.peerAddress.toLowerCase() === gid)) return prev;
              const updated = [{ peerAddress: gid, lastMessage: gName || 'Group Chat', lastAt: new Date() }, ...prev];
              persistToLocal(updated);
              return updated;
            });
          }
        } catch {
          // transient stream close — restart after backoff
        }
        if (!cancelled) await new Promise(resolve => setTimeout(resolve, 4000));
      }
    })();

    (async () => {
      let streamRestarts = 0;
      while (!cancelled) {
        try {
          if (activeAbortController) activeAbortController.abort();
          activeAbortController = new AbortController();
          const streamOpenedAtMs = Date.now();
          const gen = streamMessages(client, activeAbortController.signal);
          for await (const msg of gen as any) {
            if (cancelled) { activeAbortController.abort(); break; }
            try {
              // Device-sync messages carry state between this account's own
              // devices (lib/sync). They are never chat content.
              if (handleDeviceSyncMessage(msg)) continue;
              // [AUDIT FIX] Dynamically fetch selfInboxId to avoid stale closure if client rotates
              const selfInboxId = String((client as any).inboxId ?? '');
              const selfInboxLower = selfInboxId.toLowerCase();
              const senderInboxLower = String(msg.senderInboxId ?? '').toLowerCase();
              const _rawContentStr = contentText(msg);
              // One test for control messages (lib/xmtp/message-kind.ts), by kind, content type or payload.
              if (isControlMessage(msg) || isControlContent(_rawContentStr)) continue;
              const fromPeer = senderInboxLower !== selfInboxLower;
              const content = contentText(msg);
              const sentAtNs = nsToDate(msg.sentAtNs ?? msg.sentAt).getTime();
              const currentActivePeer = activePeerRef.current?.toLowerCase();
              const convoId = String(msg.convoId || msg.conversationId || msg.groupId || msg.conversation?.id || '');
              const convoIdLower = convoId.toLowerCase();

              // Classify conversation strictly BEFORE ever attempting senderInboxId->wallet lookup:
              // Group/community/unresolved conversations MUST NEVER spawn DM wallet rows.
              const visibleGroupIds = new Set(
                conversationsRef.current
                  .map(c => (c.peerAddress || '').toLowerCase())
                  .filter(p => isXmtpConversationId(p)),
              );
              const route = await classifyStreamConversation({
                convoId,
                msgConversation: (msg as any).conversation,
                senderInboxId: msg.senderInboxId,
                client,
                standaloneGroupIds: standaloneGroupIdsRef.current,
                communityGroupIds: communityGroupIdsRef.current,
                visibleGroupIds,
                knownDmConvoIds: new Set(convIdToPeer.current.keys()),
                refreshCommunityGroupIds: async () => {
                  const ids = await syncCommunitiesMlsMembership(client, address, fetch, 20_000, true).catch(() => null);
                  if (ids) {
                    communityGroupIdsRef.current = ids;
                    saveCachedCommunityGroupIds(address, ids);
                  }
                  return ids;
                },
              });
              if (route.kind === 'skip') continue;

              let resolvedPeerAddr = '';
              let isGroupStreamMsg = false;
              if (route.kind === 'group') {
                isGroupStreamMsg = true;
                resolvedPeerAddr = route.groupId;
                standaloneGroupIdsRef.current.add(route.groupId);
                if (route.groupName && route.groupName !== 'Group Chat') {
                  const gName = route.groupName;
                  setProfileNames(prev => {
                    if (prev[route.groupId] === gName) return prev;
                    const next = { ...prev, [route.groupId]: gName };
                    idleStorage.set('ledger_profile_names', () => JSON.stringify(next));
                    return next;
                  });
                }
                if (fromPeer && senderInboxLower) {
                  void resolveSenderAddress(msg.senderInboxId, client).then(addr => {
                    if (addr && /^0x[a-fA-F0-9]{40}$/.test(addr)) {
                      setGroupSenderAddrs(prev => prev[senderInboxLower] === addr.toLowerCase() ? prev : { ...prev, [senderInboxLower]: addr.toLowerCase() });
                    }
                  }).catch(() => {});
                }
              } else if (route.dmConvo) {
                const dmPeer = await extractPeerAddress(route.dmConvo, selfInboxId, address || '', client).catch(() => null);
                if (dmPeer) {
                  resolvedPeerAddr = dmPeer.toLowerCase();
                  if (convoId) convIdToPeer.current.set(convoId, resolvedPeerAddr);
                }
              }
              
              // DM FAST PATH: If the message sender's inboxId is the currently
              // active DM peer's known inboxId, resolve instantly without ANY network calls.
              if (!isGroupStreamMsg && !resolvedPeerAddr && fromPeer && msg.senderInboxId && activePeerInboxIdRef.current &&
                  msg.senderInboxId.toLowerCase() === activePeerInboxIdRef.current.toLowerCase()) {
                resolvedPeerAddr = currentActivePeer || '';
              }
              
              // Second fast path (DM only): check the global inboxId→address cache
              if (!isGroupStreamMsg && !resolvedPeerAddr && fromPeer && msg.senderInboxId) {
                const cached = await resolveSenderAddress(msg.senderInboxId, undefined as any);
                if (cached) resolvedPeerAddr = cached.toLowerCase();
              }
              
              if (!isGroupStreamMsg && !resolvedPeerAddr) {
              resolvedPeerAddr = msg.conversation?.peerAddress?.toLowerCase() || '';
            }
            if (!isGroupStreamMsg && !resolvedPeerAddr) {
              try {
                if (fromPeer) {
                  let senderAddr = await resolveSenderAddress(msg.senderInboxId, client);
                  if (!senderAddr && client) {
                    try { await client.conversations.sync(); } catch {}
                    senderAddr = await resolveSenderAddress(msg.senderInboxId, client);
                  }
                  resolvedPeerAddr = senderAddr?.toLowerCase() || '';
                } else if (msg.conversation) {
                  const dmPeer = await extractPeerAddress(msg.conversation, selfInboxId, address || "", client);
                  resolvedPeerAddr = dmPeer?.toLowerCase() || '';
                }
              } catch (e) {
                console.warn('[Ledger Chat] Transient error resolving peer address:', e);
              }
            }

            // Ultimate fallback (DM only — never resolves groups or unconfirmed convoIds to wallets)
            if (!isGroupStreamMsg && !resolvedPeerAddr && convoId) {
              try {
                const cachedPeer = convIdToPeer.current.get(convoId) || convIdToPeer.current.get(convoIdLower);
                if (cachedPeer) {
                  resolvedPeerAddr = cachedPeer.toLowerCase();
                } else {
                  const convsAny = client.conversations as any;
                  let dms = (await convsAny.listDms?.({ includeDuplicateDms: true }).catch(() => convsAny.listDms?.())) || [];
                  let dm = dms.find((d: any) => String(d?.id || '').toLowerCase() === convoIdLower);
                  if (!dm) {
                    await convsAny.syncAll?.([0, 1]).catch(() => convsAny.sync?.());
                    dms = (await convsAny.listDms?.({ includeDuplicateDms: true }).catch(() => convsAny.listDms?.())) || [];
                    dm = dms.find((d: any) => String(d?.id || '').toLowerCase() === convoIdLower);
                  }
                  if (dm) {
                    const dmPeer = await extractPeerAddress(dm, selfInboxId, address || "", client);
                    resolvedPeerAddr = dmPeer?.toLowerCase() || '';
                    if (resolvedPeerAddr && convoId) convIdToPeer.current.set(convoId, resolvedPeerAddr);
                  }
                }
              } catch (e) {
                console.warn('Failed to resolve convoId to peer address', e);
              }
            }
            
            const realId = msg.id ?? `real-${sentAtNs}-${Math.random()}`;
            if (!isGroupStreamMsg && !resolvedPeerAddr && ((fromPeer && msg.senderInboxId) || (!fromPeer && convoId))) {
              // Fire-and-forget: resolve in background, then re-dispatch
              (async () => {
                try {
                  // Force a full sync + scan to warm the cache
                  const convsAny = client.conversations as any;
                  await convsAny.syncAll?.([0, 1]).catch(() => convsAny.sync?.());
                  let addr = fromPeer && msg.senderInboxId ? await resolveSenderAddress(msg.senderInboxId, client) : null;
                  if (!addr) {
                    // Second attempt: scan DMs (including duplicate DMs) explicitly
                    const dms = (await convsAny.listDms?.({ includeDuplicateDms: true }).catch(() => convsAny.listDms?.())) || [];
                    for (const d of dms) {
                      if (!fromPeer && convoIdLower && String(d?.id || '').toLowerCase() === convoIdLower) {
                        const p = await extractPeerAddress(d, selfInboxId, address || '', client).catch(() => null);
                        if (p) { addr = p; break; }
                      } else if (fromPeer) {
                        const p = await extractPeerAddress(d, selfInboxId, address || '', client).catch(() => null);
                        if (p) {
                          const pInboxId = await (async () => { try { return (await (d as any).peerInboxId?.()) ?? ''; } catch { return ''; } })();
                          if (pInboxId && pInboxId.toLowerCase() === msg.senderInboxId.toLowerCase()) {
                            addr = p;
                            break;
                          }
                        }
                      }
                    }
                  }
                  if (addr && /^0x[a-fA-F0-9]{40}$/.test(addr)) {
                    const resolvedLower = addr.toLowerCase();
                    // Never resurrect or deliver for blocked peers
                    if (fromPeer && blockedPeersRef.current.has(resolvedLower)) return;
                    if (isHidden(resolvedLower, realId)) return;
                    const lateDelAt = deletedAtMs(resolvedLower, [effectiveAddress, address]);
                    const lateVerdict = decideIncoming({
                      blocked: false, msgMs: sentAtNs, deletedAt: lateDelAt,
                      cutMs: Math.max(lateDelAt, clearedAtMs(resolvedLower, [effectiveAddress, address])),
                      preDelete: isPreDeleteId(resolvedLower, realId, [effectiveAddress, address]),
                      // A message resolved late on the live stream is new by definition.
                      live: fromPeer && Date.now() - streamOpenedAtMs > 1500 && !isSystemSignal(content),
                      rescued: isRescuedMessage(resolvedLower, realId, [effectiveAddress, address]),
                    });
                    if (lateVerdict === 'suppress') return;
                    if (lateVerdict === 'revive') reviveDeletedChat(resolvedLower, [effectiveAddress, address], announceRevive);
                    knownPeersRef.current.add(resolvedLower);
                    // Cache it so future messages resolve instantly
                    if (convoId) convIdToPeer.current.set(convoId, resolvedLower);
                    diag('receive_resolved_late', { msg: short(realId), peer: short(resolvedLower) });
                    // Re-inject: update conversation list and persist
                    if (!isSystemSignal(content)) {
                      const lateReadTs = address ? Number(getSynced(address, `read:${resolvedLower}`) || 0) : 0;
                      const lateIsUnread = fromPeer && activePeerRef.current?.toLowerCase() !== resolvedLower && lateReadTs < sentAtNs;
                      setConversations(prev => {
                        const cleaned = prev.filter(c => c.peerAddress.toLowerCase() !== 'unknown');
                        const exists = cleaned.some(c => c.peerAddress.toLowerCase() === resolvedLower);
                        const next = !exists
                          ? [{ peerAddress: resolvedLower, lastMessage: clipPreview(lastMessageOf(content), 80), lastAt: new Date(sentAtNs || Date.now()), unreadCount: lateIsUnread ? 1 : 0 }, ...cleaned]
                          : cleaned.map(c =>
                              c.peerAddress.toLowerCase() === resolvedLower
                                // A11: a message resolved late is older than what the line may show already.
                                ? (toMs(c.lastAt) > (sentAtNs || 0)
                                    ? { ...c, unreadCount: lateIsUnread ? (c.unreadCount || 0) + 1 : c.unreadCount }
                                    : { ...c, lastMessage: clipPreview(lastMessageOf(content), 80), lastAt: new Date(sentAtNs || Date.now()), unreadCount: lateIsUnread ? (c.unreadCount || 0) + 1 : 0 })
                                : c
                            );
                        persistToLocal(next);
                        return next;
                      });
                    }
                    // Fix the message's conversationId in state so it shows in the right chat
                    if (activePeerRef.current?.toLowerCase() === resolvedLower) {
                      // Active chat: insert the message if it was skipped earlier.
                      setMessages(prev => {
                        if (prev.some(m => m.id === realId)) {
                          return prev.map(m => m.id === realId ? { ...m, conversationId: `dm-${resolvedLower}` } : m);
                        }
                        // Insert the missing message.
                        return [...prev, { id: realId, senderInboxId: msg.senderInboxId ?? '', senderAddress: resolvedLower, content, sentAtNs, conversationId: `dm-${resolvedLower}`, status: 'sent' as const }].sort((a: any, b: any) => (a.sentAtNs || 0) - (b.sentAtNs || 0));
                      });
                    } else {
                      setMessages(prev => prev.map(m =>
                        m.id === realId ? { ...m, conversationId: `dm-${resolvedLower}` } : m
                      ));
                    }
                    // Persist to IndexedDB with the correct peer
                    if (!isSystemSignal(content)) {
                      chatDB.saveMessages([{ id: realId, senderInboxId: msg.senderInboxId ?? '', senderAddress: resolvedLower, content, sentAtNs, conversationId: `dm-${resolvedLower}`, status: 'sent' }]).catch(() => {});
                      chatDB.saveConversation({ peerAddress: resolvedLower, lastAt: sentAtNs }).catch(() => {});
                    }
                  } else {
                    // Still nobody to file it under. The DM scan of the next global sync picks the
                    // conversation up (scanDmsForActivity); this says it waited for it.
                    diag('receive_unresolved_final', { msg: short(realId), conv: short(convoId) });
                    reportDelivery('receive_unresolved', 'late resolution found no address; left to the DM scan');
                  }
                } catch (e) {
                  console.warn('[XMTP] Late peer resolution failed:', e);
                }
              })();
            }
            const msgConvPeer = resolvedPeerAddr || (convoId && convIdToPeer.current.get(convoId)) || resolvedPeerAddr || 'unknown';
            // One event per message received (lib/xmtp/diag.ts): never its content, ids shortened.
            // `kind` is only the protocol marker of a signal (READ, DELIVERED, TYPING, CALL_…) or
            // "chat" for a message a person wrote, so a receipt is never mistaken for a reply.
            const signalKind = typeof content === 'string'
              ? (/^__([A-Z_]{2,24}?)__/.exec(content)?.[1] ?? 'chat')
              : 'other';
            diag('recv', {
              kind: signalKind,
              conv: short(convoId), msg: short(realId), fromPeer,
              peer: resolvedPeerAddr ? short(resolvedPeerAddr) : 'unresolved',
              type: String(msg.contentType?.typeId ?? 'unknown').slice(0, 24),
              active: !!currentActivePeer && resolvedPeerAddr === currentActivePeer,
            });
            if (fromPeer && !resolvedPeerAddr) reportDelivery('receive_unresolved', 'sender not resolved to an address');

            // Blocked wallets: drop their messages, call signals and
            // notifications here, before anything is shown, rung or stored.
            if (fromPeer && blockedPeersRef.current.has(String(msgConvPeer).toLowerCase())) {
              confirmedMsgIds.current.add(realId);
              diag('drop', { msg: short(realId), reason: 'blocked' });
              continue;
            }

            // ── ABSOLUTE DEDUPLICATION GATE ──────────────────────────────────────
            // [CRITICAL FIX #3] On stream restart after a network drop, the stream
            // replays recent messages. Their IDs may be in confirmedMsgIds, but the
            // React state may have been wiped (e.g. peer switch + remount).
            // Only skip if the ID is already IN React state — not just in the Set.
            let firstSight = false;
            if (confirmedMsgIds.current.has(realId)) {
              const alreadyInState = messagesRef.current?.some((m: any) => m.id === realId);
              if (alreadyInState) { diag('drop', { msg: short(realId), reason: 'already shown' }); continue; }
              // ID was in dedup Set but NOT in state — re-insert (fall through).
            } else {
              confirmedMsgIds.current.add(realId);
              firstSight = true;
            }
            pruneConfirmedIds(); // keep Set bounded to last 2000 IDs
            pruneOptimisticMap(); // prune stale optimistic entries

            // Cleared or deleted on this device: keep old history hidden, but rescue fresh
            // post-delete live messages if local clock was ahead of the network clock.
            // One gate (lib/chat/incoming-revival.ts streamGate → decideIncoming), the same rule as
            // the poll, the offline queue and late resolution: history stays hidden, anything new
            // comes through, and a deleted chat comes back with the new message only.
            const gateOwners = [effectiveAddress, address];
            const gateDeletedAt = deletedAtMs(msgConvPeer, gateOwners);
            const liveAfterOpen = Date.now() - streamOpenedAtMs > 1500;
            const gate = streamGate({
              hidden: isHidden(msgConvPeer, realId) || preClearIdsRef.current.has(realId) || isPreDeleteId(msgConvPeer, realId, gateOwners),
              msgMs: sentAtNs,
              cutMs: Math.max(clearedAtMs(msgConvPeer, gateOwners), gateDeletedAt),
              deletedAt: gateDeletedAt,
              fromPeer,
              firstSight,
              liveAfterOpen,
              preMaxMs: preClearMaxMsgMsRef.current.get(String(msgConvPeer).toLowerCase()) ?? 0,
              rescued: isRescuedMessage(msgConvPeer, realId, gateOwners),
              rescuable: !isSystemSignal(content) || content.startsWith('__CALL_OFFER__'),
            });
            if (gate.rescueNow) markRescuedMessage(msgConvPeer, realId, gateOwners);
            if (gate.verdict === 'suppress' || gate.verdict === 'drop') {
              diag('drop', { msg: short(realId), reason: gate.reason ?? gate.verdict });
              // A message the other person wrote, arriving live, that is hidden on arrival: the
              // server log shows it (the only receive-side drop besides blocking).
              if (fromPeer && firstSight && liveAfterOpen && !isSystemSignal(content)) {
                reportDelivery(gate.reason === 'deleted on this device' ? 'receive_suppressed' : 'receive_cleared', gate.reason ?? 'suppressed');
              }
              continue;
            }
            // Receipts and typing never bring a deleted chat back on their own: only a message does.
            if (gate.verdict === 'revive' && !isSystemSignal(content) && msgConvPeer && msgConvPeer !== 'unknown') {
              reviveDeletedChat(String(msgConvPeer).toLowerCase(), gateOwners, announceRevive);
            }

            // A payment message from the other person, sent in the last two minutes: who and how
            // much, in the island, once. A replay after a reconnect (not first sight) or an old
            // message seen on page load never shows.
            if (moneyInApp() && firstSight && fromPeer && typeof content === 'string' && content.startsWith('__PAYMENT__') && Date.now() - sentAtNs < 120_000) {
              try {
                const p = JSON.parse(content.replace(/^__PAYMENT__(::)?/, '')) as { amount?: unknown; token?: unknown; txHash?: unknown };
                const from = String(msgConvPeer);
                notifyPaymentReceived(
                  resolveContactName(address || '', from) || formatAddress(from) || 'Someone',
                  String(p.amount ?? ''),
                  String(p.token ?? ''),
                  typeof p.txHash === 'string' ? p.txHash : undefined,
                );
              } catch { /* not a payment this version can read: the bubble still shows it */ }
            }

            // Delivery receipt (double grey tick on the sender's side) for a message that arrived on
            // this device but is not being read now: page hidden, or another chat open. Sent once,
            // the first time this device sees the message. A message read now gets __READ__ instead.
            // 28 Nov 2026: messages stayed on one tick for some people. The receipt was skipped for every
            // wrapped message (replies, GIFs, stickers, photos, payments all start with "__") and for
            // anyone who turned read receipts off. Now every real message gets "delivered" unless a
            // "read" receipt is sent for it below; read receipts off hides only "read", as on WhatsApp.
            const willSendRead =
              !document.hidden && ledgerSettings?.show_read_receipts !== false && typeof content === 'string' && !content.startsWith('__') &&
              String(msgConvPeer).toLowerCase() === activePeerRef.current?.toLowerCase();
            // D31: no receipt to someone whose request waits behind the G8 shield: it told a stranger
            // that this device is online and got the message before the request was accepted.
            if (
              firstSight && fromPeer && msg.id && typeof content === 'string' && !isSystemSignal(content) &&
              /^0x[a-fA-F0-9]{40}([a-fA-F0-9]{24})?$/.test(String(msgConvPeer)) &&
              !willSendRead && !g8Hold(String(msgConvPeer).toLowerCase())
            ) {
              sendMessage(client, msgConvPeer, `__DELIVERED__${realId}`, address).catch(() => {});
            }
            // ─────────────────────────────────────────────────────────────────────

            // Phase 2: Intercept Reactions
            if (typeof content === 'string' && content.startsWith('__REACT__')) {
              const parts = content.split('__::');
              if (parts.length >= 2) {
                const targetId = parts[0].replace('__REACT__', '');
                const emoji = parts.slice(1).join('__::');
                const sender = msg.senderInboxId || 'unknown';
                
                // Update in-memory state for active chat
                setMessages(prev => prev.map(m => {
                  if (m.id === targetId) {
                    const reactions = m.reactions || {};
                    const users = reactions[emoji] || [];
                    if (!users.includes(sender)) {
                      return { ...m, reactions: { ...reactions, [emoji]: [...users, sender] } };
                    }
                  }
                  return m;
                }));
                // Also persist reaction to chatDB for background chats
                chatDB.getMessage(targetId).then(dbMsg => {
                  if (dbMsg) {
                    const reactions = dbMsg.reactions || {};
                    const users = reactions[emoji] || [];
                    if (!users.includes(sender)) {
                      chatDB.saveMessages([{ ...dbMsg, reactions: { ...reactions, [emoji]: [...users, sender] } }]).catch(() => {});
                    }
                  }
                }).catch(() => {});
              }
              continue; // Skip rendering this as a chat bubble
            }
            
            // Phase 2: Intercept Read Receipts
            if (typeof content === 'string' && content.startsWith('__READ__')) {
              const readId = content.replace('__READ__', '');
              noteReceipt(readId, 'read');
              setMessages(prev => prev.map(m => m.id === readId ? { ...m, status: strongerStatus(m.status, 'read') } : m));
              continue;
            }
            if (typeof content === 'string' && content.startsWith('__DELIVERED__')) {
              const dId = content.replace('__DELIVERED__', '');
              noteReceipt(dId, 'delivered');
              setMessages(prev => prev.map(m => m.id === dId ? { ...m, status: strongerStatus(m.status, 'delivered') } : m));
              continue;
            }
            
            hearViewing(client, String(msg.senderInboxId ?? ''), content);
            // A person's device adding their new device to this chat (lib/xmtp/own-installations.ts,
            // OWN_DEVICE_SIGNAL): data for the SDK, never a message, never a notification.
            if (typeof content === 'string' && content.startsWith('__SIGNAL_')) {
              // "This device is mine too", or what a contact says of mine (lib/same-person).
              if (content.startsWith(SAME_PERSON_SIGNAL)) void hearSamePerson(client, address || '', msg.senderInboxId, content).catch(() => {});
              else hearNames(String(msg.senderInboxId ?? ''), content); // lib/transparency/gossip.ts
              continue;
            }

            // Phase 2: Intercept Typing Indicator
            if (typeof content === 'string' && content.startsWith('__TYPING__')) {
              // Our own typing on another device is not "the peer is typing".
              if (!fromPeer) continue;
              // Typing indicators off: neither sent nor shown (as in Signal and WhatsApp).
              if (ledgerSettings?.typing_indicators === false) continue;
              const sender = (msg.senderAddress || 'peer').toLowerCase();
              setTypingPeers(prev => (prev.has(sender) ? prev : new Set(prev).add(sender)));
              // One timer per sender, restarted by each signal (one every TYPING_SIGNAL_EVERY_MS while typing):
              // an older timer must not clear a newer signal, or "typing…" flickers off and on.
              const timers = typingTimersRef.current;
              const old = timers.get(sender);
              if (old) clearTimeout(old);
              timers.set(sender, setTimeout(() => {
                timers.delete(sender);
                setTypingPeers(prev => {
                  if (!prev.has(sender)) return prev;
                  const next = new Set(prev);
                  next.delete(sender);
                  return next;
                });
              }, TYPING_SHOWN_MS));
              continue;
            }


            // Phase 3: Intercept Pins, Unpins & Revokes
            if (typeof content === 'string' && content.startsWith('__PIN__')) {
              const pId = content.replace('__PIN__', '');
              if (msgConvPeer && msgConvPeer !== 'unknown') {
                localStorage.setItem(`ledger_pinned_${msgConvPeer.toLowerCase()}`, pId);
                if (address) { try { setSynced(address, { [`pinmsg:${msgConvPeer.toLowerCase()}`]: pId }); } catch {} }
                if (activePeerRef.current?.toLowerCase() === msgConvPeer.toLowerCase()) {
                  setPinnedMessageId(pId);
                }
              }
              continue;
            }
            if (typeof content === 'string' && content.startsWith('__UNPIN__')) {
              if (msgConvPeer && msgConvPeer !== 'unknown') {
                localStorage.removeItem(`ledger_pinned_${msgConvPeer.toLowerCase()}`);
                if (address) { try { setSynced(address, { [`pinmsg:${msgConvPeer.toLowerCase()}`]: null }); } catch {} }
                if (activePeerRef.current?.toLowerCase() === msgConvPeer.toLowerCase()) {
                  setPinnedMessageId(null);
                }
              }
              continue;
            }
            if (typeof content === 'string' && content.startsWith('__REVOKE__')) {
              const revokeId = content.replace('__REVOKE__', '');
              // Only the message's own author can delete it for everyone (lib/chat/message-authority.ts).
              const inMemTarget = messagesRef.current.find((m: any) => m.id === revokeId);
              if (inMemTarget) {
                if (mayRevoke(inMemTarget, msg.senderInboxId)) {
                  markRevoked(revokeId);
                  setMessages(prev => prev.map(m => (m.id === revokeId ? tombstoneOf(m) : m)));
                  chatDB.deleteMessages([revokeId]).catch(() => {});
                }
              } else {
                // Background chat: check chatDB for the target message
                chatDB.getMessage(revokeId).then(dbMsg => {
                  if (dbMsg && mayRevoke(dbMsg, msg.senderInboxId)) {
                    markRevoked(revokeId);
                    chatDB.deleteMessages([revokeId]).catch(() => {});
                  }
                }).catch(() => {});
              }
              continue;
            }

            // Phase 5: Intercept VOTE signals
            if (typeof content === 'string' && content.startsWith('__VOTE__')) {
              const parts = content.replace('__VOTE__', '').split('__::');
              if (parts.length >= 2) {
                const targetPollId = parts[0];
                const optionIndex = parseInt(parts[1], 10);
                const sender = msg.senderInboxId || 'peer';
                setMessages(prev => prev.map(m => {
                  if (typeof m.content === 'string' && m.content.startsWith('__POLL__')) {
                    // [CRITICAL FIX] Match by pollId extracted from the POLL payload,
                    // not by m.id — because m.id changes when optimistic→real swap happens.
                    // Poll payload format: __POLL__<pollId>__::<question>__::<opts>
                    const pollPayloadId = m.content.replace('__POLL__', '').split('__::')[0];
                    if (pollPayloadId === targetPollId || m.id === targetPollId) {
                      const pollData = m.pollVotes || {};
                      return { ...m, pollVotes: { ...pollData, [sender]: optionIndex } };
                    }
                  }
                  return m;
                }));
              }
              continue;
            }

            // Phase 4: Intercept __EDIT__ — peer or our other device edited a message
            if (typeof content === 'string' && content.startsWith('__EDIT__')) {
              const editParts = content.replace('__EDIT__', '').split('__::');
              if (editParts.length >= 2) {
                const editTargetId = editParts[0];
                const editNewContent = editParts.slice(1).join('__::');
                const targetMsg = messagesRef.current.find((m: any) => m.id === editTargetId);
                const editAt = sentAtMs(msg.sentAtNs ?? msg.sentAt) ?? Date.now();
                // Only the author, within 24 hours (lib/chat/message-authority.ts).
                if (targetMsg) {
                  if (mayEdit(targetMsg, msg.senderInboxId, editAt)) {
                    const updatedMsg = { ...targetMsg, content: editNewContent, edited: true };
                    setMessages(prev => prev.map(m =>
                      m.id === editTargetId ? { ...m, content: editNewContent, edited: true } : m
                    ));
                    chatDB.saveMessages([updatedMsg]).catch(() => {});
                  }
                } else {
                  // Background chat: check chatDB for the target message
                  chatDB.getMessage(editTargetId).then(dbMsg => {
                    if (dbMsg && mayEdit(dbMsg, msg.senderInboxId, editAt)) {
                      chatDB.saveMessages([{ ...dbMsg, content: editNewContent, edited: true }]).catch(() => {});
                    }
                  }).catch(() => {});
                }
              }
              continue;
            }
            
            // Every call signal, from either side and any device, feeds the call log.
            if (isCallSignal(content)) {
              addCallSignalsRef.current(msgConvPeer, [{ id: realId, content, sentAtMs: sentAtNs, fromMe: !fromPeer, senderInboxId: msg.senderInboxId }]);
            }

            // Multi-device calls. Call signals we sent from ANOTHER of our own
            // devices arrive here too (same inbox). They must never ring this
            // device or end a call on it, with one exception: if this device
            // is ringing for an incoming call and our other device answered or
            // declined it, stop ringing here quietly, the way WhatsApp does.
            if (!fromPeer && typeof content === 'string' && content.startsWith('__CALL_')) {
              // The ringing caller decides, not the open chat: with another chat open this device
              // used to keep ringing for 45 s after the call was answered elsewhere.
              if (stopsRingHere({
                signal: content,
                signalAgeMs: Date.now() - sentAtNs,
                state: callStateRef.current,
                signalPeer: msgConvPeer,
                ringingPeer: callPeerAddrRef.current,
                openPeer: activePeerRef.current,
              }) && signalBelongsToCall(sentAtNs, callBeganAtRef.current, SIGNAL_SKEW_CROSS_DEVICE_MS)
                // What our other device said of an earlier call does not silence this one.
                && !(callIdRef.current && (parseCallSignal(content)?.callId ?? callIdRef.current) !== callIdRef.current)) {
                const sigId = msg.id || `self-${sentAtNs}`;
                if (!processedSignalIds.current.has(sigId)) {
                  processedSignalIds.current.add(sigId);
                  performEndCallRef.current(); // local only: stops the ringtone and drops the pending connection
                  toast(content.startsWith('__CALL_ANSWER__') ? tr("Answered on another device") : tr("Declined on another device"));
                }
              }
              continue;
            }

            // Phase 4.5: Intercept CALL_OFFER synchronously to guarantee ringing
            if (typeof content === 'string' && content.startsWith('__CALL_OFFER__:')) {
              ringForOffer(content, msgConvPeer, sentAtNs, msg.id);
              continue; // Do not render signal in chat
            }

            // The person called answered: signed, so it names the certificate of the device that did (lib/calls/seal/session.ts).
            if (typeof content === 'string' && content.startsWith('__CALL_ANSWER__')) {
              const sig = parseCallSignal(content);
              if (sig && isCallerRef.current && callStateRef.current !== 'idle' && !endedCallsRef.current.isOver(sig.callId) && String(msgConvPeer || '').toLowerCase() === callPeerAddrRef.current?.toLowerCase()
                && signalBelongsToCall(sentAtNs, callBeganAtRef.current, SIGNAL_SKEW_CROSS_DEVICE_MS)) void callSeal.noteAnswer(sig);
              continue; // Do not render signal in chat
            }

            // Phase 4.6: Intercept CALL_HANGUP and CALL_DECLINE in realtime stream.
            // Either one ends the call in ANY state (calling, ringing, connecting, active, reconnecting),
            // but only when it comes from the person this call is with.
            // Any shape of end signal (lib/calls/signals.ts, L15).
            if (typeof content === 'string' && isEndSignal(content)) {
              const sigId = msg.id || `${content}-${sentAtNs}`;
              if (!processedSignalIds.current.has(sigId)) {
                processedSignalIds.current.add(sigId);
                const st = callStateRef.current;
                const withPeer = String(callPeerAddrRef.current || '').toLowerCase();
                const fromCallPeer = !withPeer || String(msgConvPeer).toLowerCase() === withPeer;
                const endSig = parseCallSignal(content);
                const age = signalAgeMs(endSig, sentAtNs, Date.now());
                const earlier = endedCallsRef.current.isOfEarlierCall({ sig: endSig, messageId: String(msg.id), peer: String(msgConvPeer || ''), callIds: [callIdRef.current, callAliasRef.current], now: Date.now() });
                // Design 175: the person whose call is waiting stopped calling: it is a missed call.
                const waitingNow = waitingCallRef.current?.call ?? null;
                if (waitingNow && endsWaiting(waitingNow, msgConvPeer) && signalBelongsToCall(sentAtNs, waitingNow.since, SIGNAL_SKEW_CROSS_DEVICE_MS)) dropWaitingCallRef.current('missed');
                // B34 / L03: an end signal sent before this call began belongs to an earlier call (with
                // main's clock-aware tolerance), and any shape of it is read the same way (L15).
                if (st !== 'idle' && fromCallPeer && !earlier && age > -120000 && age < CALL_END_SIGNAL_MAX_AGE_MS && signalBelongsToCall(sentAtNs, callBeganAtRef.current, isCallerRef.current ? SIGNAL_SKEW_CROSS_DEVICE_MS : SIGNAL_SKEW_SAME_CLOCK_MS)) {
                  const declined = endSig?.type === 'decline';
                  if (address && msgConvPeer) {
                    saveCallRecord(address, {
                      peerAddress: msgConvPeer,
                      type: callTypeRef.current || 'audio',
                      direction: isCallerRef.current ? 'outgoing' : 'incoming',
                      status: callRecordStatus(st, { declined, isCaller: isCallerRef.current }),
                      durationSeconds: st === 'active' ? callElapsedSeconds() : 0,
                    });
                  }
                  performEndCallRef.current();
                  if (!(st === 'ringing' && announceMissedCallRef.current(msgConvPeer, callTypeRef.current || 'audio'))) {
                    toast(st === 'ringing' ? tr("Missed call") : declined ? tr("Call declined") : tr("Call ended"));
                  }
                }
              }
              continue;
            }

            let mappedContent = content || msg.fallback || 'Encrypted Data';
            let burnAtNs: number | undefined = undefined;

            // Phase 3: Intercept Self-Destruct
            if (typeof mappedContent === 'string' && mappedContent.startsWith('__BURN_')) {
              const parts = mappedContent.split('__::');
              if (parts.length >= 2) {
                const seconds = parseInt(parts[0].replace('__BURN_', ''), 10);
                mappedContent = parts.slice(1).join('__::');
                burnAtNs = sentAtNs + (seconds * 1000);
              }
            }

            const mappedMsg = {
              id: realId,
              senderInboxId: msg.senderInboxId ?? '',
              senderAddress: fromPeer ? (isGroupStreamMsg ? '' : msgConvPeer) : (address || '').toLowerCase(),
              content: mappedContent,
              burnAtNs,
              sentAtNs,
              status: fromPeer ? ('delivered' as const) : ('sent' as const),
              conversationId: msgConvPeer ? `dm-${msgConvPeer}` : `dm-${currentActivePeer}`
            };

            // [CRITICAL FIX] Always normalize both sides to lowercase before comparing.
            // msgConvPeer comes from .toLowerCase() but currentActivePeer (activePeerRef.current)
            // might be stored in its original checksum-cased form. This was silently dropping
            // all received messages because the equality check was always failing.
            const normalizedMsgPeer = msgConvPeer?.toLowerCase() ?? '';
            const normalizedActivePeer = currentActivePeer?.toLowerCase() ?? '';
            const belongsToActiveByAddr =
              !!normalizedActivePeer &&
              normalizedMsgPeer === normalizedActivePeer;
            const belongsToActiveByConvoId =
              !!convoId &&
              !!activeXmtpDmIdRef.current &&
              convoId === activeXmtpDmIdRef.current;
            // [CRITICAL FIX #2] Third path: when ETH address resolution AND convoId both fail
            // (common on cold cache / slow networks), fall back to matching the senderInboxId
            // against the active peer's known inboxId. This is the last resort that prevents
            // messages from being silently routed to background-conversation notifications
            // when they should appear in the open chat.
            const activePeerInboxId = activePeerInboxIdRef.current ?? '';
            const belongsToActiveBySenderInboxId =
              fromPeer &&
              !!msg.senderInboxId &&
              !!activePeerInboxId &&
              msg.senderInboxId.toLowerCase() === activePeerInboxId.toLowerCase();
            
            // [CRITICAL FIX #4] If we literally just sent this message, it is in optimisticContentMap.
            // This is absolute proof that the message belongs to the active peer!
            // Only when the message's own peer is unknown or is the open chat: the same text sent from our
            // other device to another chat must not land here (28 Nov 2026).
            const isKnownOptimistic = !fromPeer && optimisticContentMap.current.has(content) &&
              (!normalizedMsgPeer || normalizedMsgPeer === 'unknown' || normalizedMsgPeer === normalizedActivePeer);
            
            const belongsToActive = belongsToActiveByAddr || belongsToActiveByConvoId || belongsToActiveBySenderInboxId || isKnownOptimistic;

            if (belongsToActive && convoId && !activeXmtpDmIdRef.current) {
              // Lock in the convoId for future messages if we were missing it
              activeXmtpDmIdRef.current = convoId;
            }
            if (belongsToActive && !isGroupStreamMsg && !isXmtpConversationId(currentActivePeer) && fromPeer && msg.senderInboxId && !activePeerInboxIdRef.current) {
              // Lock in the peer inboxId for future DM messages only — never pin a group speaker as DM peer
              activePeerInboxIdRef.current = msg.senderInboxId;
            }

            // Diagnostics, per message: only with localStorage hl_debug_stream=1 (29 Nov 2026, main-thread cost).
            if (STREAM_DEBUG) {
              console.log(`[XMTP Stream] New MSG | fromPeer:${fromPeer} | msgPeer:${normalizedMsgPeer} | activePeer:${normalizedActivePeer} | convoId:${convoId} | activeDmId:${activeXmtpDmIdRef.current}`);
              console.log(`[XMTP Stream] belongsToActive:${belongsToActive} (Addr:${belongsToActiveByAddr}, Convo:${belongsToActiveByConvoId}, Inbox:${belongsToActiveBySenderInboxId}, Opt:${isKnownOptimistic})`);
            }
            (window as any).__xmtp_last_stream_msg = { msgPeer: normalizedMsgPeer, activePeer: normalizedActivePeer, belongsToActive };

            // [CRITICAL BUG FIX] If the message belongs to the active chat via the convoId fallback, 
            // msgConvPeer is a hash, meaning mappedMsg.conversationId was set to dm-<hash>.
            // The render loop filters out anything that isn't dm-<activePeer>. 
            // We MUST forcefully align the conversationId here, otherwise it gets inserted into state,
            // hidden by the UI, and permanently blackholed by the deduplication Set.
            if (belongsToActive) {
              mappedMsg.conversationId = `dm-${currentActivePeer}`;
            }

            if (belongsToActive) {

              // ── CATCH-ALL SIGNAL GUARD ───────────────────────────────────────
              // Signals that were not caught by earlier phases (e.g. __CALL_DECLINE__,
              // __CALL_HANGUP__, __READ__, __VOTE__) must NOT be inserted as chat bubbles.
              // The render filter is a secondary defence; this is the primary one.
              if (typeof mappedContent === 'string' && (
                mappedContent.startsWith('__CALL_') ||
                mappedContent.startsWith('__READ__') ||
                mappedContent.startsWith('__VOTE__') ||
                false /* __PAYMENT__ bubbles are rendered */
              )) {
                // Signal consumed — do not insert into message list
                continue;
              }

              // Background IndexedDB Save (do not block render)
              chatDB.saveMessages([mappedMsg]).catch(() => {});
              chatDB.saveConversation({
                peerAddress: msgConvPeer,
                lastAt: mappedMsg.sentAtNs
              }).catch(() => {});

              // Push notification when tab is hidden
              if (fromPeer && mappedMsg.senderInboxId !== (client as any)?.inboxId) {
                if (msgConvPeer) {
                  // Same rules and same words as the alert on this device, and no text unless previews are on (pushRelayText).
                  const shown = previewWords(formatMessagePreview(String(mappedContent || content || '')), tr, content);
                  const chatMuted = (() => { try { return !!localStorage.getItem('ledger_muted_' + String(msgConvPeer).toLowerCase()); } catch { return false; } })();
                  const relay = pushRelayText(ledgerSettings, chatMuted, shown, chatAlwaysNotifies(msgConvPeer, typeof localStorage === 'undefined' ? null : localStorage));
                  if (relay.send && shown) push.notifyIfHidden(msgConvPeer, relay.body);
                }
              }

              // The message is put in the chat's list under this peer key; it is on screen when the
              // key is the open chat's.
              diag('shown', {
                msg: short(realId), fromPeer, peer: short(msgConvPeer),
                openChat: String(msgConvPeer).toLowerCase() === (activePeerRef.current?.toLowerCase() ?? ''),
              });
              setMessages(prev => {
                // Guard: if real ID already in list (can happen on reconnect), skip
                if (prev.some(m => m.id === realId)) return prev;

                if (!fromPeer) {
                  // OWN MESSAGE ECHO: atomic optimistic swap via shared reconciler
                  const knownOptId = optimisticContentMap.current.get(content);
                  if (knownOptId) optimisticContentMap.current.delete(content);
                  return reconcileIncomingMessage(prev, mappedMsg, {
                    isOwnMessage: true,
                    knownOptimisticId: knownOptId,
                    onAdopt: applyEarlyReceipt as (msg: any) => any,
                  });
                }

                // ── PEER MESSAGE: straightforward insert ──────────────────────────
                if (fromPeer && !content.startsWith('__')) {
                  // The peer's message arrived: they stopped typing (no 4.5 s of stale "typing…").
                  clearPeerTyping((msg.senderAddress || '').toLowerCase());
                  // We are focused on this chat, so send a read receipt!
                  if (!document.hidden) {
                    // Seen here, so seen everywhere: clear the badge on our other devices.
                    publishReadRef.current(msgConvPeer);
                    if (ledgerSettings?.notification_sound !== false) { playReceiveSound(); };
                    triggerHaptic(ledgerSettings?.haptics_intensity ?? 0);
                    if (ledgerSettings?.show_read_receipts !== false && /^0x[a-fA-F0-9]{40}([a-fA-F0-9]{24})?$/.test(msgConvPeer) && !g8Hold(String(msgConvPeer).toLowerCase())) {
                      sendMessage(client, msgConvPeer, `__READ__${realId}`, address).catch(e => console.warn('Failed to send read receipt', e));
                    }
                  } else {
                    // Phase 5: Advanced Push Notifications when app is hidden.
                    // Same rules as the background-chat branch: Do not disturb,
                    // a muted chat and the "Private messages" toggle all apply.
                    const dndOn = quietForChat((ledgerSettings as any)?.do_not_disturb, chatAlwaysNotifies(msgConvPeer, typeof localStorage === 'undefined' ? null : localStorage));
                    const chatMuted = (() => { try { return !!localStorage.getItem('ledger_muted_' + String(msgConvPeer || '').toLowerCase()); } catch { return false; } })();
                    if (!dndOn && !chatMuted && ledgerSettings?.notifications_private !== false) {
                      // Design 290: the same three choices as every message alert (the text, only the
                      // name, or only «New message»), in the person's language; the name as the app shows it.
                      const note = messageNotification(ledgerSettings as any, getDisplayName(String(msgConvPeer || '')) || shortAddr(msgConvPeer), previewWords(formatMessagePreview(content), tr, content));
                      notificationEngine.notifyLocal(note.title, note.body, msgConvPeer, false);
                    }
                  }
                }
                if (prev.some(m => m.id === mappedMsg.id)) return prev;
                return [...prev, mappedMsg].sort((a, b) => a.sentAtNs - b.sentAtNs);
              });

              // Update conversation preview (and clear any prior delete mark on activity)
              if (!isSystemSignal(content)) {
                if (currentActivePeer) {
                  unmarkDeleted(currentActivePeer, [effectiveAddress, address]);
                  if (address) { try { setSynced(address.toLowerCase(), { [`deleted:${currentActivePeer}`]: null }); } catch {} }
                }
                setConversations(prev => {
                  const exists = prev.some(c => c.peerAddress.toLowerCase() === currentActivePeer);
                  const previewLine = clipPreview(lastMessageOf(mappedContent), 80);
                  const updated = exists
                    ? prev.map(c =>
                        c.peerAddress.toLowerCase() === currentActivePeer
                          ? (toMs(c.lastAt) > (sentAtNs || 0) ? c : { ...c, lastMessage: previewLine, lastAt: new Date(sentAtNs || Date.now()), ...(fromPeer ? {} : { unreadCount: 0 }) })
                          : c
                      )
                    : currentActivePeer
                      ? [{ peerAddress: currentActivePeer, lastMessage: previewLine, lastAt: new Date(sentAtNs || Date.now()), unreadCount: 0 }, ...prev]
                      : prev;
                  persistToLocal(updated);
                  return updated;
                });
              }
            } else {
              // Belongs to a different (background) conversation
              if (isSystemSignal(content) && !content.startsWith('__CALL_OFFER__')) {
                continue;
              }
              if (!msgConvPeer || msgConvPeer === 'unknown') {
                // Peer address resolution is running asynchronously in the late-resolver above
                continue;
              }
              const bgPeerLower = msgConvPeer.toLowerCase();
              if (fromPeer && blockedPeersRef.current.has(bgPeerLower)) {
                continue;
              }

              const delAt = deletedAtMs(bgPeerLower, [effectiveAddress, address]);
              const bgVerdict = decideIncoming({
                blocked: false, msgMs: sentAtNs, deletedAt: delAt, cutMs: delAt,
                preDelete: isPreDeleteId(bgPeerLower, realId, [effectiveAddress, address]),
                live: fromPeer && Date.now() - streamOpenedAtMs > 1500,
                rescued: isRescuedMessage(bgPeerLower, realId, [effectiveAddress, address]),
              });
              if (bgVerdict === 'suppress' || bgVerdict === 'drop') continue;
              // Revive the deleted conversation so it stays visible and persists across reloads.
              if (bgVerdict === 'revive') reviveDeletedChat(bgPeerLower, [effectiveAddress, address], announceRevive);
              const heldByShield = fromPeer && bgVerdict !== 'revive' && g8Hold(bgPeerLower);
              if (!heldByShield) knownPeersRef.current.add(bgPeerLower);

              const isBgGroup = isXmtpConversationId(bgPeerLower);
              // CRITICAL FIX: Persist background / revived messages to IndexedDB so opening the chat
              // shows the message immediately even before XMTP network sync finishes.
              chatDB.saveMessages([{
                ...mappedMsg,
                senderAddress: fromPeer ? (isBgGroup ? '' : bgPeerLower) : (address || '').toLowerCase(),
                conversationId: `dm-${bgPeerLower}`,
                // D34: a message we sent from another device is 'sent' until a receipt says more;
                // 'delivered' showed two ticks for a message the contact may not have.
                status: fromPeer ? 'delivered' : 'sent',
              }]).catch(() => {});
              chatDB.saveConversation({
                peerAddress: bgPeerLower,
                lastAt: mappedMsg.sentAtNs,
              }).catch(() => {});

              if (fromPeer && !content.startsWith('__') && !heldByShield) {
                // Design 217: Do not disturb as it applies to this chat ("Always notify" lifts it).
                const dnd = quietForChat((ledgerSettings as any)?.do_not_disturb, chatAlwaysNotifies(bgPeerLower, typeof localStorage === 'undefined' ? null : localStorage));
                const notifEnabled = ledgerSettings?.notifications_private !== false;
                const mutedPeer = (() => { try { return !!localStorage.getItem('ledger_muted_' + bgPeerLower); } catch { return false; } })();
                if (!dnd && !mutedPeer && notifEnabled && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                  // A21: the same name as everywhere else (it showed the address). A22: one alert per chat,
                  // replaced by the next (two open tabs, or a redelivered message, gave two alerts).
                  const note = messageNotification(ledgerSettings as any, getDisplayName(String(msgConvPeer || '')) || shortAddr(msgConvPeer || 'Unknown'), previewWords(formatMessagePreview(mappedContent), tr, mappedContent));
                  new Notification(note.title, {
                    body: note.body,
                    icon: '/favicon.ico',
                    tag: `ledger-msg:${String(msgConvPeer || '').toLowerCase()}`,
                  } as NotificationOptions);
                }
                // 292: the in-app notice (the island), only for a chat that is not open (this branch).
                if (showsInAppNotice({ fromSomeoneElse: fromPeer, control: content.startsWith('__'), heldByShield, doNotDisturb: !!dnd, chatMuted: mutedPeer, notificationsOn: notifEnabled })) {
                  const peerForIsland = String(msgConvPeer || '');
                  // The island names the sender only, never the message (lib/activities/types.ts).
                  notifyMessage(
                    resolveContactName(address || '', peerForIsland) || formatAddress(peerForIsland) || 'Someone',
                    peerForIsland ? () => { setActiveCommunity(null); setSidebarTab('chats'); setActivePeer(peerForIsland); setShowList(false); } : undefined,
                  );
                }
              }
              // A33: decided before the update from the list as it is now (a flag set inside the updater
              // was read before React ran it, so the new chat was never synced).
              const needsSync = !conversationsRef.current.some(c => c.peerAddress.toLowerCase() === bgPeerLower);
              // Another device may already have read this chat past this
              // message (its "read" can arrive before the message itself).
              const readElsewhereTs = address ? Number(getSynced(address, `read:${bgPeerLower}`) || 0) : 0;
              const countsAsUnread = fromPeer && readElsewhereTs < sentAtNs;
              const previewText = isSystemSignal(content) ? '' : clipPreview(lastMessageOf(mappedContent), 80);
              setConversations(prev => {
                const exists = prev.some(c => c.peerAddress.toLowerCase() === bgPeerLower);
                let updated;
                // Unread badge: a peer message in a chat that is not open adds
                // one; our own message from another device means we have seen
                // the chat there, so it clears.
                if (exists) {
                  const nextEntry = prev.find(c => c.peerAddress.toLowerCase() === bgPeerLower)!;
                  // A11: an older message (redelivered, resolved late) counts as unread but never moves the
                  // line back in time or replaces a newer preview.
                  const olderThanLine = toMs(nextEntry.lastAt) > (sentAtNs || 0);
                  const refreshed = {
                    ...nextEntry,
                    ...(isSystemSignal(content) || olderThanLine ? {} : { lastMessage: previewText }),
                    lastAt: olderThanLine ? nextEntry.lastAt : new Date(sentAtNs || Date.now()),
                    unreadCount: countsAsUnread ? (nextEntry.unreadCount || 0) + 1 : (fromPeer ? (nextEntry.unreadCount || 0) : 0),
                  };
                  updated = [refreshed, ...prev.filter(c => c.peerAddress.toLowerCase() !== bgPeerLower)];
                } else {
                  // (needsSync was decided above)
                  updated = [{
                    peerAddress: msgConvPeer,
                    lastMessage: previewText,
                    lastAt: new Date(sentAtNs || Date.now()),
                    unreadCount: countsAsUnread ? 1 : 0,
                  }, ...prev];
                }
                persistToLocal(updated);
                return updated;
              });
              if (needsSync && msgConvPeer && !isBgGroup) {
              }
            }
            } catch (msgErr) {
              console.error('[XMTP Stream] Error processing message:', msgErr);
              // A message whose handling throws is not shown: say so (it used to vanish silently).
              diag('drop', { msg: short(msg?.id), reason: 'error while handling', error: String((msgErr as Error)?.message ?? msgErr).slice(0, 120) });
            }
          }
          // The stream ended without an error. Messages that arrive before it reopens are not
          // streamed: the event shows how often this happens.
          diag('stream_ended', { restartInMs: 5000 });
          await new Promise(resolve => setTimeout(resolve, 5000));
      } catch (e: any) {
          const errMsg = (e?.message || String(e) || '').toLowerCase();
          // GroupInactive = stale MLS epoch. Silently re-sync and restart stream.
          const isGroupInactive = (
            errMsg.includes('group is inactive') ||
            errMsg.includes('groupinactive') ||
            errMsg.includes('group_inactive') ||
            errMsg.includes('inactive group')
          );
          if (!cancelled) {
            streamRestarts++;
            // M-055 (23 Dec 2026): same growth and cap as before, with jitter, so that thousands of
            // clients cut off together do not all come back in the same instant (lib/net/retry.ts).
            const backoffMs = backoffDelay(streamRestarts, { baseMs: 1000, factor: 1.5, maxMs: 15_000, jitter: 'equal' });
            diag('stream_restart', { n: streamRestarts, inMs: Math.round(backoffMs), groupInactive: isGroupInactive, error: errMsg.slice(0, 100) });
            if (!isGroupInactive) {
               console.warn('[Chat] global stream failed (will retry):', e);
            }
            try { await client.conversations.sync(); } catch {}
            // [FIX — 24 Nov 2026] Flush pending publishes on every stream restart:
            // messages prepared while the stream was down sit in the local XMTP
            // database unpublished. This also retries conversations that gave up.
            try { await flushPendingPublishes(); } catch {}
            reportDelivery('stream_restarted', `restart #${streamRestarts}`);
            await new Promise(resolve => setTimeout(resolve, backoffMs));
            continue; // restart the while loop → restart stream
          }
          break; // only exit if cancelled
        }
      } // end while
    })();

    return () => { 
      cancelled = true; 
      clearInterval(globalPoll); 
      window.removeEventListener('online', onResumeSync);
      document.removeEventListener('visibilitychange', onResumeSync);
      if (activeAbortController) activeAbortController.abort();
      groupAbortController.abort();
      dmAbortController.abort();
    };
  }, [client, address]);

  // XMTP must not run in two tabs of one browser at once (lib/xmtp/tab-presence.ts). One tab is
  // active: the one opened or chosen last. Any other tab leaves for a page that runs no XMTP client
  // and offers "Use here" (1 Dec 2026). During a call this tab keeps the call and only says so.
  // 24 Dec 2026: announced before the client starts, not after. The start needs the database that the other
  // window holds; starting first, the engine went on empty and as a new device (lib/xmtp/db-lock.ts).
  const wantsMessages = isConnected && !!address && !isEmailUser;
  useEffect(() => {
    if (!wantsMessages) return;
    const lease = watchTabLease(() => {
      reportDelivery('multi_tab', 'another tab runs an XMTP client');
      const callLive = useActivities.getState().activities.some((a) => a.kind === 'call' && a.state.phase !== 'ended');
      if (callLive) {
        toast(tr(OTHER_TAB_NOTICE.title), { description: tr(OTHER_TAB_NOTICE.description), duration: 20_000 });
        return;
      }
      window.location.replace(PAUSED_TAB_PATH);
    });
    return () => lease.stop();
  }, [wantsMessages]);

  //  Load messages when active peer changes 
  useEffect(() => {
    if (!client || !activePeer) return;

    let cancelled = false;
    let isFetching = false;

    const fetchHistorical = async (isInitial = false) => {
      if (isFetching || cancelled) return;
      isFetching = true;
      if (isInitial) setIsFetchingChat(true);
      try {
        // [1] Load instantly from IndexedDB cache
        const dmId = `dm-${activePeer.toLowerCase()}`;
        const clearTsMsInit = clearedAtMs(activePeer, [effectiveAddress, address]);

        try {
          const rawLocal = await chatDB.getMessagesForConversation(dmId, 100);
          // Earlier builds saved each sent message twice: once under its
          // temporary "optimistic-" id (timestamp in nanoseconds) and once
          // under its real XMTP id. Drop and delete the temporary copies so
          // conversations that already show duplicates heal on this load.
          // Signals kept as messages by an earlier build go too.
          const stale = (m: any) => typeof m.id === 'string' && (m.id.startsWith('optimistic-') || (isSystemSignal(m.content) && !String(m.content).startsWith(CALL_LOG_PREFIX)));
          const staleIds = (rawLocal || []).filter(stale).map((m: any) => m.id);
          if (staleIds.length) chatDB.deleteMessages(staleIds).catch(() => {});
          const localMsgs = (rawLocal || [])
            .filter((m: any) => !stale(m))
            .filter((m: any) => !isHidden(activePeer, m.id))
            .map((m: any) => ({ ...m, sentAtNs: toMs(m.sentAtNs ?? m.sentAt ?? m.sent) }))
            .filter((m: any) => clearTsMsInit === 0 || survivesClear(m.sentAtNs, clearTsMsInit) || isRescuedMessage(activePeer, m.id, [effectiveAddress, address]));
          if (localMsgs && localMsgs.length > 0 && !cancelled) {
            setMessages(prev => {
              // Re-read the cut-off here. Clear chat can land while this load
              // is in flight, and the filter above still has the old time.
              const cutNow = clearedAtMs(activePeer, [effectiveAddress, address]);
              const existingIds = new Set(prev.map(m => m.id));
              const newMsgs = localMsgs.filter(m => !existingIds.has(m.id) && (survivesClear(m.sentAtNs, cutNow) || isRescuedMessage(activePeer, m.id, [effectiveAddress, address])) && !isHidden(activePeer, m.id));
              if (newMsgs.length === 0) return prev;
              return [...prev, ...newMsgs].sort((a, b) => a.sentAtNs - b.sentAtNs);
            });
          }
        } catch (dbErr) {
          console.warn('[ChatDB] Failed to load local cache', dbErr);
        }

        // [2] Force a conversation sync first so messages sent from the other
        // device (phone ↔ PC) are available locally before the read.
        try {
          const convsAny = client.conversations as any;
          await convsAny.syncAll?.([0, 1]).catch(() => convsAny.sync?.());
        } catch {}
        // [3] Fetch fresh from XMTP network
        let raw = await getMessages(client, activePeer);
        if (cancelled) return;
        // Right after sign-in XMTP is still syncing its groups, and the first
        // read of a chat that has history can come back empty. Showing "Say
        // hello" then, and the real messages half a minute later, looked like
        // lost history. When the list already shows a last message for this
        // chat, keep the loader up and ask again a few times first.
        if (isInitial && raw.length === 0 && conversationsRef.current.some((c) => c.peerAddress.toLowerCase() === activePeer.toLowerCase() && !!c.lastMessage)) {
          for (const wait of [1500, 3000, 6000, 10000]) {
            await new Promise((r) => setTimeout(r, wait));
            if (cancelled) return;
            raw = await getMessages(client, activePeer);
            if (cancelled) return;
            if (raw.length > 0) break;
          }
        }
        console.log(`[XMTP fetchHistorical] raw msgs from network: ${raw.length} for peer ${activePeer.slice(0,10)}`);
        (window as any).__xmtp_raw_count = raw.length;
        (window as any).__xmtp_peer = activePeer;

        const isGroupPeer = isXmtpConversationId(activePeer);
        // Cast to plain string before the type-narrowing if/else so that
        // TypeScript does not narrow activePeer to `never` in the else branch.
        const activePeerStr: string = activePeer as string;
        // Capture the native XMTP conversation ID so the stream loop can
        // route messages correctly even when inboxId→address resolution fails.
        try {
          if (isGroupPeer) {
            const gIdLower = activePeer.toLowerCase();
            activeXmtpDmIdRef.current = gIdLower;
            activePeerInboxIdRef.current = '';
            standaloneGroupIdsRef.current.add(gIdLower);
            try {
              const conv = await client.conversations.getConversationById(activePeer);
              if (conv) {
                if (typeof conv.consentState === 'function' && typeof conv.updateConsentState === 'function') {
                  const st = await Promise.resolve(conv.consentState()).catch(() => 1);
                  if (st !== 1) await Promise.resolve(conv.updateConsentState(1)).catch(() => {});
                }
                const gName = typeof (conv as any).name === 'string' && (conv as any).name.trim() ? (conv as any).name.trim() : '';
                if (gName && gName !== 'Group Chat' && !hasSyncGroupName(gName)) {
                  setProfileNames(prev => {
                    if (prev[gIdLower] === gName) return prev;
                    const next = { ...prev, [gIdLower]: gName };
                    idleStorage.set('ledger_profile_names', () => JSON.stringify(next));
                    return next;
                  });
                }
              }
            } catch {}
          } else if (raw && raw.length > 0) {
            // BEST SOURCE OF TRUTH: The actual messages fetched
            const firstMsg = raw[0];
            const convoId = firstMsg.conversation?.id || firstMsg.conversationId || firstMsg.groupId;
            if (convoId) {
              activeXmtpDmIdRef.current = convoId;
              // Cache for stream routing: convoId → peer eth address
              convIdToPeer.current.set(convoId, activePeerStr.toLowerCase());
            }
            
            const selfId = (client as any).inboxId ?? "";
            const peerMsg = raw.find((m: any) => m.senderInboxId && m.senderInboxId !== selfId);
            if (peerMsg) activePeerInboxIdRef.current = peerMsg.senderInboxId;
          } else {
            // FALLBACK: Find existing DM in listDms safely without creating a ghost
            const { getAddress } = await import('viem');
            let normalizedPeer = activePeerStr;
            try { normalizedPeer = getAddress(activePeerStr); } catch {}
            
            const dms = await client.conversations.listDms();
            const selfId = (client as any).inboxId ?? "";
            let foundDm = null;
            
            for (const d of dms) {
              const pAddr = await extractPeerAddress(d, selfId, address || "", client).catch(() => null);
              if (pAddr && pAddr.toLowerCase() === normalizedPeer.toLowerCase()) {
                foundDm = d;
                break;
              }
            }
            
            if (foundDm) {
              activeXmtpDmIdRef.current = foundDm.id;
              const memberIds = typeof foundDm.members === 'function' 
                ? (await foundDm.members()).map((m: any) => m.inboxId) 
                : ((foundDm as unknown as { memberInboxIds?: string[] }).memberInboxIds ?? []);
              const peerId = memberIds.find((id: string) => id !== selfId) ?? "";
              if (peerId) activePeerInboxIdRef.current = peerId;
            }
          }
        } catch (e) {
          console.warn('[Ledger Chat] Failed to resolve DM IDs securely:', e);
        }
        
        const clearTsMs = clearedAtMs(activePeer, [effectiveAddress, address]);
        if (clearTsMs > 0) {
          raw = raw.filter((m: any) => survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, clearTsMs) || (m.id && isRescuedMessage(activePeer, String(m.id), [effectiveAddress, address])));
        }
        
        // FETCH PENDING MESSAGES (OFFLINE ROUTING)
        let pendingServer: any[] = [];
        try {
          const pRes = await fetch(`/api/chat/queue?address=${encodeURIComponent(address)}`, { 
            cache: 'no-store',
            credentials: 'include',
            headers: { 'x-web3-address': address || '' } });
          if (pRes.ok) {
            const pData = await pRes.json();
            const msgs = pData.messages;
            if (msgs && Array.isArray(msgs) && msgs.length > 0) {
               // Filter to messages from the active peer only
               const fromActivePeer = msgs.filter((p: any) => 
                 p.sender?.toLowerCase() === activePeer.toLowerCase()
               );
               pendingServer = fromActivePeer
                 .filter((p: any) => typeof p.content !== 'string' || !p.content.startsWith('__CALL_'))
                 .map((p: any) => ({
                   id: queueMessageId(p), // A14: stable, the same as the other reader
                   senderInboxId: activePeer.toLowerCase(),
                   senderAddress: activePeer.toLowerCase(),
                   content: p.content,
                   sentAtNs: new Date(p.createdAt ?? p.timestamp ?? Date.now()).getTime(),
                   conversationId: `dm-${activePeer.toLowerCase()}`,
                   isMe: false,
                   fromPeer: true,
                   viaServer: true,
                }));
              
              if (pendingServer.length > 0) {
                console.log(`[Offline Queue] Delivering ${pendingServer.length} queued messages from ${activePeer}`);
                // A15: removed from the server's queue only once stored on this device; confirming first
                // lost the message when the tab closed in between.
                const idsToAck = fromActivePeer.map((p: any) => p.id).filter(Boolean);
                if (idsToAck.length > 0) {
                  const stored = pendingServer;
                  chatDB.saveMessages(stored).then(() => fetch('/api/chat/queue', {
                    method: 'DELETE',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ids: idsToAck }),
                  })).catch(() => {});
                }
              }
            }
          }
        } catch (e) { console.warn('[Offline Queue] Failed to fetch pending messages:', e); }
        
        const rawMappedMsgs = raw
          .filter((m: any) => !isControlMessage(m))
          .map((m: any) => {
            const content = contentText(m, m.fallback || 'Encrypted Data');
            return {
              id: m.id,
              senderInboxId: m.senderInboxId,
              content: content,
              sentAtNs: nsToDate(m.sentAtNs ?? m.sentAt).getTime(),
              conversationId: `dm-${activePeer.toLowerCase()}`
            };
          })
          .filter((m: any) => {
             if (typeof m.content === 'string') {
                 const lc = m.content.toLowerCase();
                 if (lc.includes('initiatedbyinboxid')) return false;
                 if (lc.includes('from cursor')) return false;
                 if (lc.includes('group is inactive') || lc.includes('groupinactive')) return false;
                 if (lc.includes('originator_id') || lc.includes('sequence_id')) return false;
             }
             return true;
          });

        let combined = [...rawMappedMsgs, ...pendingServer].sort((a, b) => a.sentAtNs - b.sentAtNs);
        if (clearTsMs > 0) {
          combined = combined.filter((m: any) => survivesClear(m.sentAtNs, clearTsMs) || (m.id && isRescuedMessage(activePeer, String(m.id), [effectiveAddress, address])));
        }
        const mappedMsgs: any[] = [];
        const reactions: Record<string, Record<string, string[]>> = {};
        const readReceipts = new Set<string>();
        const deliveredReceipts = new Set<string>();
        const revokedIds = new Set<string>();
        let latestPinnedId: string | null = null;
        let sawPinSignal = false;
        const historicalEdits: Record<string, string> = {};
        let lastPeerMsgId: string | null = null;

        // [BUG FIX] Collect __VOTE__ signals from history so polls show correct tallies on load
        const historicalPollVotes: Record<string, Record<string, number>> = {};
        for (const m of combined) {
          const content = m.content;
          if (typeof content === 'string' && content.startsWith('__VOTE__')) {
            const parts = content.replace('__VOTE__', '').split('__::');
            if (parts.length >= 2) {
              const targetPollId = parts[0];
              const optionIndex = parseInt(parts[1], 10);
              const sender = m.senderInboxId || 'peer';
              if (!historicalPollVotes[targetPollId]) historicalPollVotes[targetPollId] = {};
              historicalPollVotes[targetPollId][sender] = optionIndex;
            }
          }
        }

        // Revokes in history count only from the author of the message they name (message-authority.ts).
        const historyById = new Map<string, any>(combined.map((x: any) => [x.id, x]));
        for (const m of combined) {
          const content = m.content;
          const recordSig = () => {
            if (m?.id) {
              processedPollSignalIdsRef.current.add(String(m.id));
              if (processedPollSignalIdsRef.current.size > 4000) {
                const first = processedPollSignalIdsRef.current.values().next().value;
                if (first) processedPollSignalIdsRef.current.delete(first);
              }
            }
          };
          if (typeof content === 'string' && content.startsWith('__REACT__')) {
            recordSig();
            const parts = content.split('__::');
            if (parts.length >= 2) {
              const targetId = parts[0].replace('__REACT__', '');
              const emoji = parts.slice(1).join('__::');
              const sender = m.senderInboxId || 'unknown';
              if (!reactions[targetId]) reactions[targetId] = {};
              if (!reactions[targetId][emoji]) reactions[targetId][emoji] = [];
              if (!reactions[targetId][emoji].includes(sender)) reactions[targetId][emoji].push(sender);
            }
          } else if (typeof content === 'string' && content.startsWith('__READ__')) {
            recordSig();
            const readId = content.replace('__READ__', '');
            readReceipts.add(readId);
          } else if (typeof content === 'string' && content.startsWith('__DELIVERED__')) {
            recordSig();
            deliveredReceipts.add(content.replace('__DELIVERED__', ''));
          } else if (typeof content === 'string' && content.startsWith('__PIN__')) {
            recordSig();
            latestPinnedId = content.replace('__PIN__', '');
            sawPinSignal = true;
          } else if (typeof content === 'string' && content.startsWith('__UNPIN__')) {
            recordSig();
            latestPinnedId = null;
            sawPinSignal = true;
          } else if (typeof content === 'string' && content.startsWith('__EDIT__')) {
            recordSig();
            // Phase 4: Apply edits found in historical messages, anchored to the edit's timestamp.
            const editParts = content.replace('__EDIT__', '').split('__::');
            if (editParts.length >= 2) {
              const editTargetId = editParts[0];
              const editNewContent = editParts.slice(1).join('__::');
              const editAt = sentAtMs(m.sentAtNs) ?? Date.now();
              if (mayEdit(historyById.get(editTargetId), m.senderInboxId, editAt)) {
                historicalEdits[editTargetId] = editNewContent;
              }
            }
          } else if (typeof content === 'string' && content.startsWith('__REVOKE__')) {
            recordSig();
            const revId = content.replace('__REVOKE__', '');
            if (mayRevoke(historyById.get(revId), m.senderInboxId)) {
              revokedIds.add(revId);
              markRevoked(revId);
              chatDB.deleteMessages([revId]).catch(() => {});
            }
          // [BUG FIX] Skip __VOTE__ signals from main message list — they are control signals only
          } else if (typeof content === 'string' && content.startsWith('__VOTE__')) {
            // Already processed above — skip rendering as bubble
          } else if (typeof content === 'string' && !isSystemSignal(content)) {
             // [CRITICAL FIX] senderInboxId is an XMTP hash, not an eth address!
             // To know if it's from the peer, check if it is NOT from us.
             const selfId = (client as any).inboxId;
             const isFromPeer = m.senderInboxId !== selfId;
             
             if (isFromPeer) {
               lastPeerMsgId = m.id;
             }
             if (content.startsWith('__BURN_')) {
               const parts = content.split('__::');
               if (parts.length >= 2) {
                 const seconds = parseInt(parts[0].replace('__BURN_', ''), 10);
                 m.content = parts.slice(1).join('__::');
                 m.burnAtNs = m.sentAtNs + (seconds * 1000);
               }
             }
             // [CRITICAL FIX] Apply historical poll votes to POLL messages.
             // The pollId in a VOTE is the deterministic parts[0] of the POLL payload,
             // NOT m.id. So we must look up votes by extracting pollPayloadId from content.
             if (content.startsWith('__POLL__')) {
               const pollPayloadId = content.replace('__POLL__', '').split('__::')[0];
               const votes = historicalPollVotes[pollPayloadId] || historicalPollVotes[m.id] || null;
               if (votes) m.pollVotes = votes;

             }
             mappedMsgs.push(m);
          }
          // __CALL_ signals are control-only; intentionally not pushed to mappedMsgs.
        }

        // Call log: every call signal in this conversation's history, from both
        // sides, rebuilt into "Missed voice call" / "Outgoing call · 2:31" bubbles.
        {
          const selfIdForCalls = (client as any).inboxId;
          const callSigs: CallSignal[] = combined
            .filter((m: any) => isCallSignal(m.content))
            .map((m: any) => ({ id: m.id, content: m.content, sentAtMs: m.sentAtNs, fromMe: m.senderInboxId === selfIdForCalls, senderInboxId: m.senderInboxId }));
          addCallSignalsRef.current(activePeer, callSigs);
        }

        if (latestPinnedId) {
          setPinnedMessageId(latestPinnedId);
          if (activePeer) {
            try { localStorage.setItem(`ledger_pinned_${activePeer.toLowerCase()}`, latestPinnedId); } catch {}
            if (address) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: latestPinnedId }); } catch {} }
          }
        } else if (sawPinSignal && latestPinnedId === null) {
          // __UNPIN__ was the last pin signal — clear pinned state.
          setPinnedMessageId(null);
          if (activePeer) {
            try { localStorage.removeItem(`ledger_pinned_${activePeer.toLowerCase()}`); } catch {}
            if (address) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: null }); } catch {} }
          }
        }

        // Publish read receipt for this chat on this device so the other device(s)
        // know we have read up to now.
        if (!document.hidden) publishReadRef.current(activePeer);

        // Apply metadata to actual messages
        // Design 077: a message deleted for everyone stays as one line, without its words (lib/chat/revoked-tombstone.ts).
        const processedMsgs = mappedMsgs.map(m => (revokedIds.has(m.id) ? tombstoneOf(m) : m)).filter(m => !isHidden(activePeer, m.id) && (!m.burnAtNs || m.burnAtNs > Date.now()));
        const editedHistMsgs: any[] = [];
        for (const m of processedMsgs) {
          if (isTombstone(m)) continue; // a deleted message takes no edit, reaction or receipt
          if (historicalEdits[m.id] !== undefined && m.content !== historicalEdits[m.id]) {
            m.content = historicalEdits[m.id];
            m.edited = true;
            editedHistMsgs.push(m);
          }
          if (reactions[m.id]) m.reactions = reactions[m.id];
          if (readReceipts.has(m.id)) m.status = 'read';
          else if (deliveredReceipts.has(m.id) && m.status !== 'read') m.status = 'delivered';
        }
        if (editedHistMsgs.length > 0) chatDB.saveMessages(editedHistMsgs).catch(() => {});

        // Auto-send read receipt if there is an unread DM message from the peer
        // D31: never a read receipt to a request still held by the G8 shield.
        if (lastPeerMsgId && !isGroupPeer && !g8Hold(activePeerStr.toLowerCase())) {
          const receiptKey = `ledger_receipt_${address.toLowerCase()}_${activePeerStr.toLowerCase()}`;
          if (localStorage.getItem(receiptKey) !== lastPeerMsgId) {
            idleStorage.set(receiptKey, lastPeerMsgId);
            sendMessage(client, activePeerStr, `__READ__${lastPeerMsgId}`, address).catch(e => console.warn('Failed to send read receipt', e));
          }
        }

        // ── POLL MERGE WITH FULL DEDUPLICATION ───────────────────────────────
        // Register all newly fetched real IDs in confirmedMsgIds so the stream
        // cannot double-insert them when the echo arrives after the poll.
        processedMsgs.forEach((m: any) => confirmedMsgIds.current.add(m.id));
        
        // ─────────────────────────────────────────────────────────────────────
        // CRITICAL FIX: PURELY ADDITIVE MERGE
        // We NEVER replace the message list — we only add messages not yet present.
        // This prevents poll failures (empty array from XMTP) from wiping optimistic
        // messages or stream-received messages that haven't been confirmed yet.
        // ─────────────────────────────────────────────────────────────────────
        setMessages(prev => {
          // Build a set of all IDs currently in state for O(1) lookup
          const existingIds = new Set(prev.map(m => m.id));
          
          // Only add messages we haven't seen before (truly new from poll)
          let newConfirmed = processedMsgs.filter((m: any) => !existingIds.has(m.id));
          
          // [BUG FIX] CLEAR CHAT GUARD FOR RT STREAM
          // Filter out messages older than the user's local clear timestamp,
          // otherwise every poll re-injects the deleted history.
          const clearTsMsRt = clearedAtMs(activePeer, [effectiveAddress, address]);
          if (clearTsMsRt > 0) {
            newConfirmed = newConfirmed.filter((m: any) => survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, clearTsMsRt) || (m.id && isRescuedMessage(activePeer, String(m.id), [effectiveAddress, address])));
          }
          
          // ── KEY GUARD ──────────────────────────────────────────────────────
          // If the poll returned NOTHING new, return prev UNCHANGED.
          // This is what prevents an empty XMTP response from wiping all messages.
          // ──────────────────────────────────────────────────────────────────
          if (newConfirmed.length === 0) return prev;

          const selfInboxLower = ((client as any)?.inboxId || '').toLowerCase();
          const finalMessages = reconcileIncomingBatch(prev, newConfirmed, {
            selfInboxId: selfInboxLower,
          });
          
          // Save all new confirmed messages to IndexedDB
          chatDB.saveMessages(newConfirmed).catch(e => console.warn('[ChatDB] Failed to save msgs:', e));
          chatDB.saveConversation({
            peerAddress: activePeer.toLowerCase(),
            lastAt: newConfirmed[newConfirmed.length - 1].sentAtNs
          }).catch(() => {});

          return finalMessages;
        });

        // Keep the sidebar conversation preview synced with the newest surviving message
        const visibleHistorical = processedMsgs.filter((m: any) => typeof m.content === 'string' && !isSystemSignal(m.content) && !m.id?.startsWith('__calllog_'));
        if (visibleHistorical.length > 0 && !cancelled) {
          const newest = visibleHistorical[visibleHistorical.length - 1];
          const pLower = activePeer.toLowerCase();
          unmarkDeleted(pLower, [effectiveAddress, address]);
          setConversations(prev => {
            const existing = prev.find(c => c.peerAddress.toLowerCase() === pLower);
            const newestPreview = clipPreview(lastMessageOf(newest.content), 80);
            const newestDate = new Date(newest.sentAtNs || Date.now());
            const existingMs = existing?.lastAt ? new Date(existing.lastAt).getTime() : 0;
            if (existing && existing.lastMessage && existingMs >= newest.sentAtNs) {
              return prev;
            }
            const next = existing
              ? prev.map(c => c.peerAddress.toLowerCase() === pLower ? { ...c, lastMessage: newestPreview, lastAt: newestDate } : c)
              : [{ peerAddress: activePeer, lastMessage: newestPreview, lastAt: newestDate }, ...prev];
            persistToLocal(next);
            return next;
          });
        }

      } catch (e) {
        console.warn('[Chat] load messages failed:', e);
      } finally {
        isFetching = false;
        setIsFetchingChat(false);
      }
    };

    fetchHistorical(true);

    // Fallback for the open conversation's history. The stream and the global
    // sync already cover it; this catches anything both missed. 15 s + jitter, visible
    // tabs only (was 30 s). The tighter interval ensures cross-device messages
    // from phone ↔ PC converge within one cycle.
    // 1 Dec 2026: 6 s (was 15 s), so a message from the person's other device or from the peer
    // shows within seconds even when the stream dropped. Visible tabs and the open chat only.
    const pollId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchHistorical(false);
    }, 6_000 + Math.floor(Math.random() * 1500));

    // 23 Dec 2026: earlier messages relayed by another device of the person (lib/sync/history-relay.ts)
    // show in the open chat at once, not at the next poll.
    const openKey = `dm-${activePeer.toLowerCase()}`;
    const onRelayed = (e: Event) => {
      const d = (e as CustomEvent<HistoryRelayedDetail>).detail;
      if (d?.count && d.conversationIds.includes(openKey)) fetchHistorical(false);
    };
    window.addEventListener(HISTORY_RELAYED_EVENT, onRelayed);


    return () => {
      cancelled = true;
      clearInterval(pollId);
      window.removeEventListener(HISTORY_RELAYED_EVENT, onRelayed);
    };
  }, [client, activePeer, address]);

  // Incoming contact requests for the bell (23 Dec 2026): its own effect, so the count is right with no
  // chat open and before XMTP is ready (it used to live in the open chat's effect above).
  useEffect(() => {
    if (!address) { setPendingIncomingCount(0); return; }
    const fetchFriendRequests = async () => {
      if (!address) return;
      try {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const res = await fetch('/api/chat/contacts/request?direction=incoming', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.requests)) setPendingIncomingCount(data.requests.length);
        }
      } catch (e) {}
    };
    const friendRequests = pacedWhileLive(fetchFriendRequests, 'contacts');
    refreshBellRef.current = () => { friendRequests.now(); refreshInboxRef.current(); };
    friendRequests.now();
    const offReqEvent = userEvents.on('contacts', friendRequests.now);
    const stopReqPoll = every(60_000, friendRequests.poll); // 2 Dec 2026: 60 s (was 30 s); phase 3: 10 min while live
    return () => { refreshBellRef.current = () => {}; stopReqPoll(); offReqEvent(); };
  }, [address]);

  const attemptedGroupInboxesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!client || !activePeer || !isXmtpConversationId(activePeer)) return;
    const selfInboxLower = ((client as any)?.inboxId || '').toLowerCase();
    const activeConvoId = `dm-${activePeer.toLowerCase()}`;
    const missing: string[] = [];
    for (const m of messages) {
      if (m.conversationId !== activeConvoId) continue;
      const inbox = String((m as any).senderInboxId || '').trim();
      const inboxLower = inbox.toLowerCase();
      if (!inboxLower || inboxLower === selfInboxLower) continue;
      if (groupSenderAddrs[inboxLower] || attemptedGroupInboxesRef.current.has(inboxLower)) continue;
      attemptedGroupInboxesRef.current.add(inboxLower);
      missing.push(inbox);
    }
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const inbox of missing) {
        if (cancelled) return;
        const addr = await resolveSenderAddress(inbox, client).catch(() => null);
        if (!cancelled && addr && /^0x[a-fA-F0-9]{40}$/.test(addr)) {
          const lower = inbox.toLowerCase();
          const addrLower = addr.toLowerCase();
          setGroupSenderAddrs(prev => prev[lower] === addrLower ? prev : { ...prev, [lower]: addrLower });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [client, activePeer, messages.length, groupSenderAddrs]);

  // [BUG FIX] Separate flag for opening a new conversation — previously used the shared
  // 'sending' flag, which caused executeSend to silently abort the user's first message
  // because (!isSystemSignal && sending) returned true while the peer lookup was in-flight.
  const [isStartingConversation, setIsStartingConversation] = useState(false);

  const handleStartConversationWithPeerRef = useRef<((peerAddr: string) => Promise<void>) | null>(null);
  const handleStartConversationWithPeer = async (peerAddr: string) => {
      if (!client || !peerAddr || isStartingConversation) return;
      setIsStartingConversation(true);
      try {
        let peer = peerAddr.trim();
        if (peer.toLowerCase().startsWith('ethereum:')) {
            peer = peer.substring(9).split('@')[0];
        }

        // A profile link or QR code (https://ledgerchat.org/u#token), or an exact @username.
        // Never "the first search result": a display name is not unique, so taking the first
        // match could open a chat with someone who merely shares a name.
        const linkToken = parseProfileLink(peer);
        // Opening someone by their QR code, link or exact @username adds them as a contact: they get a
        // request in Contact Requests (components/chat/ContactRequestsPanel.tsx), as in other apps.
        let addedByHandle = false;
        if (linkToken) {
          try {
            const hit = await openProfileLink(linkToken);
            if (!hit) {
              toast.error(tr("This link or QR code no longer works. Ask for a new one."));
              setIsStartingConversation(false);
              return;
            }
            if (hit.moved) toast.warning(tr("@{username} is not the account it was the last time you looked. Make sure it is the same person before you write.", { username: hit.username }), { duration: 15_000 });
            peer = hit.address;
            addedByHandle = true;
          } catch (e) {
            toast.error(tr((e as Error).message));
            setIsStartingConversation(false);
            return;
          }
        } else if (!/^[0-9a-fA-F]{32}$/.test(peer) && (!peer.startsWith('0x') || (peer.length !== 42 && peer.length !== 66))) {
          if (!looksLikeUsername(peer)) {
            toast.error(tr("Enter an exact @username, a Ledger Chat link, or a wallet address that starts with 0x."));
            setIsStartingConversation(false);
            return;
          }
          try {
            const hit = await lookupUsername(peer);
            if (!hit) {
              toast.error(tr("Nobody has the username @{toLowerCase}. Check the spelling: usernames must match exactly.", { toLowerCase: peer.replace(/^@+/, '').toLowerCase() }));
              setIsStartingConversation(false);
              return;
            }
            if (hit.moved) toast.warning(tr("@{username} is not the account it was the last time you looked. Make sure it is the same person before you write.", { username: hit.username }), { duration: 15_000 });
            peer = hit.address;
            addedByHandle = true;
          } catch (e) {
            toast.error(tr((e as Error).message));
            setIsStartingConversation(false);
            return;
          }
        }

        if (addedByHandle && /^0x[a-fA-F0-9]{40}$/.test(peer)) {
          const target = peer.toLowerCase();
          const known = conversationsRef.current.some(c => c.peerAddress?.toLowerCase() === target);
          if (!known && target !== (address || '').toLowerCase()) {
            // Fire and forget: the server keeps one request per pair, rate-limits, and hides blocks.
            fetch('/api/chat/contacts/request', {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ toAddress: target }),
            }).catch(() => {});
          }
        }

        // Accept EVM (0x+40), Aztec (0x+64), or XMTP group conversation IDs (32 hex chars).
        const isGroupId = /^[0-9a-fA-F]{32}$/.test(peer);
        if (!isGroupId && !/^0x[a-fA-F0-9]{40}([a-fA-F0-9]{24})?$/.test(peer)) {
            toast.error(tr("Enter a wallet address that starts with 0x, or a @username."));
            setIsStartingConversation(false);
            return;
        }
        if (isGroupId) {
            peer = peer.toLowerCase();
            standaloneGroupIdsRef.current.add(peer);
        }

        if (peer && !isGroupId) {
            let canMsg = canReceiveCache.current.get(peer.toLowerCase());
            if (canMsg !== true) {
                const reg = await peerRegistration(peer);
                if (reg === 'yes') {
                    canReceiveCache.current.set(peer.toLowerCase(), true);
                } else if (reg === 'no') {
                    toast.info(tr("This person has not turned on Ledger Chat yet, so messages cannot reach them. Ask them to open ledgerchat.org and sign in once."));
                }
            }
        }

        unmarkDeleted(peer.toLowerCase(), [effectiveAddress, address]);
        if (address) {
          try { setSynced(address.toLowerCase(), { [`deleted:${peer.toLowerCase()}`]: null }); } catch {}
        }
        const newConv = { peerAddress: peer, lastMessage: '', lastAt: new Date() };

        // A33: decided from the list as it is now, not inside the updater.
        const needsSync = !conversationsRef.current.some(c => c.peerAddress.toLowerCase() === peer.toLowerCase());
        setConversations(prev => {
            const exists = prev.find(c => c.peerAddress.toLowerCase() === peer.toLowerCase());
            if (exists) return prev;
            const updated = [newConv, ...prev];
            persistToLocal(updated);
            return updated;
        });
        if (needsSync && !isGroupId) {
        }

        const dmId = `dm-${peer.toLowerCase()}`;
        peerToConvId.current.set(peer.toLowerCase(), dmId);
        convIdToPeer.current.set(dmId, peer);
        activePeerDmIdRef.current = dmId;

        setActivePeer(peer);
        setShowList(false);
        setPeerInput('');
        setShowScanner(false);
        setShowNewChat(false);
      } catch {
        alert(tr("Invalid address."));
      } finally {
        setIsStartingConversation(false);
      }
  };
  handleStartConversationWithPeerRef.current = handleStartConversationWithPeer;

  const handleStartConversation = async () => handleStartConversationWithPeer(peerInput);

  // Resolves true only when XMTP took the message; every refusal or failure resolves false.
  // `to`: the person a call signal is for. A call started from the Calls tab or a scheduled call
  // changes the open chat in the same tap, before React has re-rendered: without `to` the offer went
  // to the chat that was open before (another person rang) or nowhere.
  const executeSend = async (content: string, opts: { to?: string } = {}): Promise<boolean> => {
    // L23: a call signal goes only to the person it names. Falling back to the open chat sent a
    // decline or a hang-up of an unidentified call to whoever's chat was open.
    const isCallSig = isCallSignalText(content);
    if (isCallSig && !opts.to) {
      console.warn('[Call] signal without a recipient not sent');
      return false;
    }
    const activePeer = opts.to || activePeerState;
    // Blocked by me: nothing is sent until I unblock (fail closed).
    if (activePeer && blockedPeersRef.current.has(activePeer.toLowerCase())) {
      toast.error(tr("You blocked this contact. Unblock to send messages."));
      return false;
    }
    // 1. App Store Compliance: Content Moderation & Rate Limiting
    // L24: call signals have their own limits. Answer, decline and hang-up are never held back (a
    // hang-up refused as "too many messages" left the other person in the call).
    const callBucket = isCallSig ? callSignalBucket(content) : null;
    if (callBucket === 'offer' || callBucket === 'reaction') {
      const lim = callBucket === 'offer' ? CALL_OFFER_LIMIT : CALL_REACTION_LIMIT;
      if (!checkRateLimit(`${address || 'anon'}:call-${callBucket}`, lim.max, lim.windowMs)) return false;
    } else if (!isCallSig && !checkRateLimit(address || 'anon', 60, 60000)) {
      toast.error(tr("You are sending messages too quickly. Wait a moment."));
      return false;
    }
    // Agreement invitations and Aztec address announcements are sent exactly
    // as built: no reply or thread wrapper, no text transforms, no
    // disappearing timer, never to the plain-text offline outbox (an
    // invitation carries the agreement's secrets).
    const isAgreementMsg = isAgreementMessage(content);
    // Encrypted attachments carry their key in the text, like agreements: no
    // moderation or text transforms (which could alter the key), never the
    // plain-text offline outbox. Unlike agreements they may be replied to and
    // keep the chat's disappearing timer.
    const isAttachmentMsg = isAttachmentMessage(content);
    // Scheduled-call invitations are structured too: sent exactly as built.
    const isMeetingMsg = parseMeeting(content) !== null;
    // A record pointer carries its key. It is sent as built, never rewritten,
    // and never parked in the plain-text offline outbox.
    const isRecordMsg = isRecordMessage(content);
    const isOpaqueMsg = isAgreementMsg || isAttachmentMsg || isMeetingMsg || isRecordMsg;
    if (isOpaqueMsg && isOffline) {
      toast.error(isAgreementMsg ? tr("You are offline. Agreements are only sent while connected.") : isMeetingMsg ? tr("You are offline. Invitations are only sent while connected.") : isRecordMsg ? tr("You are offline. Records are only sent while connected.") : tr("You are offline. Attachments are only sent while connected."));
      return false;
    }
    const moderationFlag = isOpaqueMsg ? null : moderateContent(content);
    if (moderationFlag) {
      toast.error(tr(moderationFlag));
      return false;
    }
    trackMessageSent(activePeer || undefined);

    if (!client || !activePeer || !content.trim() || !address) return false;
    
    const isReaction = content.startsWith('__REACT__');
    const isVote = content.startsWith('__VOTE__');
    const isSignal = isSystemSignal(content);
    // No "one message at a time" gate any more: each message shows at once and the network sends
    // go through sendQueueRef in order (lib/chat/optimistic-send.ts).

    // Direct local state sync for PIN/UNPIN signals
    if (content.startsWith('__PIN__')) {
      const pId = content.replace('__PIN__', '');
      setPinnedMessageId(pId);
      if (activePeer) localStorage.setItem(`ledger_pinned_${activePeer.toLowerCase()}`, pId);
      if (address && activePeer) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: pId }); } catch {} }
    } else if (content.startsWith('__UNPIN__')) {
      setPinnedMessageId(null);
      if (activePeer) localStorage.removeItem(`ledger_pinned_${activePeer.toLowerCase()}`);
      if (address && activePeer) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: null }); } catch {} }
    }

    // Phase 2: Message Quoting
    let finalContent = content;
    // The composer already quoted it (handleSend): once is enough, and a second quote outside a
    // disappearing wrapper kept the message from disappearing.
    if (replyingTo && !isSignal && !isAgreementMsg && !isRecordMsg && !hasQuote(content)) {
      const snippet = (carriesSecret(replyingTo.content) ? formatMessagePreview(replyingTo.content) : (replyingTo.content || '')).replace(/__/g, '').slice(0, 80);
      finalContent = `__REPLY__${replyingTo.id}__SNIPPET__${snippet}__::${content}`;
      setReplyingTo(null);
    }
    // Thread support
    if (threadParentId && !isSignal && !isAgreementMsg && !isRecordMsg) {
      // Inside a disappearing wrapper, so the message still disappears (it is read from the start).
      const burn = /^__BURN_\d+__::/.exec(finalContent)?.[0] ?? '';
      finalContent = `${burn}__THREAD__${threadParentId}__::${finalContent.slice(burn.length)}`;
      setThreadParentId(null);
    }

    // Smart macros
    if (ledgerSettings?.smart_macros && !isSignal && !isOpaqueMsg) {
      if (content.trim() === '/add') { finalContent = `My wallet: ${address}`; }
    }
    // Tone translator  
    if (ledgerSettings?.tone_translator && !isSignal && !isOpaqueMsg) {
      finalContent = finalContent
        .replace(/\bfuck(ing)?\b/gi, 'strongly disagree')
        .replace(/\bshit\b/gi, 'situation')
        .replace(/\bbitch\b/gi, 'person')
        .replace(/\basshole\b/gi, 'individual')
        // Grouped so "oxymoron" or "stupidity" are left alone.
        .replace(/\b(idiot|moron|stupid)\b/gi, 'someone with a different view');
    }

    // Disappearing messages: a timer set for this chat wins over the global one.
    if (!isSignal && !isAgreementMsg && !isRecordMsg) {
      let chatTimer = 'off';
      try { chatTimer = localStorage.getItem('ledger_disappearing_' + activePeer.toLowerCase()) || 'off'; } catch {}
      const secs = sendBurnSeconds(chatTimer, ledgerSettings?.auto_delete_timer);
      if (secs) finalContent = `__BURN_${secs}__::${finalContent}`;
    }

    // ── Messages are 100% free — no QD deduction per message (Axel strategy) ──
    // Chat must always be free. QDs are only for optional premium features.
    // Rate limiting is handled by the checkRateLimit() call above.

    // A signal (call, typing, read, reaction) is not the draft being sent: it must not wipe the draft
    // of the chat it goes to (a hang-up used to clear what you were writing to that person).
    if (address && !isSignal) {
        localStorage.removeItem(`ledger_draft_${address.toLowerCase()}_${activePeer.toLowerCase()}`);
    }

    const optimisticId = newOptimisticId();
    // Not kept: what carries a key, calls, and payment notices, which have their own list (notice-outbox.ts).
    const parked = !isOpaqueMsg && !isCallSig && !carriesSecret(finalContent) && !parsePaymentMessage(content) && (isOffline || (!isSignal && !isReaction));

    let displayContent = finalContent;
    let burnAtNs: number | undefined = undefined;
    if (finalContent.startsWith('__BURN_')) {
      const parts = finalContent.split('__::');
      if (parts.length >= 2) {
        const seconds = parseInt(parts[0].replace('__BURN_', ''), 10);
        displayContent = parts.slice(1).join('__::');
        burnAtNs = Date.now() + (seconds * 1000);
      }
    }

    try {
      if (!isReaction && !isSignal) {
        // ─── OPTIMISTIC INSERT ────────────────────────────────────────────────────
        // Register the content in the map BEFORE inserting, so the stream echo
        // can find and replace this optimistic message atomically when it arrives.
        optimisticContentMap.current.set(finalContent, optimisticId); // FIX: must match what XMTP echoes back

        // Shown in this same tick, as "Sending" (clock) until XMTP returns its id.
        const optimisticMsg = optimisticMessage({
          id: optimisticId,
          senderInboxId: client?.inboxId || '',
          content: displayContent,
          burnAtNs,
          conversationId: `dm-${activePeer.toLowerCase()}`
        });
        setMessages(prev => insertOptimistic(prev, optimisticMsg));

        // Clear typing indicator immediately
        stopTypingSignal();
      } else if (isReaction) {
        // Phase 2: Optimistic Reaction Insert
        const parts = finalContent.split('__::');
        if (parts.length >= 2) {
          const targetId = parts[0].replace('__REACT__', '');
          const emoji = parts.slice(1).join('__::');
          const sender = client?.inboxId || 'me';
          setMessages(prev => prev.map(m => {
            if (m.id === targetId) {
              const reactions = m.reactions || {};
              const users = reactions[emoji] || [];
              if (!users.includes(sender)) {
                return { ...m, reactions: { ...reactions, [emoji]: [...users, sender] } };
              }
            }
            return m;
          }));
        }
      }

      // No sound when you send (it was found intrusive); incoming messages still chime if enabled.
      triggerHaptic(ledgerSettings?.haptics_intensity ?? 0);

      // Kept on this device until XMTP has published it, so closing the app in between loses nothing
      // (lib/chat/outbox.ts). Never a call signal (L25): sent when the network came back, an offer rang
      // the other person for a call long over. Never a message that carries a key (isOpaqueMsg).
      if (parked) {
        park(localOutbox(address), { id: optimisticId, peer: activePeer, content: finalContent, at: Date.now() });
        if (isOffline) toast.info(tr("You are offline. This message will be sent when you reconnect."));
      }

      // ALWAYS send via XMTP / offline queue — works both online AND offline.
      // sendMessage() handles: XMTP retries, fallback to DB offline queue, and
      // guarantees delivery when the recipient opens Ledger Chat.
      // Messages go out in the order they were typed (one queue); call and typing signals skip
      // the queue so a call is never held behind a slow message.
      const peerAtSend = activePeer;
      const realId = isSignal
        ? await sendMessage(client, peerAtSend, finalContent, address)
        : await sendQueueRef.current.run(() => sendMessage(client, peerAtSend, finalContent, address));

      // ── Swap the optimistic bubble for the real message, by id ──────────────
      // Pairing them by content (when the stream echo or the 12 s poll arrived)
      // missed whenever the content had been transformed, and the optimistic
      // copy was also written to IndexedDB under its temporary id with a
      // nanosecond timestamp. On every reload both copies came back: the
      // duplicates users saw. XMTP now hands back the real id at send time.
      if (parked) {
        // Published: done. Stored by XMTP but not published yet: it retries by itself while the app is
        // open; the entry stays so that the next start finishes it, without sending it twice.
        if (realId && !waitsToPublish(client, peerAtSend)) unpark(localOutbox(address), optimisticId);
        else leaveParked(localOutbox(address), optimisticId);
      }

      if (realId && finalContent.startsWith('__CALL_')) {
        // Our own call signal goes into the call log right away, without
        // waiting for the stream to echo it back.
        addCallSignalsRef.current(activePeer, [{ id: realId, content: finalContent, sentAtMs: Date.now(), fromMe: true, senderInboxId: (client as any)?.inboxId }]);
      }

      if (realId && !isReaction && !isSignal) {
        optimisticContentMap.current.delete(finalContent);
        confirmedMsgIds.current.add(realId);
        const curClearCut = clearedAtMs(peerAtSend, [effectiveAddress, address]);
        const sentAtMs = Math.max(Date.now(), curClearCut > 0 ? curClearCut + 1 : 0);
        unmarkDeleted(peerAtSend.toLowerCase(), [effectiveAddress, address]);
        if (address) {
          try { setSynced(address.toLowerCase(), { [`deleted:${peerAtSend.toLowerCase()}`]: null }); } catch {}
        }
        // The stream echo may already have put the real message in: then our copy is dropped.
        setMessages(prev => confirmOptimistic(prev, optimisticId, realId).map(m => (m.id === realId ? applyEarlyReceipt(m) : m)));
        // Persist the REAL message (never the optimistic id) so it survives reloads.
        import('@/lib/chat/indexeddb').then(({ chatDB }) => {
          chatDB.saveMessages([{
            id: realId,
            senderInboxId: (client as any)?.inboxId || '',
            senderAddress: address.toLowerCase(),
            content: displayContent,
            burnAtNs,
            sentAtNs: sentAtMs, // milliseconds, like every other message in the chat
            conversationId: `dm-${activePeer.toLowerCase()}`,
            status: 'sent',
          }]).catch(() => {});
        }).catch(() => {});
      }

      if (!isReaction && !isSignal) {
        // UPDATE LOCAL ADDRESS BOOK
        // Capture stable copies before setState to avoid stale-closure
        // ReferenceError when React replays the updater function.
        const _lastMessage = lastMessageOf(displayContent);
        const _peerAddr = activePeer;
        setConversations(prev => {
          const updated = prev.find(c => c.peerAddress.toLowerCase() === _peerAddr.toLowerCase())
            ? prev.map(c => c.peerAddress.toLowerCase() === _peerAddr.toLowerCase() ? { ...c, lastMessage: _lastMessage, lastAt: new Date() } : c)
            : [{ peerAddress: _peerAddr, lastMessage: _lastMessage, lastAt: new Date() }, ...prev];
          persistToLocal(updated);
          return updated;
        });
      }
      return true; // handed to XMTP (published, or stored locally and retried by sendMessage)

    } catch (err: any) {
      // [FIX] Removed 'throw err' which was short-circuiting the UI error feedback.
      // Now, failed messages will correctly display a red error state in the chat bubble.
      // Use 'finalContent' (processed input) to match what we inserted into the map.
      optimisticContentMap.current.delete(finalContent);
      const errString = err?.message || String(err);
      setMessages(prev => failOptimistic(prev, optimisticId, errString));
      // Shown as not sent: it is tried again when the app opens or the network returns, except when the
      // other person has no account yet, which no retry can fix.
      if (parked) {
        if (errString.startsWith('PEER_NOT_ON_XMTP')) unpark(localOutbox(address), optimisticId);
        else leaveParked(localOutbox(address), optimisticId, isOffline ? undefined : Date.now());
      }
      if (errString.startsWith('PEER_NOT_ON_XMTP')) {
        toast.error(tr("Not sent: {name} has not turned on Ledger Chat yet. Ask them to sign in once, then send again.", { name: getDisplayName(activePeer) }));
      }
      console.error('[Chat] executeSend failed:', err);
      return false;
    }
  };

  // Wire the always-fresh ref — this is read by the offline outbox flush event listener
  // Using a ref avoids stale closures across render cycles (production-critical for scale)
  executeSendRef.current = executeSend;

  // ─── Hito 4: Link Preview Detection ─────────────────────────────────────
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  
  // Detect link in input and fetch preview metadata
  const detectLinkPreview = useCallback(async (text: string) => {
    const match = text.match(urlRegex);
    // Design 096: with link previews off in Privacy, nothing is asked of /api/link-preview.
    if (!match || !linkPreviewsEnabled()) { setLinkPreview(null); return; }
    const url = match[0];
    try {
      // Design 097: a message link is never sent to /api/link-preview (its id stays on the device).
      if (isMessageLink(url)) { setLinkPreview(null); return; }
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
      if (res.ok) {
        const data = await res.json();
        setLinkPreview({ url, title: data.title || url, description: data.description || '', image: data.image });
      }
    } catch { /* silently ignore */ }
  }, []);

  useEffect(() => {
    if (!inputText.trim()) { setLinkPreview(null); return; }
    const t = setTimeout(() => detectLinkPreview(inputText), 800);
    return () => clearTimeout(t);
  }, [inputText, detectLinkPreview]);

  // ─── Hito 4: Scheduled Messages ──────────────────────────────────────────
  const resetFileInputs = (e?: React.ChangeEvent<HTMLInputElement>) => {
    try { if (e) e.target.value = ''; } catch {}
    if (fileRef.current) fileRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
    if (galleryRef.current) galleryRef.current.value = '';
  };

  // Camera, photo library and document picker. The file is encrypted on this
  // device and only ciphertext is uploaded (lib/chat/send-attachment.ts); when
  // file storage is unavailable, files up to 700 KB go inline in the XMTP
  // message instead, which never touches our server.
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetPeer = activePeer || activePeerRef.current || undefined;
    if (isOffline) {
      toast.error(tr("You are offline. Attachments are only sent while connected."));
      resetFileInputs(e);
      return;
    }
    // Design 087: a still photo from the camera or the photo library is edited here first, and
    // sent from the editor. Documents, videos, GIFs and photos over 20 MB go straight on, as before.
    const fromPhotos = e.target === cameraRef.current || e.target === galleryRef.current;
    if (fromPhotos && opensPhotoEditor(file.type, file.size)) {
      setPhotoEdit({ file, peer: targetPeer });
      resetFileInputs(e);
      return;
    }
    try {
      await sendPickedFile(file, targetPeer);
    } finally {
      resetFileInputs(e);
    }
  };

  // Design 086: on a phone the chat's own camera opens (components/chat/conversation/CameraSheet.tsx);
  // on a computer, or without getUserMedia, the system picker as before.
  const openCamera = () => {
    const hasGetUserMedia = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
    const secure = typeof window !== 'undefined' ? window.isSecureContext : undefined;
    if (!usesInAppCamera({ isMobile, secure, hasGetUserMedia })) { cameraRef.current?.click(); return; }
    if (isOffline) { toast.error(tr("You are offline. Attachments are only sent while connected.")); return; }
    setCameraFor({ peer: activePeer || activePeerRef.current || undefined });
  };

  const sendPickedFile = async (file: File, targetPeer: string | undefined) => {
    if (isOffline) {
      toast.error(tr("You are offline. Attachments are only sent while connected."));
      return;
    }
    setIsUploading(true);
    // Above 20 MB the file goes in encrypted pieces (lib/chat/large-file.ts): show how far it is.
    const big = file.size > 20 * 1024 * 1024;
    const progressId = big ? `upload-${Date.now()}` : undefined;
    if (progressId) toast.loading(tr("Encrypting {sanitizeFilename}", { sanitizeFilename: sanitizeFilename(file.name) }), { id: progressId, description: tr("On this device, before anything is uploaded.") });
    try {
      const { message } = await prepareAttachmentMessage(
        file,
        { filename: sanitizeFilename(file.name), mimeType: file.type || 'application/octet-stream' },
        fetch,
        progressId
          ? {
              onProgress: (p) => {
                const pct = p.total ? Math.floor((p.done / p.total) * 100) : 0;
                toast.loading(tr("Sending {sanitizeFilename}, {pct}%", { sanitizeFilename: sanitizeFilename(file.name), pct }), { id: progressId, description: tr("{formatBytes} of {formatBytes2}, encrypted on this device", { formatBytes: formatBytes(p.done), formatBytes2: formatBytes(p.total) }) });
              },
            }
          : {},
      );
      await executeSend(message, targetPeer ? { to: targetPeer } : {});
      if (progressId) toast.success(tr("File sent"), { id: progressId, description: tr("{formatBytes}, end-to-end encrypted", { formatBytes: formatBytes(file.size) }) });
    } catch (err) {
      console.error('[Attachment] send failed:', err instanceof Error ? err.message : err);
      const text = err instanceof AttachmentError ? err.message : 'Could not attach the file';
      if (progressId) toast.error(tr(text), { id: progressId, description: undefined });
      else toast.error(tr(text));
    } finally {
      setIsUploading(false);
    }
  };

  const sealDraftAsRecord = async () => {
    const text = inputText.trim();
    setShowAppDrawer(false);
    if (!text) {
      toast.error(tr("Write the note, then seal it."));
      return;
    }
    if (!address || !activePeer || !client) return;
    try {
      // The note always sends. The epoch wrap is used only when this build
      // actually exports it. Any failure there falls back to sealing inside
      // the encrypted message.
      let message: string;
      try {
        const epoch = await epochForPeer(client, activePeer, address);
        message = epoch
          ? await sealNoteMessage(text, [address, activePeer], epoch)
          : await sealNoteInsideMessage(text, [address, activePeer]);
      } catch {
        message = await sealNoteInsideMessage(text, [address, activePeer]);
      }
      const sent = await executeSend(message);
      if (sent) setInputText('');
    } catch (err) {
      toast.error(err instanceof RecordSendError ? err.message : tr("Could not seal the note"));
    }
  };

  const handleRecordFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShowAppDrawer(false);
    if (!address || !activePeer || !client) { resetFileInputs(e); return; }
    if (isOffline) {
      toast.error(tr("You are offline. Records are only sent while connected."));
      resetFileInputs(e);
      return;
    }
    setIsUploading(true);
    try {
      const epoch = await epochForPeer(client, activePeer, address);
      if (!epoch) {
        toast.error(tr("A sealed file needs the MLS exporter. This build of messaging does not have it yet. A sealed note still sends."));
        return;
      }
      const message = await sealFileMessage(file, file.name, [address, activePeer], epoch);
      await executeSend(message);
    } catch (err) {
      toast.error(err instanceof RecordEpochError || err instanceof RecordSendError ? err.message : tr("Could not seal the file"));
    } finally {
      setIsUploading(false);
      resetFileInputs(e);
      if (recordFileRef.current) recordFileRef.current.value = '';
    }
  };

  // ─── Live Location: watchPosition-based real-time sharing ───────────────────
  const startLiveLocation = useCallback(() => {
    if (liveLocationWatchId !== null) {
      // Already tracking — stop it
      navigator.geolocation.clearWatch(liveLocationWatchId);
      setLiveLocationWatchId(null);
      setIsLiveLocationActive(false);
      toast.success(tr("Live location stopped"));
      return;
    }

    if (!navigator.geolocation) {
      toast.error(tr("This browser cannot share your location"));
      return;
    }

    // Send initial position immediately
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        executeSendRef.current?.(`[LIVELOCATION]${pos.coords.latitude},${pos.coords.longitude}`);
      },
      () => toast.error(tr("Location access is blocked. Allow it in your browser settings."))
    );

    // Watch for continuous updates (~10s cadence via maximumAge)
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        executeSendRef.current?.(`[LIVELOCATION]${pos.coords.latitude},${pos.coords.longitude}`);
      },
      (err) => console.warn('[Live Location] watchPosition error:', err),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );

    setLiveLocationWatchId(watchId);
    setIsLiveLocationActive(true);
    toast.success(tr("Sharing your live location"));

    // Auto-stop after 15 minutes
    setTimeout(() => {
      navigator.geolocation.clearWatch(watchId);
      setLiveLocationWatchId(null);
      setIsLiveLocationActive(false);
      toast.info(tr("Live location ended after 15 minutes"));
    }, 15 * 60 * 1000);
  }, [liveLocationWatchId]);

  // The "/" commands: one list, each the same action as its button (lib/chat/composerCommands.ts).
  const commandCtx = {
    paymentsEnabled: money && (ledgerSettings as any)?.payments_enabled !== false,
    isDm: !!activePeer && /^0x[0-9a-fA-F]{40}$/.test(activePeer),
  };
  const runComposerCommand = (id: ComposerCommandId, amount?: string) => {
    setInputText('');
    switch (id) {
      case 'pay':
        if (amount) setTransferAmount(amount);
        openTransfer();
        return;
      case 'request':
        setRequestAmount(amount ?? '');
        setShowRequestComposer(true);
        return;
      case 'poll': setShowPollCreator(true); return;
      case 'schedule': setShowScheduleSheet(true); return;
      case 'meet': setShowMeetingSheet(true); return;
      case 'gif': setExpression('gif'); return;
      case 'location':
        if (!navigator.geolocation) { toast.error(tr("This device cannot share its location.")); return; }
        navigator.geolocation.getCurrentPosition(
          (pos) => { void executeSend(`[LOCATION]${pos.coords.latitude},${pos.coords.longitude}`); },
          () => toast.error(tr("Location was not shared: allow location for Ledger Chat in your browser settings.")),
          { timeout: 15_000 },
        );
        return;
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    // A "/" command opens its sheet and is never sent to the other person (lib/chat/composerCommands.ts).
    const typedCommand = parseComposerCommand(inputText, commandCtx);
    if (typedCommand) {
      setInputText('');
      runComposerCommand(typedCommand.id, typedCommand.amount);
      return;
    }
    // Guardián de secretos: checked here, on this device; a confirmed send passes once.
    if (!secretOkRef.current && ledgerSettings?.scam_shield !== false) {
      const secret = detectSecret(inputText, wordlistRef.current);
      if (secret) { setSecretGuard(secret); return; }
    }
    secretOkRef.current = false;
    // ── [FASE 16: Rate-Limit Guard] ──────────────────────────────────────
    const now = Date.now();
    const rl = rateLimitRef.current;
    rl.timestamps = rl.timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    if (rl.timestamps.length >= RATE_LIMIT_MAX) {
      toast.warning(tr("You are sending messages too quickly. Wait a moment."));
      return;
    }
    rl.timestamps.push(now);
    // The send confirmation plays once, for a message that is really going out.
    setSendAnimKey(k => k + 1);
    let txt = inputText.trim();
    if (replyingTo) {
      const snippet = (carriesSecret(replyingTo.content) ? formatMessagePreview(replyingTo.content) : (replyingTo.content || '')).replace(/__/g, '').slice(0, 80);
      txt = `__REPLY__${replyingTo.id}__SNIPPET__${snippet}__::${txt}`;
      setReplyingTo(null);
    }
    if (isSecretChat) {
      txt = `__BURN_15__::${txt}`;
    } else if (burnTimer) {
      txt = `__BURN_${burnTimer}__::${txt}`;
      setBurnTimer(null);
    }
    setInputText('');
    setLinkPreview(null);
    if (scheduledAt) {
      // Stored with this chat and sent from this device at that time
      // (lib/chat/scheduled.ts). A time that has already passed sends now.
      const sendAt = scheduledAt.getTime();
      setScheduledAt(null);
      if (sendAt > Date.now() + 30_000 && address && activePeer) {
        try {
          addScheduled(address, { peer: activePeer, content: txt, sendAt });
          toast.success(tr("Scheduled for {toLowerCase}", { toLowerCase: describeSendTime(sendAt).toLowerCase() }), {
            description: tr("It is sent from this device. If Ledger Chat is closed then, it goes the next time you open it."),
          });
        } catch {
          toast.error(tr("Could not schedule this message"));
        }
        return;
      }
    }
    if ((window as any).__ledger_tone_translator) {
      const TONE_MAP: Record<string, string> = { 'hate': 'strongly dislike', 'stupid': 'not optimal', 'idiot': 'mistaken', 'kill': 'stop' };
      let softened = txt;
      Object.entries(TONE_MAP).forEach(([w, r]) => softened = softened.replace(new RegExp(`\\b${w}\\b`, 'gi'), r));
      if (softened !== txt) { txt = softened; toast(tr("Some words were softened before sending")); }
    }
    await executeSend(txt);
  };
  
  // Returns the text of an encrypted attachment message, or null after telling the user why not.
  const uploadAttachment = async (fileOrBlob: Blob, filename: string): Promise<string | null> => {
    setIsUploading(true);
    try {
      const { message } = await prepareAttachmentMessage(fileOrBlob, {
        filename,
        mimeType: fileOrBlob.type || 'application/octet-stream',
      });
      return message;
    } catch (err) {
      toast.error(err instanceof AttachmentError ? err.message : tr("Could not attach the file"));
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !client || !activePeer || !address) return;
    const payload = await uploadAttachment(file, file.name);
    if (payload) {
      await executeSend(payload);
    }
  };

  // [AUDIO REMOVED] playAudioPing is permanently silenced.
  // eslint-disable-next-line no-unused-vars
  const playAudioPing = (_type: 'send' | 'receive') => { /* no-op */ };

  const [prevMsgCount, setPrevMsgCount] = useState<number>(0);
  useEffect(() => {
    setPrevMsgCount(messages.length);
  }, [messages.length]);

  // Only when the optional app lock is on. With it off (the default) the lock screen must never render:
  // it used to show for the first render of every visit, before the effect above marked the app unlocked.
  // The lock only exists while PINs can be created (lib/auth/pin-lock.ts); otherwise the stored
  // switch is ignored rather than showing a lock that cannot be passed or set up.
  if (ledgerSettings?.biometric_lock && pinLockEnabled() && !isBiometricallyUnlocked) {
    // The lock screen checks the PIN with the server. It used to unlock on
    // any key press, which made it a picture of a lock rather than a lock.
    return (
      <PinPrompt
        variant="screen"
        title={tr("Ledger Chat is locked")}
        subtitle={tr("Enter your PIN to open your conversations.")}
        onUnlock={() => setIsBiometricallyUnlocked(true)}
        // No PIN on this account: there is nothing to check, so the lock cannot protect it. Say
        // so instead of leaving the person on a lock screen they cannot pass.
        onNeedsSetup={() => {
          setIsBiometricallyUnlocked(true);
          toast.warning(tr("The app lock needs a PIN"), {
            description: tr("This account has no PIN, so the lock cannot protect it and Ledger Chat opened without one. You can turn the lock off in Settings › Security."),
            duration: 9000,
          });
        }}
      />
    );
  }

  if (!isConnected) {
    // CRITICAL: If the account is still being checked (wagmi auto-reconnect in progress),
    // show a loading spinner rather than the "Connect your wallet" screen.
    // Without this, a MetaMask user who refreshes /chat sees the connect screen briefly
    // (or permanently if isChecking never resolves due to a race condition).
    if (isChecking) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center h-full bg-transparent">
          <div className="icon-btn w-8 h-8 border-2 border-[#141900] border-t-transparent rounded-full animate-spin" />
        </div>
      );
    }
    const inDesktopApp = typeof window !== 'undefined' && (window as any).electronAPI?.isElectron;
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full bg-transparent px-6 py-12 text-center">
        <div className="w-14 h-14 rounded-full lg-tile flex items-center justify-center text-[#141900] mb-5">
          <Wallet size={24} strokeWidth={1.8} />
        </div>
        <h2 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{tr("Connect your wallet")}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[#626554] max-w-sm">
          {tr("Ledger Chat uses your wallet as your account. Your message keys are created on this device and stay here.")}
        </p>
        {inDesktopApp && (
          <p className="mt-4 text-[14px] leading-relaxed text-[#4b4f3b] max-w-sm lg-recessed border border-[#e8e8e6] rounded-xl px-4 py-3 text-left">
            {tr("Browser extensions cannot run inside the desktop app. Choose Connect and scan the code with the wallet app on your phone.")}
          </p>
        )}
        <button
          type="button"
          onClick={() => { if (money) openAppKit(); else window.location.assign('/connect'); }}
          className="mt-6 h-12 px-6 rounded-full bg-[#141900] lg-ink hover:bg-[#292e17] text-white text-[15px] font-medium transition-colors"
        >
          {money ? tr("Connect") : tr("Sign in")}
        </button>
      </div>
    );
  }

  //  Email User — dedicated relay-based chat (no XMTP wallet signer needed) 
  if (isEmailUser) {
    const emailLabel = (address as string).replace('email_', '');
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full bg-transparent px-6 py-12 text-center">
        <div className="w-14 h-14 rounded-full lg-tile flex items-center justify-center text-[#141900] mb-5">
          <Mail size={24} strokeWidth={1.8} />
        </div>
        <h2 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{tr("Link a wallet to start messaging")}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[#626554] max-w-sm">{tr("You are signed in as {0}. Encrypted messages are tied to a wallet, so connect one to continue.", { 0: <span className="text-[#141900] font-medium">{emailLabel}</span> })}</p>
        <button
          type="button"
          onClick={() => openAppKit()}
          className="mt-6 h-12 px-6 rounded-full bg-[#141900] lg-ink hover:bg-[#292e17] text-white text-[15px] font-medium transition-colors"
        >
          {tr("Connect a wallet")}
        </button>
      </div>
    );
  }

  //  Loading / Padlock Auth Screen
  if (!client) {
    return (
      <TuringShieldGate>
      <PadlockLoader
        isInitializing={isInitializing}
        isWaitingForSignature={isWaitingForSignature}
        signLink={signLink}
        signText={unlockText}
        initError={initError}
        onActivate={initClient}
        onClearAndRetry={() => {
          try {
            const keys = Object.keys(localStorage).filter(k => k.startsWith('xmtp') || k.includes('xmtp'));
            keys.forEach(k => localStorage.removeItem(k));
            if (typeof indexedDB !== 'undefined') {
              ['xmtp', 'xmtp-v2', 'xmtp-prod', 'xmtp-dev', 'hl-xmtp-device-keys'].forEach(name => { try { indexedDB.deleteDatabase(name); } catch(e) {} });
            }
          } catch(e) {}
          // The XMTP database itself lives in the origin's private file system: removed too, so the
          // next start makes a new one with a new key instead of failing to open the old one.
          // True when they are gone: the files can be busy for a moment, and then nothing has been solved.
          const wipeOpfs = async () => {
            let gone = true;
            try {
              const root: any = await (navigator as any).storage?.getDirectory?.();
              if (!root?.entries) return gone;
              for await (const [name] of root.entries()) {
                if (!/xmtp/i.test(String(name))) continue;
                for (let i = 0; ; i++) {
                  try { await root.removeEntry(name, { recursive: true }); break; }
                  catch { if (i >= 10) { gone = false; break; } await new Promise((ok) => setTimeout(ok, 500)); }
                }
              }
            } catch {}
            return gone;
          };
          // The files first and the next start after: the other way round, the start can take them back halfway.
          setHoldRetry(true);
          void wipeOpfs().then((gone) => {
            if (gone) { messageDbWiped(); setMendTries(0); }
            setHoldRetry(false);
            setInitError('');
            setTimeout(() => initClient(), 300);
          });
        }}
        onReconnect={() => { void openAppKit(); }}
        onRefreshSession={async () => {
          // Wait for wagmi to rehydrate the connector before signing; clearing the error lets the auto-init effect retry once.
          try { await reconnectAsync(); } catch {}
          setInitError('');
        }}
        onSignOut={() => { void nuclearDisconnect(); }}
        onClearError={() => setInitError('')}
        canStartAgain={mendTries >= 3}
        onHoldRetry={setHoldRetry}
        connectorName={connector?.name}
      />
      {/* Adding a device needs this account's passkey, not its messages: it also works while they open, or if they cannot. */}
      <DeviceKeyApprover wallet={address} />
      </TuringShieldGate>
    );
  }
  // The community guidelines are accepted on the sign-in screen (components/connect/ConnectView.tsx,
  // /docs/community-guidelines) since 18 November 2026: no full-screen gate between sign-in and the
  // chat. The gate also flashed for returning users while their acceptance loaded from the vault.

  // Wait for PXE settings to load before deciding to show onboarding,
  // otherwise it briefly flickers for returning users while settings fetch.
  if (!isOnboarded) {
    if (!pxeLoaded || effectiveAddress === '0x0') {
      // V04: after 12 s the wait says so and offers to reload (components/layout/BootWait.tsx).
      return <BootWait label={tr("Loading your account")} />;
    }
    return (
      <LedgerChatOnboarding 
        address={effectiveAddress} 
        onComplete={() => {
          try {
            const lower = effectiveAddress.toLowerCase();
            localStorage.setItem('ledger_onboarded_' + effectiveAddress, 'true');
            localStorage.setItem('ledger_onboarded_' + lower, 'true');
            localStorage.setItem('ledger_onboarded_global', 'true');
            localStorage.setItem('ledger_account_already_created', 'true');
            localStorage.setItem('ledger_pin_configured', 'true');
            sessionStorage.setItem('__enclave_clearance_v2__', 'granted');
            localStorage.setItem('__enclave_clearance_v2__', 'granted');
          } catch {}
          setIsOnboarded(true);
        }} 
      />
    );
  }


  // The chats the list can show, before Archived and the filters: shared by the list and by the
  // search (045), so a chat the list hides (deleted, cleared, a community channel) is never found.
  const listableChats = () => uniqueChats(conversations)
    // A chat cleared on this device shows no line until a newer message arrives.
    .map(conv => previewAfterClear(conv, clearedAtMs(conv.peerAddress, [effectiveAddress, address])))
    // A deleted chat stays out of the list until a message newer than the deletion.
    .filter(conv => !hiddenAfterDelete(conv, deletedAtMs(conv.peerAddress, [effectiveAddress, address])))
    .filter(conv => conv.peerAddress?.toLowerCase() !== address?.toLowerCase())
    // Community channels open from Communities, never as chats (a channel saved as a chat
    // before its community was known is hidden here too).
    .filter(conv => !communityGroupIdsRef.current.has(String(conv.peerAddress || '').toLowerCase()))
    // …and a community group saved as a chat earlier, recognised by the name the app gave it.
    .filter(conv => /^0x[0-9a-f]{40}$/i.test(conv.peerAddress || '') || !isLegacyCommunityGroupName(profileNames[String(conv.peerAddress || '').toLowerCase()]));

  const chatIsLocked = (peer: string) => {
    try { return typeof window !== 'undefined' && !!localStorage.getItem('ledger_locked_' + peer.toLowerCase()); } catch { return false; }
  };

  // Design 097: what a message link may open, by the same rules as the list and the thread.
  messageLinkRef.current = {
    ctx: () => ({
      listable: listableChats().map(c => c.peerAddress),
      isHidden: (peer, id) => isHidden(peer, id),
      survivesClear: (peer, sentAt) => survivesClear(sentAt, clearedAtMs(peer, [effectiveAddress, address])),
      locked: chatIsLocked,
      now: Date.now(),
    }),
    open: (t) => {
      if (t.kind === 'missing') return;
      setSidebarTab('chats');
      // A chat locked with its PIN opens through its lock, as from the list.
      if (t.kind === 'locked') { setLockedChatPeer(t.peer); return; }
      setActiveCommunity(null); setActivePeer(t.peer); setShowList(false);
      // The thread mounts first; then the message is brought into view (lib/chat/reveal-message.ts).
      window.setTimeout(() => revealMessage(t.id), 400);
    },
  };

  /**
   * Designs 045/046: the search in the list. Chat names, the last line of each chat and the messages
   * this device has loaded, after the same rules as the thread: cleared, deleted for me, burnt and
   * locked chats stay out. Pure search (lib/chat/local-search.ts): nothing typed leaves the device.
   */
  const renderLocalSearch = () => {
    const me = String(client?.inboxId || '').toLowerCase();
    const now = Date.now();
    const chats: SearchChat[] = [];
    const items: SearchItem[] = [];
    const cutOf = new Map<string, number>();
    const loaded = new Set<string>();
    for (const m of messages) loaded.add(String(m.conversationId || '').toLowerCase());
    // Only what the chat shows as words (formatMessagePreview) is searched as words.
    const textOf = (content: unknown): string | null => {
      const s = searchableOf(content);
      if (!s || s.kind !== 'text') return null;
      const shown = formatMessagePreview(content as string);
      return shown && shown.endsWith(s.text) ? s.text : null;
    };
    for (const conv of listableChats()) {
      const peer = conv.peerAddress.toLowerCase();
      chats.push({
        id: peer,
        name: verifiedNameOf(conv.peerAddress) || resolveContactName(effectiveAddress, conv.peerAddress) || shortAddr(conv.peerAddress),
        archived: archivedPeers.has(peer),
        group: !/^0x[0-9a-f]{40}$/i.test(conv.peerAddress),
        locked: chatIsLocked(peer),
      });
      cutOf.set(peer, clearedAtMs(conv.peerAddress, [effectiveAddress, address]));
      // A chat with nothing loaded here is still found by its last line (the one the list shows).
      if (!loaded.has(`dm-${peer}`) && typeof conv.lastMessage === 'string' && !isSystemSignal(conv.lastMessage)) {
        const text = textOf(conv.lastMessage);
        if (text) items.push({ id: `last:${peer}`, chatId: peer, atMs: toMs(conv.lastAt), text, lastLine: true });
      }
    }
    for (const m of messages) {
      const convId = String(m.conversationId || '').toLowerCase();
      if (!convId.startsWith('dm-') || typeof m.content !== 'string' || isSystemSignal(m.content)) continue;
      const peer = convId.slice(3);
      if (!cutOf.has(peer) || !survivesClear(m.sentAtNs, cutOf.get(peer) || 0)) continue;
      if (!m.id || isHidden(peer, String(m.id)) || (m.burnAtNs && m.burnAtNs <= now)) continue;
      const mine = !!me && String(m.senderInboxId || '').toLowerCase() === me;
      const s = searchableOf(m.content);
      if (s?.kind === 'file') items.push({ id: String(m.id), chatId: peer, atMs: toMs(m.sentAtNs), mine, file: { name: s.name, bytes: s.bytes } });
      else {
        const text = textOf(m.content);
        if (text) items.push({ id: String(m.id), chatId: peer, atMs: toMs(m.sentAtNs), mine, text });
      }
    }
    const open = (peer: string, item?: SearchItem) => {
      const addr = conversations.find(c => c.peerAddress.toLowerCase() === peer)?.peerAddress || peer;
      if (chatIsLocked(peer)) { setLockedChatPeer(addr); return; }
      setActiveCommunity(null); setActivePeer(addr); setShowList(false);
      // The thread mounts first; then the message is brought into view (lib/chat/reveal-message.ts).
      if (item && !item.lastLine) window.setTimeout(() => revealMessage(item.id), 400);
    };
    return (
      <LocalSearchResults
        query={listQuery}
        result={localSearch(chats, items, listQuery)}
        kind={searchKind}
        onKind={setSearchKind}
        onOpenChat={(peer) => open(peer)}
        onOpenMessage={(peer, item) => open(peer, item)}
        onSearchFirstWord={(word) => setPeerInput(word)}
        onFindUsername={() => setShowUserSearch(true)}
        avatar={(peer) => <Avatar address={conversations.find(c => c.peerAddress.toLowerCase() === peer)?.peerAddress || peer} size={40} />}
        timeOf={(ms) => formatRowTime(ms)}
        bytesOf={formatBytes}
      />
    );
  };

  return (
    <TuringShieldGate>
      {/* [LAYOUT FIX] This wrapper must be h-full flex-col so that `flex-1 min-h-0`
          children (the two-panel layout) can resolve their height against the viewport.
          Without this, TuringShieldGate's Fragment return gives no height context. */}
      <div className="flex flex-col h-full w-full min-h-0 overflow-hidden">
      {/* Phone: approves what linked computers ask to sign (WhatsApp/Signal model). */}
      <LinkedDeviceApprover wallet={address} />
      {/* Another device of the person asks for the earlier messages: nothing is sent without a yes here. */}
      <HistoryRequestSheet />
      {/* The device with the passkey: adds a new device of the same person (ZKPassport + pairing code). */}
      <DeviceKeyApprover wallet={address} />
      {/* Design 037: a computer linked from another of your devices, with It was me and Unlink. */}
      <NewDeviceNotice wallet={address} />
      {/* "Is this new device yours?" and "is it still them?" (docs/design/SAME_PERSON.md). */}
      <SamePersonLayer person={samePerson} nameOf={getDisplayName} asking={checkingPerson} onAsked={() => setCheckingPerson(null)} onCompare={() => setShowEncryptionInfo(true)}
        unlock={async (text) => { if (isPasskeySession(address)) await signWithPasskey(String(address), text); }} />
      {lockedChatPeer && (
        <PinPrompt
          title={tr("This chat is locked")}
          subtitle={tr("Enter your PIN to open your conversation with {getDisplayName}.", { getDisplayName: getDisplayName(lockedChatPeer) })}
          onCancel={() => setLockedChatPeer(null)}
          onUnlock={() => {
            const peer = lockedChatPeer;
            setLockedChatPeer(null);
            setActiveCommunity(null);
            setActivePeer(peer);
            setShowList(false);
          }}
        />
      )}
      {/* FULL SCREEN MODALS */}
      <AnimatePresence>
        {/* Settings open in LedgerSettingsFull below (6 Dec 2026: the old LedgerChatSettings
            screen, which nothing opened any more, is gone with its switches that did nothing). */}
      {showVault && (
          <LedgerChatVaultManager onClose={() => setShowVault(false)} />
        )}

        {showUserSearch && (
          <LedgerChatUserSearch 
            myAddress={effectiveAddress}
            initialQuery={userSearchQuery}
            onClose={() => { setShowUserSearch(false); setUserSearchQuery(''); }}
            onAddContact={(addr) => {
              loadContacts();
              setActivePeer(addr);
              if (isMobile || !twoPanesNow()) setShowList(false);
            }}
            onScan={() => { setShowUserSearch(false); setShowScanner(true); }}
            onShareLink={() => { setShowUserSearch(false); setMyCodeView('share'); setShowMyQR(true); }}
          />
        )}
      </AnimatePresence>

      {/* Design 054: New chat — your contacts filtered here, «Message …», Search Ledger Chat, New community, Scan a code. */}
      {showNewChat && (
        <NewChatSheet
          contacts={localContacts}
          starting={isStartingConversation}
          onOpenContact={(peer) => { setShowNewChat(false); setActiveCommunity(null); setActivePeer(peer); setSidebarTab('chats'); setShowList(false); }}
          onStart={(text) => { void handleStartConversationWithPeer(text); }}
          onSearchNetwork={(q) => { setShowNewChat(false); setUserSearchQuery(q); setShowUserSearch(true); }}
          onNewCommunity={() => { setShowNewChat(false); setActivePeer(null); setActiveCommunity(null); setSidebarTab('communities'); setShowList(true); setCommunityCreateOnOpen(true); }}
          onScan={() => { setShowNewChat(false); setShowScanner(true); }}
          onClose={() => setShowNewChat(false)}
        />
      )}

      {/* ── CONTACT INFO PANEL ── */}
      <AnimatePresence>
        {showContactInfo && activePeer && (
          // X-40: a failure drawing this panel replaces only the panel, never the chat behind it.
          <SafeErrorBoundary key="contact-info-panel" zone="contact-info" floating onClose={() => setShowContactInfo(false)}>
          <ContactInfoPanel
            myAddress={effectiveAddress || ''}
            messages={messages.filter((m: any) => m.conversationId === `dm-${activePeer?.toLowerCase()}`)}
            onClearChat={() => {
              setShowContactInfo(false);
              setShowClearConfirm(true);
            }}
            groups={[]}
            group={activeGroup}
            peerAddress={activePeer}
            peerName={getDisplayName(activePeer)}
            onClose={() => setShowContactInfo(false)}
            onGift={giftsOn() && /^0x[0-9a-fA-F]{40}$/.test(activePeer) && activePeer.toLowerCase() !== (effectiveAddress || '').toLowerCase() ? () => { setShowContactInfo(false); openGifts(); } : undefined}
            onVoiceCall={() => { setShowContactInfo(false); handleStartCall('audio', activePeer); }}
            onVideoCall={() => { setShowContactInfo(false); handleStartCall('video', activePeer); }}
            onSearch={() => { setShowContactInfo(false); setShowSearch(true); }}
            onBlock={() => setConfirmBlockPeer(activePeer)}
            onReport={/^0x[0-9a-f]{40}$/i.test(activePeer || '') ? () => setReportingAccount(activePeer) : undefined}
            isMuted={mutedPeers.has(activePeer.toLowerCase())}
            onToggleMute={() => toggleMute(activePeer)}
            client={client}
            onPay={money && ledgerSettings?.payments_enabled !== false ? () => { setShowContactInfo(false); openPay(); } : undefined}
          />
          </SafeErrorBoundary>
        )}
      </AnimatePresence>

      {/* ── FULL SETTINGS (WhatsApp parity) ── */}
      <AnimatePresence>
        {showFullSettings && (
          <SafeErrorBoundary key="ledger-settings-full" zone="settings" floating onClose={() => setShowFullSettings(false)}>
          <LedgerSettingsFull
            myAddress={effectiveAddress || ''}
            myName={getDisplayName(effectiveAddress || '')}
            onClose={() => setShowFullSettings(false)}
          />
          </SafeErrorBoundary>
        )}
      </AnimatePresence>

    {/* The other person's voice: ONE element, always mounted, so minimising or switching views never
        interrupts it, and no <video> plays the same audio a second time (videos are muted). */}
    <audio ref={remoteAudioRef} autoPlay playsInline style={{ position: 'absolute', width: 0, height: 0, opacity: 0, pointerEvents: 'none' }} />

    {/* The workspace: rail, list and conversation, edge to edge, separated by hairlines. */}
      <div className={`lg-canvas relative flex flex-row flex-1 min-h-0 w-full h-full overflow-hidden ${(showScanner || showMyQR || showProfile) ? 'overflow-visible' : ''}`} style={{ 
      fontFamily,
    }}>
      {/* ── Rail: the app's sections on wide screens (phones keep the tab bar) ── */}
      <GlassTabs as="nav" axis="y" tone="ink" items="[data-rail-tab]" aria-label={tr("Ledger Chat")} data-hl-rail className="lg-bar hidden md:flex w-[76px] shrink-0 flex-col items-center gap-1.5 py-5">
        <Link href="/" aria-label={tr("Ledger Chat home")} className="mb-4 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]">
          <HLLogo variant="mark" size={40} brand="ledger-chat" label="Ledger Chat" />
        </Link>
        {([
          { id: 'chats', label: tr("Chats"), icon: <ChatsIcon />, badge: conversations.reduce((n, c) => n + (c.unreadCount || 0), 0) },
          { id: 'calls', label: tr("Calls"), icon: <CallsIcon />, badge: 0 },
          { id: 'updates', label: tr("Status"), icon: <StatusIcon />, badge: 0 },
          { id: 'contacts', label: tr("Contacts"), icon: <ContactsIcon />, badge: 0 },
          // Payments opens the Aztec wallet sheet rather than a list, so it is never "current".
          { id: 'payments', label: tr("Private payments on Aztec"), icon: <PaymentsIcon />, badge: 0 },
          { id: 'communities', label: tr("Communities"), icon: <CommunitiesIcon />, badge: 0 },
        ] as const).filter((t) => money || t.id !== 'payments').map((t) => {
          const on = t.id !== 'payments' && sidebarTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-label={t.badge ? tr("{label}, {badge} unread", { label: t.label, badge: t.badge }) : tr( t.label)}
              title={tr(t.label)}
              data-rail-tab={t.id === 'payments' ? undefined : t.id}
              aria-current={on ? 'page' : undefined}
              onClick={() => {
                if (t.id === 'payments') { setShowZkWallet(true); return; }
                if (t.id === 'communities') { setSidebarTab('communities'); setActivePeer(null); }
                else { setSidebarTab(t.id); setActiveCommunity(null); }
                setShowList(true);
              }}
              className={`relative w-12 h-12 rounded-[14px] flex items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900] ${on ? 'bg-[#141900] lg-ink text-white' : 'text-[#626554] hover:bg-[#f2ede4] hover:text-[#141900]'}`}
            >
              {t.icon}
              {t.badge > 0 && (
                <span className="icon-btn absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full lg-badge text-[12px] font-bold leading-[18px] text-center tabular-nums" aria-hidden="true">
                  {t.badge > 99 ? '99+' : t.badge}
                </span>
              )}
            </button>
          );
        })}
        {/* Order: Chats, Calls, Status, Contacts, Payments, Communities, then Settings at the foot.
            Ledger Studio was removed on 17 Dec 2026 (/api/studio answers 410 in middleware.ts). */}
        <div className="flex-1" />
        <button type="button" onClick={() => setShowFullSettings(true)} aria-label={tr("Settings")} title={tr("Settings")} className="lg-pill w-12 h-12 rounded-[14px] flex items-center justify-center text-[#626554] hover:text-[#141900] transition-colors">
          <SettingsIcon />
        </button>
        <button type="button" onClick={() => setShowFullSettings(true)} aria-label={tr("Your profile")} title={effectiveAddress || tr("Your profile")} className="relative mt-1 flex items-center justify-center leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]" style={{ borderRadius: AVATAR_RADIUS }}>
          <Avatar address={effectiveAddress} isMe={true} size={40} />
          <span className="icon-btn absolute -right-px -bottom-px w-[11px] h-[11px] rounded-full brand-here" aria-hidden="true" />
        </button>
      </GlassTabs>

      {/*  Sidebar: Conversation List — fixed width on desktop, full screen on mobile when no chat is active  */}
      <div className={`${sidebarTab === 'communities' ? (activeCommunity ? 'hidden min-[900px]:flex' : 'flex') : (showList ? 'flex' : 'hidden min-[900px]:flex')} w-full md:w-auto md:flex-1 md:min-w-0 min-[900px]:flex-none min-[900px]:w-[calc(50vw-76px)] lg:w-96 flex-col border-r border-black/[0.06] bg-transparent shrink-0 h-full overflow-hidden`} data-hl-list-col="">

        {/* ── Sidebar Header ── */}
        <div className="lg-bar relative z-20 px-4 py-3 md:px-5 md:pt-5 md:pb-3 flex flex-col gap-3 md:gap-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
          {/* Design 056: while chats are selected, Stop selecting and how many take the header's place. */}
          {chatSelection && sidebarTab === 'chats' ? (
            <ChatSelectionHeader count={selectedChatKeys().length} onClose={() => setChatSelection(null)} />
          ) : (<>
          {/* Wide screens: the section's name and its actions (identity and Studio live in the rail). */}
          <ChatListDesktopTitle
            title={sidebarTab === 'calls' ? tr("Calls") : sidebarTab === 'updates' ? tr("Status") : sidebarTab === 'communities' ? tr("Communities") : sidebarTab === 'contacts' ? tr("Contacts") : tr("Chats")}
            showActions={sidebarTab === 'chats' || sidebarTab === 'contacts'}
            pendingRequestCount={pendingRequestCount}
            onRequests={() => setShowContactRequests(true)}
            onNewChat={() => setShowNewChat(true)}
          />

          {/* Top row: identity on the left, three actions on the right. Everything
              else lives in the "More" menu so the name never gets squeezed. */}
          <ChatListMobileBar
            avatar={<Avatar address={effectiveAddress} isMe={true} size={36} />}
            name={verifiedNameOf(effectiveAddress) || chatName.trim() || formatAddress(effectiveAddress)}
            verified={typeof verifiedNameOf(effectiveAddress) === 'string'}
            subtitle={chatName.trim() || verifiedNameOf(effectiveAddress) ? formatAddress(effectiveAddress) : tr("Add your name")}
            addressTitle={effectiveAddress || undefined}
            pendingRequestCount={pendingRequestCount}
            moreOpen={showSidebarMore}
            onProfile={() => setShowFullSettings(true)}
            onRequests={() => setShowContactRequests(true)}
            onToggleMore={() => setShowSidebarMore(v => !v)}
            menu={showSidebarMore && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowSidebarMore(false)} aria-hidden="true" />
                <div
                  role="menu"
                  aria-label={tr("More")}
                  onKeyDown={e => { if (e.key === 'Escape') setShowSidebarMore(false); }}
                  className="absolute right-0 top-10 z-50 w-60 lg-card rounded-2xl shadow-[0_24px_48px_-12px_rgba(20,25,0,0.18)] p-1.5"
                >
                  {[
                    { label: tr("New chat"), icon: <SquarePen size={16} strokeWidth={1.75} />, onClick: () => setShowNewChat(true) },
                    // Design 056: several chats at once (archive, mute, mark as read, delete).
                    ...(sidebarTab === 'chats' && conversations.length > 0 ? [{ label: tr("Select chats"), icon: <CheckSquare size={16} strokeWidth={1.75} />, onClick: () => setChatSelection(startChatSelection()) }] : []),
                    { label: tr("My QR code or link"), icon: <QrCode size={16} strokeWidth={1.75} />, onClick: () => { setMyCodeView('share'); setShowMyQR(true); } },
                    { label: tr("Scan a code"), icon: <ScanQrCode size={16} strokeWidth={1.75} />, onClick: () => setShowScanner(true) },
                    ...(money ? [{ label: AZTEC_WALLET_CONFIG.network === 'mainnet' ? 'Private wallet' : 'Private wallet (testnet)', icon: <Lock size={16} strokeWidth={1.75} />, onClick: () => setShowZkWallet(true) }] : []),
                    { label: tr("Appearance"), icon: <Palette size={16} strokeWidth={1.75} />, onClick: () => openAppearance() },
                    { label: tr("Settings"), icon: <Settings size={16} strokeWidth={1.75} />, onClick: () => setShowFullSettings(true) },
                  ].map((item, i) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      autoFocus={i === 0}
                      onClick={() => { setShowSidebarMore(false); item.onClick(); }}
                      className="w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[14px] text-[#141900] hover:bg-[#f2ede4] focus:bg-[#f2ede4] outline-none transition-colors text-left"
                    >
                      <span className="text-[#4b4f3b]" aria-hidden="true">{item.icon}</span>
                      {tr(item.label)}
                    </button>
                  ))}
                </div>
              </>
            )}
          />

          {/* Search / New Chat Input */}
          <ChatListSearch value={peerInput} onChange={setPeerInput} onEnter={() => handleStartConversation()} />
          {/* Find by username or link, as in Signal: an exact @username, a Ledger Chat link or an
              address opens a chat; anything else just filters the list. */}
          {(() => {
            // The same three rules as the New chat sheet (lib/chat/new-chat.ts, design 054).
            const target = startTarget(peerInput);
            if (!target) return null;
            const isLink = target.kind === 'link';
            const isAddr = target.kind === 'address';
            const isName = target.kind === 'username';
            const label = target.kind === 'link' ? tr("Open this Ledger Chat link") : target.kind === 'address' ? tr("Message {name}", { name: formatAddress(target.address) }) : tr("Message @{username}", { username: target.username });
            return (
              <button
                type="button"
                onClick={() => handleStartConversation()}
                disabled={isStartingConversation}
                className="w-full flex items-center gap-3 px-3 h-12 rounded-xl lg-card hover:bg-[#f9f3ea] text-left disabled:opacity-60"
              >
                <span className="icon-btn w-8 h-8 rounded-full bg-[#141900] lg-ink text-white grid place-items-center shrink-0" aria-hidden="true">
                  {isLink ? <QrCode size={15} strokeWidth={2} /> : isAddr ? <Wallet size={15} strokeWidth={2} /> : <AtSign size={15} strokeWidth={2} />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14.5px] font-semibold text-[#141900] truncate">{isStartingConversation ? tr("Opening…") : label}</span>
                  <span className="block text-[12px] text-[#626554]">{isName ? tr("Exact username, unique to one person") : isLink ? tr("Opens the chat its owner shared") : tr("Wallet address")}</span>
                </span>
              </button>
            );
          })()}

          {/* Filters for the chat list */}
          {(sidebarTab === 'chats' || sidebarTab === 'contacts') && conversations.length > 0 && !peerInput.trim() && (
            <ChatListFilters value={chatFilter} onChange={setChatFilter} unreadChats={conversations.filter(c => (c.unreadCount || 0) > 0 && !archivedPeers.has(c.peerAddress.toLowerCase())).length} folders={chatFolders} onFolders={() => setFoldersOpen(true)} />
          )}
          </>)}
        </div>

        {/* ── Crystal Glass NavBar (phones; the rail replaces it on wide screens) ── */}
        {/* While chats are selected the action bar takes the dock's place (design 056). */}
        <div className={chatSelection && sidebarTab === 'chats' ? 'hidden' : 'md:hidden'}>
        <CrystalNavBar
          activeTab={(['chats','calls','contacts'].includes(sidebarTab) ? sidebarTab === 'chats' || sidebarTab === 'contacts' ? 'chats' : 'calls' : sidebarTab) as NavTab}
          onTabChange={(tab: NavTab) => {
            if (tab === 'calls') { setSidebarTab('calls'); setActiveCommunity(null); }
            else if (tab === 'updates') { setSidebarTab('updates'); setActiveCommunity(null); }
            else if (tab === 'communities') { setSidebarTab('communities'); setActivePeer(null); }
            else { setSidebarTab('chats'); setActiveCommunity(null); }
          }}
          unreadCounts={{
            chats: conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0)
          }}
        />
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col bg-transparent">

          {/* ── UPDATES TAB ── */}
          {sidebarTab === 'updates' && (
            <LedgerUpdatesTab
              sendViewReceipts={ledgerSettings?.show_read_receipts !== false}
              myAddress={address || ''}
              myName={verifiedNameOf(address) || resolveContactName(address || '', address || '') || ''}
              contacts={localContacts.map(c => ({ peerAddress: c.peerAddress, name: c.name }))}
              onOpenChat={(addr) => { setActiveCommunity(null); setActivePeer(addr); setSidebarTab('chats'); setShowList(false); }}
              onReplyToStory={(addr: string, story: { id: string; mediaType: string; contentUrl: string }) => {
                // Design 151: the chat opens with the story quoted over the composer (lib/chat/story-reply.ts).
                setActiveCommunity(null); setActivePeer(addr); setSidebarTab('chats'); setShowList(false);
                setEditingMsg(null); setThreadParentId(null);
                setReplyingTo(storyReplyContext(story));
                setTimeout(() => inputRef.current?.focus(), 100);
              }}
              startComposer={storyComposeOnOpen}
              onComposerStarted={storyComposerStarted}
            />
          )}

          {/* ── COMMUNITIES TAB ── */}
          {sidebarTab === 'communities' && (
            <LedgerCommunitiesTab
              myAddress={address || ''}
              xmtpClient={client}
              startCreate={communityCreateOnOpen}
              onCreateStarted={communityCreateStarted}
              onOpenCommunity={(id) => {
                setActivePeer(null);
                setActiveCommunity(id);
                setCommunityManage(false);
                setShowList(false);
              }}
              onManageCommunity={(id) => {
                manageOnOpen.current = id;
                setActivePeer(null);
                setActiveCommunity(id);
                setCommunityManage(true);
                setShowList(false);
              }}
            />
          )}

          {/* ── CHATS TAB ── */}
          {sidebarTab === 'chats' && (
            <>
              {/* Offline, back online, or a new device bringing its chats (2 Dec 2026). */}
              <RevokedDeviceBanner address={address} />
              <SyncStatusStrip />
              {/* Text another app shared into Ledger Chat: pick the chat (9 Dec 2026). */}
              <SharedTextBanner place="list" />
              {/* Designs 045/046: while the field has text, the list is the search on this device. */}
              {sidebarTab === 'chats' && peerInput.trim() && conversations.length > 0 ? renderLocalSearch() : (<>
              {/* Design 044: "Archived" and how many; inside, a header with Back and the count. */}
              {conversations.length > 0 && showArchived ? (
                <ArchivedHeader count={archivedChatCount} onBack={() => setShowArchived(false)} />
              ) : conversations.length > 0 && archivedChatCount > 0 ? (
                <ArchivedEntry count={archivedChatCount} onOpen={() => setShowArchived(true)} />
              ) : null}
              {/* Design 040: the stories row (only when someone, you included, has an active story). */}
              {!showArchived && chatFilter === 'all' && address && (
                <StoriesRow
                  me={address}
                  myName={verifiedNameOf(address) || resolveContactName(address, address) || ''}
                  nameOf={(addr) => verifiedNameOf(addr) || resolveContactName(effectiveAddress, addr) || shortAddr(addr)}
                  sendViewReceipts={ledgerSettings?.show_read_receipts !== false}
                  onReply={(addr) => { setActiveCommunity(null); setActivePeer(addr); setShowList(false); }}
                  onOpenStories={() => { setSidebarTab('updates'); setActiveCommunity(null); }}
                  onNewStory={() => { setStoryComposeOnOpen(true); setSidebarTab('updates'); setActiveCommunity(null); }}
                />
              )}
              {!showArchived && chatFilter === 'all' && (
                <div className="pb-1">
                  <PrivateNotesRow active={privateNotesOpen} onOpen={() => { setPrivateNotesOpen(true); if (!compactLayout) setActivePeer(null); }} />
                  {agentEntry && <AgentRow onOpen={() => setAskAgent('open')} />}
                  <div className="mx-5 md:mx-4 mt-1 h-px bg-black/[0.06]" aria-hidden="true" />
                </div>
              )}
              {conversations.length === 0 && isInitializing ? (
                // The message client is still opening: "no chats" would not be true yet (design 055).
                <ChatListLoading />
              ) : conversations.length === 0 ? (
                <ChatListInboxEmpty
                  onSearch={() => document.getElementById('ledger-new-chat-input')?.focus()}
                  onShowCode={() => { setMyCodeView('share'); setShowMyQR(true); }}
                />
              ) : (
            (() => {
              const PAY = ['__PAYMENT__', '__ZK_MONEY_PAYMENT__', '__ZK_INVOICE__', '__ZK_TIP__', '__TIP__', '__ZK_STREAM__'];
              const isPaymentChat = (c: ConversationMeta) => {
                const raw = c.lastMessage || '';
                const inner = raw.startsWith('__') && raw.includes('__::') ? raw.split('__::').pop() || '' : raw;
                return PAY.some(p => inner.startsWith(p)) || /^(Payment|Private payment|Invoice|Private tip|Payment stream|Escrow|Private agreement)/i.test(formatMessagePreview(raw).replace(/^[^A-Za-z]+/, ''));
              };
              // One line per person, whichever path added it (React keys are the address too).
              const list = listableChats()
                .filter(conv => showArchived ? archivedPeers.has(conv.peerAddress.toLowerCase()) : !archivedPeers.has(conv.peerAddress.toLowerCase()))
                .filter(conv => chatFilter === 'all' ? true
                  : chatFilter === 'unread' ? (conv.unreadCount || 0) > 0
                  : chatFilter === 'groups' ? !/^0x[0-9a-f]{40}$/i.test(conv.peerAddress)
                  : chatFilter === 'payments' ? isPaymentChat(conv)
                  : inFolder(activeFolder, conv.peerAddress))
                // Pinned first, then the last message (sent or received), newest at the top
                // (lib/chat/chat-order.ts). Decided here, at render, so every update path agrees.
                .sort((a, b) => compareChats(a, b, pinnedPeers));
              if (list.length === 0) {
                return (
                  <ChatListFilterEmpty filter={chatFilter} onAddChats={activeFolder ? () => setFolderEdit(activeFolder.id) : undefined} />
                );
              }
              // Pinned chats come first (compareChats): two cards, "Pinned · n" and "Chats" (designs 040, 057).
              const renderRow = (conv: ConversationMeta) => {
              const isActive = activePeer?.toLowerCase() === conv.peerAddress.toLowerCase();
              const contactName = resolveContactName(effectiveAddress, conv.peerAddress);
              const verifiedName = verifiedNameOf(conv.peerAddress);
              const displayLabel = verifiedName || contactName || shortAddr(conv.peerAddress);
              const isPinned = pinnedPeers.has(conv.peerAddress.toLowerCase());
              const isMuted = mutedPeers.has(conv.peerAddress.toLowerCase());
              return (
                <SwipeableConversationRow
                  key={conv.peerAddress}
                  peerAddress={conv.peerAddress}
                  displayName={displayLabel}
                  isPinned={isPinned}
                  isMuted={isMuted}
                  isArchived={showArchived}
                  onArchive={() => toggleArchive(conv.peerAddress)}
                  onPin={() => togglePin(conv.peerAddress)}
                  onMute={() => toggleMute(conv.peerAddress)}
                  onMarkAsRead={() => markConversationAsRead(conv.peerAddress)}
                  // Delete cannot be undone, so the swipe asks first, like the right-click menu (design 043).
                  onDelete={() => setListConfirm({ kind: 'delete', peer: conv.peerAddress })}
                  disabled={!!chatSelection}
                >
                  {(() => {
                    const cut = clearedAtMs(conv.peerAddress, [effectiveAddress, address]);
                    let rowPreview: string | null = null;
                    let lastMine: { status?: string } | null = null;
                    // This list was already passed through previewAfterClear.
                    // Do not fill the blank from messages that the clear removed.
                    if (!lineWasCleared(conv, cut)) {
                      // A call line: the same words as its bubble in the chat, in the reader's language,
                      // judged again with the clock (a ring that is over reads as missed).
                      const callLine = typeof conv.lastMessage === 'string' && conv.lastMessage.startsWith(CALL_LOG_PREFIX) ? decodeCallEntry(conv.lastMessage) : null;
                      let preview = callLine ? tr(callEntryLabel(callEntryAt(callLine)))
                        // Lines stored before 17 Dec 2026 said this for every call, answered or not.
                        // Whether it was answered is not known from the line, so it says only that it was a call.
                        : conv.lastMessage === 'Incoming call...' ? tr("Phone call")
                        : previewWords(formatMessagePreview(conv.lastMessage || ''), tr);
                      if (!callLine && (!preview || isSystemSignal(conv.lastMessage || ''))) {
                        const convId = `dm-${conv.peerAddress.toLowerCase()}`;
                        // The fallback obeys "Clear chat" and "Delete for me" too: it used to bring
                        // back, under the name, a message that had been cleared from the thread.
                        // O(1) per row: candidates come from one pass over the messages (previewCandidates).
                        const last = (previewCandidates.get(convId) ?? []).find(m =>
                          survivesClear(m.sentAtNs, cut) && !(m.id && isHidden(conv.peerAddress, String(m.id))));
                        preview = last ? previewWords(formatMessagePreview(last.content as string), tr, last.content as string) : '';
                      }
                      // Discreet state: the lock only on direct messages (MLS); ticks only when the
                      // last message in the chat is yours.
                      const rowConvId = `dm-${conv.peerAddress.toLowerCase()}`;
                      const myInbox = String(client?.inboxId || '').toLowerCase();
                      for (let i = messages.length - 1; i >= 0; i--) {
                        const m = messages[i];
                        if (m.conversationId?.toLowerCase() !== rowConvId || typeof m.content !== 'string' || isSystemSignal(m.content)) continue;
                        if (!survivesClear(m.sentAtNs, cut)) break;
                        lastMine = myInbox && m.senderInboxId?.toLowerCase() === myInbox ? (m as { status?: string }) : null;
                        break;
                      }
                      // A16 (18 Dec 2026): a chat known from the server or your other devices with no message
                      // on this one said nothing at all under the name. It stays listed (below every chat with
                      // a message: it has no time) and says why it is empty.
                      rowPreview = preview || (isEmptyChatLine(conv) ? tr("No messages on this device yet") : null);
                    }
                    return (
                      <ChatListRow
                        peerAddress={conv.peerAddress}
                        displayLabel={displayLabel}
                        verified={typeof verifiedName === 'string'}
                        isMuted={isMuted}
                        isPinned={isPinned}
                        isActive={isActive}
                        online={peerStatus.status === 'online' && isActive}
                        // A19: the row's time is its last message's (it read a field that does not exist).
                        timeLabel={conv.lastMessage && conv.lastAt ? formatRowTime(conv.lastAt) : null}
                        preview={rowPreview}
                        isDm={/^0x[0-9a-f]{40}$/i.test(conv.peerAddress)}
                        lastMine={lastMine}
                        readReceipts={ledgerSettings?.show_read_receipts !== false}
                        unreadCount={conv.unreadCount || 0}
                        avatar={<Avatar address={conv.peerAddress} size={48} />}
                        selected={chatSelection ? chatSelection.has(conv.peerAddress.toLowerCase()) : undefined}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (chatSelection) { setChatSelection(prev => toggleChatSelection(prev, conv.peerAddress)); return; }
                          setSidebarMenu({ peer: conv.peerAddress, x: e.clientX, y: e.clientY });
                        }}
                        onClick={() => {
                          // Design 056: while selecting, a tap marks the chat; it does not open it.
                          if (chatSelection) { setChatSelection(prev => toggleChatSelection(prev, conv.peerAddress)); return; }
                          if (typeof window !== 'undefined' && localStorage.getItem('ledger_locked_' + conv.peerAddress.toLowerCase())) {
                            setLockedChatPeer(conv.peerAddress);
                            return;
                          }
                          setActiveCommunity(null); setActivePeer(conv.peerAddress); setShowList(false);
                        }}
                      />
                    );
                  })()}
                </SwipeableConversationRow>
              );
            };
            const pinnedRows = list.filter(c => pinnedPeers.has(c.peerAddress.toLowerCase()));
            const otherRows = list.filter(c => !pinnedPeers.has(c.peerAddress.toLowerCase()));
            return (
              <>
                {pinnedRows.length > 0 && <ChatListSection label="Pinned" count={pinnedRows.length}>{pinnedRows.map(renderRow)}</ChatListSection>}
                {otherRows.length > 0 && <ChatListSection label={pinnedRows.length > 0 ? 'Chats' : null}>{otherRows.map(renderRow)}</ChatListSection>}
              </>
            );
            })()
          )}
              {showArchived && conversations.length > 0 && <ArchivedNote />}
              </>)}
            </>
          )}

          {/* ── CALLS TAB (New LedgerCallsTab) ── */}
          {sidebarTab === 'calls' && (
            <LedgerCallsTab
              callHistory={collapseCallRecords(callHistoryList).map(c => ({
                id: c.id,
                peerAddress: c.peerAddress,
                peerName: getDisplayName(c.peerAddress),
                type: c.type === 'video' ? ('video' as const) : ('voice' as const),
                direction: c.direction,
                // B27: a call you declined is not a missed call; one nobody answered is.
                missed: c.status === 'missed' || (c.status !== 'declined' && c.status !== 'answered' && c.durationSeconds === 0 && c.direction === 'incoming'),
                duration: c.durationSeconds,
                timestamp: c.timestamp
              }))}
              myAddress={address || ''}
              // Saved contacts and everyone you already have a chat with.
              contacts={(() => {
                const seen = new Set<string>();
                const out: { peerAddress: string; name?: string }[] = [];
                for (const c of localContacts) { const k = c.peerAddress.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push({ peerAddress: c.peerAddress, name: c.name }); } }
                for (const c of conversations) { const k = c.peerAddress.toLowerCase(); if (/^0x[0-9a-f]{40}$/.test(k) && !seen.has(k)) { seen.add(k); const n = getDisplayName(c.peerAddress); out.push({ peerAddress: c.peerAddress, name: /^0x[0-9a-f]{4}/i.test(n) ? undefined : n }); } }
                return out;
              })()}
              upcoming={meetings}
              onJoinMeeting={(m) => { setActiveCommunity(null); setSidebarTab('chats'); setShowList(false); handleStartCall(m.invite.kind === 'video' ? 'video' : 'audio', m.peer); }}
              onScheduleCall={(addr) => { setActiveCommunity(null); setActivePeer(addr); setSidebarTab('chats'); setShowList(false); setShowMeetingSheet(true); }}
              onStartCall={(addr, type) => { setSidebarTab('chats'); setShowList(false); handleStartCall(type === 'video' ? 'video' : 'audio', addr); }}
              onOpenChat={(addr) => { setActiveCommunity(null); setActivePeer(addr); setSidebarTab('chats'); setShowList(false); }}
              onNew={() => {}}
              onSchedule={() => {}}
              onKeypad={() => {}}
              onFavorites={() => {}}
            />
          )}

          {/* ── CONTACTS TAB ── */}

          {/* Design 188: how many, the verified people, then the rest (components/chat/list/ContactsList). */}
          {sidebarTab === 'contacts' && (
            <ContactsList
              contacts={localContacts}
              onOpen={(peer) => { setActiveCommunity(null); setActivePeer(peer); setSidebarTab('chats'); setShowList(false); }}
            />
          )}

        </div>
        {/* Design 056: what to do with the selected chats, at the foot of the list. */}
        {chatSelection && sidebarTab === 'chats' && (
          <ChatSelectionActions
            plan={chatSelectionPlan()}
            onArchive={bulkArchive}
            onMute={bulkMute}
            onRead={bulkMarkRead}
            onDelete={() => { const keys = selectedChatKeys(); if (keys.length) setConfirmBulkDelete(keys); }}
          />
        )}
      </div>

      {/*  Chat Area  */}
      <div className={`${sidebarTab === 'communities' ? (activeCommunity ? 'flex' : 'hidden min-[900px]:flex') : (!showList ? 'flex' : 'hidden min-[900px]:flex')} relative flex-1 flex-col w-full h-full min-w-0 min-h-0 overflow-hidden`}>
        {privateNotesOpen && address && (
          <PrivateNotesView wallet={address} locked={isLocked} variant={compactLayout ? 'screen' : 'pane'} onClose={() => setPrivateNotesOpen(false)} />
        )}
        {sidebarTab === 'communities' ? (
          activeCommunity ? (
            communityManage ? (
              <CommunityManage
                communityId={activeCommunity}
                myAddress={address || ''}
                xmtpClient={client}
                nameFor={(addr) => verifiedNameOf(addr) || resolveContactName(address || '', addr) || undefined}
                onBack={() => setCommunityManage(false)}
                onOpenChannel={(channelId) => {
                  setCommunityChannel(channelId);
                  setCommunityManage(false);
                }}
                onGone={() => {
                  setActiveCommunity(null);
                  setShowList(true);
                }}
              />
            ) : (
              <CommunityReader
                key={activeCommunity}
                communityId={activeCommunity}
                myAddress={address || ''}
                xmtpClient={client}
                initialChannelId={communityChannel}
                nameFor={(addr) => verifiedNameOf(addr) || resolveContactName(address || '', addr) || undefined}
                onBack={() => {
                  setActiveCommunity(null);
                  setShowList(true);
                }}
                onManage={() => setCommunityManage(true)}
                onOpenCommunity={(id) => {
                  setCommunityManage(false);
                  setActiveCommunity(id);
                }}
                onMessage={(addr) => {
                  setActiveCommunity(null);
                  setCommunityManage(false);
                  setSidebarTab('chats');
                  setActivePeer(addr);
                  setShowList(false);
                }}
                onPay={!money ? undefined : (addr) => {
                  // A member's profile → Pay: their private chat opens with the private payment sheet.
                  setActiveCommunity(null);
                  setCommunityManage(false);
                  setSidebarTab('chats');
                  setActivePeer(addr);
                  setShowList(false);
                  setTimeout(() => openPay(), 0);
                }}
                onForward={(content) => setForwardMsg({ id: `community:${activeCommunity}`, content })}
              />
            )
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center lg-canvas p-8 text-center">
              <div className="w-16 h-16 rounded-full lg-pill flex items-center justify-center text-[#141900] mb-5">
                <Users size={26} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h3 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{tr("Choose a community")}</h3>
              <p className="text-[18px] text-[#4b4f3b] max-w-sm mt-1.5 leading-relaxed">
                {tr("Pick a community on the left to read its posts and write one.")}
              </p>
            </div>
          )
        ) : activePeer ? (
          // The conversation, and on wide screens its details column (ChatDetailsPanel).
          <div className="flex flex-1 min-h-0 min-w-0 w-full">
          <div className="relative flex flex-col flex-1 min-h-0 min-w-0">
            <ConversationHeader
              displayName={getDisplayName(activePeer!)}
              avatar={<Avatar address={activePeer!} size={42} />}
              verified={typeof verifiedNameOf(activePeer) === 'string'}
              online={peerStatus.status === 'online'}
              typing={peerStatus.isTyping || (!!activePeer && typingPeers.has(activePeer.toLowerCase()))}
              idle={activeGroup
                // Design 107: a group says who is in it ("Ana G., Jonas K. and you"), never its id.
                ? activeGroup.membersLine
                : (peerStatus.lastSeen ? lastSeenText(peerStatus.lastSeen, new Date(), tr) : null)
                ?? (/^0x[0-9a-f]{4}/i.test(getDisplayName(activePeer!)) ? tr("Tap for contact info") : shortAddr(activePeer!))}
              group={!!activeGroup}
              disappearing={!!ledgerSettings?.disappearing_messages && ledgerSettings?.disappearing_messages !== 'off'}
              secret={isSecretChat}
              tone={chromeDark}
              verifiedE2E={!!activePeer && wasVerified(activePeer)}
              pay={money && ledgerSettings?.payments_enabled !== false ? { title: tr("Private payment on {networkLabel}", { networkLabel: networkLabel() }), onPay: () => openPay() } : null}
              menuOpen={showHeaderMenu}
              onBack={() => setShowList(true)}
              onOpenContactInfo={openContactInfo}
              onVerify={() => setShowEncryptionInfo(true)}
              onVoiceCall={() => handleStartCall('audio')}
              onVideoCall={() => handleStartCall('video')}
              onToggleMenu={() => { setShowAppDrawer(false); setShowHeaderMenu(v => !v); }}
              menu={showHeaderMenu && (
                <HeaderMenu label={tr("More options")} onClose={() => setShowHeaderMenu(false)}>
                    {/* 29 Nov 2026: grouped menu with the person's identity (ZKPassport) on top. Every entry
                        opens something that exists in this chat; on/off entries say their state. */}
                    {activePeer && /^0x[0-9a-f]{40}$/i.test(activePeer) ? (() => {
                      const vName = verifiedNameOf(activePeer);
                      const verified = typeof vName === 'string';
                      return (
                        <button type="button" role="menuitem" onClick={() => { setShowHeaderMenu(false); closeChatPanels(); openContactInfo(); }}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 mb-1 rounded-2xl text-left transition-colors ${verified ? 'bg-gradient-to-b from-[#fffaf0] to-[#f8eed4] ring-1 ring-[#ecd9a8] hover:brightness-[0.98]' : 'bg-[#f9f3ea] hover:bg-[#f2ede4]'}`}>
                          <Avatar address={activePeer} size={36} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 text-[14.5px] font-semibold text-[#141900] min-w-0"><span className="truncate">{getDisplayName(activePeer)}</span>{verified ? <GoldTick size={14} /> : null}</span>
                            <span className={`block text-[12px] mt-0.5 truncate ${verified ? 'text-[#7a5410]' : 'text-[#626554]'}`}>{verified ? tr("Identity verified with ZKPassport") : tr("Identity not verified")}</span>
                          </span>
                          <ChevronRight size={16} strokeWidth={1.8} className="text-[#626554] shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })() : null}
                    {(() => {
                      const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
                      const muted = !!activePeer && mutedPeers.has(activePeer.toLowerCase());
                      const verifiedE2E = !!activePeer && wasVerified(activePeer);
                      type Item = { label: string; icon: React.ReactNode; onClick: () => void; danger?: boolean; state?: string; on?: boolean };
                      const groups: Item[][] = [
                        [
                          { label: tr("Contact info"), icon: <Info size={17} strokeWidth={1.8} />, onClick: openContactInfo },
                          { label: tr("Search in chat"), icon: <Search size={17} strokeWidth={1.8} />, onClick: () => { setShowSearch(true); setSearchQuery(''); setSearchIndex(0); } },
                          { label: tr("Saved messages"), icon: <Bookmark size={17} strokeWidth={1.8} />, onClick: () => setShowSavedModal(true) },
                          { label: contactSheetMode(address ? resolveContactName(address, activePeer!) : null) === 'edit' ? tr("Edit contact") : tr("Save contact"), icon: <UserPlus size={17} strokeWidth={1.8} />, onClick: () => { const n = (address ? resolveContactName(address, activePeer!) : null) || getDisplayName(activePeer!); setSaveContactName(/^0x[0-9a-f]{4}/i.test(n) ? '' : n); setShowSaveContactModal(true); } },
                        ],
                        [
                          { label: tr("Verify encryption"), icon: <ShieldCheck size={17} strokeWidth={1.8} />, onClick: () => setShowEncryptionInfo(true), state: verifiedE2E ? tr("Verified") : undefined },
                          { label: tr("Secret chat"), icon: <Flame size={17} strokeWidth={1.8} />, onClick: () => setIsSecretChat(!isSecretChat), on: isSecretChat },
                          { label: tr("Mute notifications"), icon: <BellOff size={17} strokeWidth={1.8} />, onClick: () => { if (activePeer) toggleMute(activePeer); }, on: muted },
                        ],
                        [
                          { label: tr("Wallpaper"), icon: <ImageIcon size={17} strokeWidth={1.8} />, onClick: () => openAppearance('wallpaper') },
                          { label: tr("Appearance"), icon: <Palette size={17} strokeWidth={1.8} />, onClick: () => openAppearance() },
                        ],
                        [
                          ...(money ? [{ label: tr("Private wallet"), icon: <Wallet size={17} strokeWidth={1.8} />, onClick: () => setShowZkWallet(true) }] : []),
                          { label: tr("Scan a code"), icon: <ScanQrCode size={17} strokeWidth={1.8} />, onClick: () => setShowScanner(true) },
                          ...(touch ? [] : [{ label: tr("Keyboard shortcuts"), icon: <Keyboard size={17} strokeWidth={1.8} />, onClick: () => setShowShortcutsModal(true) }]),
                        ],
                        [
                          { label: tr("Clear chat"), icon: <Trash2 size={17} strokeWidth={1.8} />, onClick: () => setShowClearConfirm(true), danger: true },
                        ],
                      ];
                      return groups.map((g, gi) => (
                        <div key={gi} className={gi ? 'mt-1 pt-1 border-t border-black/[0.05]' : ''}>
                          {g.map((item, ii) => (
                            <button
                              key={item.label}
                              type="button"
                              role={item.on !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                              aria-checked={item.on !== undefined ? item.on : undefined}
                              autoFocus={gi === 0 && ii === 0 && !touch}
                              onClick={() => {
                                setShowHeaderMenu(false);
                                // Toggles act in place; the others open their own panel.
                                if (item.on === undefined) closeChatPanels();
                                item.onClick();
                              }}
                              className={`w-full flex items-center gap-3 px-3 h-11 rounded-xl text-[14.5px] transition-colors text-left ${item.danger ? 'text-[#c0362c] hover:bg-[#fdeeec]' : 'text-[#141900] hover:bg-[#f2ede4]'}`}
                            >
                              <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${item.danger ? 'bg-[#fdeeec] text-[#c0362c]' : item.on ? 'bg-[#141900] text-white' : 'bg-[#f2ede4] text-[#4b4f3b]'}`}>{item.icon}</span>
                              <span className="flex-1 min-w-0 truncate">{item.label}</span>
                              {item.state ? <span className="text-[12px] font-medium text-[#3d6b00] shrink-0">{item.state}</span> : null}
                              {item.on !== undefined ? (
                                <span aria-hidden="true" className={`relative w-9 h-[22px] rounded-full shrink-0 transition-colors ${item.on ? 'bg-[#141900]' : 'bg-[#d3d4ce]'}`}>
                                  <span className={`absolute top-[3px] left-[3px] w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${item.on ? 'translate-x-[14px]' : ''}`} />
                                </span>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      ));
                    })()}
                </HeaderMenu>
              )}
            />

            {/* In-chat search — powered by InChatSearch component */}
            {activePeer && (() => {
              const convId = `dm-${activePeer.toLowerCase()}`;
              const allMsgs = messages.filter(m => m.conversationId === convId);
              return (
                <InChatSearch
                  open={showSearch}
                  messages={allMsgs.map(m => ({
                    id: m.id,
                    content: typeof m.content === 'string' ? m.content : '',
                    sentAt: typeof m.sentAtNs === 'number' ? m.sentAtNs : undefined,
                    mine: !!client?.inboxId && String(m.senderInboxId || '').toLowerCase() === String(client.inboxId).toLowerCase(),
                  }))}
                  peerName={getDisplayName(activePeer)}
                  onClose={() => { setShowSearch(false); setSearchQuery(''); }}
                  onNavigate={(msgId) => revealMessage(msgId)}
                />
              );
            })()}

            {/* Phase 3: Pinned Message Banner */}
            {pinnedMessageId && (
              // Design 079: a button to the message (keyboard and screen readers too) and Unpin beside it.
              <div className="lg-bar pl-2 pr-1 h-14 flex items-center gap-1 z-20 shrink-0 relative" data-pinned-banner="">
                <button type="button" onClick={() => revealMessage(pinnedMessageId)} className="flex-1 min-w-0 h-12 flex items-center gap-3 px-2 rounded-xl text-left hover:bg-[#f2ede4] transition-colors" aria-label={tr("Go to the pinned message")}>
                <Pin size={16} strokeWidth={1.9} className="text-[#4b4f3b] shrink-0" aria-hidden="true" />
                <div className="flex-1 min-w-0 flex flex-col">
                  <span className="text-[12px] font-medium text-[#626554]">{tr("Pinned message")}</span>
                  <span className="text-[14px] text-[#141900] truncate">
                    {previewWords(formatMessagePreview(messages.find(m => m.id === pinnedMessageId)?.content?.replace(/__REPLY__[a-zA-Z0-9_-]+__::/, '') || 'Message'), tr)}
                  </span>
                </div>
                <ChevronRight size={16} strokeWidth={1.9} className="text-[#626554] shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const oldPin = pinnedMessageId;
                    setPinnedMessageId(null);
                    if (activePeer) localStorage.removeItem(`ledger_pinned_${activePeer.toLowerCase()}`);
                    if (address && activePeer) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: null }); } catch {} }
                    executeSend(`__UNPIN__${oldPin}`);
                  }}
                  className="icon-btn w-11 h-11 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#4b4f3b] transition-colors"
                  aria-label={tr("Unpin message")}
                >
                  <X size={16} strokeWidth={1.9} />
                </button>
              </div>
            )}

            <EncryptionInfoSheet
              open={showEncryptionInfo}
              onClose={() => setShowEncryptionInfo(false)}
              peerName={getDisplayName(activePeer!)}
              myAddress={address || ''}
              peerAddress={activePeer || ''}
              serverCount={messages.filter(m => m.conversationId?.toLowerCase() === `dm-${(activePeer || '').toLowerCase()}` && m.viaServer).length}
              client={client}
            />

            {/* Dynamic Chat Background */}
            <div data-chat-theme={isSecretChat ? 'default' : chatTheme.id} className={`ledger-chat-container flex-1 overflow-hidden flex flex-col min-h-0 relative ${isSecretChat ? 'bg-[#f9f3ea]' : 'lg-recessed'} ${ledgerSettings?.anti_screenshot ? 'select-none' : ''}`} data-wallpaper-tone={isSecretChat ? 'light' : canvasTone(chatTheme, activeWallpaper)} style={{ ...(isSecretChat ? {} : chatThemeStyle(chatTheme)), ...(isSecretChat ? {} : canvasStyle(chatTheme, activeWallpaper)), fontFamily, letterSpacing: resolveChatFont(chatFont).letterSpacing, fontSize: `${fontSizePx}px`, ...(ledgerSettings?.anti_screenshot && screenShielded ? { filter: 'blur(18px)', transition: 'filter 120ms ease' } : { transition: 'filter 160ms ease' }) }}>
              {/* Matrix Rain Effect Layer */}
              {chatBackground === 'matrix' && (
                <div className="absolute inset-0 pointer-events-none opacity-20" style={{ backgroundImage: 'radial-gradient(circle, rgba(236,255,168,0.1) 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>
              )}
              
              {/* Sticker moments play over the conversation (lib/chat/sticker-scenes.ts). */}
              <StickerSceneHost />

              {/* Confidential Watermark Overlay */}
              <div className="ledger-watermark">
                <span>{tr("Confidential")}</span>
              </div>
              
              {(() => {
                // The end-to-end encryption notice is the first item of the conversation and scrolls
                // with it. 21 November 2026: it sat above the scrolling list, so messages were cut off
                // under it, in the middle of the screen, instead of at the top of the chat.
                // G8 privacy shield: a held stranger's chat opens with Accept / Dismiss / Block.
                // The notice lives inside this element so nothing renders between the container and the list.
                const encryptionNotice = (
                  <>
                  <div className="flex justify-center pt-4 pb-1 px-4">
                  <button type="button" onClick={() => setShowEncryptionInfo(true)} className="max-w-[460px] flex items-start gap-2.5 px-4 py-3 lg-card rounded-[24px] text-[13px] leading-[1.5] text-[#4b4f3b] text-left hover:bg-[#f9f3ea] transition-colors">
                    <Lock size={15} strokeWidth={1.9} className="text-[#141900] shrink-0 mt-[2px]" aria-hidden="true" />
                    <span>{tr("Messages in this chat are end-to-end encrypted, and calls are encrypted between your devices.{value}{value2}{0}", { value: money && ledgerSettings?.payments_enabled !== false ? tr(" Private payments on Aztec hide the amount and the recipient; the account that pays the network fee is public.") : '', value2: ' ', 0: <span className="text-[#141900] font-medium underline underline-offset-2">{tr("Details")}</span> })}
                    </span>
                  </button>
                </div>
                    <RequestBanner owner={effectiveAddress || address} peer={activePeer} onBlock={() => activePeer && blockPeer(activePeer)} />
                    <ScamShieldBanner
                      enabled={ledgerSettings?.scam_shield !== false}
                      owner={effectiveAddress || address}
                      peer={activePeer}
                      messages={messages}
                      myInboxId={client?.inboxId}
                      onBlock={() => activePeer && blockPeer(activePeer)}
                    />
                  </>
                );
                // Filter messages for the current active conversation only
                const convId = `dm-${activePeer!.toLowerCase()}`;
                const clearTsMs = clearedAtMs(activePeer, [effectiveAddress, address]);

                const filteredMsgs = messages.filter(m => {
                  if (isHidden(activePeer, m.id)) return false;
                  if (m.conversationId?.toLowerCase() !== convId.toLowerCase()) return false;
                  if (m.burnAtNs && m.burnAtNs <= Date.now()) return false;
                  
                  // Hide any message created at or before the chat was cleared
                  if (clearTsMs > 0 && !survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, clearTsMs) && !(m.id && isRescuedMessage(activePeer, String(m.id), [effectiveAddress, address]))) {
                    return false;
                  }

                  // XMTP control payloads (group updated, members added) are never a bubble, even when
                  // a cached copy holds them as text: that is the raw JSON that showed as sent by you.
                  if (isControlMessage(m)) return false;
                  // Signals between devices are never a bubble: one list for the whole chat (isSystemSignal). This
                  // filter had its own, without __SIGNAL_: "this device is mine too" (lib/same-person) showed as
                  // messages sent by you (24 Dec 2026). The call-log bubbles built from the call signals do show,
                  // and so do __PAYMENT__ messages (PaymentBubble).
                  const c = typeof m.content === 'string' ? m.content : '';
                  return !isSystemSignal(c) || c.startsWith(CALL_LOG_PREFIX);
                })
                  // E-314: one card per payment, even if its notice was sent again.
                  .filter(paymentNoticeDeduper())
                  // Messages waiting to be sent later, at the end of the thread.
                  .filter(m => !(typeof m.id === 'string' && m.id.startsWith('sched_')))
                  .concat(scheduledForPeer(scheduledList, activePeer).map(sm => ({ id: sm.id, senderInboxId: client?.inboxId ?? '', content: sm.content, sentAtNs: sm.sendAt, conversationId: convId, status: 'scheduled' })));
                if (filteredMsgs.length === 0) {
                  if (isFetchingChat) {
                    // The first 400 ms: only the notice, nothing that looks like a message.
                    if (!showLoadingLine) return <>{encryptionNotice}<div className="flex-1" /></>;
                    return (
                      <>
                      {encryptionNotice}
                      {/* One quiet line, no spinner and no placeholder bubbles: on any wallpaper a blank shape
                          reads as an empty message. On a dark wallpaper the line is drawn light (app/ledger-chat-settings.css). */}
                      <div className="flex-1 flex flex-col px-4 pt-4" role="status" aria-live="polite" data-testid="messages-loading">
                        <p className="msg-loading-line self-center text-[13px] text-[#626554]">{tr("Loading messages")}</p>
                      </div>
                      </>
                    );
                  }
                  return (
                    <>
                    {encryptionNotice}
                    {/* Keyed by the person, so it plays its entrance again for each empty chat and after Clear chat. */}
                    <div key={`new-${activePeer}`} className="flex-1 flex flex-col items-center justify-center p-6" data-testid="new-conversation">
                      <div className="hl-empty-enter lg-sheet rounded-[24px] px-7 pt-6 pb-7 max-w-[320px] text-center border">
                        {/* Only while this conversation has no message: the first one replaces this card with the thread. */}
                        <div className="hl-empty-enter-art flex justify-center mb-3">
                          <NewConversationLottie />
                        </div>
                        {(() => {
                          // The chat list has a last line for this chat, but nothing came back for it here (17 Dec
                          // 2026: the list said there was a call and the chat said "Say hello"). Saying so is true;
                          // "Send the first message" was not.
                          const line = conversations.find((c) => c.peerAddress.toLowerCase() === activePeer!.toLowerCase());
                          const known = !!line && typeof line.lastMessage === 'string' && line.lastMessage.trim() !== '' && line.lastMessage !== ' New message received' && !lineWasCleared(line as any, clearTsMs);
                          return known ? (
                            <>
                              <p className="hl-empty-enter-text text-[17px] font-semibold tracking-[-0.01em] text-[#141900] mb-1.5" data-testid="history-not-here">{tr("Earlier messages did not load here")}</p>
                              <p className="hl-empty-enter-text text-[14px] text-[#626554] leading-relaxed" style={{ animationDelay: '160ms' }}>{tr("Messages sent before this device joined the chat cannot be read on it. New messages and calls will show here.")}</p>
                            </>
                          ) : (
                            <>
                              <p className="hl-empty-enter-text text-[17px] font-semibold tracking-[-0.01em] text-[#141900] mb-1.5">{tr("Say hello")}</p>
                              <p className="hl-empty-enter-text text-[14px] text-[#626554] leading-relaxed" style={{ animationDelay: '160ms' }}>{tr("Send the first message. It is encrypted on this device and only you and {getDisplayName} can read it.", { getDisplayName: getDisplayName(activePeer!) })}</p>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                    </>
                  );
                }
                // Design 081: this chat's threads, from the messages shown (not the ones waiting to be sent later).
                const threadSource = filteredMsgs.filter(m => m.status !== 'scheduled');
                const threads = threadIndex(threadSource);
                const whoWrote = (m: any): { name: string; isMe: boolean } => {
                  if (isOwnMessage(m, client?.inboxId, address)) return { name: '', isMe: true };
                  if (!isXmtpConversationId(activePeer)) return { name: getDisplayName(activePeer!), isMe: false };
                  const inbox = String(m.senderInboxId || '').toLowerCase();
                  const w = inbox ? groupSenderAddrs[inbox] : undefined;
                  return { name: w ? (verifiedNameOf(w) || resolveContactName(address || '', w) || shortAddr(w)) : '', isMe: false };
                };
                const threadEntry = (m: any) => {
                  const ms = messageTimeMs(m);
                  const at = new Date(ms);
                  const today = at.toDateString() === new Date().toDateString();
                  return {
                    id: String(m.id),
                    ...whoWrote(m),
                    time: !Number.isFinite(ms) ? '' : today ? at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : at.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                    text: previewWords(formatMessagePreview(typeof m.content === 'string' ? m.content : ''), tr, m.content) || tr("Message"),
                  };
                };
                const openThread = openThreadId ? threadOf(threadSource, openThreadId) : null;
                return (
                  <>
                  <VirtualizedMessageList
                    header={encryptionNotice}
                    messages={withDeviceNotices(filteredMsgs, deviceChanges, convId, clearTsMs)}
                    activePeer={activePeer}
                    myAddress={address || ''}
                    clientInboxId={client?.inboxId}
                    isLoadingMore={false}
                    onLoadMore={() => {}}
                    isTyping={peerStatus.isTyping || (!!activePeer && typingPeers.has(activePeer.toLowerCase()))}
                    typingLabel={tr("{name} is typing…", { name: getDisplayName(activePeer!) })}
                    renderVersion={`${selection ? `sel:${[...selection].sort().join(',')}` : ''}|${threads.signature}`}
                    senderName={(msg) => {
                      // Design 077: "Sara deleted this message". In a group, only a sender whose wallet is known gets a name.
                      if (!activePeer) return undefined;
                      if (!isXmtpConversationId(activePeer)) return getDisplayName(activePeer);
                      const wallet = groupSenderAddrs[String(msg.senderInboxId || '').toLowerCase()];
                      return wallet ? getDisplayName(wallet) : undefined;
                    }}
                    renderMessage={(msg, isMe, enter) => {
                      if (isDeviceNotice(msg)) return <DeviceChangeLine name={getDisplayName(activePeer!)} change={msg} onCompare={() => setShowEncryptionInfo(true)} person={msg.sentAtNs === deviceChanges[deviceChanges.length - 1]?.at ? samePerson.status : null} onCheck={() => setCheckingPerson(activePeer)} />;
                      const sentTime = typeof msg.sentAtNs === 'number' ? new Date(msg.sentAtNs) : (msg.sent || msg.sentAt || new Date());
                      const dateStr = new Date(sentTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                      const senderInboxLower = String((msg as any).senderInboxId || '').toLowerCase();
                      const senderWallet = senderInboxLower ? groupSenderAddrs[senderInboxLower] : undefined;
                      const senderLabel = isXmtpConversationId(activePeer) && !isMe
                        ? (senderWallet
                            ? (verifiedNameOf(senderWallet) || resolveContactName(address || '', senderWallet) || shortAddr(senderWallet))
                            : (senderInboxLower ? `${senderInboxLower.slice(0, 6)}…${senderInboxLower.slice(-4)}` : undefined))
                        : undefined;
                      
                      const bubble = (
                        <MessageBubble
                          key={renderKey(msg)}
                          msg={msg}
                          isMe={isMe}
                          enter={enter}
                          senderLabel={senderLabel}
                          senderAddress={senderWallet}
                          dmPeerAddress={activePeer && !isXmtpConversationId(activePeer) ? activePeer : undefined}
                          dmPeerName={activePeer && !isXmtpConversationId(activePeer) ? getDisplayName(activePeer) : undefined}
                          showDate={false} // Virtualized list needs grouped items or custom header for dates
                          dateStr={dateStr}
                          isSecretChat={isSecretChat}
                          fontFamily={fontFamily}
                          fontSizePx={fontSizePx}
                          clientInboxId={client?.inboxId}
                          onReply={(msgToReply) => setReplyingTo(msgToReply)}
                          onThreadReply={(msgToThread) => setThreadParentId(msgToThread.id)}
                          threadCount={threads.shownCountOf(String(msg.id))}
                          onOpenThread={() => setOpenThreadId(threads.anchorOf(String(msg.id)))}
                          onReact={(msgId, emoji) => executeSend(`__REACT__${msgId}__::${emoji}`)}
                          onContextMenu={(e, id, content) => {
                            if (e?.type === 'revoke') {
                              executeSend(`__REVOKE__${id}`);
                            } else {
                              setContextMenu({ id, content, x: e?.clientX ?? 0, y: e?.clientY ?? 0 });
                              // Short haptic tick on touch devices, skipped when the user asks for reduced motion.
                              try {
                                if (typeof navigator !== 'undefined' && 'vibrate' in navigator && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(8);
                              } catch {}
                            }
                          }}
                          replySender={(id) => {
                            // Who wrote the quoted message (design 080), from the messages this chat holds.
                            const q = filteredMsgs.find(m => String(m.id) === id);
                            if (!q) return null;
                            const qInbox = String((q as any).senderInboxId || '').toLowerCase();
                            if (qInbox && qInbox === String(client?.inboxId || '').toLowerCase()) return { name: '', isMe: true };
                            if (!isXmtpConversationId(activePeer)) return { name: getDisplayName(activePeer!), isMe: false };
                            const w = qInbox ? groupSenderAddrs[qInbox] : undefined;
                            return w ? { name: verifiedNameOf(w) || resolveContactName(address || '', w) || shortAddr(w), isMe: false } : null;
                          }}
                          onOpenLightbox={(url) => {
                            setLightboxImg(url);
                            const isGroupChat = !!activePeer && isXmtpConversationId(activePeer);
                            setLightboxFrom({
                              msg,
                              ...viewerHeading(
                                {
                                  isMe,
                                  sender: isMe ? null : (senderLabel || (!isGroupChat && activePeer ? getDisplayName(activePeer) : null)),
                                  chat: activePeer ? getDisplayName(activePeer) : null,
                                  isGroup: isGroupChat,
                                  sentAt: msg.sentAtNs ?? msg.sent ?? msg.sentAt,
                                },
                                { you: tr("You") },
                                (d) => d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                              ),
                            });
                          }}
                          formatMessagePreview={formatMessagePreview}
                          onVotePoll={(pollId, idx) => executeSend(`__VOTE__${pollId}__::${idx}`)}
                          onEditMsg={(id, current) => setEditingMsg({ id, content: current })}
                          onRetry={(failedMsg) => {
                            // The failed copy leaves the list and the same text goes through the normal send,
                            // so it gets a fresh optimistic bubble and its real id like any other message.
                            setMessages(prev => prev.filter(m => m.id !== failedMsg.id));
                            if (address) unpark(localOutbox(address), String(failedMsg.id)); // the new attempt has its own entry
                            void executeSend(String(failedMsg.content ?? ''));
                          }}
                          // Design 084: a message that was not sent never left this device; Delete drops it.
                          onDiscard={(failedMsg) => {
                            setMessages(prev => prev.filter(m => m.id !== failedMsg.id));
                            // It also waits in the outbox: Delete must not let it go out later.
                            if (address) unpark(localOutbox(address), String(failedMsg.id));
                          }}
                          bubbleStyle={bubbleStyle}
                          // The DM's peer inbox, resolved from the conversation's members:
                          // an Aztec address is pinned only from that inbox.
                          dmPeerInboxId={activePeerInboxIdRef.current || undefined}
                          recordMembers={address && activePeer ? [address, activePeer] : undefined}
                        />
                      );
                      if (!selection) return bubble;
                      const id = String(msg.id);
                      const on = selection.has(id);
                      // Design 078: a tap marks the message; nothing inside the bubble opens while selecting.
                      return (
                        <div key={renderKey(msg)} role="checkbox" aria-checked={on} tabIndex={0} className="flex items-center gap-2 cursor-pointer" data-selectable=""
                          onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); toggleSelected(id); }}
                          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleSelected(id); } }}>
                          <span aria-hidden="true" className={`ml-2 w-6 h-6 rounded-full shrink-0 flex items-center justify-center ${on ? 'bg-[#141900] text-white' : 'border-2 border-[#626554] bg-white'}`}>{on ? <Check size={14} strokeWidth={2.6} /> : null}</span>
                          <div className="flex-1 min-w-0 pointer-events-none">{bubble}</div>
                        </div>
                      );
                    }}
                  />
                  {openThread && openThreadId && (
                    <ReplyThreadSheet
                      open
                      onClose={() => setOpenThreadId(null)}
                      chatName={getDisplayName(activePeer!)}
                      root={openThread.root ? threadEntry(openThread.root) : null}
                      replies={openThread.replies.map(threadEntry)}
                      onReply={() => {
                        setThreadParentId(openThreadId);
                        setReplyingTo(null);
                        setOpenThreadId(null);
                        setTimeout(() => inputRef.current?.focus(), 100);
                      }}
                    />
                  )}
                  </>
                );
              })()}
              {/* "typing…" is shown in the header (PresenceLine): a bubble here changed the list's height. */}
              <div ref={messagesEndRef} />
            </div>

            <div
              className="sticky bottom-0 shrink-0 bg-transparent z-10"
              style={{ paddingBottom: `max(8px, env(safe-area-inset-bottom, 0px))` }}
            >
              {/*  Alpha Network Banner — real funds warning, only on Aztec Alpha  */}
              <AlphaNetworkBanner variant="strip" />
              {/* This device's installation was revoked: nothing sent here reaches anyone (2 Dec 2026). */}
              <RevokedDeviceBanner address={address} />
              {/*  Offline Banner  */}
              {isOffline && (
                <div className="flex items-center justify-center gap-2 px-4 h-9 bg-[#fdf5e6] border-b border-[#f1dcb0] text-[13px] text-[#8f5b00]" role="status">
                  <WifiOff size={15} strokeWidth={1.9} aria-hidden="true" />
                  {tr("You are offline. Messages will be sent when you reconnect.")}
                </div>
              )}
              {/*  Audio recording indicator  */}
              {isRecording && (
                // Design 066: a word and an icon, nothing that pulses. The recording is encrypted on
                // this device before it leaves (lib/chat/send-attachment.ts, prepareAttachmentMessage).
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-4 pt-3 pb-1" role="status" data-testid="voice-recording-status">
                    <Mic size={15} strokeWidth={2} className="text-[var(--ld-danger)] shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-medium text-[var(--ld-ink)]">{tr("Recording a voice message")}</span>
                    <span className="text-[12.5px] text-[var(--ld-text-3)]">{tr("Encrypted on this device before it is sent.")}</span>
                </div>
              )}
              {/* [BUG FIX] Secret Chat Active Banner — clearly visible above input */}
              {isSecretChat && !isRecording && (
                <div className="flex items-center gap-2 px-4 h-10 bg-[#fdeeec] border-b border-[#f1c7c3]" role="status">
                  <Flame size={15} strokeWidth={2} className="text-[#c0362c] shrink-0" aria-hidden="true" />
                  <span className="text-[13px] text-[#a82e25]">{tr("Secret chat is on. New messages disappear 15 seconds after they are read.")}</span>
                  <button
                    type="button"
                    onClick={() => setIsSecretChat(false)}
                    className="icon-btn ml-auto shrink-0 px-2.5 h-7 rounded-full text-[13px] font-medium text-[#a82e25] hover:bg-[#f1c7c3] transition-colors"
                  >
                    {tr("Turn off")}
                  </button>
                </div>
              )}
              {/* Hito 4: Link Preview Card */}
              {linkPreview && !isRecording && (
                <div className="flex items-start gap-3 mx-3 mt-2 p-2.5 rounded-xl lg-recessed border border-[var(--ld-line)]" data-ld-tone={chromeDark}>
                  {linkPreview.image && <img src={linkPreview.image} alt="" className="w-14 h-14 object-cover rounded-lg shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-medium text-[var(--ld-ink)] truncate">{tr(linkPreview.title)}</p>
                    <p className="text-[12.5px] text-[var(--ld-text-3)] line-clamp-2">{tr(linkPreview.description)}</p>
                    <p className="text-[12px] text-[var(--ld-text-3)] truncate mt-0.5">{linkPreview.url}</p>
                  </div>
                  <button type="button" onClick={() => setLinkPreview(null)} className="icon-btn w-7 h-7 rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-text-3)] shrink-0" aria-label={tr("Remove link preview")}>
                    <X size={15} strokeWidth={1.9} />
                  </button>
                </div>
              )}
              {/* Phase 4: Editing UI */}
              {editingMsg && (
                <div className="mx-3 mt-2 pl-3 pr-1.5 py-2 lg-recessed border border-[var(--ld-line)] rounded-xl flex items-center gap-2" data-ld-tone={chromeDark}>
                  <div className="w-0.5 self-stretch rounded-full bg-[var(--ld-ink)]" aria-hidden="true" />
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[12.5px] font-medium text-[var(--ld-ink)] mb-0.5">{tr("Edit message")}</span>
                    <input
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      spellCheck={true}
                      aria-label={tr("Edited message")}
                      className="text-[14.5px] bg-transparent outline-none text-[var(--ld-ink)] w-full placeholder:text-[var(--ld-text-3)]"
                      value={editingMsg.content}
                      onChange={e => setEditingMsg({ ...editingMsg, content: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitEditMessage(); } if (e.key === 'Escape') setEditingMsg(null); }}
                      autoFocus
                    />
                  </div>
                  <button type="button" onClick={submitEditMessage} className="icon-btn w-8 h-8 rounded-full bg-[#141900] lg-ink text-white flex items-center justify-center hover:bg-[#292e17] shrink-0" aria-label={tr("Save edit")}><Check size={16} strokeWidth={2.2} /></button>
                  <button type="button" onClick={() => setEditingMsg(null)} className="icon-btn w-8 h-8 rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-text-2)] shrink-0" aria-label={tr("Cancel edit")}><X size={16} strokeWidth={1.9} /></button>
                </div>
              )}
              {replyingTo && !editingMsg && parseStoryReplyId(replyingTo.id) && (
                <StoryReplyBanner
                  kind={parseStoryReplyId(replyingTo.id)!.kind}
                  snippet={String(replyingTo.content || '')}
                  authorName={getDisplayName(activePeer!)}
                  onCancel={() => setReplyingTo(null)}
                  tone={chromeDark}
                />
              )}
              {replyingTo && !editingMsg && !parseStoryReplyId(replyingTo.id) && (
                <div className="mx-3 mt-2 pl-3 pr-1.5 py-2 lg-recessed border border-[var(--ld-line)] rounded-xl flex items-center gap-2" data-ld-tone={chromeDark}>
                  <div className="w-0.5 self-stretch rounded-full bg-[var(--ld-ink)]" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12.5px] font-medium text-[var(--ld-ink)]">{replyingTo.isMe || replyingTo.senderInboxId === client?.inboxId ? tr("Replying to yourself") : tr("Replying to {value}", { value: getDisplayName(activePeer!) })}</p>
                    <p className="text-[13.5px] text-[var(--ld-text-3)] truncate">{
                      replyingTo.content ? previewWords(formatMessagePreview(replyingTo.content), tr, replyingTo.content) : tr("Message")
                    }</p>
                  </div>
                  <button type="button" onClick={() => setReplyingTo(null)} className="icon-btn w-8 h-8 rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-text-2)] shrink-0" aria-label={tr("Cancel reply")}>
                    <X size={16} strokeWidth={1.9} />
                  </button>
                </div>
              )}
              {/* Hito 4: Scheduled send indicator */}
              {scheduledAt && (
                <div className="mx-3 mt-2 pl-3 pr-1.5 h-10 lg-card rounded-full flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13.5px] text-[#141900]">
                    <Clock size={15} strokeWidth={1.9} className="text-[#4b4f3b]" aria-hidden="true" />
                    {tr("Sends")}{" "}{describeSendTime(scheduledAt.getTime()).toLowerCase()}
                  </span>
                  <button type="button" onClick={() => setScheduledAt(null)} className="icon-btn px-3 h-8 rounded-full text-[13px] font-medium text-[#4b4f3b] hover:bg-[#f2ede4]">{tr("Cancel")}</button>
                </div>
              )}
              {/* Messages scheduled in this chat, each one can be cancelled */}
              {!scheduledAt && address && (() => {
                const mine = scheduledForPeer(scheduledList, activePeer);
                if (!mine.length) return null;
                return (
                  <div className="mx-3 mt-2 pl-3 pr-1.5 py-1 lg-recessed border border-[var(--ld-line)] rounded-xl flex flex-col" aria-label={tr("Scheduled messages")} data-ld-tone={chromeDark}>
                    {mine.slice(0, 3).map(m => (
                      <div key={m.id} className="flex items-center justify-between gap-2 min-h-9">
                        <span className="flex items-center gap-2 min-w-0 text-[13.5px] text-[var(--ld-ink)]">
                          <CalendarClock size={15} strokeWidth={1.9} className="text-[var(--ld-text-2)] shrink-0" aria-hidden="true" />
                          <span className="shrink-0 font-medium">{(() => { const w = whenLabel(m.sendAt, tr); return w.charAt(0).toUpperCase() + w.slice(1); })()}</span>
                          <span className="truncate text-[var(--ld-text-3)]">{previewWords(formatMessagePreview(m.content), tr, m.content)}</span>
                        </span>
                        <button type="button" onClick={() => removeScheduled(address, m.id)} className="icon-btn px-3 h-8 rounded-full text-[13px] font-medium text-[var(--ld-text-2)] hover:bg-[var(--ld-subtle)] shrink-0" aria-label={tr("Cancel the message scheduled for {describeSendTime}", { describeSendTime: describeSendTime(m.sendAt) })}>{tr("Cancel")}</button>
                      </div>
                    ))}
                    {mine.length > 3 && (
                      <button type="button" onClick={() => setShowScheduledList(true)} className="self-start min-h-[36px] text-[13px] font-semibold text-[var(--ld-ink)] underline underline-offset-2 decoration-[#d3d4ce]">
                        {tr("See all {count}", { count: mine.length })}
                      </button>
                    )}
                  </div>
                );
              })()}
              {/* Disappearing messages indicator */}
              {burnTimer && !isSecretChat && (
                <div className="mx-3 mt-2 pl-3 pr-1.5 h-10 bg-[#fdeeec] border border-[#f1c7c3] rounded-xl flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13.5px] text-[#c0362c]">
                    <Timer size={15} strokeWidth={1.9} className="text-[#c0362c]" aria-hidden="true" />
                    {tr("Disappearing message (")}{burnTimer >= 60 ? `${Math.floor(burnTimer/60)}m` : `${burnTimer}s`})
                  </span>
                  <button type="button" onClick={() => setBurnTimer(null)} className="icon-btn px-3 h-8 rounded-full text-[13px] font-medium text-[#c0362c] hover:bg-[#f1c7c3]">{tr("Turn off")}</button>
                </div>
              )}
              {/* Emojis, stickers and GIFs */}
              {expression && (
                <ExpressionPicker
                  initialTab={expression}
                  onClose={() => setExpression(null)}
                  onEmoji={(e) => {
                    setInputText(prev => (prev + e).slice(0, 1000));
                    // On a phone, focusing the field would open the keyboard over the panel after
                    // every emoji: it stays closed until the person taps the field.
                    if (!isMobile) requestAnimationFrame(() => (inputRef.current as any)?.focus?.());
                  }}
                  onSend={(content) => executeSend(content)}
                />
              )}
              {(() => {
                const list = commandMenu(inputText, commandCtx);
                if (!list) return null;
                const icons: Record<ComposerCommandId, React.ReactNode> = {
                  pay: <CreditCard size={17} strokeWidth={1.8} />,
                  request: <Receipt size={17} strokeWidth={1.8} />,
                  poll: <ListChecks size={17} strokeWidth={1.8} />,
                  schedule: <CalendarClock size={17} strokeWidth={1.8} />,
                  meet: <CalendarPlus size={17} strokeWidth={1.8} />,
                  gif: <ImageIcon size={17} strokeWidth={1.8} />,
                  location: <MapPin size={17} strokeWidth={1.8} />,
                };
                return (
                  <div className="absolute bottom-[72px] left-3 mb-2 lg-card shadow-[0_24px_48px_-12px_rgba(20,25,0,0.18)] rounded-2xl w-[280px] overflow-hidden z-50" role="menu" aria-label={tr("Commands")} data-testid="composer-commands">
                    <p className="px-4 pt-3 pb-1.5 text-[12.5px] font-medium text-[#626554]">{tr("Commands")}</p>
                    <div className="flex flex-col px-1.5 pb-1.5">
                      {list.map((c) => (
                        <button key={c.cmd} type="button" role="menuitem" onClick={() => runComposerCommand(c.id)} className="px-2.5 h-12 text-left hover:bg-[#f2ede4] rounded-xl transition-colors flex items-center gap-3">
                          <span className="w-8 h-8 rounded-lg lg-recessed text-[#141900] flex items-center justify-center shrink-0">{icons[c.id]}</span>
                          <span className="flex flex-col">
                            <span className="text-[14px] font-medium text-[#141900]">{tr(c.label)}</span>
                            <span className="text-[12.5px] text-[#626554]">{c.takesAmount ? `${c.cmd} 10` : c.cmd}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
                <input type="file" ref={fileRef} className="hidden" onChange={handleFileUpload} />
                <input type="file" ref={recordFileRef} className="hidden" onChange={handleRecordFile} />
                {/* Camera capture — opens native camera on iOS/Android */}
                <input type="file" ref={cameraRef} className="hidden" accept="image/*,video/*" capture="environment" onChange={handleFileUpload} />
                {/* Gallery picker — opens photo library on iOS/Android */}
                <input type="file" ref={galleryRef} className="hidden" accept="image/*,video/*" onChange={handleFileUpload} />
                {justAccepted && activePeer && justAccepted === activePeer.toLowerCase() ? (
                  <div className="ld-card ld-card--pad flex flex-col items-center text-center gap-1.5 mx-1 mb-2" data-testid="just-accepted">
                    <div className="w-full flex justify-end -mb-6"><button type="button" className="ld-icon-btn" aria-label={tr("Close")} onClick={() => setJustAccepted(null)}><X size={16} /></button></div>
                    <p className="ld-title">{tr("You accepted {name}", { name: getDisplayName(activePeer) })}</p>
                    <p className="ld-meta">{tr("Now they can write to you and call you. To check it is them, compare your safety numbers.")}</p>
                    <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact mt-1" style={{ width: 'auto' }} onClick={() => { setJustAccepted(null); setShowEncryptionInfo(true); }}>{tr("Compare numbers")}</button>
                  </div>
                ) : null}
                {removedFromGroup && activePeer && removedFromGroup === activePeer.toLowerCase() ? (
                  <div className="flex flex-col gap-2 px-1 pb-1" data-testid="removed-from-group">
                    <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><Users size={16} aria-hidden="true" /></span><span>{tr("You were removed from this group. You no longer receive new messages; the earlier ones stay here.")}</span></div>
                    <div className="flex gap-2">
                      <button type="button" className="ld-btn ld-btn--secondary ld-btn--danger" style={{ flex: 1 }} onClick={() => setListConfirm({ kind: 'delete', peer: activePeer })}>{tr("Delete chat")}</button>
                      <button type="button" className="ld-btn ld-btn--secondary" style={{ flex: 1 }} onClick={() => toggleArchive(activePeer)}>{tr("Archive")}</button>
                    </div>
                  </div>
                ) : null}
                <form onSubmit={handleSend} className="flex flex-col w-full relative" style={removedFromGroup && activePeer && removedFromGroup === activePeer.toLowerCase() ? { display: 'none' } : undefined}>
                  {/* ── App Drawer (WhatsApp-style icon grid) ── */}
                  <AnimatePresence>
                  {showAppDrawer && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowAppDrawer(false)} />
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute bottom-[68px] left-2 w-[min(calc(100vw-16px),380px)] lg-sheet rounded-[24px] z-50 p-1.5 overflow-hidden max-h-[70vh] overflow-y-auto"
                        role="menu"
                        aria-label={tr("Attach")}
                      >
                        {(() => {
                          // Grouped by what the person wants to do. Payment items need a person with a wallet at the
                          // other end: a group conversation has no single recipient, so they are not offered there.
                          const peerIsWallet = !!activePeer && /^0x[0-9a-fA-F]{40}$/.test(activePeer);
                          const hasDraft = inputText.trim().length > 0;
                          type Item = { id: string; group: 'Share' | 'Plan' | 'Pay' | 'Privacy'; icon: React.ReactNode; label: string; sublabel?: string; onClick: () => void; disabled?: boolean };
                          const allItems: Item[] = [
                            { id: 'camera', group: 'Share', icon: <Camera size={19} strokeWidth={1.8} />, label: tr("Camera"), sublabel: tr("Take a photo or video"), onClick: () => { openCamera(); setShowAppDrawer(false); } },
                            { id: 'gallery', group: 'Share', icon: <ImageIcon size={19} strokeWidth={1.8} />, label: tr("Photos and videos"), sublabel: tr("Choose from your library"), onClick: () => { galleryRef.current?.click(); setShowAppDrawer(false); } },
                            { id: 'attach', group: 'Share', icon: <FileText size={19} strokeWidth={1.8} />, label: tr("File"), sublabel: tr("Any file up to 32 GB, encrypted here"), onClick: () => { fileRef.current?.click(); setShowAppDrawer(false); } },
                            { id: 'record-note', group: 'Share', icon: <Lock size={19} strokeWidth={1.8} />, label: tr("Seal this note"), sublabel: hasDraft ? tr("A record of the text you wrote") : tr("Write the note in the field first"), disabled: !hasDraft, onClick: () => { void sealDraftAsRecord(); } },
                            { id: 'record-file', group: 'Share', icon: <Lock size={19} strokeWidth={1.8} />, label: tr("Sealed file"), sublabel: tr("A record of a file, up to 20 MB"), onClick: () => { recordFileRef.current?.click(); setShowAppDrawer(false); } },
                            { id: 'article', group: 'Share', icon: <BookOpen size={19} strokeWidth={1.8} />, label: tr("Article"), sublabel: tr("Headings, tables, formulas, columns"), onClick: () => { setShowArticleEditor(true); setShowAppDrawer(false); } },
                            { id: 'poll', group: 'Plan', icon: <ListChecks size={19} strokeWidth={1.8} />, label: tr("Poll"), sublabel: tr("Ask a question with options"), onClick: () => { setShowPollCreator(true); setShowAppDrawer(false); } },
                            { id: 'meeting', group: 'Plan', icon: <CalendarPlus size={19} strokeWidth={1.8} />, label: tr("Schedule a call"), sublabel: tr("Voice or video, at a set time"), onClick: () => { setShowMeetingSheet(true); setShowAppDrawer(false); } },
                            { id: 'schedule', group: 'Plan', icon: <CalendarClock size={19} strokeWidth={1.8} />, label: tr("Schedule a message"), sublabel: tr("Write now, send later"), onClick: () => { setShowScheduleSheet(true); setShowAppDrawer(false); } },
                            ...(peerIsWallet && giftsShown() ? [{ id: 'gift', group: 'Share' as const, icon: <Gift size={19} strokeWidth={1.8} />, label: tr("Gift"), sublabel: giftsConfig()?.free ? tr("First edition: free") : giftsOn() ? tr("Something to keep, on Base") : tr("Look at them: they cannot be given yet"), onClick: () => { openGifts(); setShowAppDrawer(false); } }] : []),
                            ...(peerIsWallet ? [
                              { id: 'zkmoney', group: 'Pay' as const, icon: <ShieldCheck size={19} strokeWidth={1.8} />, label: tr("Private payment"), sublabel: tr("Amount and recipient hidden, {network}", { network: networkLabel() }), onClick: () => { openPay(); setShowAppDrawer(false); } },
                              { id: 'zkinvoice', group: 'Pay' as const, icon: <Receipt size={19} strokeWidth={1.8} />, label: tr("Request a payment"), sublabel: tr("Ask privately in this chat"), onClick: () => { setShowRequestComposer(true); setShowAppDrawer(false); } },
                              { id: 'agreement', group: 'Pay' as const, icon: <Waves size={19} strokeWidth={1.8} />, label: tr("Private agreement"), sublabel: tr("Escrow or payment stream, {network}", { network: networkLabel() }), onClick: () => { openAgreement(); setShowAppDrawer(false); } },
                              { id: 'payment', group: 'Pay' as const, icon: <CreditCard size={19} strokeWidth={1.8} />, label: tr("Public payment"), sublabel: tr("From your Ethereum wallet, visible on chain"), onClick: () => { openTransfer(); setShowAppDrawer(false); } },
                            ] : []),
                            { id: 'burn', group: 'Privacy', icon: <Timer size={19} strokeWidth={1.8} />, label: burnTimer ? tr("Disappearing: {time}", { time: burnTimer >= 60 ? `${Math.floor(burnTimer / 60)} min` : `${burnTimer} s` }) : tr("Disappearing messages"), sublabel: burnTimer ? tr("Tap to change the timer") : tr("Messages vanish after they are read"), onClick: () => { setShowBurnSheet(true); setShowAppDrawer(false); } },
                          ];
                          const items = allItems.filter(app => (money && (ledgerSettings as any)?.payments_enabled !== false) || !PAYMENT_DRAWER_IDS.has(app.id));
                          const groups = (['Share', 'Plan', 'Pay', 'Privacy'] as const).map((g) => ({ g, list: items.filter((i) => i.group === g) })).filter((x) => x.list.length);
                          const groupLabel = { Share: tr("Share"), Plan: tr("Plan"), Pay: tr("Pay"), Privacy: tr("Privacy") } as const;
                          // Design 063: tiles in a grid, four to a row, by group; the line under each label
                          // stays as the button's description. Then what happens to what is sent.
                          return (
                            <div className="flex flex-col">
                              {groups.map(({ g, list }, gi) => (
                                <div key={g} role="group" aria-label={groupLabel[g]} className={gi ? 'mt-1 pt-1 border-t border-[#f2ede4]' : ''}>
                                  <p className="px-2.5 pt-2 pb-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#626554]">{groupLabel[g]}</p>
                                  <div className="grid grid-cols-4 gap-y-1">
                                  {list.map((app) => (
                                    <button
                                      key={app.id}
                                      type="button"
                                      onClick={app.onClick}
                                      disabled={app.disabled}
                                      aria-disabled={app.disabled || undefined}
                                      role="menuitem"
                                      title={app.sublabel}
                                      className="flex flex-col items-center gap-1.5 px-1 pt-2 pb-1.5 min-h-[84px] w-full hover:bg-[#f2ede4] active:bg-[#e8e8e6] rounded-xl transition-colors select-none text-center disabled:opacity-50 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                                    >
                                      <span className={`lg-tile w-12 h-12 rounded-[14px] flex items-center justify-center flex-shrink-0 ${g === 'Pay' ? 'text-[#141900]' : 'text-[#141900]'}`} aria-hidden="true">
                                        {app.icon}
                                      </span>
                                      <span className="text-[12.5px] font-medium text-[#141900] leading-tight line-clamp-2">{app.label}</span>
                                    </button>
                                  ))}
                                  </div>
                                </div>
                              ))}
                              <p className="mx-1.5 mt-1.5 mb-1 px-3 py-2.5 rounded-xl lg-recessed text-[12.5px] leading-snug text-[#4b4f3b]">{tr("Everything is encrypted on this device before it leaves. Photos up to 20 MB are sent without their location or camera data.")}</p>
                            </div>
                          );
                        })()}
                      </motion.div>
                    </>
                  )}
                  </AnimatePresence>

                  {/* E-314: a payment that went out without its chat notice (lib/payments/notice-outbox.ts). */}
                  <PaymentNoticePending records={noticeOutbox.problemsFor(activePeer)} onRetry={(tx) => { void noticeOutbox.retry(tx); }} />

                  {/* Thread and Bot UI */}
                  {threadParentId && (
                    <div className="mx-3 mt-2 pl-3 pr-1.5 h-10 lg-card rounded-full flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[13.5px] text-[#141900]">
                        <MessageSquare size={15} strokeWidth={1.9} className="text-[#4b4f3b]" aria-hidden="true" />
                        {tr("Replying in a thread")}
                      </span>
                      <button type="button" onClick={() => setThreadParentId(null)} className="icon-btn w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#4b4f3b]" aria-label={tr("Leave thread")}>
                        <X size={16} strokeWidth={1.9} />
                      </button>
                    </div>
                  )}

                  {activePeer && blockedPeers.has(activePeer.toLowerCase()) && (
                    <div role="status" className="mx-3 mt-2 px-3 py-2 min-h-[44px] bg-[#fdeeec] text-[#a82e25] rounded-xl flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium">{tr("You blocked this contact. They cannot message or call you.")}</span>
                      <button type="button" onClick={() => toggleBlock(activePeer)} className="shrink-0 min-h-[36px] px-3 rounded-lg bg-white text-[#141900] text-[13px] font-semibold border border-black/10">
                        {tr("Unblock")}
                      </button>
                    </div>
                  )}
                  {/* Text another app shared: added to this message only when the person asks; never sent by itself. */}
                  <SharedTextBanner place="composer" onInsert={(text) => setInputText((cur) => mergeIntoDraft(cur, text))} />
                  {/* ── Main input row ── */}
                  <div
                    className="lg-composer-row flex items-end gap-2.5 px-3 pt-2 w-full relative z-40 md:px-6 md:pt-3"
                    data-ld-tone={chromeDark}
                    style={{ paddingBottom: 'max(12px, calc(0.5rem + env(safe-area-inset-bottom, 0px)))' }}
                  >
                    <button
                      type="button"
                      onClick={() => { setShowHeaderMenu(false); setShowAppDrawer(d => !d); }}
                      className={`lg-orb w-[46px] h-[46px] shrink-0 rounded-full flex items-center justify-center text-[var(--ld-ink)] transition-transform duration-200 active:scale-95 ${showAppDrawer ? 'lg-orb-active' : ''}`}
                      aria-label={showAppDrawer ? tr("Close attachments") : tr("Attach")}
                      aria-expanded={showAppDrawer}
                    >
                      <ComposerPlusIcon size={24} strokeWidth={1.75} className={`transition-transform duration-300 ${showAppDrawer ? 'rotate-45' : ''}`} />
                    </button>

                    {/* A.2 (17 Dec 2026): from 375 to 1023 px the header hides its Pay button, so a private
                        payment sits one tap away here in a DM. Under 375 px the field would be too narrow for
                        "Mensaje"/"Сообщение" (measured), so it stays in the "+" drawer. It steps aside while the
                        person writes or records (lib/payments/pay-entry.ts); whether a payment may go out is still
                        decided by lib/payments/direct-private.ts and explained inside ZkMoneyModal. */}
                    {showsComposerPay(
                      {
                        isDm: commandCtx.isDm,
                        isGroup: !!activeGroup,
                        paymentsEnabled: commandCtx.paymentsEnabled,
                        peerBlocked: !!activePeer && blockedPeers.has(activePeer.toLowerCase()),
                      },
                      { hasDraft: inputText.trim().length > 0, recording: isRecording },
                    ) && (
                      <button
                        type="button"
                        onClick={() => { setShowAppDrawer(false); openPay(); }}
                        className="hidden min-[375px]:flex lg:hidden lg-orb w-[46px] h-[46px] shrink-0 rounded-full items-center justify-center text-[var(--ld-ink)] transition-transform duration-200 active:scale-95"
                        aria-label={tr("Send a private payment")}
                        title={tr("Send a private payment")}
                        data-testid="composer-pay"
                      >
                        <Wallet size={21} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    )}

                    {/* The message field */}
                    <div className={`lg-composer flex-1 min-w-0 flex items-end relative min-h-[46px] max-h-[184px] transition-[border-radius] duration-200 ${inputText.includes('\n') || inputText.length > 42 ? 'rounded-[24px]' : 'rounded-[23px]'}`}>
                      {isRecording ? (
                        <div className="flex-1 flex items-center justify-between pl-4 pr-1.5 h-[44px]">
                          <div className="flex items-center gap-2 min-w-0" role="status">
                            <Mic size={16} strokeWidth={2} className="text-[var(--ld-danger)] shrink-0" aria-hidden="true" />
                            <span className="text-[15px] font-medium text-[var(--ld-ink)] truncate">{tr("Recording")}</span>
                            <span className="text-[15px] text-[var(--ld-text-2)] tabular-nums">
                              {Math.floor(recordingSeconds / 60)}:{(recordingSeconds % 60).toString().padStart(2, '0')}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={cancelRecording}
                              className="icon-btn px-3 h-9 rounded-full text-[14px] font-medium text-[var(--ld-text-2)] hover:bg-[var(--ld-subtle)]"
                            >
                              {tr("Cancel")}
                            </button>
                            <button
                              type="button"
                              onClick={stopRecording}
                              className="icon-btn w-9 h-9 rounded-full bg-[#141900] lg-ink flex items-center justify-center text-[#c8fa00] active:scale-95"
                              aria-label={tr("Send voice message")}
                            >
                              <ArrowUp size={17} strokeWidth={2.2} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <textarea
                            ref={inputRef as any}
                            value={inputText}
                            onChange={e => {
                              const val = e.target.value;
                              setInputText(val);
                              if (!val) {
                                e.target.style.height = '44px';
                              } else {
                                e.target.style.height = 'auto';
                                e.target.style.height = `${Math.min(Math.max(e.target.scrollHeight, 44), 184)}px`;
                              }
                              const now = Date.now();
                              if (now - lastTypingTimeRef.current > TYPING_SIGNAL_EVERY_MS && val.trim().length > 0 && ledgerSettings?.typing_indicators !== false) {
                                lastTypingTimeRef.current = now;
                                if (client && activePeer) {
                                  sendMessage(client, activePeer, '__TYPING__').catch(() => {});
                                }
                              }
                            }}
                            onKeyDown={e => {
                              if (ledgerSettings?.mechanical_keyboard) playKeyClick();
                              const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
                              const enterToSend = ledgerSettings?.enter_to_send !== false;
                              if (e.key === 'Enter' && !e.shiftKey && !isTouch && enterToSend) {
                                e.preventDefault();
                                if (inputText.trim() && !isUploading) {
                                  handleSend(e as any);
                                  (e.target as HTMLTextAreaElement).style.height = '44px';
                                }
                              }
                            }}
                            disabled={isUploading}
                            placeholder={isUploading ? tr("Uploading") : tr("Message")}
                            aria-label={tr("Message")}
                            rows={1}
                            // 16px stops iOS Safari from zooming in when the field is focused.
                            className="flex-1 min-w-0 w-0 bg-transparent pl-[18px] pr-1 py-[11px] text-[var(--ld-ink)] focus:outline-none placeholder:text-[var(--ld-text-3)] disabled:opacity-50 text-[16px] resize-none max-h-[184px] scrollbar-none leading-[1.5] min-h-[46px]"
                          />
                          {/* Character counter — appears when approaching long message */}
                          {inputText.length > 400 && (
                            <span className={`ld-counter text-[12px] tabular-nums font-medium shrink-0 mr-2 mb-[6px] self-end ${inputText.length > 900 ? 'ld-counter--over' : inputText.length > 700 ? 'ld-counter--near' : ''}`}>
                              {1000 - inputText.length}
                            </span>
                          )}
                          {/* Inside the pill, right: stickers (always), camera and microphone while empty. */}
                          <div className="flex items-center self-end mb-[4px] mr-1 shrink-0 text-[var(--ld-ink)]">
                            <button
                              type="button"
                              data-expression-toggle=""
                              onClick={() => setExpression(x => (x ? null : 'emoji'))}
                              aria-label={tr("Emojis, stickers and GIFs")}
                              aria-expanded={!!expression}
                              className={`icon-btn w-[38px] h-[38px] rounded-full flex items-center justify-center transition-colors ${expression ? 'lg-active-capsule' : 'hover:bg-black/[0.05]'}`}
                            >
                              <StickerIcon size={22} strokeWidth={1.9} />
                            </button>
                            {!inputText.trim() && (
                              <>
                                <button type="button" onClick={openCamera} aria-label={tr("Camera")} title={tr("Camera")}
                                  className="icon-btn w-[38px] h-[38px] rounded-full flex items-center justify-center hover:bg-black/[0.05] transition-colors">
                                  <CameraIcon size={22} strokeWidth={1.9} />
                                </button>
                                <button type="button" onClick={startRecording} aria-label={tr("Record a voice message")} title={tr("Record a voice message")}
                                  className="icon-btn w-[38px] h-[38px] rounded-full flex items-center justify-center hover:bg-black/[0.05] transition-colors">
                                  <MicIcon size={22} strokeWidth={1.9} />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Send, or record a voice message when the field is empty. The send confirmation
                        plays in this same slot, over whichever button is there after the send. */}
                    <div className="relative shrink-0 flex items-end">
                    {(() => {
                      // The same breakpoint as the button (md): 40 px round below it, 48 px rounded square above.
                      const wide = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches;
                      return <SendConfirmationBurst burst={sendAnimKey} size={wide ? 48 : 40} wide={wide} className={`absolute right-0 z-10 ${wide ? 'bottom-0' : 'bottom-[2px]'}`} />;
                    })()}
                    {inputText.trim() ? (
                      <LottieSendButton
                        disabled={isUploading}
                        data-key={sendAnimKey}
                        onTrigger={() => {}}
                      />
                    ) : null}
                    </div>
                  </div>
                </form>

            </div>
          </div>
          {sidebarTab === 'chats' && (
            <ChatDetailsPanel
              key={activePeer.toLowerCase()}
              peerAddress={activePeer}
              peerName={getDisplayName(activePeer)}
              peerInboxId={activePeerInboxIdRef.current}
              group={activeGroup}
              client={client}
              messages={messages.filter((m: any) => m.conversationId === `dm-${activePeer.toLowerCase()}`)}
              myAddress={effectiveAddress || ''}
              isMuted={mutedPeers.has(activePeer.toLowerCase())}
              onCall={(type) => handleStartCall(type)}
              onPay={() => openPay()}
              onToggleMute={() => toggleMute(activePeer)}
              onGift={giftsOn() && /^0x[0-9a-fA-F]{40}$/.test(activePeer) && activePeer.toLowerCase() !== (effectiveAddress || '').toLowerCase() ? () => openGifts() : undefined}
              onBlock={() => setConfirmBlockPeer(activePeer)}
            onReport={/^0x[0-9a-f]{40}$/i.test(activePeer || '') ? () => setReportingAccount(activePeer) : undefined}
              onClearChat={() => setShowClearConfirm(true)}
            />
          )}
          </div>
        ) : (
          // No chat open on a wide screen (design 041): the app mark, «Choose a chat» and the shortcuts.
          <ChatPickPane
            onNewChat={() => setShowNewChat(true)}
            onShowShortcuts={() => setShowShortcutsModal(true)}
          />
        )}


      {/* ── Call waiting (design 175): someone else calls during a live call ─────── */}
      {waitingCall && callState === 'active' && surfaceVisible && isMounted && typeof document !== 'undefined'
        ? (createPortal(
          <CallWaitingCard
            callerName={getDisplayName(waitingCall.peer)}
            callerAddress={waitingCall.peer}
            isVideo={waitingCall.kind === 'video'}
            currentName={callPeer ? getDisplayName(callPeer) : tr("Your contact")}
            onEndAndAnswer={answerWaitingCall}
            onDecline={declineWaitingCall}
          />,
          document.body
        ) as React.ReactNode) : null}

      {/* ── Call that doesn't connect (design 164) ─────────────────────────────── */}
      <CallFailedSheet
        failure={callFailure}
        peerName={callFailure ? getDisplayName(callFailure.peer) : undefined}
        onClose={() => setCallFailure(null)}
        onCallAgain={(f) => { void startCall(f.kind, f.peer); }}
        // «Write» opens that person's chat with the composer ready, as the incoming call's «Message» does.
        onWrite={(f) => {
          if (f.peer.toLowerCase() !== activePeerRef.current?.toLowerCase()) setActivePeer(f.peer);
          setSidebarTab('chats'); setShowList(false);
          setTimeout(() => (inputRef.current as any)?.focus?.(), 250);
        }}
      />

      {/* ── Incoming Call Screen (state: ringing) ──────────────────────────────── */}
      {callState === 'ringing' && surfaceVisible && callPresentation === 'stage' && isMounted && typeof document !== 'undefined'
        ? (createPortal(
        <IncomingCallScreen
          peerName={callPeer ? getDisplayName(callPeer) : tr("Unknown")}
          peerAddress={callPeer}
          isVideo={callTypeRef.current === 'video'}
          onDecline={declineCall}
          onAnswer={answerCall}
          // Decline, then open that person's chat with the composer ready, as "Send message" during
          // a call does: the button promised a reply and used to only decline (6 Dec 2026).
          onMessage={() => {
            const caller = callPeerAddrRef.current;
            void declineCall();
            if (caller && /^0x[0-9a-f]{40}$/i.test(caller)) {
              if (caller.toLowerCase() !== activePeerRef.current?.toLowerCase()) setActivePeer(caller);
              setSidebarTab('chats'); setShowList(false);
              setTimeout(() => (inputRef.current as any)?.focus?.(), 250);
            }
          }}
          // Design 179: one of the short replies goes to the caller's chat, then the call is declined.
          onQuickReply={(text) => {
            const caller = callPeerAddrRef.current;
            void declineCall();
            if (caller && /^0x[0-9a-f]{40}$/i.test(caller)) {
              void executeSendRef.current?.(text, { to: caller }).then((ok) => {
                if (ok) toast.success(tr("Reply sent"));
              });
            }
          }}
        />,
        document.body
      ) as React.ReactNode) : null}
      {/* ── Outgoing Call Screen (state: calling — waiting for answer) ─────── */}
      {((callState === 'calling' || (callState === 'idle' && callPreparing)) && surfaceVisible && callPresentation === 'stage' && isMounted && typeof document !== 'undefined')
        ? (createPortal(
        <OutgoingCallScreen
          peerName={callPeer ? getDisplayName(callPeer) : tr("Unknown")}
          peerAddress={callPeer}
          isVideo={(callPreparing?.type ?? callTypeRef.current) === 'video'}
          preview={callState === 'calling' && callTypeRef.current === 'video' ? localStream : null}
          preparing={callState !== 'calling'}
          // endCall, not just a local clean-up: the other phone must stop ringing now.
          onCancel={() => endCallRef.current()}
          onCancelPreparing={cancelPreparing}
        />,
        document.body
      ) as React.ReactNode) : null}

      {/* ── Call in progress ─────────────────────────────────────── */}
      {/* Layout follows what is really sent: the other person's video only if their stream has a
          camera, our own preview only if ours does (after a voice→video switch they may differ). */}
      {/* 'connecting' (answered, media on its way) shows the call screen too: it used to show
          nothing for up to 30 s between tapping Answer and hearing the other person. */}
      {(callState === 'active' || callState === 'connecting') && isMounted && (
        // Minimised, the call is drawn by the live-activity layer (components/activities): the
        // floating window or the island. Nothing is drawn here (nor off /chat, where the chat is hidden),
        // so the call is never on screen twice.
        // Minimised, the call is drawn by the live-activity layer (components/activities): the
        // floating window or the island. Nothing is drawn here (nor off /chat, where the chat is hidden),
        // so the call is never on screen twice.
        isCallMinimized || !surfaceVisible ? null : createPortal(
          // On document.body, like the ringing and minimised screens. Inside the chat area it was
          // hidden whenever that area is (display: none below 1024 px while the chat list shows, and
          // in Communities): answering from outside the caller's chat connected the call but showed
          // neither face until that chat was opened.
          <div data-testid="call-screen" className={`fixed inset-0 w-full h-full flex flex-col ${callType === 'video' && callState === 'active' ? 'bg-[#141900]' : 'lg-recessed'}`} style={{ zIndex: 200000, touchAction: 'none' }}>

            {/* Background: the other person's video (or, swapped, your own), or their name and picture
                for a voice call. A tap on a video shows or hides the call's chrome. */}
            <div className={callFramed ? framedStageClass : 'absolute inset-0'} data-hl-call-stage="" data-framed={callFramed ? '' : undefined} onClick={remoteVideoOn && !callFramed ? callChrome.toggle : undefined}>
              {remoteVideoOn ? (
                // StageVideo: the whole picture when its shape is opposite to the screen's (an upright
                // phone on a computer, a laptop on an upright phone), and "waiting" until the first frame.
                callViewsSwapped ? (
                  <StageVideo stream={localStream} mirror={activeCamera === 'user'} attach={attachVideo} />
                ) : (
                  <StageVideo stream={remoteStream} attach={attachVideo} />
                )
              ) : (
                <AudioCallStage
                  peerName={callPeer ? getDisplayName(callPeer) : tr("Unknown")}
                  peerAddress={callPeer}
                  connected={callState === 'active' && !!remoteStream}
                  startedAt={callStartedAt}
                  poorConnection={networkQuality === 'poor'}
                  reconnecting={callReconnecting}
                  levelStream={remoteStream}
                  muted={peerMuted}
                  cameraOff={callType === 'video' && peerMedia?.cam === false}
                  pictureHeld={peerMedia?.hold === true}
                  noteLow={callType === 'video' && pipCorner[0] === 't'}
                />
              )}
              {/* Design 170: whose picture the tile is, in words (the small one says "You" on its own). */}
              {callFramed && (
                <StageTag name={callViewsSwapped ? tr("You") : (callPeer ? getDisplayName(callPeer) : tr("Your contact"))} />
              )}
            </div>

            {/* The other person's shared screen, over everything but the controls */}
            {remoteScreen && (
              <div className="absolute inset-0 z-10 bg-[#141900] flex items-center justify-center">
                <video
                  ref={el => attachVideo(el, remoteScreen)}
                  autoPlay playsInline muted className="w-full h-full object-contain"
                />
                <div role="status" style={{ top: 'calc(max(16px, env(safe-area-inset-top, 16px)) + 104px)' }} className="absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-32px)] text-center bg-white/95 text-[#141900] text-[13px] font-medium px-3.5 py-1.5 rounded-full shadow">
                  {tr("{value} is sharing their screen", { value: callPeer ? getDisplayName(callPeer) : tr("Your contact") })}</div>
              </div>
            )}
            {/* Design 171 (wave 46): with whom, what is shared and how to stop, in words. */}
            {isScreenSharing && (
              <ScreenShareBar
                peerName={callPeer ? getDisplayName(callPeer) : tr("Your contact")}
                onStop={() => stopScreenShareRef.current()}
              />
            )}

            {/* The small picture: your camera (or, swapped, theirs). Drag it to any corner; tap to swap. */}
            {callType === 'video' && (
              <SelfView
                corner={pipCorner}
                onCorner={setPipCorner}
                onTap={remoteVideoOn && localHasVideo && !isCamOff ? () => setCallSwapped((v) => !v) : undefined}
                onSwitchCamera={!callViewsSwapped && localHasVideo && !isCamOff ? switchCamera : undefined}
                label={callViewsSwapped ? tr("{value}'s camera. Tap to swap, drag to move", { value: callPeer ? getDisplayName(callPeer) : tr("Your contact") }) : tr("Your camera. Tap to swap, drag to move")}
                caption={callViewsSwapped ? (callPeer ? getDisplayName(callPeer) : tr("Your contact")) : pictureHeld && !isCamOff ? tr("Paused") : tr("You")}
                framed={callFramed}
              >
                {callViewsSwapped ? (
                  <video
                    ref={el => attachVideo(el, remoteStream)}
                    autoPlay playsInline muted
                  />
                ) : !isCamOff && localHasVideo ? (
                  <video
                    ref={el => attachVideo(el, localStream)}
                    autoPlay playsInline muted
                    style={activeCamera === 'user' ? { transform: 'scaleX(-1)' } : undefined}
                  />
                ) : <SelfViewOff />}
              </SelfView>
            )}

            {/* Video needs a soft shade behind the top bar and controls to stay readable */}
            {remoteVideoOn && remoteStream && callState === 'active' && !callFramed && (
              <>
                <div className={`absolute top-0 inset-x-0 h-36 bg-gradient-to-b from-black/45 to-transparent pointer-events-none z-20 transition-opacity duration-300 ${callChrome.shown ? '' : 'opacity-0'}`} />
                <div className={`absolute bottom-0 inset-x-0 h-48 bg-gradient-to-t from-black/50 to-transparent pointer-events-none z-20 transition-opacity duration-300 ${callChrome.shown ? '' : 'opacity-0'}`} />
              </>
            )}

            {/* Top bar: minimise, who and how long, the connection */}
            {(() => {
              const tone = remoteVideoOn && !!remoteStream ? 'dark' : 'light';
              return (
                <div className={`absolute top-0 inset-x-0 z-30 flex items-start justify-between pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] sm:pl-[max(24px,env(safe-area-inset-left))] sm:pr-[max(24px,env(safe-area-inset-right))] ${chromeClass} ${callChrome.shown ? '' : hiddenTopClass}`} style={{ paddingTop: 'max(16px, env(safe-area-inset-top, 16px))' }}>
                  <button type="button" onClick={() => { setCallMoreOpen(false); setIsCallMinimized(true); }} className={orbClass(tone)} aria-label={tr("Minimise call")} title={tr("Minimise")}>
                    <Minimize2 size={20} strokeWidth={2} />
                  </button>

                  <div className="flex flex-col items-center text-center min-w-0 px-3 pt-0.5">
                    {tone === 'dark' ? (
                      <>
                        <p className="text-white text-[19px] font-semibold tracking-[-0.015em] max-w-[56vw] flex items-center gap-1.5 min-w-0 [text-shadow:0_1px_8px_rgba(20,25,0,0.35)]">
                          <span className="truncate">{callPeer ? getDisplayName(callPeer) : tr("Unknown")}</span>
                          {callPeer && typeof verifiedNameOf(callPeer) === 'string' ? <GoldTick size={18} /> : null}
                        </p>
                        {/* Design 162 (wave 42): how long, that it is encrypted, and the connection in words
                            (icon and word, never only the bars of the orb). */}
                        <p className="text-white/85 text-[15px] inline-flex items-center gap-1.5 [text-shadow:0_1px_8px_rgba(20,25,0,0.35)]" data-testid="call-video-meta">
                          <span className="tabular-nums"><CallClock startedAt={callStartedAt} /></span>
                          <span aria-hidden="true">·</span>
                          <Lock size={13} strokeWidth={2.2} aria-hidden="true" />
                          <span>{tr("Encrypted call")}</span>
                        </p>
                        <p role="status" className="mt-1 inline-flex items-center gap-1.5 text-white text-[13px] font-medium [text-shadow:0_1px_8px_rgba(20,25,0,0.35)]" data-testid="call-video-quality">
                          {callReconnecting || networkQuality === 'disconnected'
                            ? <><Wifi size={14} strokeWidth={2} aria-hidden="true" />{tr("Reconnecting…")}</>
                            : networkQuality === 'poor'
                              ? <><AlertTriangle size={14} strokeWidth={2} aria-hidden="true" />{tr("Low quality")}</>
                              : <><Check size={14} strokeWidth={2.4} aria-hidden="true" />{tr("Good quality")}</>}
                          {peerMuted && <><span aria-hidden="true">·</span><MicOff size={14} strokeWidth={2} aria-hidden="true" />{tr("Muted")}</>}
                        </p>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#626554] mt-3.5">
                        <Lock size={12} strokeWidth={2} aria-hidden="true" />
                        {tr("Encrypted call")}
                      </span>
                    )}
                  </div>

                  <SignalOrb
                    tone={tone}
                    quality={callReconnecting ? 'disconnected' : networkQuality}
                    onClick={() => toast(tr("Encrypted in transit, device to device (DTLS-SRTP)"))}
                  />
                </div>
              );
            })()}

            {/* Weak connection notice, video only (voice shows it under the name) */}
            <AnimatePresence>
              {/* In the top bar's own place: 72 px lower they covered your own picture, and «Muted» read as if
                  it were you.
                  Over the video, only while the top bar is hidden: when it shows it says the same in words
                  (design 162); without their video the voice stage says it under the name (176). */}
              {callReconnecting && callType === 'video' && remoteVideoOn && !(!!remoteStream && callChrome.shown) && (
                <motion.div
                  key="reconnecting"
                  initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
                  role="status"
                  style={{ top: 'calc(max(16px, env(safe-area-inset-top, 16px)) + 6px)' }}
                  className="absolute left-1/2 -translate-x-1/2 lg-sheet text-[#141900] text-[13px] font-medium px-3.5 py-2 rounded-full z-30 flex items-center gap-2 shadow-[0_8px_24px_-8px_rgba(20,25,0,0.35)]"
                >
                  <Wifi size={14} strokeWidth={2} className="text-[#8f5b00]" aria-hidden="true" />{" "}{tr("Reconnecting…")}
                </motion.div>
              )}
              {!callReconnecting && networkQuality === 'poor' && callType === 'video' && remoteVideoOn && !(!!remoteStream && callChrome.shown) && (
                <motion.div
                  key="weak"
                  initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
                  role="status"
                  style={{ top: 'calc(max(16px, env(safe-area-inset-top, 16px)) + 6px)' }}
                  className="absolute left-1/2 -translate-x-1/2 lg-sheet text-[#141900] text-[13px] font-medium px-3.5 py-2 rounded-full z-30 flex items-center gap-2 shadow-[0_8px_24px_-8px_rgba(20,25,0,0.35)]"
                >
                  <AlertTriangle size={14} strokeWidth={2} className="text-[#8f5b00]" aria-hidden="true" />{" "}{tr("Weak connection")}
                </motion.div>
              )}
              {/* Their microphone is off, with their name: said over the picture while the top bar, which says it too, is hidden. */}
              {peerMuted && !callReconnecting && networkQuality !== 'poor' && remoteVideoOn && !(!!remoteStream && callChrome.shown) && (
                <motion.div
                  key="muted"
                  initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
                  role="status"
                  data-testid="call-peer-muted"
                  style={{ top: 'calc(max(16px, env(safe-area-inset-top, 16px)) + 6px)' }}
                  className="absolute left-1/2 -translate-x-1/2 lg-sheet text-[#141900] text-[13px] font-medium px-3.5 py-2 rounded-full z-30 flex items-center gap-2 shadow-[0_8px_24px_-8px_rgba(20,25,0,0.35)]"
                >
                  <MicOff size={14} strokeWidth={2} aria-hidden="true" />{" "}<span className="truncate max-w-[40vw]">{callPeer ? getDisplayName(callPeer) : tr("Unknown")}</span><span aria-hidden="true">·</span>{tr("Muted")}
                </motion.div>
              )}
            </AnimatePresence>

            {audioBlocked && (
              <button
                type="button"
                onClick={playRemoteAudio}
                style={{ bottom: 'calc(max(32px, env(safe-area-inset-bottom, 32px)) + 100px)' }}
                className="absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-32px)] truncate z-30 bg-[#141900] lg-ink text-white text-[14px] font-semibold px-4 py-2.5 rounded-full shadow-lg"
              >{tr("Tap to hear {value}", { value: callPeer ? getDisplayName(callPeer) : tr("your contact") })}
              </button>
            )}

            {/* Reactions floating up, yours and theirs */}
            <FloatingReactions items={callReactions} />

            {/* The dock */}
            <div className="absolute bottom-0 inset-x-0 z-[46] flex justify-center pointer-events-none" data-hl-call-dock="" style={{ paddingBottom: 'max(32px, env(safe-area-inset-bottom, 32px))' }}>
              <div className="pointer-events-auto">
                <CallDock
                  tone={remoteVideoOn ? 'dark' : 'light'}
                  isVideo={callType === 'video'}
                  micMuted={isMicMuted}
                  cameraOff={isCamOff || !localHasVideo}
                  hidden={!callChrome.shown}
                  moreOpen={callMoreOpen}
                  onMore={() => { setCallMoreOpen((v) => !v); callChrome.wake(); }}
                  // Only where a page can choose the output (setSinkId) and there is more than one.
                  onAudioOutput={canPickOutput && audioOutputs.length > 1 ? () => { setCallMoreOpen(false); setShowCallSettings(true); } : undefined}
                  onToggleCamera={toggleCamera}
                  onToggleMic={toggleMic}
                  onEnd={endCall}
                />
              </div>
            </div>

            <CallPresence>
              {callMoreOpen && (() => {
                const rows: MoreRow[] = [
                  // Only where the browser can capture the screen (computers). Phone browsers cannot.
                  ...(canShareScreen && !isMobile ? [{ key: 'share', icon: <MonitorUp size={22} strokeWidth={1.9} />, title: isScreenSharing ? tr("Stop sharing") : tr("Share screen"), onClick: () => { setCallMoreOpen(false); void toggleScreenShare(); } }] : []),
                  ...(callType === 'video' && localHasVideo && !isCamOff ? [{ key: 'flip', icon: <SwitchCamera size={22} strokeWidth={1.9} />, title: tr("Switch camera"), onClick: () => { setCallMoreOpen(false); void switchCamera(); } }] : []),
                  { key: 'message', icon: <MessageSquare size={22} strokeWidth={1.9} />, title: tr("Send message"), sub: tr("The call keeps going"), onClick: () => {
                    setCallMoreOpen(false);
                    const peer = callPeerAddrRef.current;
                    if (peer && /^0x[0-9a-f]{40}$/i.test(peer) && peer !== activePeerRef.current?.toLowerCase()) setActivePeer(peer);
                    setSidebarTab('chats'); setShowList(false);
                    setIsCallMinimized(true);
                    setTimeout(() => (inputRef.current as any)?.focus?.(), 250);
                  } },
                  { key: 'noise', icon: <Mic size={22} strokeWidth={1.9} />, title: tr("Noise suppression"), sub: voiceIsolation ? tr("On") : tr("Off"), toggle: { on: voiceIsolation }, onClick: () => { void toggleVoiceIsolation(); } },
                  { key: 'settings', icon: <Settings size={22} strokeWidth={1.9} />, title: tr("Call settings"), sub: tr("Sound, video and audio output"), onClick: () => { setCallMoreOpen(false); void loadAudioOutputs(); setShowCallSettings(true); } },
                ];
                return (
                  <CallMoreSheet
                    key="more"
                    tone={remoteVideoOn ? 'dark' : 'light'}
                    bottom="calc(max(32px, env(safe-area-inset-bottom, 32px)) + 96px)"
                    rows={rows}
                    onReact={callState === 'active' ? (e) => { sendCallReaction(e); setCallMoreOpen(false); } : undefined}
                    onClose={() => setCallMoreOpen(false)}
                  />
                );
              })()}
            </CallPresence>

          </div>,
          document.body
        )
      )}

      </div> {/* Close Chat Area */}

      {(showCallSettings && isMounted && typeof document !== 'undefined')
        ? createPortal(
        <div className="lg-scrim fixed inset-0 z-[300000] flex items-end sm:items-center justify-center sm:p-4" onClick={() => setShowCallSettings(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="call-settings-title" className="lg-sheet w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] overflow-hidden max-h-[85dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-start px-5 pt-5 pb-3">
              <div>
                <h3 id="call-settings-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#141900]">{tr("Call settings")}</h3>
                <p className="text-[14px] text-[#626554] mt-0.5 flex items-center gap-2"><span>{callType === 'video' ? tr("Video call") : tr("Voice call")}</span><span className="tabular-nums"><CallClock startedAt={callStartedAt} /></span></p>
              </div>
              <button type="button" onClick={() => setShowCallSettings(false)} aria-label={tr("Close")} className="icon-btn w-9 h-9 -mr-1 flex items-center justify-center hover:bg-[#f2ede4] rounded-full transition-colors text-[#141900]">
                <X size={18} strokeWidth={1.9} />
              </button>
            </div>

            <div className="px-3 pb-4 max-h-[70vh] overflow-y-auto">
              {(() => {
                const row = ({ icon, title, text, right, onClick }: { icon: React.ReactNode; title: string; text: string; right?: React.ReactNode; onClick?: () => void }) => {
                  const inner = (
                    <>
                      <span className="w-9 h-9 rounded-xl lg-recessed text-[#141900] flex items-center justify-center shrink-0" aria-hidden="true">{icon}</span>
                      <span className="flex-1 min-w-0 text-left">
                        <span className="block text-[15px] font-medium text-[#141900]">{title}</span>
                        <span className="block text-[13px] text-[#626554] mt-0.5">{text}</span>
                      </span>
                      {right}
                    </>
                  );
                  return onClick
                    ? <button type="button" onClick={onClick} className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-[#f9f3ea] transition-colors">{inner}</button>
                    : <div className="w-full flex items-center gap-3 px-3 py-3">{inner}</div>;
                };
                const toggle = ({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) => (
                  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle}
                    className={`icon-btn relative w-[46px] h-[28px] rounded-full transition-colors duration-200 shrink-0 ${on ? 'lg-ink' : 'lg-recessed'}`}>
                    <span className={`icon-btn brand-knob absolute top-[3px] left-[3px] w-[22px] h-[22px] bg-white rounded-full shadow-sm transition-transform duration-200 ${on ? 'translate-x-[18px]' : 'translate-x-0'}`} />
                  </button>
                );
                return (
                  <>
                    <p className="px-3 pt-1 pb-1 text-[13px] font-medium text-[#626554]">{tr("Sound")}</p>
                    {row({ icon: <Mic size={17} strokeWidth={1.8} />, title: tr("Noise suppression"), text: tr("Filters out background noise"),
                      right: toggle({ on: voiceIsolation, label: tr("Noise suppression"), onToggle: toggleVoiceIsolation }) })}
                    {row({ icon: <Volume2 size={17} strokeWidth={1.8} />, title: tr("Echo cancellation"), text: tr("Always on in Ledger Chat calls") })}
                    {canPickOutput && audioOutputs.length > 1 && row({
                      icon: <Volume2 size={17} strokeWidth={1.8} />, title: tr("Audio output"), text: tr("Where you hear the call"),
                      right: (
                        <select
                          aria-label={tr("Audio output")}
                          value={audioOutputId}
                          onChange={(e) => chooseAudioOutput(e.target.value)}
                          className="max-w-[150px] h-9 rounded-lg lg-card px-2 text-[13px] text-[#141900]"
                        >
                          {audioOutputs.map((o) => <option key={o.id} value={o.id}>{tr(o.label)}</option>)}
                        </select>
                      ),
                    })}

                    {callType === 'video' && (
                      <>
                        <p className="px-3 pt-3 pb-1 text-[13px] font-medium text-[#626554]">{tr("Video")}</p>
                        {row({ icon: <Zap size={17} strokeWidth={1.8} />, title: tr("Data saver"), text: dataSaver ? tr("Video is limited to 360p") : tr("Video in HD (720p)"),
                          right: toggle({ on: dataSaver, label: tr("Data saver"), onToggle: toggleDataSaver }) })}
                      </>
                    )}

                    <p className="px-3 pt-3 pb-1 text-[13px] font-medium text-[#626554]">{tr("Connection")}</p>
                    {row({ icon: <ShieldCheck size={17} strokeWidth={1.8} />, title: tr("Encryption"), text: callSeal.status === 'sealed' ? tr("End-to-end, with post-quantum keys too") : callSeal.status === 'confirmed' ? tr("In transit, and your contact's device is confirmed") : tr("How this call is protected"),
                      onClick: () => { setShowCallSettings(false); setShowE2EE(true); },
                      right: <ChevronRight size={16} strokeWidth={1.8} className="text-[#626554]" /> })}
                    {row({ icon: <Wifi size={17} strokeWidth={1.8} />, title: tr("Network"),
                      text: networkQuality === 'poor' ? tr("Weak connection, trying to recover") : tr("Connection is stable"),
                      right: callRoute.rttMs !== null ? <span className="text-[13px] text-[#626554] tabular-nums">{tr("{rttMs} ms", { rttMs: callRoute.rttMs })}</span> : undefined })}
                    {row({ icon: <Globe size={17} strokeWidth={1.8} />, title: tr("Route"),
                      text: callRoute.kind === 'relay'
                        ? tr("Through a relay server. Your IP address stays hidden and the media is still encrypted.")
                        : callRoute.kind === 'direct'
                          ? tr("Direct between your devices. Your IP address is visible to the other person.")
                          : tr("Checking the connection") })}
                    {row({ icon: <Phone size={17} strokeWidth={1.8} />, title: tr("With"),
                      text: `${callPeer ? getDisplayName(callPeer) : tr("Unknown")}${callPeer ? ' (' + callPeer.slice(0, 6) + '…' + callPeer.slice(-4) + ')' : ''}` })}

                    <button
                      type="button"
                      onClick={() => { setShowCallSettings(false); endCall(); }}
                      className="w-[calc(100%-24px)] mx-3 mt-3 py-3 bg-[#c0362c] hover:brightness-105 text-white text-[15px] font-medium rounded-2xl flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      <PhoneOff size={17} strokeWidth={2} />{" "}{tr("End call")}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>,
        document.body
      ) : null}


      {(showE2EE && isMounted && typeof document !== 'undefined')
        ? createPortal(
        <div className="lg-scrim fixed inset-0 z-[300001] flex items-end sm:items-center justify-center sm:p-4" onClick={() => setShowE2EE(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="e2ee-title" className="lg-sheet w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] p-6 pb-[max(24px,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
            <div className="flex justify-end -mt-2 -mr-2">
              <button type="button" onClick={() => setShowE2EE(false)} aria-label={tr("Close")} className="icon-btn w-9 h-9 flex items-center justify-center hover:bg-[#f2ede4] rounded-full transition-colors text-[#141900]">
                <X size={18} strokeWidth={1.9} />
              </button>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="lg-tile w-14 h-14 rounded-full flex items-center justify-center text-[#141900] mb-4" aria-hidden="true">
                <ShieldCheck size={26} strokeWidth={1.7} />
              </span>
              <h3 id="e2ee-title" className="text-[19px] font-semibold tracking-[-0.015em] text-[#141900]">{tr("This call is encrypted")}</h3>
              <p className="text-[15px] text-[#4b4f3b] leading-relaxed mt-2">{tr("Sound and video travel directly between your device and {value}, encrypted with DTLS and SRTP, the standard protection built into every browser call.", { value: callPeer ? getDisplayName(callPeer) : tr("your contact") })}</p>
            </div>
            <ul className="mt-5 space-y-3 text-left">
              {callSeal.status !== 'open' && (
                <li className="flex gap-3 text-[14px] text-[#4b4f3b] leading-relaxed" data-testid="call-confirmed">
                  <Check size={16} strokeWidth={2} className="text-[#3d6b00] mt-[3px] shrink-0" aria-hidden="true" />
                  {tr("The device on the other side is your contact's: it uses the certificate named in your encrypted chat.")}
                </li>
              )}
              {callSeal.status === 'sealed' && (
                <li className="flex gap-3 text-[14px] text-[#4b4f3b] leading-relaxed" data-testid="call-sealed">
                  <Check size={16} strokeWidth={2} className="text-[#3d6b00] mt-[3px] shrink-0" aria-hidden="true" />
                  {tr("Sound and picture carry a second encryption, with keys made for this call by X25519, P-256 and ML-KEM-768 together. Someone who recorded it today would have to break all three.")}
                </li>
              )}
              <li className="flex gap-3 text-[14px] text-[#4b4f3b] leading-relaxed">
                <Check size={16} strokeWidth={2} className="text-[#3d6b00] mt-[3px] shrink-0" aria-hidden="true" />
                {tr("The signalling server only helps the two devices find each other. It never receives the sound or video.")}
              </li>
              <li className="flex gap-3 text-[14px] text-[#4b4f3b] leading-relaxed">
                <Info size={16} strokeWidth={2} className="text-[#626554] mt-[3px] shrink-0" aria-hidden="true" />
                {tr("When a direct connection is not possible, the call is relayed through a TURN server that passes on encrypted data without being able to read it.")}
              </li>
            </ul>
            <a href="/docs/calls" target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1 text-[14px] font-medium text-[#141900] underline underline-offset-4 decoration-[#d3d4ce] hover:decoration-[#141900]">
              {tr("How calls work")}
            </a>
          </div>
        </div>,
        document.body
      ) : null}

      {(showScanner && isMounted && typeof document !== 'undefined')
        ? createPortal(
        // Design 049 (23 Dec 2026): the board's «Escanear» with the ld pieces (components/scan/ScanCodeSheet.tsx).
        // What a code does is unchanged; lib/scan/chatScan.ts names the two kinds the sheet lists.
        <ScanCodeSheet onClose={() => setShowScanner(false)} onScan={async (text) => {
                  const scan = classifyChatScan(text);
                  if (scan.kind === 'device') {
                    toast.loading(tr("Signing in on your computer"), { id: 'link-device' });
                    const result = await completeSessionHandshake(
                      text,
                      () => address as string,
                      signMessageAsync as any,
                      undefined
                    );
                    toast.dismiss('link-device');
                    if (result.ok) {
                      toast.success(tr("Your computer is now signed in."));
                      setShowScanner(false);
                      if (result.cleanup) result.cleanup();
                    } else {
                      toast.error(result.message || tr("Could not sign in on your computer. Try a new code."));
                    }
                  } else {
                    // A Ledger Chat link or @username goes through as it is; any other wallet's
                    // code (bare address, EIP-681 ethereum: URI, wallet or explorer link) is reduced
                    // to the address. Then the new chat opens with "Save contact" ready, so a
                    // person met at a meeting is one scan and one name away.
                    if (scan.kind === 'none') {
                      toast.error(tr("This code holds no wallet address or Ledger Chat link."));
                      return;
                    }
                    const { peer, wallet } = scan;
                    if (!client) { toast.error(tr("Ledger Chat is still connecting. Try again in a moment.")); return; }
                    await handleStartConversationWithPeer(peer);
                    if (wallet && client) {
                      const known = getDisplayName(wallet);
                      setSaveContactName(/^0x[0-9a-f]{4}/i.test(known) ? '' : known);
                      setShowSaveContactModal(true);
                    }
                  }
                }} />,
        document.body
      ) : null}

      {(showMyQR && isMounted && typeof document !== 'undefined')
        ? createPortal(
        // Share (12 Dec 2026): top-aligned and scrollable on phones, centred on wider screens; the
        // choice between the username code and the wallet address is a segmented control at the top.
        <div role="dialog" aria-modal="true" aria-labelledby="share-title" className="fixed inset-0 z-[200000] lg-canvas overflow-y-auto overscroll-contain animate-in fade-in duration-200">
           <div className="min-h-full w-full max-w-[360px] mx-auto flex flex-col justify-start sm:justify-center px-5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
               <div className="flex justify-between items-center h-12 mb-3">
                   <h3 id="share-title" className="text-[20px] font-semibold tracking-[-0.015em] text-[#141900]">{myCodeView === 'username' ? tr("Username") : tr("Share")}</h3>
                   <button type="button" onClick={() => { setShowMyQR(false); setMyCodeView('share'); }} aria-label={tr("Close")} className="icon-btn w-10 h-10 -mr-2 flex items-center justify-center hover:bg-[#f2ede4] rounded-full transition-colors text-[#141900]">
                     <X size={18} strokeWidth={1.9} />
                   </button>
               </div>
               {myCodeView !== 'username' && (
                 <GlassTabs role="tablist" aria-label={tr("Share")} className="mb-5 grid grid-cols-2 p-1 rounded-xl lg-recessed">
                   {([['share', tr("Username code")], ['address', tr("Wallet address")]] as const).map(([view, label]) => (
                     <button
                       key={view}
                       type="button"
                       role="tab"
                       aria-selected={myCodeView === view}
                       onClick={() => setMyCodeView(view)}
                       className={`h-9 rounded-[10px] text-[13.5px] font-semibold transition-colors ${myCodeView === view ? 'bg-white text-[#141900] shadow-[0_1px_2px_rgba(20,25,0,0.08)]' : 'text-[#626554] hover:text-[#141900]'}`}
                     >
                       {label}
                     </button>
                   ))}
                 </GlassTabs>
               )}
               {myCodeView === 'username' ? (
                 <UsernameEditor onDone={() => setMyCodeView('share')} />
               ) : myCodeView === 'address' ? (
                 <WalletAddressPanel address={(address || '').toLowerCase()} />
               ) : (
                 <ProfileSharePanel address={(address || '').toLowerCase()} onEditUsername={() => setMyCodeView('username')} />
               )}
           </div>
        </div>,
        document.body
      ) : null}

       
       {askAgent && (
         <AskSheet quote={askAgent === 'open' ? null : askAgent.quote} file={askAgent === 'open' ? undefined : askAgent.file} onClose={() => setAskAgent(null)}
           // From the list on a phone no chat is on the screen, so there is no message box to fill.
           onDraft={activePeer && !(askAgent === 'open' && compactLayout) ? (text) => {
             setInputText((cur) => mergeIntoDraft(cur, text));
             setTimeout(() => { const el = inputRef.current; if (!el) return; el.focus(); el.style.height = 'auto'; el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 184)}px`; }, 100);
           } : undefined} />
       )}
       {/* Message actions menu — Signal-parity right-click/long-press menu */}
       {(contextMenu && typeof document !== 'undefined')
         ? createPortal(
         <div className="lg-scrim fixed inset-0 z-[99999] select-none" onClick={() => setContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}>
           {(() => {
             const targetMsg = messages.find(m => m.id === contextMenu.id);
             const myAddr = (address || effectiveAddress || '').toLowerCase();
             const msgSender = (targetMsg?.senderAddress || (targetMsg as any)?.sender || (targetMsg as any)?.from || '').toLowerCase();
             const mine = Boolean((targetMsg as any)?.isMe || (myAddr && msgSender && msgSender === myAddr));
             const item = 'flex items-center gap-3 px-3.5 py-[9px] rounded-xl hover:bg-[var(--ld-subtle)] active:bg-[var(--ld-divider)] text-[14px] font-[450] text-[var(--ld-ink)] text-left transition-colors cursor-pointer select-none w-full';
             const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
             const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
             const posX = Math.max(12, Math.min(contextMenu.x, vw - 264));
             const posY = Math.max(12, Math.min(contextMenu.y, vh - 520));
             // A message waiting to be sent later has one action: cancel it.
             if (typeof contextMenu.id === 'string' && contextMenu.id.startsWith('sched_')) {
               return (
                 <div role="menu" aria-label={tr("Scheduled message")} className="absolute lg-card rounded-2xl shadow-[0_16px_48px_-8px_rgba(20,25,0,0.28)] p-1.5 min-w-[248px]" style={{ top: posY, left: posX, zIndex: 100000 }} onClick={e => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setContextMenu(null); } }}>
                   <button role="menuitem" type="button" autoFocus onClick={() => { if (address) removeScheduled(address, contextMenu.id); setContextMenu(null); toast.success(tr("Scheduled message cancelled")); }} className="w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[14.5px] text-[var(--ld-danger)] hover:bg-[var(--ld-subtle)] text-left">
                     <Trash2 size={16} strokeWidth={1.8} />{" "}{tr("Cancel scheduled message")}
                   </button>
                 </div>
               );
             }
             return (
               <div
                 role="menu"
                 aria-label={tr("Message actions")}
                 ref={(el) => { if (el && !el.contains(document.activeElement)) (el.querySelector('[role="menuitem"]') as HTMLElement | null)?.focus(); }}
                 className="absolute lg-card rounded-2xl shadow-[0_16px_48px_-8px_rgba(20,25,0,0.28),0_4px_16px_rgba(20,25,0,0.08)] p-1.5 min-w-[248px] max-h-[calc(100vh-24px)] overflow-y-auto flex flex-col"
                 style={{
                   top: posY,
                   left: posX,
                   zIndex: 100000,
                   animation: 'ledger-ctx-pop 120ms cubic-bezier(0.16,1,0.3,1)',
                 }}
                 onClick={e => e.stopPropagation()}
                 onKeyDown={(e) => {
                   if (e.key === 'Escape') { e.preventDefault(); setContextMenu(null); return; }
                   if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
                   e.preventDefault();
                   const items = Array.from(e.currentTarget.querySelectorAll('[role="menuitem"]')) as HTMLElement[];
                   const i = items.indexOf(document.activeElement as HTMLElement);
                   const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
                     : e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
                   items[next]?.focus();
                 }}
               >
                 {/* Signal Quick Reactions Bar */}
                 <div className="flex items-center justify-between px-2 py-1.5 mb-1 lg-recessed rounded-xl border border-black/[0.04]">
                   {QUICK_EMOJIS.map(emoji => (
                     <button
                       key={emoji}
                       type="button"
                       onClick={() => {
                         executeSend(`__REACT__${contextMenu.id}__::${emoji}`);
                         setContextMenu(null);
                       }}
                       className="w-9 h-9 flex items-center justify-center text-[18px] active:scale-95 transition-transform rounded-lg hover:bg-[var(--ld-subtle)]"
                       aria-label={tr("React with {emoji}", { emoji })}
                     >
                       {emoji}
                     </button>
                   ))}
                 </div>

                 <button role="menuitem" type="button" onClick={() => { setReplyingTo({ id: contextMenu.id, content: contextMenu.content }); setContextMenu(null); setTimeout(() => inputRef.current?.focus(), 100); }} className={item}>
                   <Reply size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Reply")}
                 </button>
                 <button role="menuitem" type="button" onClick={() => { setThreadParentId(contextMenu.id); setContextMenu(null); }} className={item}>
                   <MessagesSquare size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Reply in thread")}
                 </button>
                 {(() => {
                   // Design 081: only for a message that has replies or answers another one.
                   const convId = activePeer ? `dm-${activePeer.toLowerCase()}` : '';
                   const menuThreads = threadIndex(messages.filter(m => (m.conversationId || '').toLowerCase() === convId));
                   const id = String(contextMenu.id);
                   if (!menuThreads.inAThread(id)) return null;
                   return (
                     <button role="menuitem" type="button" onClick={() => { setOpenThreadId(menuThreads.anchorOf(id)); setContextMenu(null); }} className={item}>
                       <MessagesSquare size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("View thread")}
                     </button>
                   );
                 })()}
                 <button role="menuitem" type="button" onClick={() => { setForwardMsg({ id: contextMenu.id, content: contextMenu.content }); setContextMenu(null); }} className={item}>
                   <Forward size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Forward")}
                 </button>
                 <button role="menuitem" type="button" onClick={() => {
                   // An agreement invitation or an encrypted attachment holds secrets; copy only its label.
                   if (carriesSecret(contextMenu.content)) { navigator.clipboard.writeText(formatMessagePreview(contextMenu.content)); toast.success(tr("Copied")); setContextMenu(null); return; }
                   navigator.clipboard.writeText(contextMenu.content.replace(/^\[.*?\]/, '').replace(/^__BURN_\d+__::/, ''));
                   // A disappearing message is removed from this chat, but a pasted copy is not.
                   if (/^__BURN_\d+__::/.test(contextMenu.content)) toast.success(tr("Copied. This message disappears from the chat; the copy you paste elsewhere does not."));
                   else toast.success(tr("Copied"));
                   setContextMenu(null);
                 }} className={item}>
                   <Copy size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Copy")}
                 </button>
                 {agentEntry && !targetMsg?.burnAtNs && (quotable(contextMenu.content, carriesSecret) || askableFile(contextMenu.content)) && (
                   <button role="menuitem" type="button" data-testid="ask-agent" onClick={() => {
                     const text = quotable(contextMenu.content, carriesSecret); const att = askableFile(contextMenu.content);
                     setContextMenu(null);
                     if (att) {
                       setAskAgent({ quote: null, file: async () => { const d = await loadAttachment(att); return new File([await (await fetch(d.url)).blob()], att.filename, { type: d.type }); } });
                       return;
                     }
                     if (!text || !activePeer) return;
                     // The ones before it are only offered: the agent sends them if the person adds them there. The same rules as the
                     // thread: nothing deleted, cleared or made to disappear.
                     const conv = `dm-${activePeer.toLowerCase()}`; const cleared = clearedAtMs(activePeer, [effectiveAddress, address]);
                     const near = messages.filter(m => (m.conversationId || '').toLowerCase() === conv && !m.burnAtNs && !isHidden(activePeer, m.id) && !isControlMessage(m)
                       && (cleared <= 0 || survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, cleared)))
                       .map(m => ({ id: String(m.id), content: m.content, sentAt: Number(m.sentAtNs) || 0, from: m.isMe || (client?.inboxId && m.senderInboxId === client.inboxId) ? 'me' : String(m.senderInboxId || m.senderAddress || '?') }));
                     setAskAgent({ quote: { text, mine, before: messagesBefore(near, String(contextMenu.id), 'me', carriesSecret) } });
                   }} className={item}>
                     <MessageCircleQuestion size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" aria-hidden="true" />{" "}{tr("Ask Ledger Chat Agent")}
                   </button>
                 )}
                 {/* Design 097: the link carries only the message id; it opens for people already in this chat. */}
                 {canLinkMessage(contextMenu.id, contextMenu.content) && (
                   <button role="menuitem" type="button" data-testid="copy-message-link" onClick={() => {
                     const link = messageLink(window.location.origin, contextMenu.id, contextMenu.content);
                     setContextMenu(null);
                     if (!link || !navigator.clipboard) { toast.error(tr("The link could not be copied.")); return; }
                     navigator.clipboard.writeText(link).then(
                       () => toast.success(tr("Link copied. It only opens for people already in this chat.")),
                       () => toast.error(tr("The link could not be copied.")),
                     );
                   }} className={item}>
                     <Link2 size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" aria-hidden="true" />{" "}{tr("Copy link")}
                   </button>
                 )}
                 <button role="menuitem" type="button" onClick={(e) => {
                   e.stopPropagation();
                   if (pinnedMessageId === contextMenu.id) {
                     setPinnedMessageId(null);
                     if (activePeer) localStorage.removeItem(`ledger_pinned_${activePeer.toLowerCase()}`);
                     if (address && activePeer) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: null }); } catch {} }
                     executeSend(`__UNPIN__${contextMenu.id}`);
                   } else {
                     setPinnedMessageId(contextMenu.id);
                     if (activePeer) localStorage.setItem(`ledger_pinned_${activePeer.toLowerCase()}`, contextMenu.id);
                     if (address && activePeer) { try { setSynced(address, { [`pinmsg:${activePeer.toLowerCase()}`]: contextMenu.id }); } catch {} }
                     executeSend(`__PIN__${contextMenu.id}`);
                   }
                   setContextMenu(null);
                 }} className={item}>
                   <Pin size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" /> {pinnedMessageId === contextMenu.id ? tr("Unpin message") : tr("Pin message")}
                 </button>
                 <button role="menuitem" type="button" onClick={() => { toggleSaveMessage(contextMenu.id, contextMenu.content); setContextMenu(null); }} className={item}>
                   <Bookmark size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" /> {savedMessages.some(m => m.id === contextMenu.id) ? tr("Remove saved") : tr("Save message")}
                 </button>
                 <button role="menuitem" type="button" onClick={(e) => {
                   e.stopPropagation();
                   const m = messages.find(x => x.id === contextMenu.id);
                   setMsgDetails({ 
                     id: contextMenu.id, 
                     sender: m?.senderAddress || (m as any)?.sender || (m as any)?.from || (m as any)?.authorAddress || address || 'Unknown', 
                     sentAt: m?.sentAtNs || m?.sentAt || m?.sent || Date.now(), 
                     conversationId: m?.conversationId || (activePeer ? `dm-${activePeer.toLowerCase()}` : 'Unknown'),
                     content: lastMessageOf(contextMenu.content),
                     status: (m as any)?.status,
                     mine: !!client?.inboxId && String(m?.senderInboxId || '').toLowerCase() === String(client.inboxId).toLowerCase(),
                   });
                   setContextMenu(null);
                 }} className={item}>
                   <Info size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Details")}
                 </button>
                 <button role="menuitem" type="button" onClick={() => { setSelection(new Set([String(contextMenu.id)])); setContextMenu(null); }} className={item}>
                   <ListChecks size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Select")}
                 </button>
                 {mine && targetMsg && withinEditWindow(targetMsg as any) && (
                   <>
                     <button role="menuitem" type="button" onClick={() => { setEditingMsg({ id: contextMenu.id, content: contextMenu.content }); setContextMenu(null); }} className={item}>
                       <Pencil size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Edit")}
                     </button>
                     {(() => {
                       // Design 064: how long it can still be edited (EDIT_WINDOW_MS, 24 h from sending).
                       const left = editTimeLeft(targetMsg);
                       if (!left) return null;
                       const time = left.unit === 'h' ? tr("{n} h", { n: left.n }) : tr("{n} min", { n: left.n });
                       return <p data-testid="edit-window-note" className="px-3.5 pb-1.5 -mt-0.5 text-[12.5px] leading-[17px] text-[var(--ld-text-3)]">{tr("You can edit it for {time} more.", { time })}</p>;
                     })()}
                   </>
                 )}
                 {money && !mine && activePeer && (
                   <>
                     <button role="menuitem" type="button" title={tr("Private payment on {networkLabel}, signed in your browser.", { networkLabel: networkLabel() })} onClick={() => { setContextMenu(null); openPay(); }} className={item}>
                       <ShieldCheck size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Send private payment")}
                     </button>
                     <button role="menuitem" type="button" title={tr("Payment from your Ethereum wallet. You sign it in your wallet.")} onClick={() => { setContextMenu(null); openTransfer(); }} className={item}>
                       <CreditCard size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" />{" "}{tr("Send payment")}
                     </button>
                   </>
                 )}
                 {!mine && (
                   <button role="menuitem" type="button" onClick={() => { setReporting({ id: contextMenu.id, content: contextMenu.content }); setContextMenu(null); }} className={`${item} text-[var(--ld-danger)]`}>
                     <Flag size={16} strokeWidth={1.8} />{" "}{tr("Report")}
                   </button>
                 )}
                 <div className="h-px bg-[var(--ld-divider)] my-1 mx-2" role="separator" />
                 {/* Delete for me – persists via deleted-messages.ts */}
                 <button role="menuitem" type="button" onClick={() => {
                   if (!contextMenu?.id) return;
                   const id = contextMenu.id;
                   setContextMenu(null);
                   // Recorded first. If the record fails the message stays, with an
                   // error: it must not vanish now and come back on the next reload.
                   if (!markDeletedForMe(activePeer, id)) {
                     toast.error(tr("Could not delete this message on this device. It is still in the chat."));
                     return;
                   }
                   markDeletedForMe(null, id);
                   if (address) {
                     try { setSynced(address, { [`delmsg:${id}`]: ((activePeer || '').toLowerCase() || 'global').slice(0, 64) }); } catch {}
                   }
                   const peerLower = (activePeer || '').toLowerCase();
                   const dmId = `dm-${peerLower}`;
                   const thread = messages.filter(m => (m.conversationId || '').toLowerCase() === dmId);
                   const next = previewAfterDelete(thread, id, isSystemSignal);
                   setMessages(prev => prev.filter(m => m.id !== id));
                   chatDB.deleteMessages([id]).catch(() => {});
                   // The line under the address follows the thread: the previous
                   // visible message, or nothing when none is left.
                   if (peerLower && next.kind !== 'unchanged') {
                     setConversations(prev => {
                       const updated = prev.map(c => c.peerAddress.toLowerCase() !== peerLower ? c
                         : next.kind === 'previous'
                           ? { ...c, lastMessage: clipPreview(lastMessageOf(next.content), 80), lastAt: next.atMs ? new Date(next.atMs) : c.lastAt }
                           : { ...c, lastMessage: '' });
                       persistToLocal(updated);
                       return updated;
                     });
                   }
                   toast.success(tr("Message deleted for you"));
                 }} className={`${item} text-[var(--ld-danger)]`}>
                   <Trash2 size={16} strokeWidth={1.8} /> <span>{tr("Delete for me")}</span>
                 </button>
                 {/* Delete for everyone – sends __REVOKE__, persisted globally */}
                 {mine && (
                   <button role="menuitem" type="button" onClick={() => {
                     // Cannot be undone, so it asks first (design 076).
                     if (contextMenu?.id) { setConfirmRevokeId(contextMenu.id); setContextMenu(null); }
                   }} className={`${item} text-[var(--ld-danger)]`}>
                     <Trash2 size={16} strokeWidth={1.8} /> <span className="flex flex-col"><span>{tr("Delete for everyone")}</span><span className="text-[12px] text-[var(--ld-danger)]">{tr("Removed from all Ledger Chat clients")}</span></span>
                   </button>
                 )}
               </div>
             );
           })()}
         </div>,
         document.body
       ) : null}

       {/* Message details */}
       {(msgDetails && typeof document !== 'undefined')
         ? createPortal(
         <div
           className="lg-scrim fixed inset-0 flex items-center justify-center p-4 animate-in fade-in duration-150"
           style={{ zIndex: 300000 }}
           onClick={(e) => { e.stopPropagation(); setMsgDetails(null); }}
           onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setMsgDetails(null); } }}
         >
           <div
             role="dialog"
             aria-modal="true"
             aria-labelledby="msg-details-title"
             className="lg-sheet rounded-3xl border w-full max-w-sm p-6"
             onClick={e => e.stopPropagation()}
           >
             <div className="flex items-center justify-between mb-4">
               <h2 id="msg-details-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#141900]">{tr("Message details")}</h2>
               <button
                 type="button"
                 onClick={(e) => { e.stopPropagation(); setMsgDetails(null); }}
                 className="icon-btn w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#4b4f3b] transition-colors"
                 aria-label={tr("Close")}
               >
                 <X size={16} strokeWidth={2} />
               </button>
             </div>
             {/* Design 098: the message, then where it is. Only what this device knows: the send time
                 and the latest state, no invented delivery or read times. */}
             {msgDetails.content ? <div className="ld-card px-4 py-3 mb-3"><p className="ld-body line-clamp-3 break-words">{previewWords(formatMessagePreview(msgDetails.content), tr, msgDetails.content)}</p></div> : null}
             <ul className="ld-card mb-3 [&>li+li]:border-t [&>li+li]:border-[#e8e8e6]" aria-label={tr("Delivery")}>
               <li className="flex items-center justify-between px-4 min-h-[48px]">
                 <span className="ld-body">{tr("Sent")}</span>
                 <span className="text-[13px] tabular-nums text-[#141900]">{msgDetails.sentAt ? new Date(Number(msgDetails.sentAt) || msgDetails.sentAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : tr("Unknown")}</span>
               </li>
               {msgDetails.mine && (
                 <li className="flex items-center justify-between px-4 min-h-[48px]">
                   <span className="ld-body">{tr("Delivered")}</span>
                   {msgDetails.status === 'delivered' || msgDetails.status === 'read'
                     ? <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#3d6b00]"><Check size={14} strokeWidth={2.4} aria-hidden="true" />{tr("Yes")}</span>
                     : <span className="text-[13px] text-[#626554]">{tr("Not yet")}</span>}
                 </li>
               )}
               {msgDetails.mine && (
                 <li className="flex items-center justify-between px-4 min-h-[48px]">
                   <span className="ld-body">{tr("Read by the other person")}</span>
                   {msgDetails.status === 'read' && (window as any).__ledger_read_receipts !== false
                     ? <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#3d6b00]"><Check size={14} strokeWidth={2.4} aria-hidden="true" />{tr("Yes")}</span>
                     : <span className="text-[13px] text-[#626554]">{tr("Not yet")}</span>}
                 </li>
               )}
             </ul>
             {msgDetails.mine && <p className="ld-small !mb-4">{tr("Read shows only while read receipts are on.")}</p>}
             <dl className="text-[13.5px] text-[#4b4f3b] space-y-3">
               <div className="flex flex-col gap-0.5">
                 <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("From")}</dt>
                 <dd className="font-mono text-[12px] break-all lg-recessed p-2 rounded-xl border border-[#e8e8e6] text-[#141900]">
                   {msgDetails.sender || tr("Unknown")}
                 </dd>
               </div>
               <div className="flex flex-col gap-0.5">
                 <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("Encryption protocol")}</dt>
                 <dd className="text-[#4b4f3b] leading-relaxed">
                   {tr("End to end, with MLS over XMTP. The network still sees when messages are sent. Messages delivered by our server fallback are marked in the chat and are not end to end encrypted.")}
                 </dd>
               </div>
               <div className="flex flex-col gap-0.5">
                 <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("Message ID")}</dt>
                 <dd className="font-mono text-[12px] break-all lg-recessed p-2 rounded-xl border border-[#e8e8e6] text-[#626554]">
                   {msgDetails.id}
                 </dd>
               </div>
             </dl>
             <button
               type="button"
               autoFocus
               onClick={(e) => { e.stopPropagation(); setMsgDetails(null); }}
               className="mt-6 w-full py-2.5 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] text-white text-[14px] font-semibold transition-colors"
             >
               {tr("Close")}
             </button>
           </div>
         </div>,
         document.body
       ) : null}

        {/* Edit a photo before sending it (design 087): on this device; sent only from its Send. */}
        {photoEdit && (
          <PhotoEditorSheet
            key={`${photoEdit.file.name}-${photoEdit.file.size}-${photoEdit.file.lastModified}`}
            file={photoEdit.file}
            onClose={() => setPhotoEdit(null)}
            onSend={(edited) => { const peer = photoEdit.peer; setPhotoEdit(null); void sendPickedFile(edited, peer); }}
          />
        )}

        {/* The camera inside the chat (design 086): a photo goes on to the editor (087), a video to the usual send. */}
        {cameraFor && (
          <CameraSheet
            title={activePeer ? tr("Photo for {name}", { name: getDisplayName(activePeer) }) : tr("Camera")}
            onClose={() => setCameraFor(null)}
            onPhoto={(file) => {
              const peer = cameraFor.peer;
              setCameraFor(null);
              if (opensPhotoEditor(file.type, file.size)) setPhotoEdit({ file, peer });
              else void sendPickedFile(file, peer);
            }}
            onVideo={(file) => { const peer = cameraFor.peer; setCameraFor(null); void sendPickedFile(file, peer); }}
            onGallery={() => galleryRef.current?.click()}
            onSystemCamera={() => cameraRef.current?.click()}
            onDenied={() => { setCameraFor(null); setPermissionAsk({ kind: 'camera' }); }}
          />
        )}

        {/* Forward a message (design 068): one or several chats, sent with { to }, no chat switching. */}
        <ForwardSheet
          open={!!forwardMsg}
          preview={forwardMsg?.content ? previewWords(formatMessagePreview(forwardMsg.content), tr, forwardMsg.content) : ''}
          targets={conversations.map(conv => ({
            id: conv.peerAddress,
            name: getDisplayName(conv.peerAddress),
            subtitle: `${conv.peerAddress.slice(0, 6)}…${conv.peerAddress.slice(-4)}`,
            verified: typeof verifiedNameOf(conv.peerAddress) === 'string',
            avatar: <Avatar address={conv.peerAddress} />,
          }))}
          onClose={() => setForwardMsg(null)}
          onSend={async (ids) => {
            const content = forwardMsg?.content ? formatMessagePreview(forwardMsg.content) : 'Message';
            setForwardMsg(null);
            let sent = 0;
            for (const to of ids) {
              if (typeof window !== 'undefined' && localStorage.getItem('ledger_locked_' + to.toLowerCase())) {
                toast.error(tr("{name} is locked. Open it and unlock it first.", { name: getDisplayName(to) }));
                continue;
              }
              if (await executeSendRef.current?.(`[Forwarded] ${content}`, { to })) sent++;
            }
            if (sent === 1 && ids.length === 1) toast.success(tr("Forwarded to {getDisplayName}", { getDisplayName: getDisplayName(ids[0]) }));
            else if (sent > 0) toast.success(tr("Forwarded to {count} chats", { count: sent }));
          }}
        />

        {/* Profile Popover Overlay — fixed + portal so it escapes overflow:hidden containers */}
       <AnimatePresence>
        {showProfile && activePeer && (
          <LedgerChatProfile
            peerAddress={activePeer}
            onClose={() => setShowProfile(false)}
            onClearChat={clearChat}
            onBlockUser={() => toggleBlock(activePeer)}
            getDisplayName={(addr: string) => resolveContactName(address || '', addr) || addr}
          />
        )}
       </AnimatePresence>

       {/* Photo viewer (design 067): who sent it and when, Reply and Save. */}
       {lightboxImg ? (
         <MediaViewer
           url={lightboxImg}
           title={lightboxFrom?.title || ''}
           meta={lightboxFrom?.meta}
           onClose={() => { setLightboxImg(null); setLightboxFrom(null); }}
           onReply={lightboxFrom?.msg && !selection ? () => {
             setReplyingTo(lightboxFrom.msg);
             setLightboxImg(null);
             setLightboxFrom(null);
             setTimeout(() => inputRef.current?.focus(), 100);
           } : undefined}
         />
       ) : null}

       {/* Clear chat confirmation */}
       <ReportMessageSheet
         open={!!reporting}
         preview={reporting ? previewWords(formatMessagePreview(reporting.content), tr, reporting.content) : ''}
         onClose={() => setReporting(null)}
         onReport={(reason, alsoBlock, includeText) => {
           const r = reporting;
           setReporting(null);
           if (!r) return;
           const reported = activePeer && /^0x[0-9a-f]{40}$/i.test(activePeer) ? activePeer : undefined;
           void reportMessage(r.id, r.content, reason, reported, includeText);
           if (alsoBlock && reported) blockPeer(reported);
         }}
       />

       <ReportMessageSheet
         open={!!reportingAccount}
         target="account"
         preview={reportingAccount ? getDisplayName(reportingAccount) : ''}
         onClose={() => setReportingAccount(null)}
         onReport={(reason, alsoBlock, _includeText, details) => {
           const who = reportingAccount;
           setReportingAccount(null);
           if (!who) return;
           void reportAccount(who, reason, details);
           if (alsoBlock) blockPeer(who);
         }}
       />

       {selection && activePeer && (() => {
         const chosen = messages.filter(m => selection.has(String(m.id)) && typeof m.content === 'string');
         const texts = chosen.map(m => formatMessagePreview(m.content as string));
         const act = 'flex flex-col items-center justify-center gap-1 min-h-[56px] flex-1 rounded-xl text-[12.5px] font-medium text-[#141900] hover:bg-[#f2ede4] disabled:opacity-40';
         return (
           <>
             <div className="lg-bar fixed top-0 inset-x-0 z-[90000] h-[64px] pt-[env(safe-area-inset-top)] px-2 flex items-center gap-2" role="toolbar" aria-label={tr("Selected messages")}>
               <button type="button" onClick={() => setSelection(null)} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f2ede4]" aria-label={tr("Stop selecting")}><X size={20} strokeWidth={1.9} /></button>
               <span className="text-[17px] font-semibold text-[#141900]" aria-live="polite">{selection.size === 1 ? tr("1 message") : tr("{count} messages", { count: selection.size })}</span>
             </div>
             <div className="lg-bar fixed bottom-0 inset-x-0 z-[90000] px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] flex gap-1">
               <button type="button" className={act} disabled={!chosen.length} onClick={() => { setForwardMany(texts); }}><Forward size={18} strokeWidth={1.8} aria-hidden="true" />{tr("Forward")}</button>
               <button type="button" className={act} disabled={!chosen.length} onClick={() => { try { navigator.clipboard.writeText(texts.join('\n')); toast.success(tr("Copied")); } catch {} setSelection(null); }}><Copy size={18} strokeWidth={1.8} aria-hidden="true" />{tr("Copy")}</button>
               <button type="button" className={act} disabled={!chosen.length} onClick={() => { for (const m of chosen) { if (!savedMessages.some(x => x.id === m.id)) toggleSaveMessage(String(m.id), m.content as string); } toast.success(tr("Saved")); setSelection(null); }}><Bookmark size={18} strokeWidth={1.8} aria-hidden="true" />{tr("Save")}</button>
             </div>
           </>
         );
       })()}

       <ForwardSheet
         open={!!forwardMany}
         preview={forwardMany ? (forwardMany.length === 1 ? forwardMany[0] : tr("{count} messages", { count: forwardMany.length })) : ''}
         targets={conversations.map(conv => ({
           id: conv.peerAddress,
           name: getDisplayName(conv.peerAddress),
           subtitle: `${conv.peerAddress.slice(0, 6)}…${conv.peerAddress.slice(-4)}`,
           verified: typeof verifiedNameOf(conv.peerAddress) === 'string',
           avatar: <Avatar address={conv.peerAddress} />,
         }))}
         onClose={() => setForwardMany(null)}
         onSend={async (ids) => {
           const list = forwardMany ?? [];
           setForwardMany(null);
           setSelection(null);
           let sent = 0;
           for (const to of ids) {
             if (typeof window !== 'undefined' && localStorage.getItem('ledger_locked_' + to.toLowerCase())) {
               toast.error(tr("{name} is locked. Open it and unlock it first.", { name: getDisplayName(to) }));
               continue;
             }
             // One forwarded message per selected message, in order.
             let ok = true;
             for (const text of list) ok = (await executeSendRef.current?.(`[Forwarded] ${text}`, { to })) !== false && ok;
             if (ok) sent++;
           }
           if (sent > 0) toast.success(sent === 1 ? tr("Forwarded to {getDisplayName}", { getDisplayName: getDisplayName(ids[0]) }) : tr("Forwarded to {count} chats", { count: sent }));
         }}
       />

       {joinRequestSent && <JoinRequestSentSheet name={joinRequestSent.name} onClose={() => setJoinRequestSent(null)} />}

       <ScheduledMessagesSheet
         open={showScheduledList && !!activePeer}
         items={scheduledForPeer(scheduledList, activePeer)}
         preview={formatMessagePreview}
         onCancel={(id) => { if (address) removeScheduled(address, id); toast.success(tr("Scheduled message cancelled")); }}
         onClose={() => setShowScheduledList(false)}
       />

       <ConfirmDialog
         open={!!secretGuard}
         title={secretGuard ? tr(SECRET_TEXT[secretGuard].title) : ''}
         text={secretGuard ? tr(SECRET_TEXT[secretGuard].body) : ''}
         confirmLabel={tr("Send anyway")}
         onCancel={() => setSecretGuard(null)}
         onConfirm={() => { secretOkRef.current = true; setSecretGuard(null); handleSend({ preventDefault() {} } as React.FormEvent); }}
       />

       <ConfirmDialog
         open={!!listConfirm}
         title={listConfirm?.kind === 'leave'
           ? tr("Leave {name}?", { name: listConfirm ? (resolveContactName(effectiveAddress, listConfirm.peer) || shortAddr(listConfirm.peer)) : '' })
           : tr("Delete this chat?")}
         text={listConfirm?.kind === 'leave'
           ? tr("You stop receiving its messages. To come back, someone who can add members has to add you again.")
           : tr("The chat and its messages are removed from your devices. The other person keeps their copy. If they write again, the chat comes back.")}
         confirmLabel={listConfirm?.kind === 'leave' ? tr("Leave group") : tr("Delete chat")}
         onCancel={() => setListConfirm(null)}
         onConfirm={async () => {
           const c = listConfirm;
           setListConfirm(null);
           if (!c) return;
           if (c.kind === 'delete') { deleteConversation(c.peer); return; }
           try {
             const xc = getOpenXmtpClient(address || '');
             if (xc) {
               const groups = await (xc.conversations as any).listGroups?.() ?? [];
               const g: any = (groups as any[]).find((g: any) => g.id === c.peer || g.topic === c.peer);
               if (g?.leave) await (g as any).leave();
             }
           } catch {}
           deleteConversation(c.peer);
         }}
       />

       {/* Design 056: deleting several chats asks first, like deleting one. */}
       {(() => {
         const q = deleteQuestion(confirmBulkDelete?.length ?? 0);
         return (
           <ConfirmDialog
             open={!!confirmBulkDelete && confirmBulkDelete.length > 0}
             title={tr(q.title[0], q.title[1])}
             text={tr(q.text[0], q.text[1])}
             confirmLabel={tr(q.confirm[0], q.confirm[1])}
             onCancel={() => setConfirmBulkDelete(null)}
             onConfirm={bulkDelete}
           />
         );
       })()}

       <ConfirmDialog
         open={!!confirmBlockPeer}
         title={tr("Block {name}?", { name: confirmBlockPeer ? getDisplayName(confirmBlockPeer) : '' })}
         text={tr("Their messages and calls will no longer reach you, on all your devices. They are not told. You can unblock them from the chat at any time.")}
         confirmLabel={tr("Block")}
         onCancel={() => setConfirmBlockPeer(null)}
         onConfirm={() => { const p = confirmBlockPeer; setConfirmBlockPeer(null); if (p) blockPeer(p); }}
       />

       <ConfirmDialog
         open={!!confirmRevokeId}
         title={tr("Delete for everyone?")}
         text={tr("The message disappears from the other devices in this chat when they next connect. If someone already read or copied it, that cannot be undone.")}
         confirmLabel={tr("Delete for everyone")}
         onCancel={() => setConfirmRevokeId(null)}
         onConfirm={() => {
           const id = confirmRevokeId;
           setConfirmRevokeId(null);
           if (!id) return;
           markRevoked(id);
           setMessages(prev => prev.filter(m => m.id !== id));
           chatDB.deleteMessages([id]).catch(() => {});
           executeSend(`__REVOKE__${id}`);
           toast.success(tr("Message deleted for everyone"));
         }}
       />

       {showClearConfirm && typeof document !== 'undefined' ? createPortal(
         <div className="lg-scrim fixed inset-0 flex items-center justify-center p-6 animate-in fade-in duration-150" style={{ zIndex: 200000 }} onClick={() => setShowClearConfirm(false)}>
           <div role="alertdialog" aria-modal="true" aria-labelledby="clear-title" aria-describedby="clear-text" className="w-full max-w-sm lg-sheet rounded-3xl p-6" onClick={e => e.stopPropagation()}>
             <h3 id="clear-title" className="text-[18px] font-semibold tracking-[-0.015em] text-[#141900]">{tr("Clear this chat?")}</h3>
             <p id="clear-text" className="text-[15px] text-[#4b4f3b] leading-relaxed mt-2">
               {tr("All messages in this conversation will be removed from this device. The other person keeps their copy.")}
             </p>
             <div className="flex items-center justify-end gap-2 mt-6">
               <button type="button" onClick={() => setShowClearConfirm(false)} className="px-4 py-2.5 rounded-xl lg-recessed hover:bg-[#e8e8e6] text-[15px] font-medium text-[#141900] transition-colors">
                 {tr("Cancel")}
               </button>
               <button type="button" onClick={executeClearChat} className="px-4 py-2.5 rounded-xl bg-[#c0362c] hover:brightness-105 text-white text-[15px] font-medium transition">
                 {tr("Clear chat")}
               </button>
             </div>
           </div>
         </div>,
         document.body
       ) : null}

       {/* Conversation actions in the list */}
       {(sidebarMenu && typeof document !== 'undefined')
         ? createPortal(
         <div className="fixed inset-0 z-[200]" onClick={() => setSidebarMenu(null)} onContextMenu={(e) => { e.preventDefault(); setSidebarMenu(null); }}>
           <div
             role="menu"
             aria-label={tr("Conversation actions")}
             className="absolute lg-card rounded-2xl shadow-[0_16px_40px_-12px_rgba(20,25,0,0.28)] p-1.5 min-w-[190px] flex flex-col animate-in fade-in zoom-in-95 duration-150"
             style={{
               top: Math.max(8, Math.min(sidebarMenu.y, window.innerHeight - 300)),
               left: Math.max(8, Math.min(sidebarMenu.x, window.innerWidth - 206)),
             }}
             onClick={e => e.stopPropagation()}
           >
             {/* The same actions as sliding the row on a phone, for a mouse. */}
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); togglePin(p); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
               {pinnedPeers.has(sidebarMenu.peer.toLowerCase())
                 ? <><PinOff size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Unpin")}</>
                 : <><Pin size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Pin")}</>}
             </button>
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); markConversationAsRead(p); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
               <CheckCheck size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Mark as read")}
             </button>
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); toggleMute(p); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
               {mutedPeers.has(sidebarMenu.peer.toLowerCase())
                 ? <><Bell size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Unmute")}</>
                 : <><BellOff size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Mute")}</>}
             </button>
             <button role="menuitem" type="button" onClick={() => toggleArchive(sidebarMenu.peer)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
               {archivedPeers.has(sidebarMenu.peer.toLowerCase())
                 ? <><ArchiveRestore size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Move to inbox")}</>
                 : <><Archive size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Archive")}</>}
             </button>
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); setChatSelection(startChatSelection(p)); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
               <CheckSquare size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Select")}
             </button>
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); setActivePeer(p); setShowClearConfirm(true); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#c0362c] text-left">
               <Trash2 size={16} strokeWidth={1.8} />{" "}{tr("Clear chat")}
             </button>
             <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); setListConfirm({ kind: 'delete', peer: p }); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#c0362c] text-left">
               <Trash2 size={16} strokeWidth={1.8} />{" "}{tr("Delete chat")}
             </button>
             {/* Group-specific actions: shown when peerAddress is not a plain ETH address (i.e. it is a group/community topic id) */}
             {!/^0x[0-9a-f]{40}$/i.test(sidebarMenu.peer) && (<>
               <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); try { navigator.clipboard.writeText(resolveContactName(effectiveAddress, p) || shortAddr(p)); } catch {} }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#141900] text-left">
                 <Copy size={16} strokeWidth={1.8} className="text-[#4b4f3b]" />{" "}{tr("Copy name")}
               </button>
               <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); setListConfirm({ kind: 'leave', peer: p }); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#c0362c] text-left">
                 <LogOut size={16} strokeWidth={1.8} />{" "}{tr("Leave group")}
               </button>
               <button role="menuitem" type="button" onClick={() => { const p = sidebarMenu.peer; setSidebarMenu(null); deleteConversation(p); }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f2ede4] text-[14.5px] text-[#c0362c] text-left">
                 <Trash2 size={16} strokeWidth={1.8} />{" "}{tr("Delete group")}
               </button>
             </>)}
           </div>
         </div>,
         document.body
       ) : null}

       {/* Create a poll */}
       {showPollCreator && (() => {
         const close = () => { setShowPollCreator(false); setPollQuestion(''); setPollOptions(['', '']); };
         const valid = pollQuestion.trim() && pollOptions.filter(o => o.trim()).length >= 2;
         const field = 'w-full px-3.5 py-2.5 rounded-xl lg-recessed border border-transparent text-[15px] text-[#141900] placeholder:text-[#626554] focus:outline-none focus:border-[#141900] focus:ring-2 focus:ring-[#141900]/10';
         return (
           <div className="lg-scrim fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150" onClick={close}>
             <div role="dialog" aria-modal="true" aria-labelledby="poll-title" className="w-full sm:max-w-sm lg-sheet rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-4" onClick={e => e.stopPropagation()}>
               <div className="flex items-center justify-between">
                 <h3 id="poll-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#141900]">{tr("New poll")}</h3>
                 <button type="button" onClick={close} aria-label={tr("Close")} className="icon-btn w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#f2ede4] text-[#141900]">
                   <X size={18} strokeWidth={1.9} />
                 </button>
               </div>
               <label className="flex flex-col gap-1.5">
                 <span className="text-[13px] font-medium text-[#4b4f3b]">{tr("Question")}</span>
                 <input type="text" autoFocus placeholder={tr("What would you like to ask?")} value={pollQuestion} onChange={e => setPollQuestion(e.target.value)} maxLength={200} className={field} />
               </label>
               <div className="flex flex-col gap-2">
                 <span className="text-[13px] font-medium text-[#4b4f3b]">{tr("Options")}</span>
                 {pollOptions.map((opt, i) => (
                   <div key={i} className="flex gap-2 items-center">
                     <input
                       type="text"
                       placeholder={tr("Option {value}", { value: i + 1 })}
                       value={opt}
                       maxLength={80}
                       onChange={e => setPollOptions(prev => prev.map((o, j) => j === i ? e.target.value.replace(/\|/g, '') : o))}
                       className={field}
                     />
                     {pollOptions.length > 2 && (
                       <button type="button" onClick={() => setPollOptions(prev => prev.filter((_, j) => j !== i))} aria-label={tr("Remove option {value}", { value: i + 1 })} className="icon-btn w-9 h-9 shrink-0 flex items-center justify-center rounded-full hover:bg-[#f2ede4] text-[#626554]">
                         <X size={16} strokeWidth={1.9} />
                       </button>
                     )}
                   </div>
                 ))}
                 {pollOptions.length < 5 && (
                   <button type="button" onClick={() => setPollOptions(prev => [...prev, ''])} className="self-start inline-flex items-center gap-1.5 text-[14px] font-medium text-[#141900] px-1 py-1 rounded-lg hover:bg-[#f2ede4]">
                     <Plus size={15} strokeWidth={2} />{" "}{tr("Add an option")}
                   </button>
                 )}
               </div>
               <button
                 type="button"
                 disabled={!valid}
                 onClick={() => {
                   const validOpts = pollOptions.map(o => o.trim()).filter(Boolean);
                   if (!pollQuestion.trim() || validOpts.length < 2) return;
                   const pollId = `poll_${Date.now()}`;
                   executeSend(`__POLL__${pollId}__::${pollQuestion.trim()}__::${validOpts.join('|')}`);
                   close();
                 }}
                 className="w-full py-3 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#626554] text-white text-[15px] font-medium transition-colors"
               >
                 {tr("Send poll")}
               </button>
             </div>
           </div>
         );
       })()}

       {/* ── Native Crypto Send Modal (replaces QD Transfer) ── */}
       {showWalletTransfer && activePeer && (
         <NativeCryptoSendModal
           isOpen={showWalletTransfer}
           recipientAddress={activePeer}
           defaultToken={(ledgerSettings as any)?.default_token}
           presetAmount={transferAmount || undefined}
           onClose={() => { setShowWalletTransfer(false); setTransferAmount(''); }}
           onSent={(txHash, amount, token) => {
             const payload = JSON.stringify({ amount, token, txHash, to: activePeer });
             executeSend(`__PAYMENT__::${payload}`);
             setShowWalletTransfer(false);
             setTransferAmount('');
           }}
         />
       )}

      </div>

      {/* Fase 13: WebRTC Pre-Prompt — shown before getUserMedia is called */}
       {/* ── Creator Tip Modal (Phase 3 Monetization #129-130) ── */}
       {showTipModal && activePeer && (
         <SendTipModal
           open={showTipModal}
           recipientAddress={activePeer}
           onClose={() => setShowTipModal(false)}
           onTipSent={({ amount, token, txHash, to }) => {
             const payload = JSON.stringify({ amount, token, txHash, to });
             executeSend(`__TIP__::${payload}`);
             setShowTipModal(false);
           }}
         />
       )}

       {/* First entry after ZKPassport: welcome with the verified identity card (components/personhood). */}
       <IdentityWelcome wallet={address} />

       {/* R6: the last days of entering without ZKPassport (lib/access/ethereum-wallet.ts), for unverified accounts. */}
       <EthereumAccessNotice wallet={address} />

       {/* Incoming private payments found by the wallet (lib/payments/incoming.ts): a notice with the amount in the app, none outside it. */}
       <IncomingPaymentNotifier muted={!!(ledgerSettings as any)?.do_not_disturb || (ledgerSettings as any)?.notifications_private === false} hideContent={hidesNotificationContent(ledgerSettings as any)} />

       {/* Private payment (Aztec, experimental) */}
       {showZkModal && activePeer && (
         <ZkMoneyModal
           key={zkPeerRef.current || activePeer}
           isOpen={showZkModal}
           onClose={() => { setShowZkModal(false); setPayPrefill(null); }}
           myAddress={address || ''}
           recipientAddress={zkPeerRef.current || activePeer}
           prefill={payPrefill ?? undefined}
           recipientName={getDisplayName(zkPeerRef.current || activePeer)}
           dmPeerInboxId={activePeerInboxIdRef.current || activePeer}
           selfInboxId={(client as any)?.inboxId}
           onAskAddress={() => executeSend(buildAddressRequest())}
           onSuccess={(paymentPayload, result) => {
             // E-314: the payment has a hash; its notice goes through the per-account outbox, so a failed or
             // refused send is retried (rebuilt from Activity) instead of being lost.
             // C24: send to the chat the payment was started in (zkPeerRef), not whichever chat is open now.
             void noticeOutbox.enqueueAndSend(paymentPayload, result.txHash, zkPeerRef.current || activePeer);
             setShowZkModal(false);
             setPayPrefill(null);
           }}
         />
       )}

       {/* ── Aztec zk.money Shielded Wallet Panel ── */}
       <AnimatePresence>
         {showZkWallet && (
           <motion.div
             initial={{ opacity: 0, x: '100%' }}
             animate={{ opacity: 1, x: 0 }}
             exit={{ opacity: 0, x: '100%' }}
             transition={{ type: 'spring', stiffness: 320, damping: 32 }}
             className="fixed inset-y-0 right-0 w-full sm:w-[420px] max-w-full z-[500] shadow-2xl flex flex-col"
           >
             <div className="flex-1 min-h-0">
             <ZkWalletPanel
               address={address || ''}
               onClose={() => { setShowZkWallet(false); setZkWalletInitialSheet(null); }}
               initialSheet={zkWalletInitialSheet}
               onPaymentSent={({ txHash, token }) => {
                 setShowZkWallet(false);
                 setZkWalletInitialSheet(null);
               }}
             />
             </div>
             {giftsOn() && <GiftWallet address={address} />}
           </motion.div>
         )}
       </AnimatePresence>

       {/* ── Private agreement: escrow or payment stream on Aztec (lib/aztec/chat-agreements.ts) ── */}
       {showAgreementComposer && activePeer && (
         <AgreementComposer
           dmPeerInboxId={activePeerInboxIdRef.current || activePeer}
           selfInboxId={(client as any)?.inboxId}
           peerName={getDisplayName(activePeer)}
           onClose={() => setShowAgreementComposer(false)}
           onSend={(message: string) => executeSend(message)}
           onOpenWallet={() => { setShowAgreementComposer(false); setShowZkWallet(true); }}
         />
       )}

       {showGifts && !giftsOn() && giftsShown() && <GiftLook onClose={() => setShowGifts(false)} />}
       {showGifts && giftsOn() && activePeer && /^0x[0-9a-fA-F]{40}$/.test(activePeer) && (
         <GiftShop
           peer={{ address: activePeer as `0x${string}`, name: getDisplayName(activePeer), send: (text: string) => executeSend(text) }}
           onClose={() => setShowGifts(false)}
         />
       )}
       {/* One that is already theirs and whose message never went out */}
       {!showGifts && giftsOn() && activePeer && /^0x[0-9a-fA-F]{40}$/.test(activePeer) && (
         <GiftOwed peer={{ address: activePeer as `0x${string}`, name: getDisplayName(activePeer), send: (text: string) => executeSend(text) }} />
       )}

       {/* ── Payment request: amount, token, note and expiry; paid to the address verified in this chat ── */}
       {showRequestComposer && activePeer && (
         <PaymentRequestComposer
           peerName={getDisplayName(activePeer)}
           initialAmount={requestAmount}
           dmPeerInboxId={activePeerInboxIdRef.current || activePeer}
           selfInboxId={(client as any)?.inboxId}
           onOpenWallet={() => { setShowRequestComposer(false); setShowZkWallet(true); }}
           onClose={() => { setShowRequestComposer(false); setRequestAmount(''); }}
           onSend={(message: string) => executeSend(message)}
         />
       )}

       {/* ── Aztec zk.money Payment Stream Modal ── */}
       {showZkStreamModal && activePeer && (
         <div className="lg-scrim fixed inset-0 z-[500] flex items-center justify-center p-4" onClick={() => setShowZkStreamModal(false)}>
           <div className="lg-sheet rounded-3xl border border-black/10 w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
             <ZkStreamManager
               userAddress={address || ''}
               defaultRecipient={activePeer}
               onClose={() => setShowZkStreamModal(false)}
               onStreamCreated={(stream) => {
                 // ZkStreamManager hands back the stream it created (typed unknown at its boundary).
                 executeSend(encodeStreamPayload(stream as ZkPaymentStream));
                 setShowZkStreamModal(false);
                 toast.success(tr("Payment stream created"));
               }}
             />
           </div>
         </div>
       )}

       {/* ── Aztec zk.money Invoice Modal ── */}
       {showZkInvoiceModal && (activePeer || selectedInvoice) && (
          <ZkInvoiceModal
            userAddress={address || ''}
            recipientAddress={selectedInvoice?.recipientAddress || activePeer || ''}
            recipientTag={selectedInvoice ? selectedInvoice.recipientTag : (activePeer ? getDisplayName(activePeer) : '')}
            existingInvoice={selectedInvoice || undefined}
            peerInboxId={activePeerInboxIdRef.current || undefined}
            selfInboxId={(client as any)?.inboxId}
            onClose={() => {
              setShowZkInvoiceModal(false);
              setSelectedInvoice(null);
            }}
            onInvoiceCreated={(invoice) => {
              executeSend(encodeInvoicePayload(invoice));
              setShowZkInvoiceModal(false);
              setSelectedInvoice(null);
              toast.success(tr("Invoice sent"));
            }}
            onInvoicePaid={() => {
              setSelectedInvoice(null);
              setShowZkInvoiceModal(false);
            }}
          />
        )}

        {/* ── Scheduled Message Picker Sheet ── */}
        {showScheduleSheet && (
          <ScheduleMessageSheet
            isOpen={showScheduleSheet}
            onClose={() => setShowScheduleSheet(false)}
            onSchedule={(date) => {
              setScheduledAt(date);
              toast.success(tr("Scheduled for {toLocaleTimeString}", { toLocaleTimeString: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }));
            }}
          />
        )}

        {/* ── Scheduled call sheet ── */}
        {activePeer && (
          <ScheduleMeetingSheet
            open={showMeetingSheet}
            onClose={() => setShowMeetingSheet(false)}
            peerName={getDisplayName(activePeer)}
            onSend={async (text) => {
              const ok = executeSendRef.current ? await executeSendRef.current(text) : false;
              if (ok && address) {
                const invite = parseMeeting(text);
                if (invite) rememberMeeting(address, activePeer, invite, true);
                toast.success(tr("Invitation sent"));
              }
              return ok;
            }}
          />
        )}

        {/* ── Disappearing Messages Timer Sheet ── */}
        {showBurnSheet && (
          <BurnTimerSheet
            isOpen={showBurnSheet}
            currentTimer={burnTimer}
            isGroup={!!activePeer && isXmtpConversationId(activePeer)}
            onClose={() => setShowBurnSheet(false)}
            onSelect={(sec) => {
              setBurnTimer(sec);
              if (sec) {
                toast.success(tr("Messages will disappear after {value}", { value: sec >= 60 ? `${Math.floor(sec/60)}m` : `${sec}s` }));
              } else {
                toast.info(tr("Disappearing messages turned off"));
              }
            }}
          />
        )}


      {/* Save or edit contact (design 193): components/chat/SaveContactSheet.tsx */}
      {showSaveContactModal && activePeer && isMounted && typeof document !== 'undefined' && createPortal(
        <SaveContactSheet
          peerAddress={activePeer}
          shownName={getDisplayName(activePeer)}
          savedName={address ? resolveContactName(address, activePeer) : null}
          verifiedName={verifiedNameOf(activePeer.toLowerCase()) || null}
          value={saveContactName}
          onChange={setSaveContactName}
          onClose={() => setShowSaveContactModal(false)}
          onSave={(name) => {
            if (!address) return;
            saveLocalContact(address, { peerAddress: activePeer, name });
            toast.success(tr("Saved as {trim}", { trim: name }));
            setShowSaveContactModal(false);
          }}
        />,
        document.body
      )}

      <MuteSheet
        open={!!muteSheetPeer || !!muteManyPeers}
        chatName={muteManyPeers ? tr("{count} chats", { count: muteManyPeers.length }) : muteSheetPeer ? getDisplayName(muteSheetPeer) : ''}
        onMute={muteManyPeers ? muteManyFor : muteFor}
        onClose={() => { setMuteSheetPeer(null); setMuteManyPeers(null); }}
      />

      {/* Design 052: the folders and the sheet that creates or edits one. */}
      {(foldersOpen || folderEdit) && (() => {
        const me = (address || '').toLowerCase();
        const chats = uniqueChats<ConversationMeta>(conversations)
          .filter(c => !hiddenAfterDelete(c, deletedAtMs(c.peerAddress, [effectiveAddress, address])))
          .filter(c => c.peerAddress && c.peerAddress.toLowerCase() !== me && canFileChat(c.peerAddress))
          .filter(c => !communityGroupIdsRef.current.has(c.peerAddress.toLowerCase()));
        const listed = new Set(chats.map(c => c.peerAddress.toLowerCase()));
        const editing = folderEdit && folderEdit !== 'new' ? chatFolders.find(f => f.id === folderEdit) ?? null : null;
        return (
          <>
            <ChatFoldersSheet
              open={foldersOpen}
              folders={chatFolders}
              countOf={f => folderChatCount(f, listed)}
              onClose={() => setFoldersOpen(false)}
              onOpenFolder={id => openFolderFilter(folderFilter(id))}
              onEditFolder={id => { setFoldersOpen(false); setFolderEdit(id); }}
              onPayments={() => openFolderFilter('payments')}
              onNewFolder={() => { setFoldersOpen(false); setFolderEdit('new'); }}
            />
            {folderEdit && (folderEdit === 'new' || editing) && (
              <ChatFolderEditor
                key={folderEdit}
                open
                folder={editing}
                folders={chatFolders}
                chats={[...chats].sort((a, b) => compareChats(a, b, pinnedPeers)).map(c => ({
                  peer: c.peerAddress.toLowerCase(),
                  label: getDisplayName(c.peerAddress),
                  avatar: /^0x[0-9a-f]{40}$/i.test(c.peerAddress) ? <UserAvatar address={c.peerAddress} size={40} /> : undefined,
                }))}
                onClose={() => setFolderEdit(null)}
                onSave={(name, peers) => {
                  const refuse = (problem: FolderProblem) => { const [k, p] = folderProblemText(problem); toast.error(tr(k, p)); };
                  if (editing) {
                    const edited = editFolder(chatFolders, editing, name, peers);
                    if ('problem' in edited) { refuse(edited.problem); return; }
                    writeFolders(edited.changes);
                    setFolderEdit(null);
                    toast.success(tr("Folder saved"));
                    return;
                  }
                  const made = createFolder(chatFolders, name, peers);
                  if ('problem' in made) { refuse(made.problem); return; }
                  writeFolders(made.changes);
                  setFolderEdit(null);
                  openFolderFilter(folderFilter(made.folder.id));
                  toast.success(tr("Folder created"));
                }}
                onDelete={editing ? () => {
                  writeFolders(deleteFolder(editing));
                  if (chatFilter === folderFilter(editing.id)) setChatFilter('all');
                  setFolderEdit(null);
                  toast.success(tr("Folder deleted"));
                } : undefined}
              />
            )}
          </>
        );
      })()}

      <PermissionSheet
        ask={permissionAsk}
        onClose={() => setPermissionAsk(null)}
        onRetry={() => {
          const a = permissionAsk;
          setPermissionAsk(null);
          if (a?.kind === 'voice') void startRecording();
          else if (a?.kind === 'camera') openCamera();
          else if (lastCallAskRef.current) void startCall(lastCallAskRef.current.type, lastCallAskRef.current.peer);
        }}
        onAudioOnly={() => {
          setPermissionAsk(null);
          if (lastCallAskRef.current) void startCall('audio', lastCallAskRef.current.peer);
        }}
        onSystemCamera={() => { setPermissionAsk(null); cameraRef.current?.click(); }}
      />

      {/* Contact Requests Panel */}
      {isMounted && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showContactRequests && address && (
        <SafeErrorBoundary key="contact-requests" zone="requests" floating onClose={() => setShowContactRequests(false)}>
        <ContactRequestsPanel
          myAddress={address}
          onClose={() => {
            setShowContactRequests(false);
            // Count again what is really left (a request not answered yet keeps the bell lit).
            refreshBellRef.current();
          }}
          onInboxRead={() => setInboxUnreadCount(0)}
          onPendingCount={setPendingIncomingCount}
          onOpenChat={(peer) => {
            setShowContactRequests(false);
            handleStartConversationWithPeer(peer);
          }}
          onAccepted={(peer, nickname) => {
            // [FIX 1] Close the modal immediately — no zombie overlay
            setShowContactRequests(false);
            refreshBellRef.current();
            // [FIX 2] Persist to local contacts with the nickname the requester has
            saveLocalContact(address, {
              peerAddress: peer,
              name: nickname || `Chat ${peer.slice(0, 6)}`,
            });
            // Refresh the contacts tab so the new entry appears instantly
            loadContacts();
            // [FIX 3] Open the conversation
            handleStartConversationWithPeer(peer);
            setJustAccepted(peer.toLowerCase());
          }}
        />
        </SafeErrorBoundary>
          )}
        </AnimatePresence>,
        document.body
      )}

      {showSavedModal && (
        <SavedMessagesModal
          isOpen={showSavedModal}
          onClose={() => setShowSavedModal(false)}
          savedMessages={savedMessages}
          onRemove={(id) => toggleSaveMessage(id, '')}
          onJumpToMessage={(id) => revealMessage(id)}
        />
      )}

      {showArticleEditor && activePeer && (
        <React.Suspense fallback={null}>
          <ArticleEditor
            draftKey={activePeer.toLowerCase()}
            onSend={(message) => executeSend(message)}
            onClose={() => setShowArticleEditor(false)}
          />
        </React.Suspense>
      )}

      {showShortcutsModal && (
        <KeyboardShortcutsModal
          isOpen={showShortcutsModal}
          onClose={() => setShowShortcutsModal(false)}
        />
      )}

      {/* ── Appearance studio (theme, wallpaper, bubbles) ──────────────────── */}
      <ThemePickerSheet
        open={showThemePicker}
        initialTab={themePickerTab}
        currentThemeId={chatTheme.id}
        currentBubbleStyle={isBubbleStyleId(bubbleStyle) ? bubbleStyle : 'default'}
        currentWallpaper={activeWallpaper?.id ?? 'default'}
        wallpaperScope={activePeer ? tr("Chat with {name}", { name: getDisplayName(activePeer) }) : tr("All chats")}
        onSelectTheme={(t: ChatTheme) => {
          updateBatch({ chat_theme: t.id });
        }}
        onSelectBubbleStyle={(id: string) => {
          if (isBubbleStyleId(id)) updateBatch({ bubble_style: id });
        }}
        currentDensity={ledgerSettings?.ui_density}
        onSelectDensity={(d) => updateBatch({ ui_density: d })}
        onSelectWallpaper={(w) => {
          if (activePeer) setConvWallpaper(activePeer, w.id);
          else updateBatch({ chat_background: w.id });
        }}
        onClose={() => setShowThemePicker(false)}
      />

      </div>{/* end h-full flex-col layout wrapper */}
    </TuringShieldGate>
  );
}





















