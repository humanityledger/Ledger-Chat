#!/usr/bin/env node
/**
 * scripts/aztec/vendor-oxide.mjs — copies into vendor/oxide the part of Oxide's official client that a
 * transfer needs, and the OxideToken artifact.
 *
 *   node scripts/aztec/vendor-oxide.mjs <path to a zkmoney-public checkout>
 *   node scripts/aztec/vendor-oxide.mjs --check          # no checkout: the files equal VENDORED.json
 *
 * Source: github.com/aztec-labs-eng/zkmoney-public at COMMIT. Each file is copied as it is, with two
 * mechanical changes: import paths point inside vendor/oxide, and the cuts listed in CUTS (refunds,
 * withdrawals and the parts we have our own code for) are removed. vendor/oxide/VENDORED.json records the
 * upstream path and SHA-256 of every file, and the SHA-256 of what we keep. Running it again on the same
 * commit must change nothing.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const COMMIT = 'd3b7ea0';
const OUT = 'vendor/oxide';
const ARTIFACT_OUT = 'lib/aztec/artifacts/oxide-token-6.0.0.json';
const SRC = 'vendor/oxide/yarn-project';

const FILES = {
  'oxide-client': ['archive_ref', 'capsules', 'chain_data_source', 'errors', 'node_read_memo', 'produce_tx_effects_hints', 'signer_registration', 'token_operations_collector', 'token_registration', 'types'],
  'oxide-lib': ['da_extractors', 'hash', 'oxide_constants.gen', 'token_immutables', 'tx_effect_hint', 'types'],
  'oxide-lib-tee': ['account_address', 'content_hash', 'da_extractors', 'deposit_message_hashing', 'grumpkin_schnorr_signature', 'hash', 'migration_signature', 'oxide_constants.gen', 'recipient_commitment', 'tx_effect_hint', 'types'],
};

/** What is removed, and why. `from` must occur exactly once; everything up to and including `to` goes, and `put` takes its place. */
const CUTS = {
  'oxide-client/capsules': [
    { why: 'withdrawals are not offered', from: "import { type WithdrawalRecoveryData, chunkRecoveryData }", to: "withdrawal_recovery_data.js';\n" },
    { why: 'withdrawals are not offered', from: 'const RECOVERY_CHUNKS_CAPSULE_SLOT', to: ';\n' },
    { why: 'withdrawals are not offered', from: "/**\n * Builds the capsules of the recovery chunks", to: 'new Capsule(contractAddress, baseSlot.add(new Fr(1 + i)), element)),\n  ];\n}\n\n' },
  ],
  'oxide-client/token_registration': [
    { why: 'we never publish the token', from: "import { BatchCall, Contract } from", to: "contracts';\n", put: "import { Contract } from '@aztec-labs/aztec.js/contracts';\n" },
    { why: 'Ethereum side: the values are pinned instead', from: "import type { OxidePortalContract }", to: "l1-contracts';\n" },
    { why: 'Ethereum side: the values are pinned instead', from: "import { erc20Abi } from 'viem';", to: '\n\n' },
    { why: 'we never publish the token', from: '/**\n * Publishes the token\'s instance, and its class', to: '  return token;\n}\n\n' },
    { why: 'Ethereum side: the values are pinned instead', from: '/** Reads the immutables of the token that `portal` binds', to: 'decimals, maxNoteAmount };\n}\n\n' },
  ],
  'oxide-client/types': [
    { why: 'Ethereum side, not used by a transfer', from: "import type { AztecAddress }", to: "addresses';\n" },
    { why: 'Ethereum side, not used by a transfer', from: "import type { OxidePortalContract }", to: "l1-contracts';\n" },
    { why: 'Ethereum side, not used by a transfer', from: "import type { ChainDataSource }", to: "chain_data_source.js';\n" },
    { why: 'Ethereum side, not used by a transfer', from: "/**\n * Per-submission context shared by the L1 finalize helpers.", to: '  l2Token: AztecAddress;\n}\n\n' },
  ],
  'oxide-lib-tee/types': [
    { why: 'our own sealing: lib/aztec/oxide/hpke.ts', from: "import { P256PublicKey } from './encryption.js';", to: '\n' },
    { why: 'our own sealing: lib/aztec/oxide/hpke.ts', from: "export { P256PublicKey } from './encryption.js';", to: '\n\n' },
    { why: 'our own enclave handle: lib/aztec/oxide/enclave.ts', from: '/** The keys of one enclave. */', to: '  readonly encryptionPublicKey: P256PublicKey;\n}\n\n' },
  ],
};

const sha = (b) => createHash('sha256').update(b).digest('hex');
/** A Windows checkout may turn LF into CRLF: the hash is of the LF text. */
const shaText = (p) => sha(Buffer.from(readFileSync(p).toString('utf8').replace(/\r\n/g, '\n'), 'utf8'));
const count = (s, x) => s.split(x).length - 1;

