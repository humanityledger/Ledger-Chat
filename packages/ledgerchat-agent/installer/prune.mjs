// Run by the installer after `npm ci`: the two XMTP libraries bring a copy for every system (about 460 MB).
// Keeps the ones this computer can load. node prune.mjs <folder with node_modules>
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const xmtp = join(process.argv[2], 'node_modules', '@xmtp');
const mine = `${process.platform}-${process.arch}`;
const list = (d) => { try { return readdirSync(d); } catch { return []; } };
const bindings = join(xmtp, 'node-bindings', 'dist');
const native = join(xmtp, 'node-sdk', 'native');
for (const f of list(bindings)) if (f.endsWith('.node') && !f.includes(`.${mine}`)) rmSync(join(bindings, f));
for (const d of list(native)) if (!d.startsWith(mine)) rmSync(join(native, d), { recursive: true });
// A Linux x64 copy the package also carries at its root.
if (mine !== 'linux-x64') rmSync(join(xmtp, 'node-sdk', 'libxmtp_sdk.so'), { force: true });
