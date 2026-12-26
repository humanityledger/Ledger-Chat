/**
 * lib/xmtp/contract.ts — what the chat asks of a message network, and nothing else (phase F2 of
 * docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md, 25 Dec 2026).
 *
 * The app talks to the network of XMTP Labs through browser SDK 5.2 and will talk to its own through SDK 8. The rest
 * of the code is written against this file, so that the move is made in one place. No SDK is imported here.
 *
 * - The shapes are those of SDK 5.2, because that is what the chat already expects. The other network's adapter
 *   gives the same ones back (decision D1).
 * - Only what is in use. scripts/xmtp/sdk-map.json says which member of SDK 8 does the same; a test holds the two
 *   lists together, and `getXMTPClient` holds this file and the real SDK together: if they part, it does not compile.
 * - The kind of an account is a word, never a number. SDK 5.2 does not answer a number at all, not even with an error,
 *   and for 25 days a new device opened no chat because of it.
 * - Lists can be cut at 100 on the other network, and say nothing. Its adapter has to go through every page (D4).
 */

/** 0 unknown, 1 allowed, 2 denied. */
export type ChatConsent = 0 | 1 | 2;
export interface ChatIdentifier { identifier: string; identifierKind: 'Ethereum' | 'Passkey' }
export interface ChatContentType { authorityId: string; typeId: string; versionMajor: number; versionMinor: number }

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderInboxId: string;
  sentAtNs: bigint;
  kind: 'application' | 'membership_change';
  deliveryStatus: 'unpublished' | 'published' | 'failed';
  content: unknown;
  contentType: ChatContentType;
  fallback?: string;
}
export interface ChatMessageQuery {
  /** A bigint: this SDK refuses a number. */
  limit?: bigint;
  /** 0 oldest first, 1 newest first. */
  direction?: 0 | 1;
  sentAfterNs?: bigint;
  sentBeforeNs?: bigint;
}

export interface ChatMember {
  inboxId: string;
  accountIdentifiers: ChatIdentifier[];
  installationIds: string[];
  consentState: ChatConsent;
  /** 0 member, 1 admin, 2 super admin. */
  permissionLevel: 0 | 1 | 2;
}
export interface ChatInstallation { id: string; bytes: Uint8Array; clientTimestampNs?: bigint }
export interface ChatInboxState {
  inboxId: string;
  identifiers: ChatIdentifier[];
  installations: ChatInstallation[];
  recoveryIdentifier: ChatIdentifier;
}
export interface ChatKeyPackageStatus { validationError?: string; lifetime?: { notBefore: bigint; notAfter: bigint } }
export interface ChatDebugInfo { epoch: bigint; maybeForked: boolean; forkDetails: string; isCommitLogForked?: boolean }

/** What a live reader gives. Ending it is the caller's duty. */
export interface ChatStream<T> extends AsyncIterable<T> {
  end(): Promise<unknown>;
}
export interface ChatStreamOptions<T> {
  onValue?: (value: T) => void;
  onError?: (error: Error) => void;
  onFail?: () => void;
  onEnd?: () => void;
  onRestart?: () => void;
  onRetry?: (attempts: number, maxAttempts: number) => void;
  retryAttempts?: number;
  retryDelay?: number;
  retryOnFail?: boolean;
  disableSync?: boolean;
}

