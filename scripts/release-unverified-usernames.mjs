#!/usr/bin/env node
/**
 * scripts/release-unverified-usernames.mjs (29 Nov 2026)
 *
 * Ledger Chat now requires ZKPassport (one person, one account). This frees the @usernames held by
 * accounts that never verified, so verified people can take them. Verified accounts keep theirs.
 *
 *   node scripts/release-unverified-usernames.mjs           dry run: counts and a sample, changes nothing
 *   node scripts/release-unverified-usernames.mjs --apply   frees them (cannot be undone)
 *
 * Touches only: ChatUsername rows (username + profile link of that account) and User.chatName, for
 * wallets with no PersonhoodBinding. Nothing else of any account changes: no messages, balances or keys.
 * --apply asks for NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=off in the same command. People chat without the document in production
 * since 18 Dec 2026: almost every account is unverified then, and it would take their names from people who use them.
 * Needs DATABASE_URL (run it where the app runs, e.g. `railway run node scripts/...`).
 */
import { PrismaClient } from '@prisma/client';

const apply = process.argv.includes('--apply');
// Not «is it on here»: a shell that has only DATABASE_URL knows nothing of the switch, and would free the names of everybody.
if (apply && process.env.NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT !== 'off') {
  console.error('Unverified accounts keep their usernames while people chat without a document. Nothing changed.');
  console.error('Only if production no longer lets them chat, say so with NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=off and run it again.');
  process.exit(1);
}
const prisma = new PrismaClient();

const UNVERIFIED_CHAT_USERNAMES = `
  FROM "ChatUsername" cu
  WHERE NOT EXISTS (SELECT 1 FROM "PersonhoodBinding" pb WHERE pb."wallet" = LOWER(cu."walletAddress"))`;
const UNVERIFIED_CHAT_NAMES = `
  FROM "User" u
  WHERE u."chatName" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "PersonhoodBinding" pb WHERE pb."wallet" = LOWER(u."walletAddress"))`;

async function main() {
  const [{ n: a }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS n ${UNVERIFIED_CHAT_USERNAMES}`);
  const [{ n: b }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS n ${UNVERIFIED_CHAT_NAMES}`);
  const [{ n: kept }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "ChatUsername" cu WHERE EXISTS (SELECT 1 FROM "PersonhoodBinding" pb WHERE pb."wallet" = LOWER(cu."walletAddress"))`);
  const sample = await prisma.$queryRawUnsafe(`SELECT cu."username" ${UNVERIFIED_CHAT_USERNAMES} ORDER BY cu."createdAt" LIMIT 10`);

  console.log(`Usernames of unverified accounts (ChatUsername): ${a}`);
  console.log(`Legacy usernames of unverified accounts (User.chatName): ${b}`);
  console.log(`Usernames kept (verified accounts): ${kept}`);
  if (sample.length) console.log(`Sample to free: ${sample.map((r) => '@' + r.username).join(', ')}`);

  if (!apply) {
    console.log('\nDry run: nothing changed. Run again with --apply to free them.');
    return;
  }
  const freed = await prisma.$transaction([
    prisma.$executeRawUnsafe(`DELETE FROM "ChatUsername" cu WHERE NOT EXISTS (SELECT 1 FROM "PersonhoodBinding" pb WHERE pb."wallet" = LOWER(cu."walletAddress"))`),
    prisma.$executeRawUnsafe(`UPDATE "User" u SET "chatName" = NULL WHERE u."chatName" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "PersonhoodBinding" pb WHERE pb."wallet" = LOWER(u."walletAddress"))`),
  ]);
  console.log(`\nFreed: ${freed[0]} usernames and ${freed[1]} legacy usernames.`);
}

main()
  .catch((e) => { console.error(String(e?.message || e)); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
