#!/usr/bin/env node
/**
 * scripts/env-inventory.mjs
 *
 * Writes .env.example from the variables the code actually reads (process.env.NAME in app/,
 * lib/, components/, hooks/, context/, config/, middleware.ts, next.config.js). Every value is
 * empty. Each entry says where it is read; the curated ones below also say what they are for.
 *
 *   node scripts/env-inventory.mjs          # rewrite .env.example
 *   node scripts/env-inventory.mjs --check  # exit 1 if .env.example is out of date
 *
 * NEXT_PUBLIC_* values are compiled into the browser bundle: they are public by definition and
 * must never hold a secret.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const DIRS = ['app', 'lib', 'components', 'hooks', 'context', 'config'];
const FILES = ['middleware.ts', 'next.config.js', 'instrumentation.ts'];
const SKIP = new Set(['node_modules', '.next', '.git', 'archive', 'legacy']);

/** Purpose of the variables an operator must get right. */
const PURPOSE = {
  NEXT_PUBLIC_G7_IVSK_POP: 'G7 v3, proof that a contact can read what is sent to their address (docs/aztec/G7_V3_IVSK_POSSESSION.md). Unset: off. "ask": the devices check it and no payment waits. "on": a payment waits for it. Off until reviewed.',
  PERSONHOOD_ID_SECRET: 'G8 Level 2 (ZKPassport): HMAC key, at least 32 random characters, for the document and person fingerprints that keep one account per person. Server only, secret. Never rotate it in place: every fingerprint would change.',
  NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN: 'Second domain, owned by the operator, for backup passkeys (docs/design/BACKUP_DOMAIN.md), such as example.org. Empty: off. Fixed at build time. Once a person has a backup passkey, never change it: their passkey works only on that domain.',
  GEOBLOCK_CHAT_ONLY_COUNTRIES: 'Countries of GEOBLOCK_RESTRICTED_COUNTRIES where the chat opens without its money: "US". Every page and API about money still answers 451 there. Empty: they stay closed.',
  ANDROID_APP_CERT_SHA256: 'Server only, public value. SHA-256 fingerprints of the certificates that sign the Android app, separated by commas: Google Play\'s (Play Console, App integrity) and the upload key\'s for testing. Shown in /.well-known/assetlinks.json (lib/android/asset-links.ts). Empty or malformed: no app is named, and the app shows a browser bar. Read at each request.',
  BACKUP_SITE: 'Server only. "on" opens the app on NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN, for an emergency (docs/design/BACKUP_DOMAIN.md). Anything else: that domain only publishes /.well-known/webauthn.',
  PERSONHOOD_REQUIRED: 'G8 Level 2: every account must pass ZKPassport (default on). off is the emergency switch that lets signed-in people into the app without it.',
  NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT: '"on" lets people chat with a passkey and no document; sending cUSDC and joining a payments beta still need ZKPassport. Works only with NEXT_PUBLIC_HUMAN_GATE=1. Off by default; fixed at build time. First change the texts listed in docs/design/CHAT_WITHOUT_DOCUMENT.md.',
  PERSONHOOD_DOMAIN: 'G8 Level 2: the one domain every ZKPassport proof is scoped to (default ledgerchat.org). Changing it gives every document a new identifier.',
  PERSONHOOD_DEV_MODE: 'G8 Level 2: on accepts ZKPassport mock proofs, and only when NODE_ENV is not production.',
  NEXT_PUBLIC_OXIDE: 'Oxide in the private wallet (lib/aztec/oxide/flag.ts). "on" allows it for everyone and "pilot" for OXIDE_PILOT_ACCOUNTS only; both need oxide.stage past evaluating and oxide.pins verified on chain in deployments/aztec-mainnet.json. Off by default; fixed at build time. The operator decides (BN-H5).',
  OXIDE_PILOT_ACCOUNTS: 'Server only. Ethereum addresses of the accounts that see Oxide while NEXT_PUBLIC_OXIDE is "pilot", separated by commas, at most 10 (lib/aztec/oxide/pilot.ts). Empty or malformed: nobody. Read at each request.',
  NEXT_PUBLIC_BN254_BANNER: 'Landing banner about the BN254 warning (components/landing/site/Bn254Banner.tsx). Only "on" shows it; anything else keeps it off. Fixed at build time: redeploy after changing it. The operator decides (BN-H6).',
  AZTEC_MIN_CLIENT_BUILD: 'Server only. Oldest build of the app that may start new private value (lib/aztec/value-mode.ts, build floor). Empty: no floor. "current": every tab older than the running build must reload before a new payment, shield or agreement; claims, refunds and withdrawals keep working without a reload. A UTC time such as 2026-12-10T12:00:00Z also works. Anything else pauses new value. Read at every new value action.',
  HL_BUILD_EPOCH: 'Set by next.config.js at each build (ms since the epoch) and inlined as NEXT_PUBLIC_BUILD_EPOCH. Never set it: a fixed value makes every later build look old to AZTEC_MIN_CLIENT_BUILD.',
  HL_BUILD_ID: 'Leave it empty. Only scripts/repro/rebuild.mjs sets it, to build a published release again and compare it.',
  NEXT_PUBLIC_BUILD_EPOCH: 'Set by next.config.js from HL_BUILD_EPOCH. Never set it.',
  PQ_SIGNIN: 'Server only. A second, post-quantum signature to sign in (lib/auth/signInKeyServer.ts, docs/ADR/009). Empty: off. "register" remembers the key of each account that sends one and refuses nobody; "require" refuses an account that has a key and does not use it. Back to empty lets everybody in with the classical signature.',
  PERSONHOOD_CHIP: 'Server only. Documents checked by us instead of ZKPassport (lib/document/config.ts, docs/ADR/008-documento-propio.md). Empty: off, the routes answer 404. "shadow" checks and counts and grants nothing; "recheck" is for accounts already verified; "on" also opens new accounts, without comparing a face: not before decision D2.',
  PERSONHOOD_CHIP_LEGACY: 'Server only. "on" also takes documents signed with RSA-2048 or 256-bit curves (decision D3). Anything else refuses them.',
  PERSONHOOD_ZKPASSPORT_NEW: 'Server only. "off" closes ZKPassport to people who are not verified yet (decision D6); who already is keeps going in. Empty: open, as today.',
  DOCUMENT_SEAL_KEY: 'Secret. Opens the document readings the app seals (lib/document/seal-key.ts). Made with scripts/document/new-seal-key.ts; replace it every three months. Empty: no document is read.',
  PERSONHOOD_DAILY_NEW_MAX: 'Most new people who may verify with ZKPassport per UTC day (lib/personhood/new-count.ts). Empty: no limit. 0 pauses new verifications during an incident (BN254 warning, 6 Dec 2026); people already verified always pass.',
  NEXT_PUBLIC_AZTEC_NETWORK: 'Aztec network of this build: "alpha" (Aztec Alpha, Ethereum mainnet, real funds) or empty for the test network. Read at build time.',
  NEXT_PUBLIC_AZTEC_ALPHA_ENABLED: 'Must be "true" together with NEXT_PUBLIC_AZTEC_NETWORK=alpha, or the wallet refuses a node that settles on Ethereum mainnet.',
  NEXT_PUBLIC_AZTEC_L1_CHAIN_ID: 'L1 chain the build expects (1 on Alpha). Checked against the node.',
  NEXT_PUBLIC_AZTEC_NODE_URL: 'Aztec node JSON-RPC. Defaults to the pinned public node of the network.',
  NEXT_PUBLIC_AZTEC_EXPLORER: 'Explorer base URL for transaction links. No default on Alpha.',
  NEXT_PUBLIC_AZTEC_TOKENS: 'Private tokens the wallet lists. Must match deployments/aztec-mainnet.json (scripts/aztec/check-alpha-config.mjs).',
  NEXT_PUBLIC_HL_PORTAL: 'HLPortal on Ethereum (docs/PORTAL.md). Empty: the portal is not deployed and the wallet says so.',
  NEXT_PUBLIC_HL_RECEIVER_FACTORY: 'HLReceiverFactory on Ethereum (docs/RECEIVER_ADDRESSES.md). Empty with the portal.',
  NEXT_PUBLIC_HL_RECEIVER_IMPLEMENTATION: 'HLReceiver implementation, as factory.implementation() returns it.',
  NEXT_PUBLIC_HL_PORTAL_L1_CHAIN_ID: 'Chain of the portal: 1 (Ethereum) or 11155111 (Sepolia).',
  NEXT_PUBLIC_HL_PORTAL_ASSETS: 'JSON list of portal assets: [{"symbol","l1","l2","decimals"}], each L1 token bound to its PortalToken on Aztec.',
  NEXT_PUBLIC_HL_PORTAL_TOKEN_ARTIFACT: 'Path, served by the app, of the compiled PortalToken artifact (/....json).',
  NEXT_PUBLIC_HL_PORTAL_DEPLOY_BLOCK: 'First Ethereum block to scan for portal deposits (the portal deployment block).',
  NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS: 'Per-token caps for payments and agreements on Alpha, in base units. A token without a cap is refused.',
  NEXT_PUBLIC_E2E_HARNESS: 'Test builds only: "1" serves /chat?e2e=settings for the WebKit Settings test. Never set in production.',
  NEXT_PUBLIC_XMTP_SELF_HOSTED: 'XMTP network of this build: "true" uses our own backend (docs/xmtp/SELF_HOSTED_MIGRATION.md); empty stays on the XMTP Labs network. The two networks do not interoperate.',
  NEXT_PUBLIC_XMTP_BACKEND_URL: 'Origin of our own XMTP backend (https). Read only with NEXT_PUBLIC_XMTP_SELF_HOSTED=true.',
  NEXT_PUBLIC_XMTP_BACKEND_ID: 'The name our XMTP backend gives itself ([server] identifier). Empty: org.ledgerchat.xmtp, production. A build for the test backend sets org.ledgerchat.xmtp.staging.',
  XMTP_BACKEND_JWT_PRIVATE_JWK: 'Secret. ES256 private JWK with a kid, signing 10-minute credentials for our XMTP backend (lib/xmtp/backend-token.ts). Empty: /api/xmtp/token answers 503.',
  NAMES_LOG_KEY: 'Secret, 32 bytes in hex (scripts/transparency/new-key.mjs). Signs the log of names (docs/security/NAME_TRANSPARENCY.md). Empty: names are answered without a proof, as before.',
  NEXT_PUBLIC_NAMES_LOG_KEY: 'Public half of NAMES_LOG_KEY, part of the app. With it, a username without a valid proof opens nothing: set it only after the server has its half. Empty: not checked.',
  XMTP_BACKEND_SUB_PEPPER: 'Secret, 32+ bytes. Keeps the wallet out of XMTP backend credentials (the subject is an HMAC of it).',
  NEXT_PUBLIC_STATUS_NOTICE: 'Optional one-line notice under the landing navigation (an incident, a payments pause). Empty: no strip.',
  ALPHA_INVITE_PEPPER: 'Server secret (at least 32 characters) for the HMAC of closed alpha invitation codes. Empty: /api/alpha/redeem answers 503.',
  ALPHA_ADMINS: 'Comma-separated Ethereum addresses allowed to create invitations with scripts/alpha/invites.mjs (OD-4: The operator only).',
  NEXT_PUBLIC_AZTEC_L1_FROM_BLOCK: 'L1 block where Fee Juice claim recovery starts scanning.',
  XMTP_BACKEND_CI_PUBLIC_JWK: 'Public ES256 JWK (kid hl-ci-…) of the key GitHub CI signs STAGING XMTP credentials with (scripts/xmtp/new-ci-key.mjs). Published only at /api/xmtp/jwks/staging, never at /api/xmtp/jwks. Not a secret.',
  NEXT_PUBLIC_ZK_MODE: 'disabled | testnet | mainnet | demo. "demo" runs local simulations and is refused in production and on Alpha.',
  NEXT_PUBLIC_AGENT_CHAT: 'Ledger Chat Agent: Claude on the phone with each person\'s own Anthropic key (docs/design/AGENT_ON_PHONE.md). "1": everyone. "pilot": only AGENT_PILOT_ACCOUNTS see it in the app, though /agent/chat opens for anyone with its address. Anything else: off, and that page is a 404. Fixed at build time: redeploy after changing it.',
  OPS_JOBS: 'Server only. The jobs that run by themselves (lib/ops/schedule.ts): the watch every 5 minutes and the cleaning every 6 hours. Empty: they run, and the cleaning only counts what it would delete. "on": it deletes what has ended (lib/ops/retention.ts); first restore a copy (docs/runbooks/backup.md). "off": no job runs.',
  OPS_ALERT_WALLETS: 'Server only. Accounts of Ledger Chat, by address and separated by commas, that get a notification when something is wrong (lib/ops/watch.ts). They need notifications on in that account.',
  OPS_DB_ALERT_GB: 'Server only. The watch tells the operator when the database is bigger than this many gigabytes (lib/ops/room.ts). Put it at 75 % of the disk. Empty: its size is not watched.',
  HUMAN_GATE_REVIEW: 'Secret. Server only. The code with which whoever reviews the Android app in a store skips the moving light: its last day, at most 120 days ahead, and 16 characters or more, as 2027-04-15:the-code. Empty, malformed or past: there is no code (docs/play/README.md §4).',
  OPS_ALERT_EMAIL: 'Server only. An email address that gets the same alerts. Needs RESEND_API_KEY.',
  AGENT_PILOT_ACCOUNTS: 'Server only. Ethereum addresses of the accounts that see Ledger Chat Agent while NEXT_PUBLIC_AGENT_CHAT is "pilot", separated by commas, at most 10 (app/api/agents/pilot). Empty or malformed: nobody. Read at each request.',
  NEXT_PUBLIC_PQ_DM: '1 lets people turn on the post-quantum layer (X-Wing) in a private chat (lib/xmtp/pq-bridge.ts). Empty or anything else: off; layer messages are still hidden when read.',
  AZTEC_VALUE_MODE: '"exits-only" stops new value without a deploy (read at every value action). Empty or "open": normal.',
  AZTEC_NODE_RELAY: '"off" disables the server relay to the Aztec node.',
  AZTEC_NODE_RELAY_UPSTREAMS: 'Comma-separated Aztec node URLs for the server relay.',
  DATABASE_URL: 'PostgreSQL connection string (pooled). Secret.',
  DATABASE_URL_UNPOOLED: 'Direct PostgreSQL connection for migrations. Secret.',
  REDIS_URL: 'Redis connection string (rate limits, presence). Secret.',
  JWT_SECRET: 'Session signing secret. Secret; required in production.',
  JWT_EDDSA_PUBLIC_JWK: 'EdDSA public key (JWK) for session verification.',
  NEXT_PUBLIC_APP_URL: 'Public origin of the app, used for CSRF origin checks and links.',
  CLOUDFLARE_TURN_KEY_ID: 'Cloudflare TURN key ID for calls across networks. Secret.',
  CLOUDFLARE_TURN_API_TOKEN: 'Cloudflare TURN API token. Secret.',
  ALCHEMY_API_KEY: 'SERVER ONLY — never use NEXT_PUBLIC_ prefix. Read through lib/server/provider-keys.ts. Alchemy RPC key (server-side balance, gas and token reads).',
  PIMLICO_API_KEY: 'SERVER ONLY — never use NEXT_PUBLIC_ prefix. Read through lib/server/provider-keys.ts. Pimlico bundler key (server-side account abstraction).',
  COINGECKO_KEY: 'SERVER ONLY — never use NEXT_PUBLIC_ prefix. Read through lib/server/provider-keys.ts. CoinGecko demo/pro key for prices.',
  ONEINCH_API_KEY: 'SERVER ONLY — never use NEXT_PUBLIC_ prefix. Read through lib/server/provider-keys.ts. 1inch API key.',
  NEWS_API_KEY: 'SERVER ONLY — never use NEXT_PUBLIC_ prefix. Read through lib/server/provider-keys.ts. News API key (NEWSDATA_API_KEY takes precedence).',
};

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name) && !/\.(test|spec)\./.test(name)) out.push(full);
  }
  return out;
}

