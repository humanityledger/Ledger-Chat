/**
 * lib/account/deletion.ts — deleting an account on the server (design 020; App Store 5.1.1(v), Google
 * Play account deletion). One plan, one transaction: either every step runs or none does.
 *
 * What it does follows the Privacy Policy (lib/docs/pages/legal.ts, "Deleting your account" and the
 * data table), which is binding and is not changed here (OD-8):
 *  - deleted: profile, settings, username, contacts and contact requests, the people you blocked,
 *    fallback messages, stories and status media, community memberships and posts, wrapped key
 *    backups and device keys, push subscriptions, sessions, alpha and beta membership, and every row
 *    of the earlier products that is keyed by this account;
 *  - kept, as the policy says: the two keyed fingerprints of the passport binding, so the same person
 *    cannot open a second account (docs/PERSONHOOD.md). The verified name on it is removed;
 *  - revoked, not deleted: the human credential leaf, so it leaves the tree at the next publication;
 *  - anonymised: rows that also belong to someone else (a report you filed, an invite you used, a
 *    security log line) lose the link to you and stay for that other person or for security;
 *  - handed over: a community you own passes to its longest-serving admin, or member; with nobody
 *    else in it, the community and its posts are deleted.
 * Nothing on the XMTP network, on other people's devices or on a blockchain can be deleted here.
 *
 * Every model with an account field must appear in PLAN (test/unit/account/account-deletion.test.ts
 * reads prisma/schema.prisma), so a new table cannot quietly keep data after a deletion.
 */

export const DELETED_MARK = 'deleted-account';

/** Support tickets that concern someone else and are kept, without the address, after a deletion. */
export const KEPT_TICKET_CATEGORIES = ['abuse', 'child_safety'] as const;

/** What the person types to confirm, and what DELETE /api/user/account requires in its body. */
export const DELETE_CONFIRMATION = 'DELETE';

export type AccountIds = {
  /** Lowercase account address, from requireWallet. */
  wallet: string;
  /** User.id rows for this address (relations that point at User.id). */
  userIds: string[];
  /** AuthUser.id rows linked to this address, plus the session's own id for an email account. */
  authUserIds: string[];
};

export type StepKind = 'delete' | 'anonymise' | 'revoke' | 'handover' | 'keep' | 'cascade';
type Db = any; // a Prisma transaction client; typed loosely so the plan is testable without a database
type Step = { model: string; kind: StepKind; why: string; run?: (db: Db, ids: AccountIds, now: Date) => Promise<number> };

const every = (ids: AccountIds) => Array.from(new Set([ids.wallet, ...ids.userIds, ...ids.authUserIds]));
const count = (r: { count?: number } | null | undefined) => (r && typeof r.count === 'number' ? r.count : 0);
const del = (model: string, where: (ids: AccountIds) => Record<string, unknown>, why: string): Step => ({
  model, kind: 'delete', why,
  run: async (db, ids) => count(await db[delegate(model)].deleteMany({ where: where(ids) })),
});
const byWallet = (field: string) => (ids: AccountIds) => ({ [field]: ids.wallet });
const byAnyId = (field: string) => (ids: AccountIds) => ({ [field]: { in: every(ids) } });
const keep = (model: string, why: string): Step => ({ model, kind: 'keep', why });
const cascade = (model: string, why: string): Step => ({ model, kind: 'cascade', why });

