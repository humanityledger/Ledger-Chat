/**
 * Makes the server key that opens document readings (lib/document/seal-key.ts).
 *
 *   npx tsx scripts/document/new-seal-key.ts <last day, YYYY-MM-DD> <new file for the private half>
 *
 * The private half goes to a new file that only you can read, never to the screen: copy it to DOCUMENT_SEAL_KEY in
 * Railway and delete the file. The public half is printed, for deployments/document-seal-keys.json.
 */
import { createECDH, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { readSealKey } from '../../lib/document/seal-key';

async function main() {
  const [expires, file] = process.argv.slice(2);
  const days = (Date.parse(expires ?? '') - Date.now()) / 86_400_000;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expires ?? '') || !file || !(days > 0 && days <= 100)) {
    console.error('npx tsx scripts/document/new-seal-key.ts <last day, YYYY-MM-DD, at most 100 days ahead> <new file>');
    process.exit(2);
  }
  const ec = createECDH('prime256v1');
  ec.generateKeys();
  const d = ec.getPrivateKey();
  const secret = Buffer.concat([Buffer.alloc(32 - d.length), d, randomBytes(32)]); // Node drops leading zeros
  const value = `v1.${expires}.${secret.toString('base64url')}`;
  const key = await readSealKey(value, new Date());
  if (!key) throw new Error('The new key does not read back.');
  writeFileSync(file, value + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ id: key.id, pub: Buffer.from(key.pub).toString('base64url'), expires }, null, 2));
}
void main();
