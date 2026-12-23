#!/usr/bin/env node
/**
 * Protected surfaces (13 Dec 2026, operator's decision): the private wallet, with all its motion,
 * and the gold verified-person ID card stay exactly as they are while the 300 designs are integrated
 * (docs/design/INTEGRATION_MAP.md, "Zonas protegidas").
 *
 *   node scripts/design/protected-surfaces.mjs          prints the current hashes
 *   node scripts/design/protected-surfaces.mjs --write  records them in test/unit/design/protected-surfaces.json
 *
 * Only write after the operator asks for a change to one of these files.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const PROTECTED_DIRS = ['components/zk/wallet'];
export const PROTECTED_FILES = [
  // Private wallet
  'components/zk/ZkWalletPanel.tsx',
  'components/zk/WalletCreation.tsx',
  'components/zk/walletCreationSteps.ts',
  'components/zk/PrivateWalletStatus.tsx',
  // Gold verified-person ID card
  'components/personhood/IdentityCard.tsx',
  'components/personhood/IdentityCard.module.css',
  'components/personhood/IdentityWelcome.tsx',
  'components/personhood/IdentityWelcome.module.css',
  'components/personhood/GoldTick.tsx',
  'components/chat/profile/HumanIdCard.tsx',
  'components/chat/profile/HumanIdCard.module.css',
  'components/chat/profile/BrandedQr.tsx',
];

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function protectedPaths() {
  return [...PROTECTED_DIRS.flatMap(walk), ...PROTECTED_FILES].map((p) => p.split('\\').join('/')).sort();
}

export function hashes() {
  const out = {};
  for (const p of protectedPaths()) {
    // Line endings normalised, so a Windows checkout gives the same hash.
    const text = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    out[p] = createHash('sha256').update(text).digest('hex');
  }
  return out;
}

// Run as a script (any OS path separator), not when imported by the test.
if (process.argv[1] && /protected-surfaces\.mjs$/.test(process.argv[1])) {
  const h = hashes();
  if (process.argv.includes('--write')) {
    writeFileSync('test/unit/design/protected-surfaces.json', JSON.stringify(h, null, 2) + '\n');
    console.log(`recorded ${Object.keys(h).length} protected files`);
  } else {
    console.log(JSON.stringify(h, null, 2));
  }
}