/** Prisma's client name for a model: the first letter in lower case (NPSSurvey → nPSSurvey). */
export function delegate(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

/** Communities you own: hand over to the longest-serving admin (then member); delete if you were alone. */
async function handOverCommunities(db: Db, ids: AccountIds): Promise<number> {
  const owned: Array<{ id: string }> = await db.community.findMany({ where: { ownerAddress: ids.wallet }, select: { id: true } });
  let changed = 0;
  for (const c of owned) {
    const others: Array<{ walletAddress: string; role: string; joinedAt: Date }> = await db.communityMember.findMany({
      where: { communityId: c.id, NOT: { walletAddress: ids.wallet } },
      select: { walletAddress: true, role: true, joinedAt: true },
    });
    const next = others
      .slice()
      .sort((a, b) => (a.role === 'ADMIN' ? 0 : 1) - (b.role === 'ADMIN' ? 0 : 1) || new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime())[0];
    if (next) {
      await db.community.update({ where: { id: c.id }, data: { ownerAddress: next.walletAddress } });
      await db.communityMember.updateMany({ where: { communityId: c.id, walletAddress: next.walletAddress }, data: { role: 'ADMIN' } });
    } else {
      await db.communityPost.deleteMany({ where: { communityId: c.id } }); // posts have no foreign key to the community
      await db.community.delete({ where: { id: c.id } }); // channels, members and permissions cascade
    }
    changed++;
  }
  return changed;
}

/** In order: what points at other rows goes first; User and AuthUser last (their children cascade). */
export const PLAN: readonly Step[] = [
  // Communities
  { model: 'Community', kind: 'handover', why: 'A community you own passes to another admin or member; deleted with its posts if you were alone.', run: handOverCommunities },
  del('CommunityPost', byWallet('authorAddress'), 'Your posts in communities (the policy: deleted or anonymised).'),
  del('CommunityMember', byWallet('walletAddress'), 'Your memberships and roles.'),
  // Contacts and blocks
  del('ChatContact', byWallet('owner'), 'Your contacts. Rows where you are someone else\'s contact are their address book and stay.'),
  del('ChatContactRequest', (ids) => ({ OR: [{ fromAddress: ids.wallet }, { toAddress: ids.wallet }] }), 'Contact requests you sent or received.'),
  del('ChatBlock', byWallet('owner'), 'People you blocked. Blocks other people placed on you are their safety setting and stay.'),
  del('G8BlockedFingerprint', byWallet('owner'), 'People you blocked by fingerprint.'),
  del('AddressBookEntry', (ids) => ({ authUserId: { in: ids.authUserIds } }), 'Your address book.'),
  // Messages held by the server
  del('PendingChatMessage', (ids) => ({ OR: [{ sender: ids.wallet }, { recipient: ids.wallet }] }), 'Fallback messages waiting for delivery, to or from you.'),
  del('DirectMessage', (ids) => ({ OR: [{ sender: ids.wallet }, { recipient: ids.wallet }] }), 'Fallback messages stored by the server, to or from you.'),
  // Stories and status
  {
    model: 'StoryView', kind: 'delete', why: 'Views you made, and the views of your own stories.',
    run: async (db, ids) => {
      const mine: Array<{ id: string }> = await db.story.findMany({ where: { authorAddress: ids.wallet }, select: { id: true } });
      return count(await db.storyView.deleteMany({ where: { OR: [{ viewerAddress: ids.wallet }, { storyId: { in: mine.map((s) => s.id) } }] } }));
    },
  },
  del('Story', byWallet('authorAddress'), 'Your stories.'),
  del('StatusMedia', byWallet('authorAddress'), 'The photos and videos of your stories (stored in the database).'),
  del('StatusUpdate', byWallet('ownerAddress'), 'Your status updates.'),
  // Gifts of the first edition (23 Dec 2026)
  del('FreeGift', byWallet('ownerAddress'), 'The gifts you have, with their history.'),
  {
    model: 'FreeGift', kind: 'anonymise', why: 'A gift you gave belongs to whoever has it and stays with them; your address is removed from it.',
    run: async (db, ids) => count(await db.freeGift.updateMany({ where: { giverAddress: ids.wallet }, data: { giverAddress: DELETED_MARK } })),
  },
  {
    model: 'FreeGiftHand', kind: 'anonymise', why: 'The history of a gift you passed on stays with whoever has it; your address is removed from it.',
    run: async (db, ids) => count(await db.freeGiftHand.updateMany({ where: { walletAddress: ids.wallet }, data: { walletAddress: DELETED_MARK } })),
  },
  // Calls
  del('CallRoom', byWallet('hostAddress'), 'Call rooms you host. Rooms where you were made moderator belong to their host and expire on their own.'),
  del('CallRoomToken', byWallet('address'), 'Your call room tokens.'),
  // Profile, settings, devices
  del('UserSettings', byWallet('walletAddress'), 'Your settings.'),
  del('ChatUsername', byWallet('walletAddress'), 'Your username.'),
  {
    model: 'NameLogEntry', kind: 'anonymise', why: 'The log of names keeps every row, so nobody can rewrite it. Your address and what opens your rows are erased: what stays are hashes that no longer lead to you.',
    run: async (db, ids) => count(await db.nameLogEntry.updateMany({ where: { walletAddress: ids.wallet }, data: { walletAddress: null, opening: null } })),
  },
  del('PushSubscription', byWallet('walletAddress'), 'Your push notification subscription.'),
  del('PushDevice', byWallet('walletAddress'), 'The devices where you get notifications.'),
  del('AztecPasskeyRecord', byWallet('walletAddress'), 'Wrapped account key backups (ciphertext that only your passkey opens).'),
  del('DeviceKeyRecord', byWallet('wallet'), 'Keys of the devices you linked.'),
  del('AccountSignInKey', byWallet('wallet'), 'The second public key your account signs in with.'),
  del('PersonhoodChallenge', byWallet('wallet'), 'Open verification challenges.'),
  del('UserPrivacyProfile', byAnyId('userId'), 'Your privacy choices.'),
  del('Subscription', byAnyId('userId'), 'Subscription record of an earlier product.'),
  // Verification
  {
    model: 'PersonhoodBinding', kind: 'anonymise', why: 'The two keyed fingerprints stay so the same person cannot open a second account (Privacy Policy, docs/PERSONHOOD.md); the verified name goes.',
    run: async (db, ids) => count(await db.personhoodBinding.updateMany({ where: { wallet: ids.wallet }, data: { displayName: null } })),
  },
  del('PersonhoodChipCheck', byWallet('wallet'), 'When we last checked the chip of your document, and with which algorithms.'),
  keep('PersonhoodDocument', 'Keyed fingerprint of the document, kept for the same reason as the binding.'),
  {
    model: 'HumanCredential', kind: 'revoke', why: 'The credential leaf is revoked and leaves the tree at the next publication; deleting the row would break the published tree.',
    run: async (db, ids, now) => count(await db.humanCredential.updateMany({ where: { wallet: ids.wallet, revokedAt: null }, data: { revokedAt: now } })),
  },
  {
    model: 'G8InviteRedemption', kind: 'anonymise', why: 'The invite id stays so it cannot be used twice; who issued or used it is removed.',
    run: async (db, ids) =>
      count(await db.g8InviteRedemption.updateMany({ where: { issuer: ids.wallet }, data: { issuer: DELETED_MARK } })) +
      count(await db.g8InviteRedemption.updateMany({ where: { redeemedBy: ids.wallet }, data: { redeemedBy: DELETED_MARK } })),
  },
  {
    model: 'ModerationReport', kind: 'anonymise', why: 'A report you filed stays for the person it is about and for moderation; your address is removed from it.',
    run: async (db, ids) => count(await db.moderationReport.updateMany({ where: { reporterAddress: ids.wallet }, data: { reporterAddress: DELETED_MARK } })),
  },
  // Moderation and support (tables of 16 Dec 2026). Same rule as ModerationReport: what concerns
  // someone else stays without your address; what is only yours goes. To be named in the Privacy
  // Policy (OD-8): proposal for counsel and the operator, not a change to the binding text.
  keep('PersonSuspension', 'A suspension belongs to the person (keyed fingerprints, docs/PERSONHOOD.md), so deleting the account does not lift it. To be named in the Privacy Policy (OD-8).'),
  {
    model: 'SupportTicket', kind: 'anonymise',
    why: 'Tickets about abuse or a child at risk stay for the person they concern and for moderation, without your address; your other tickets are deleted with their messages.',
    run: async (db, ids) =>
      count(await db.supportTicket.updateMany({ where: { wallet: ids.wallet, category: { in: [...KEPT_TICKET_CATEGORIES] } }, data: { wallet: DELETED_MARK } })) +
      count(await db.supportTicket.deleteMany({ where: { wallet: ids.wallet } })),
  },
  {
    model: 'SupportMessage', kind: 'anonymise',
    why: 'What you wrote in a ticket that stays (abuse, a child at risk) stays for that report, without your address.',
    run: async (db, ids) => count(await db.supportMessage.updateMany({ where: { authorWallet: ids.wallet }, data: { authorWallet: DELETED_MARK } })),
  },
  // Alpha and beta
  del('AlphaMember', byWallet('walletAddress'), 'Closed alpha membership.'),
  del('CusdcBetaRequest', byWallet('walletAddress'), 'cUSDC beta request.'),
  del('CusdcBetaMember', byWallet('walletAddress'), 'cUSDC beta membership.'),
  del('AgentLink', byWallet('ownerWallet'), 'AI agents you linked, with the hashes of their keys: once deleted, their keys stop working.'),
  keep('AlphaInvite', 'The invitation with the operator\'s sanctions and age check: a compliance record kept until its retention date (retainUntil, scripts/alpha/purge.mjs). To be named in the Privacy Policy (OD-8).'),
  keep('CusdcBetaInvite', 'The invitation with the operator\'s sanctions and age check: a compliance record kept for the operator\'s retention period. To be named in the Privacy Policy (OD-8).'),
  keep('FeeJuiceGrant', 'A network-fee grant to an Aztec address: a record of a transaction on a public blockchain.'),
  del('NPSSurvey', byWallet('walletAddress'), 'Your beta survey answers.'),
  // Sessions and security
  del('Session', byAnyId('userId'), 'Your sessions.'),
  del('HumanityIdentity', byWallet('walletAddress'), 'Identity of an earlier sign-in; its sessions cascade.'),
  {
    model: 'AuditLog', kind: 'anonymise', why: 'Security log lines stay without your account or IP address.',
    run: async (db, ids) => count(await db.auditLog.updateMany({ where: { userId: { in: every(ids) } }, data: { userId: null, ipAddress: null } })),
  },
  del('LoginGeoEvent', byAnyId('userId'), 'Sign-in country records.'),
  del('ForumTelemetry', byAnyId('userId'), 'Usage records of the earlier forum.'),
  // Earlier products keyed by this account
  del('GoldenTicket', byWallet('userAddress'), 'Earlier product.'),
  del('TimeLockVault', byWallet('userAddress'), 'Earlier product.'),
  del('DeadMansSwitch', byWallet('userAddress'), 'Earlier product.'),
  del('UserMetrics', byWallet('userAddress'), 'Earlier product.'),
  del('TelegramAlert', byWallet('walletAddress'), 'Earlier product.'),
  del('SocialVerification', byWallet('walletAddress'), 'Earlier product.'),
  del('AirdropClaim', byWallet('walletAddress'), 'Earlier product.'),
  del('QDCreditLedger', byWallet('address'), 'Earlier product.'),
  del('WalletAnalytics', byWallet('address'), 'Earlier product.'),
  del('OnChainEntity', byWallet('address'), 'Earlier product: a label on this address.'),
  del('ProductPassport', byWallet('issuerAddress'), 'Earlier product: passports this account issued.'),
  del('LedgerActivity', (ids) => ({ OR: [{ walletAddress: ids.wallet }, { fromAddress: ids.wallet }, { toAddress: ids.wallet }] }), 'Earlier product: copies of public activity involving this address.'),
  del('Transaction', (ids) => ({ OR: [{ fromAddress: ids.wallet }, { toAddress: ids.wallet }] }), 'Earlier product: transaction records involving this address.'),
  del('AIRebalancerPlan', byAnyId('userId'), 'Earlier product.'),
  del('AlertRule', byAnyId('userId'), 'Earlier product.'),
  del('ApiPurchaseIntent', byAnyId('userId'), 'Earlier product.'),
  del('KYCRecord', byAnyId('userId'), 'Earlier product.'),
  del('BlockchainTransaction', byAnyId('userId'), 'Earlier product.'),
  del('ExchangeBalance', byAnyId('userId'), 'Earlier product.'),
  del('VirtualCard', byAnyId('userId'), 'Earlier product.'),
  del('GamificationRecord', byAnyId('userId'), 'Earlier product.'),
  keep('Guardian', 'A recovery guardian set by another account; it is that account\'s setting.'),
  keep('QdTransaction', 'Earlier product keyed by an Aztec address that our records do not link to this account.'),
  keep('SovereignNode', 'Earlier product keyed by an Aztec address that our records do not link to this account.'),
  keep('Article', 'News articles: the author field is a byline, not an account.'),
  keep('BRCStandard', 'Token standards catalogue: the author field is a byline, not an account.'),
  keep('CosmicEntity', 'A contract address, not an account.'),
  // The earlier forum: posts first (their author relation does not cascade), then User
  del('ForumPost', (ids) => ({ authorId: { in: ids.userIds } }), 'Your posts in the earlier forum (it is retired and no longer shown).'),
  del('ForumTopic', (ids) => ({ authorId: { in: ids.userIds } }), 'Topics you opened in the earlier forum, with their replies.'),
  del('User', (ids) => ({ id: { in: ids.userIds } }), 'Your profile: display name, picture, chat name and PIN hash.'),
  cascade('CreditLedger', 'Deleted with User.'),
  cascade('HumanityEvent', 'Deleted with User.'),
  cascade('ApiKey', 'Deleted with User.'),
  cascade('WatchedWallet', 'Deleted with User.'),
  cascade('ExchangePosition', 'Deleted with User.'),
  cascade('Watchlist', 'Deleted with User.'),
  cascade('Alert', 'Deleted with User.'),
  cascade('CanvasState', 'Deleted with User.'),
  cascade('UserProgress', 'Deleted with User.'),
  cascade('AcademySubmission', 'Deleted with User.'),
  cascade('MentoringMessage', 'Deleted with User (sender or receiver).'),
  cascade('ForumLike', 'Deleted with User.'),
  cascade('ForumNotification', 'Deleted with User (recipient or actor).'),
  cascade('Notification', 'Deleted with User.'),
  del('AuthUser', (ids) => ({ id: { in: ids.authUserIds } }), 'Your sign-in record, with its email if you had one.'),
  cascade('VerificationCode', 'Deleted with AuthUser.'),
  cascade('SecurityEvent', 'Deleted with AuthUser.'),
];

export async function resolveAccountIds(db: Db, wallet: string, sessionUserId?: string): Promise<AccountIds> {
  const w = wallet.toLowerCase();
  const user = await db.user.findUnique({ where: { walletAddress: w }, select: { id: true } });
  const auth: Array<{ id: string }> = await db.authUser.findMany({ where: { walletAddress: w }, select: { id: true } });
  const authUserIds = new Set(auth.map((a) => a.id));
  if (sessionUserId && !sessionUserId.startsWith('0x')) authUserIds.add(sessionUserId);
  return { wallet: w, userIds: user ? [user.id] : [], authUserIds: Array.from(authUserIds) };
}

export type DeletionResult = { steps: Array<{ model: string; kind: StepKind; rows: number }> };

/** Runs the whole plan on one transaction client. Throws on the first failure, so the caller's transaction rolls back. */
export async function deleteAccountData(db: Db, ids: AccountIds, now = new Date()): Promise<DeletionResult> {
  if (!/^0x[0-9a-f]{40}$/.test(ids.wallet)) throw new Error('deleteAccountData: wallet must be a lowercase 0x address');
  const steps: DeletionResult['steps'] = [];
  for (const s of PLAN) {
    if (!s.run) continue;
    steps.push({ model: s.model, kind: s.kind, rows: await s.run(db, ids, now) });
  }
  return { steps };
}

/** Redis keys this account owns (rate limits expire on their own). */
export function redisPatternsFor(wallet: string): string[] {
  const w = wallet.toLowerCase();
  return [`user:${w}:*`, `kyc:status:${w}*`, `presence:${w}`];
}
