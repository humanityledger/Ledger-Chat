/**
 * Test-only fixtures for the chat list and conversation harness (ChatListHarness). No network, no
 * wallet, no XMTP: plain values in the shapes that ChatListRow, ConversationHeader and MessageBubble
 * take. Addresses are made up and hold nothing.
 */

export const HARNESS_ME = '0x00000000000000000000000000000000000000e2';
const INBOX_ME = 'inbox-harness-me';
const INBOX_ANA = 'inbox-harness-ana';

export interface FixtureChat {
  peerAddress: string;
  displayLabel: string;
  verified: boolean;
  pinned: boolean;
  muted: boolean;
  unread: number;
  /** Minutes before now of the last message; null = no message yet. */
  minutesAgo: number | null;
  preview: string | null;
  kind: 'dm' | 'group' | 'community';
  /** The last message is yours, with this state (RowTicks). */
  lastMine?: 'sending' | 'sent' | 'delivered' | 'read';
}

export const FIXTURE_CHATS: FixtureChat[] = [
  { peerAddress: '0x1111111111111111111111111111111111111111', displayLabel: 'Ana G.', verified: true, pinned: true, muted: false, unread: 2, minutesAgo: 4, preview: 'Te mando el documento esta tarde', kind: 'dm' },
  { peerAddress: 'group-harness-family', displayLabel: 'Family', verified: false, pinned: true, muted: false, unread: 0, minutesAgo: 55, preview: 'Photo', kind: 'group', lastMine: 'read' },
  { peerAddress: '0x2222222222222222222222222222222222222222', displayLabel: 'Jonas K.', verified: true, pinned: false, muted: false, unread: 0, minutesAgo: 90, preview: 'Private payment', kind: 'dm', lastMine: 'delivered' },
  { peerAddress: '0x3333333333333333333333333333333333333333', displayLabel: '0x3333…3333', verified: false, pinned: false, muted: false, unread: 1, minutesAgo: 60 * 26, preview: 'Hi, is this the right address?', kind: 'dm' },
  { peerAddress: 'group-harness-design', displayLabel: 'Design review', verified: false, pinned: false, muted: true, unread: 14, minutesAgo: 60 * 30, preview: 'Voice message', kind: 'group' },
  { peerAddress: '0x4444444444444444444444444444444444444444', displayLabel: 'María L.', verified: true, pinned: false, muted: false, unread: 0, minutesAgo: 60 * 24 * 3, preview: 'Gracias', kind: 'dm', lastMine: 'sent' },
  { peerAddress: 'community-harness-aztec', displayLabel: 'Aztec builders · general', verified: false, pinned: false, muted: false, unread: 120, minutesAgo: 60 * 24 * 6, preview: 'New post in #general', kind: 'community' },
  { peerAddress: '0x5555555555555555555555555555555555555555', displayLabel: 'Ein sehr langer Name für den Test, Gesellschaft mbH', verified: false, pinned: false, muted: false, unread: 0, minutesAgo: null, preview: null, kind: 'dm' },
];

/** Saved contacts for /chat?e2e=chatlist&state=contacts (design 188): the people of the direct chats. */
export const FIXTURE_CONTACTS = FIXTURE_CHATS.filter(c => c.kind === 'dm').map(c => ({ peerAddress: c.peerAddress, name: c.displayLabel }));
/** Who carries the gold tick in that harness: the fixtures marked verified. */
export const fixtureVerifiedName = (address: string): string | null => FIXTURE_CHATS.find(c => c.peerAddress.toLowerCase() === address.toLowerCase() && c.verified)?.displayLabel ?? null;

/** The chat the conversation harness opens. */
export const FIXTURE_PEER = FIXTURE_CHATS[0];

const ns = (minutesAgo: number) => String(BigInt(Date.now() - minutesAgo * 60_000) * BigInt(1_000_000));

export interface FixtureMessage { id: string; content: string; senderInboxId: string; sentAtNs: string; edited?: boolean; reactions?: Record<string, string[]>; status?: string }