const files = [...DIRS.flatMap((d) => walk(join(ROOT, d))), ...FILES.map((f) => join(ROOT, f)).filter(existsSync)];
const uses = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)|providerKey\('([A-Z][A-Z0-9_]*)'\)/g)) {
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    const name = m[1] || m[2];
    if (!uses.has(name)) uses.set(name, new Set());
    uses.get(name).add(rel);
  }
}
for (const k of ['NODE_ENV', 'NEXT_RUNTIME', 'NEXT_PHASE', 'CI', 'VERCEL', 'VERCEL_ENV', 'PORT', 'HOSTNAME']) uses.delete(k);

const names = [...uses.keys()].sort();
const isPublic = (n) => n.startsWith('NEXT_PUBLIC_');
const secretLike = (n) => /(SECRET|PRIVATE|PASSWORD|TOKEN|_KEY$|_KEY_|DSN|DATABASE_URL|REDIS_URL|MNEMONIC|SEED)/.test(n);

function entry(n) {
  const where = [...uses.get(n)].sort();
  const lines = [];
  if (PURPOSE[n]) lines.push(`# ${PURPOSE[n]}`);
  else if (!isPublic(n) && secretLike(n)) lines.push('# Secret. Server only.');
  lines.push(`# Read in: ${where.slice(0, 3).join(', ')}${where.length > 3 ? ` (+${where.length - 3} more)` : ''}`);
  lines.push(`${n}=`);
  return lines.join('\n');
}