export interface ChatConversation {
  readonly id: string;
  readonly createdAt: Date | undefined;
  readonly createdAtNs: bigint | undefined;
  readonly isCommitLogForked: boolean | undefined;
  sync(): Promise<unknown>;
  isActive(): Promise<boolean>;
  members(): Promise<ChatMember[]>;
  messages(query?: ChatMessageQuery): Promise<ChatMessage[]>;
  lastMessage(): Promise<ChatMessage | undefined>;
  /** Resolves once it is on the network, with the id of the message. */
  send(content: string): Promise<string>;
  /** Kept on this device; it leaves with publishMessages(). */
  sendOptimistic(content: string): Promise<string>;
  publishMessages(): Promise<void>;
  consentState(): Promise<ChatConsent>;
  updateConsentState(state: ChatConsent): Promise<void>;
  pausedForVersion(): Promise<string | undefined>;
  debugInfo(): Promise<ChatDebugInfo>;
  stream(options?: ChatStreamOptions<ChatMessage>): Promise<ChatStream<ChatMessage>>;
}
export interface ChatDm extends ChatConversation {
  peerInboxId(): Promise<string>;
  getDuplicateDms(): Promise<unknown[]>;
}
export interface ChatGroup extends ChatConversation {
  readonly name: string | undefined;
  readonly description: string | undefined;
  readonly imageUrl: string | undefined;
  updateName(name: string): Promise<void>;
  updateDescription(description: string): Promise<void>;
  updateImageUrl(url: string): Promise<void>;
  addMembers(inboxIds: string[]): Promise<void>;
  addMembersByIdentifiers(people: ChatIdentifier[]): Promise<void>;
  removeMembers(inboxIds: string[]): Promise<void>;
  removeMembersByIdentifiers(people: ChatIdentifier[]): Promise<void>;
  isAdmin(inboxId: string): Promise<boolean>;
  isSuperAdmin(inboxId: string): Promise<boolean>;
  listAdmins(): Promise<string[]>;
  addAdmin(inboxId: string): Promise<void>;
  removeAdmin(inboxId: string): Promise<void>;
}
export interface ChatListQuery { consentStates?: ChatConsent[]; limit?: bigint; includeDuplicateDms?: boolean }
export interface ChatGroupOptions { name?: string; description?: string; imageUrlSquare?: string }

export interface ChatConversations {
  sync(): Promise<void>;
  syncAll(consentStates?: ChatConsent[]): Promise<unknown>;
  list(query?: ChatListQuery): Promise<(ChatGroup | ChatDm)[]>;
  listDms(query?: ChatListQuery): Promise<ChatDm[]>;
  listGroups(query?: ChatListQuery): Promise<ChatGroup[]>;
  getConversationById(id: string): Promise<ChatGroup | ChatDm | undefined>;
  getDmByInboxId(inboxId: string): Promise<ChatDm | undefined>;
  /** From this device. What says whether a message is on the network: publishMessages() only speaks of a conversation (settle.ts). */
  getMessageById(id: string): Promise<ChatMessage | undefined>;
  getDmByIdentifier(who: ChatIdentifier): Promise<ChatDm | undefined>;
  newDm(inboxId: string): Promise<ChatDm>;
  newDmWithIdentifier(who: ChatIdentifier): Promise<ChatDm>;
  newGroup(inboxIds: string[], options?: ChatGroupOptions): Promise<ChatGroup>;
  newGroupWithIdentifiers(people: ChatIdentifier[], options?: ChatGroupOptions): Promise<ChatGroup>;
  newGroupOptimistic(options?: ChatGroupOptions): Promise<ChatGroup>;
  streamAllMessages(options?: ChatStreamOptions<ChatMessage> & { consentStates?: ChatConsent[] }): Promise<ChatStream<ChatMessage>>;
  streamAllGroupMessages(options?: ChatStreamOptions<ChatMessage> & { consentStates?: ChatConsent[] }): Promise<ChatStream<ChatMessage>>;
}
export interface ChatPreferences {
  inboxState(refreshFromNetwork?: boolean): Promise<ChatInboxState>;
  inboxStateFromInboxIds(inboxIds: string[], refreshFromNetwork?: boolean): Promise<ChatInboxState[]>;
  /** entityType: 0 a conversation, 1 an inbox. */
  setConsentStates(records: { entity: string; entityType: 0 | 1; state: ChatConsent }[]): Promise<void>;
  getConsentState(entityType: 0 | 1, entity: string): Promise<ChatConsent>;
}

export interface ChatClient {
  readonly inboxId: string | undefined;
  readonly installationId: string | undefined;
  readonly accountIdentifier: ChatIdentifier | undefined;
  readonly conversations: ChatConversations;
  readonly preferences: ChatPreferences;
  /** Which of these people can be written to: a map from the address in lower case. */
  canMessage(people: ChatIdentifier[]): Promise<Map<string, boolean>>;
  findInboxIdByIdentifier(who: ChatIdentifier): Promise<string | undefined>;
  getKeyPackageStatusesForInstallationIds(installationIds: string[]): Promise<Map<string, ChatKeyPackageStatus>>;
  signWithInstallationKey(text: string): Promise<Uint8Array>;
  verifySignedWithPublicKey(text: string, signature: Uint8Array, publicKey: Uint8Array): Promise<boolean>;
  revokeInstallations(installationIds: Uint8Array[]): Promise<void>;
  close(): void;
}