/**
 * One message of each kind the conversation draws: text, quoted reply, edited, attachment, voice
 * note, payment and a reaction. A message deleted for everyone leaves no bubble in this app (it is
 * removed from the thread), so there is no fixture for it.
 */
export const FIXTURE_MESSAGES: FixtureMessage[] = [
  { id: 'm1', content: 'Hola, ¿tienes un momento para revisar el contrato?', senderInboxId: INBOX_ANA, sentAtNs: ns(40) },
  { id: 'm2', content: 'Sí, dame diez minutos.', senderInboxId: INBOX_ME, sentAtNs: ns(38), status: 'read', reactions: { '👍': [INBOX_ANA] } },
  { id: 'm3', content: '__REPLY__m1__SNIPPET__Hola, ¿tienes un momento para revisar el contrato?__::Lo he leído entero, solo dudo de la cláusula 4.', senderInboxId: INBOX_ME, sentAtNs: ns(25), status: 'delivered' },
  { id: 'm4', content: 'Corrijo: la cláusula 5.', senderInboxId: INBOX_ME, sentAtNs: ns(24), edited: true, status: 'delivered' },
  { id: 'm5', content: '[ATTACHMENT:application/pdf]data:application/pdf;base64,JVBERi0=|contrato-v3.pdf', senderInboxId: INBOX_ANA, sentAtNs: ns(20) },
  { id: 'm6', content: '__AUDIO__data:audio/webm;base64,GkXfow==', senderInboxId: INBOX_ANA, sentAtNs: ns(12) },
  { id: 'm7', content: '__PAYMENT__::{"amount":"25","token":"USDC","to":"0x1111111111111111111111111111111111111111"}', senderInboxId: INBOX_ME, sentAtNs: ns(6), status: 'sent' },
  { id: 'm8', content: 'Te mando el documento esta tarde', senderInboxId: INBOX_ANA, sentAtNs: ns(4) },
];

export const HARNESS_INBOX_ME = INBOX_ME;

/**
 * /chat?e2e=conversation&state=story: replies to stories (design 151), in the wrapper the chat sends
 * (lib/chat/story-reply.ts). One to the other person's text story, one from them to my photo story.
 */
export const FIXTURE_STORY_MESSAGES: FixtureMessage[] = [
  { id: 's1', content: '__REPLY__story-text-ckstoryfixture0001__SNIPPET__Primer día en la obra nueva__::Qué bien. ¿Es la de la calle Mayor?', senderInboxId: INBOX_ME, sentAtNs: ns(30), status: 'read' },
  { id: 's2', content: 'Esa misma. Te paso los planos mañana.', senderInboxId: INBOX_ANA, sentAtNs: ns(28) },
  { id: 's3', content: '__REPLY__story-image-ckstoryfixture0002__SNIPPET____::Qué vistas desde ahí arriba.', senderInboxId: INBOX_ANA, sentAtNs: ns(9) },
];

/**
 * A file sent in encrypted pieces (design 059), in the shape lib/chat/large-file.ts accepts: 1.2 GB
 * in 77 pieces. The key and the piece names are zeros and point at nothing; the harness never downloads.
 */
const LARGE_FILE_BYTES = 1_288_490_189;
const LARGE_FILE_FIXTURE = JSON.stringify({
  type: 'hl.largefile', v: 1, kind: 'file', scheme: 'aes-256-gcm-hkdf-sha256-pieces',
  secret: '0'.repeat(64), salt: '0'.repeat(64), noncePrefix: '0'.repeat(16), pieceBytes: 16 * 1024 * 1024,
  contentLength: LARGE_FILE_BYTES, mimeType: 'application/zip', filename: 'planos-finales.zip',
  pieces: Array.from({ length: Math.ceil(LARGE_FILE_BYTES / (16 * 1024 * 1024)) }, (_, i) => `${i.toString(16).padStart(32, '0')}.${'0'.repeat(64)}`),
});

