// `ledgerchat-agent link`: this computer shows a QR and a short code, you approve on your phone, and the
// key arrives by itself. Nothing is copied by hand. The other side is Ledger Chat's lib/agents/pairing.ts.
//
// The request is signed with the agent's own key, and the answer comes sealed for a one-time key that
// never leaves this process, so neither the code nor anything stored on the server is enough to take it.
// Whoever approves becomes the account this computer obeys. Someone who saw the code could approve it first
// with their own account, so nothing is saved until you confirm, here, that the account shown is yours.
import { createDecipheriv, createECDH, hkdfSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createKey, loadKey } from './keystore.js';
import { ethAddress, personalSign } from './labs-transport.js';
import { qrText } from './qr.js';
import { readSettings, writeSettings } from './settings.js';

export class LinkError extends Error {}

const T = {
  en: {
    show: (code, url) => `Scan this with your phone's camera, or in Ledger Chat open Settings → Ledger Chat Agent and type:\n\n        ${code}\n\n(${url})\nIt works for 10 minutes. Waiting for you to approve…`,
    ok: (name, file) => `\nLinked: ${name}. Saved in ${file}`,
    mine: (o) => `\nApproved by the Ledger Chat account ${o}\nIs that yours? Your phone shows the same ending. It will be able to give this agent tasks. [y/N]: `,
    notMine: 'Nothing was saved. If you did not approve it, someone else saw the code: run "ledgerchat-agent link" again where nobody can see the screen.',
    denied: 'You refused it in Ledger Chat. Nothing was linked.', expired: 'The code expired. Run "ledgerchat-agent link" again.',
  },
  es: {
    show: (code, url) => `Escanéalo con la cámara del móvil, o en Ledger Chat abre Ajustes → Ledger Chat Agent y escribe:\n\n        ${code}\n\n(${url})\nVale durante 10 minutos. Esperando a que lo apruebes…`,
    ok: (name, file) => `\nVinculado: ${name}. Guardado en ${file}`,
    mine: (o) => `\nAprobado por la cuenta de Ledger Chat ${o}\n¿Es la tuya? El móvil muestra el mismo final. Podrá darle tareas a este agente. [s/N]: `,
    notMine: 'No se ha guardado nada. Si no lo has aprobado tú, otra persona ha visto el código: ejecuta otra vez "ledgerchat-agent link" donde nadie vea la pantalla.',
    denied: 'Lo has rechazado en Ledger Chat. No se ha vinculado nada.', expired: 'El código ha caducado. Ejecuta otra vez "ledgerchat-agent link".',
  },
  ro: {
    show: (code, url) => `Scanează cu camera telefonului sau, în Ledger Chat, deschide Setări → Ledger Chat Agent și scrie:\n\n        ${code}\n\n(${url})\nEste valabil 10 minute. Aștept să aprobi…`,
    ok: (name, file) => `\nConectat: ${name}. Salvat în ${file}`,
    mine: (o) => `\nAprobat de contul Ledger Chat ${o}\nEste al tău? Telefonul arată același final. Va putea da sarcini acestui agent. [d/N]: `,
    notMine: 'Nu s-a salvat nimic. Dacă nu ai aprobat tu, altcineva a văzut codul: rulează din nou "ledgerchat-agent link" unde nimeni nu vede ecranul.',
    denied: 'Ai refuzat în Ledger Chat. Nu s-a conectat nimic.', expired: 'Codul a expirat. Rulează din nou "ledgerchat-agent link".',
  },
};

/** The same rule as Ledger Chat (lib/agents/keys.ts normalizeAgentName): what is signed is what is shown. */
export const cleanName = (v, fallback) => String(v ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40).trim() || fallback;

export const statement = ({ address, name, computer, pub }) =>
  `Ledger Chat: link this agent\nAddress: ${address.toLowerCase()}\nName: ${name}\nComputer: ${computer}\nKey: ${pub}`;

export function openSealed(ecdh, id, { epk, iv, ct }) {
  const key = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(Buffer.from(epk, 'base64url')), id, 'ledgerchat-agent/link/v1', 32));
  const all = Buffer.from(ct, 'base64url');
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  d.setAAD(Buffer.from(id));
  d.setAuthTag(all.subarray(-16));
  return JSON.parse(Buffer.concat([d.update(all.subarray(0, -16)), d.final()]).toString('utf8'));
}