function rewriteImports(text, pkg) {
  return text.replace(/(from\s+')([^']+)(')/g, (_, a, spec, c) => {
    if (spec.startsWith('@oxide/')) {
      const [, target, ...rest] = spec.split('/');
      const file = rest.join('/').replace(/\.js$/, '');
      if (!FILES[target]?.includes(file)) throw new Error(`${pkg} imports ${spec}, which is not vendored`);
      return `${a}../${target}/${file}${c}`;
    }
    return spec.startsWith('./') ? `${a}${spec.replace(/\.js$/, '')}${c}` : `${a}${spec}${c}`;
  });
}

function applyCuts(key, text) {
  for (const cut of CUTS[key] ?? []) {
    if (count(text, cut.from) !== 1) throw new Error(`${key}: "${cut.from.slice(0, 50)}" occurs ${count(text, cut.from)} times`);
    const i = text.indexOf(cut.from);
    const j = text.indexOf(cut.to, i);
    if (j < 0) throw new Error(`${key}: the end of "${cut.from.slice(0, 50)}" was not found`);
    text = text.slice(0, i) + (cut.put ?? '') + text.slice(j + cut.to.length);
  }
  return text;
}

function listed(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listed(p) : [p];
  });
}

function check() {
  const rec = JSON.parse(readFileSync(join(OUT, 'VENDORED.json'), 'utf8'));
  const bad = rec.files.filter((f) => !existsSync(f.path) || shaText(f.path) !== f.sha256).map((f) => f.path);
  const known = new Set([...rec.files.map((f) => f.path), `${OUT}/VENDORED.json`, `${OUT}/README.md`]);
  const extra = listed(OUT).map((p) => p.split('\\').join('/')).filter((p) => !known.has(p));
  if (bad.length || extra.length) {
    console.error(`vendor/oxide does not match VENDORED.json. Changed: ${bad.join(', ') || 'none'}. Not recorded: ${extra.join(', ') || 'none'}.`);
    process.exit(1);
  }
  console.log(`vendor/oxide matches VENDORED.json (${rec.files.length} files, zkmoney-public ${rec.commit}).`);
}

function vendor(root) {
  const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (!head.startsWith(COMMIT)) throw new Error(`The checkout is at ${head.slice(0, 7)}, expected ${COMMIT}.`);
  const files = [];
  const put = (path, data, from) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    files.push({ path, sha256: sha(readFileSync(path)), ...from });
  };
  for (const [pkg, names] of Object.entries(FILES)) {
    for (const n of names) {
      const upstream = `${SRC}/${pkg}/src/${n}.ts`;
      const raw = readFileSync(join(root, upstream));
      const key = `${pkg}/${n}`;
      const body = rewriteImports(applyCuts(key, raw.toString('utf8')), key);
      const cuts = (CUTS[key] ?? []).map((c) => c.why);
      put(`${OUT}/${key}.ts`, `// Vendored from aztec-labs-eng/zkmoney-public ${COMMIT}: ${upstream}. Do not edit: scripts/aztec/vendor-oxide.mjs.\n${body}`, {
        upstream, upstreamSha256: sha(raw), changes: ['import paths', ...new Set(cuts)],
      });
    }
  }
  for (const f of ['LICENSE', 'NOTICE']) put(`${OUT}/${f}`, readFileSync(join(root, f)), { upstream: f, upstreamSha256: sha(readFileSync(join(root, f))), changes: [] });

  // The contract artifact: the published file without its debugging data. Bytecode and ABI are untouched, so
  // the class id is the published one (test/unit/aztec/oxide/token.test.ts recomputes it).
  const pinned = JSON.parse(readFileSync(join(root, 'vendor/oxide/noir-projects/pinned-noir-artifacts.json'), 'utf8'))['oxide_token_contract/oxide_token_contract-OxideToken.json'];
  const tgz = join(root, 'vendor/oxide/noir-projects/pinned-noir-artifacts.tar.gz');
  const raw = execFileSync('tar', ['-xzOf', tgz, './oxide_token_contract/oxide_token_contract-OxideToken.json'], { maxBuffer: 64 * 1024 * 1024, cwd: tmpdir() });
  if (sha(raw) !== pinned.sha256) throw new Error('The artifact does not match the hash that zkmoney-public pins.');
  const art = JSON.parse(raw.toString('utf8'));
  art.file_map = {};
  for (const fn of art.functions) if ('debug_symbols' in fn) fn.debug_symbols = '';
  put(ARTIFACT_OUT, JSON.stringify(art), {
    upstream: 'vendor/oxide/noir-projects/pinned-noir-artifacts.tar.gz › oxide_token_contract-OxideToken.json', upstreamSha256: pinned.sha256, classId: pinned.classId, changes: ['debugging data removed'],
  });
  writeFileSync(join(OUT, 'VENDORED.json'), JSON.stringify({ repository: 'https://github.com/aztec-labs-eng/zkmoney-public', commit: head, files }, null, 2) + '\n');
  console.log(`${files.length} files written from ${relative('.', root) || root} at ${head.slice(0, 7)}.`);
}

const arg = process.argv[2];
if (arg === '--check') check();
else if (arg) vendor(arg);
else {
  console.error('Usage: node scripts/aztec/vendor-oxide.mjs <zkmoney-public checkout> | --check');
  process.exit(2);
}
