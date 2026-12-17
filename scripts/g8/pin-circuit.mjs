#!/usr/bin/env node
/**
 * Pins the compiled G8 admission circuit (B7 of docs/plan/PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md).
 *
 * Reads circuits/g8_admission/target/g8_admission.json (compiled by nargo of the Aztec 6.0.0
 * toolchain in the "G8 admission circuit" workflow), computes its UltraHonk verification key with
 * @aztec-foundation/bb.js (the same package lib/g8/verifier.ts verifies with) and writes
 * lib/g8/circuit-pin.json. Run in CI only: the sandbox has no nargo.
 *
 *   node scripts/g8/pin-circuit.mjs           # write lib/g8/circuit-pin.json
 *   node scripts/g8/pin-circuit.mjs --check   # exit 1 if the committed pin does not match the artifact
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const ARTIFACT = 'circuits/g8_admission/target/g8_admission.json';
const PIN = 'lib/g8/circuit-pin.json';
const check = process.argv.includes('--check');

const raw = fs.readFileSync(ARTIFACT);
const artifact = JSON.parse(raw.toString('utf8'));
if (typeof artifact.bytecode !== 'string' || !artifact.bytecode) throw new Error('artifact has no bytecode');
const artifactSha256 = crypto.createHash('sha256').update(raw).digest('hex');
const bytecodeSha256 = crypto.createHash('sha256').update(artifact.bytecode).digest('hex');

// The package does not export ./package.json, so its version is read from the file itself.
const bbVersion = JSON.parse(fs.readFileSync('node_modules/@aztec-foundation/bb.js/package.json', 'utf8')).version;
const { Barretenberg, UltraHonkBackend } = await import('@aztec-foundation/bb.js');
const api = await Barretenberg.new({ threads: 2 });
let vk;
try {
  vk = await new UltraHonkBackend(artifact.bytecode, api).getVerificationKey();
} finally {
  await api.destroy();
}
const pin = {
  $comment: 'Written by scripts/g8/pin-circuit.mjs in CI from the nargo build of circuits/g8_admission. Do not edit by hand.',
  artifactSha256,
  bytecodeSha256,
  noirVersion: String(artifact.noir_version ?? ''),
  bbJs: `@aztec-foundation/bb.js@${bbVersion}`,
  vkHex: Buffer.from(vk).toString('hex'),
};

if (check) {
  const cur = fs.existsSync(PIN) ? JSON.parse(fs.readFileSync(PIN, 'utf8')) : null;
  // The VK is what verification depends on; the artifact hash can differ across compiler builds
  // that emit the same circuit, so it is reported but not required to match.
  const same = cur && cur.vkHex === pin.vkHex && cur.bytecodeSha256 === pin.bytecodeSha256;
  console.log(same ? 'G8 pin matches the compiled circuit.' : 'G8 pin is missing or stale: run node scripts/g8/pin-circuit.mjs in CI.');
  if (cur && cur.artifactSha256 !== pin.artifactSha256) console.log(`(artifact sha256 differs: ${cur.artifactSha256} vs ${pin.artifactSha256})`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(PIN, JSON.stringify(pin, null, 2) + '\n');
console.log(`Pinned G8: artifact ${artifactSha256.slice(0, 16)}…, VK ${pin.vkHex.length / 2} bytes, ${pin.bbJs}.`);