const WHY = {
  RATE_LIMITED: 'Too many attempts from this connection. Wait ten minutes and try again.',
  NOT_CONFIGURED: 'Agents are not switched on for this Ledger Chat server yet.',
  UNAVAILABLE: 'Ledger Chat could not start the link right now. Try again in a minute.',
};

export async function runLink({
  home, keyFile, appUrl, agentName, computer, language = 'en', print = console.log, ask, expectedOwner,
  fetchImpl = (u, i) => fetch(u, i), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, everyMs = 3_000,
}) {
  const t = T[language] ?? T.en;
  if (!existsSync(keyFile)) createKey(keyFile);
  const keyBytes = loadKey(keyFile);
  const address = ethAddress(keyBytes);
  const name = cleanName(agentName, 'Agent');
  const machine = cleanName(computer, 'Computer');
  const ecdh = createECDH('prime256v1');
  const pub = ecdh.generateKeys().toString('base64url');
  const sig = `0x${Buffer.from(personalSign(keyBytes, statement({ address, name, computer: machine, pub }))).toString('hex')}`;

  const post = async (path, body) => {
    const res = await fetchImpl(`${appUrl}/api/agents/pair/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(15_000) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  let started;
  try { started = await post('start', { address, name, computer: machine, pub, sig }); } catch (e) { throw new LinkError(`Ledger Chat did not answer at ${appUrl} (${e?.cause?.code ?? e?.message ?? e}). Check the internet connection.`); }
  if (started.status === 404) throw new LinkError(`${appUrl} does not know this command yet. Use "ledgerchat-agent setup" instead.`);
  const { id, secret, code, expiresIn } = started.body ?? {};
  if (started.status !== 201 || !/^[0-9A-Z]{8}$/.test(code ?? '') || typeof id !== 'string' || typeof secret !== 'string') throw new LinkError(WHY[started.body?.error] ?? `Ledger Chat refused the request (${started.status} ${started.body?.error ?? 'no reason given'}).`);

  const shown = `${code.slice(0, 4)}-${code.slice(4)}`;
  const url = `${appUrl}/agent#${code}`;
  const qr = qrText(url);
  if (qr) print(`\n${qr}\n`);
  print(t.show(shown, url));

  const until = now() + Math.min(Number(expiresIn) || 600, 600) * 1000;
  while (now() < until) {
    await sleep(everyMs);
    let r;
    try { r = await post('poll', { id, secret }); } catch { continue; } // a dropped connection: the code is still good
    if (r.status === 429 || r.status >= 500) continue;
    if (r.status === 410) break;
    if (r.body?.status === 'denied') throw new LinkError(t.denied);
    if (r.body?.status !== 'approved') continue;
    const { agentKey, owner } = openSealed(ecdh, id, r.body);
    if (!/^lca_[A-Za-z0-9_-]{43}$/.test(agentKey) || !/^0x[0-9a-f]{40}$/.test(owner)) throw new LinkError('Ledger Chat answered with something that is not an agent key.');
    let old = {};
    try { old = readSettings(home) ?? {}; } catch { /* damaged: written again */ }
    // Known already (linked before, or named on the command line): it must be that one. Otherwise, ask.
    const known = String(expectedOwner || old.owner || '').toLowerCase();
    const yours = known === owner || (!expectedOwner && ask ? /^(y|s|d|1)/i.test(String(await ask(t.mine(owner))).trim()) : false);
    if (!yours) throw new LinkError(t.notMine);
    const file = writeSettings(home, { maxPerHour: 200, ...old, owner, agentKey, agentName: name, ...(language !== 'en' ? { language } : {}) });
    print(t.ok(name, file));
    return { owner, agentName: name, file };
  }
  throw new LinkError(t.expired);
}

/** How to add it to an MCP client. No secret in it: `serve` reads what `link` saved. */
export function clientHelp(client, launcher = 'ledgerchat-agent') {
  const json = JSON.stringify({ mcpServers: { ledgerchat: { command: launcher, args: ['serve'] } } }, null, 2);
  if (client === 'claude-code') return 'Run this once:\n\n  claude mcp add --scope user ledgerchat -- ' + (/\s/.test(launcher) ? `"${launcher}"` : launcher) + ' serve';
  return `Add this to your MCP client's configuration file and restart it:\n\n${json}\n\nOn Windows, if the client does not find it, use "command": "cmd" and "args": ["/c", ${JSON.stringify(launcher)}, "serve"].`;
}