/** /chat?e2e=conversation&state=media: the thread ends with a large file (059). */
export const FIXTURE_MEDIA_MESSAGES: FixtureMessage[] = [
  ...FIXTURE_MESSAGES,
  { id: 'm9', content: LARGE_FILE_FIXTURE, senderInboxId: INBOX_ANA, sentAtNs: ns(2) },
];

/**
 * /chat?e2e=chatlist&q=planos (045) and &q=presupuesto%20obra (046): the chats as the search sees
 * them (the list's chats and one group whose name matches) and the lines this device has open.
 * The two files are sent in the same chats as the board: a large zip and a PDF of yours.
 */
export const FIXTURE_SEARCH_CHATS: Array<{ id: string; name: string; archived?: boolean; group?: boolean; locked?: boolean }> = [
  ...FIXTURE_CHATS.filter(c => c.kind !== 'community').map(c => ({ id: c.peerAddress, name: c.displayLabel, group: c.kind === 'group' })),
  { id: 'group-harness-planos', name: 'Planos del local', group: true, archived: true },
];
const minsAgo = (m: number) => Date.now() - m * 60_000;
export const FIXTURE_SEARCH_ITEMS: Array<{ id: string; chatId: string; atMs: number; mine?: boolean; text?: string; file?: { name: string; bytes?: number }; lastLine?: boolean }> = [
  { id: 's1', chatId: FIXTURE_CHATS[0].peerAddress, atMs: minsAgo(20), text: 'Lo miro esta noche y te digo sobre los planos.' },
  { id: 's2', chatId: 'group-harness-family', atMs: minsAgo(60 * 5), text: 'Mañana os enseño los planos.' },
  { id: 's3', chatId: FIXTURE_CHATS[5].peerAddress, atMs: minsAgo(60 * 26), mine: true, text: '¿Te paso los planos por aquí o por correo?' },
  { id: 's4', chatId: 'group-harness-design', atMs: minsAgo(60 * 24 * 11), file: { name: 'planos-finales.zip', bytes: 1_288_490_189 } },
  { id: 's5', chatId: FIXTURE_CHATS[2].peerAddress, atMs: minsAgo(60 * 24 * 20), mine: true, file: { name: 'planos-planta-baja.pdf', bytes: 3_250_586 } },
  { id: 's6', chatId: FIXTURE_CHATS[0].peerAddress, atMs: minsAgo(30), text: 'Te mando el documento esta tarde' },
  { id: 's7', chatId: FIXTURE_CHATS[3].peerAddress, atMs: minsAgo(60 * 26), text: 'Hi, is this the right address?', lastLine: true },
];

/**
 * Stories for the stories row (design 040, /chat?e2e=chatlist&state=stories): times relative to the
 * page load, so none is past its 24 hours. María's is marked seen by the harness.
 */
export const FIXTURE_STORIES = [
  { id: 'story-harness-ana-1', authorAddress: '0x1111111111111111111111111111111111111111', contentUrl: 'Primer día en la obra nueva', mediaType: 'text', minutesAgo: 30 },
  { id: 'story-harness-jonas-1', authorAddress: '0x2222222222222222222222222222222222222222', contentUrl: 'Berlin', mediaType: 'text', minutesAgo: 120 },
  { id: 'story-harness-long-1', authorAddress: '0x5555555555555555555555555555555555555555', contentUrl: 'Test', mediaType: 'text', minutesAgo: 200 },
  { id: 'story-harness-maria-1', authorAddress: '0x4444444444444444444444444444444444444444', contentUrl: 'Gracias', mediaType: 'text', minutesAgo: 600 },
] as const;
export const FIXTURE_SEEN_STORIES = ['story-harness-maria-1'];

/**
 * Design 083 (/chat?e2e=conversation&state=devices): the other person added a device five minutes
 * ago, between two of the fixture messages. The time is relative to the page load.
 */
export const fixtureDeviceChange = () => ({ at: Date.now() - 5 * 60_000, added: 1, removed: 0 });