const header = `# .env.example: generated by scripts/env-inventory.mjs from the variables the code reads.
# Do not edit by hand; run \`node scripts/env-inventory.mjs\`. All values are empty on purpose.
#
# NEXT_PUBLIC_* variables are compiled into the browser bundle and are PUBLIC. Never put a
# secret in one. Server variables marked "Secret" are set only in the hosting provider.
`;
const out =
  header +
  '\n# ─── Aztec and private payments (operator-critical) ─────────────────────────\n\n' +
  names.filter((n) => /AZTEC|ZK_MODE/.test(n)).map(entry).join('\n\n') +
  '\n\n# ─── Public (browser) ───────────────────────────────────────────────────────\n\n' +
  names.filter((n) => isPublic(n) && !/AZTEC|ZK_MODE/.test(n)).map(entry).join('\n\n') +
  '\n\n# ─── Server only ────────────────────────────────────────────────────────────\n\n' +
  names.filter((n) => !isPublic(n) && !/AZTEC|ZK_MODE/.test(n)).map(entry).join('\n\n') +
  '\n';

const target = join(ROOT, '.env.example');
if (process.argv.includes('--check')) {
  const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
  if (current !== out) {
    console.error('.env.example is out of date: run node scripts/env-inventory.mjs');
    process.exit(1);
  }
  console.log(`.env.example up to date (${names.length} variables).`);
} else {
  writeFileSync(target, out);
  console.log(`.env.example written: ${names.length} variables.`);
}
