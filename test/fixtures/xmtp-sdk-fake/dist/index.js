// Test fixture for scripts/xmtp/check-sdk.mjs. Not the real SDK; only names matter.
export class Client {
  static create() {} static canMessage() {} static revokeInstallations() {} static inboxStateFromInboxIds() {}
  findInboxIdByIdentifier() {} getKeyPackageStatusesForInstallationIds() {}
  sendSyncRequest() {} syncAllDeviceSyncGroups() {} processSyncArchive() {}
}
export class Conversations { newDm() {} newGroup() {} getDmByInboxId() {} getConversationById() {} syncAll() {} streamAllMessages() {} }
export class Group { addMembers() {} }
export class Preferences { inboxState() {} }
