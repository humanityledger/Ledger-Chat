import { startLab } from './lab/browser.mjs';
const lab = await startLab(); const say = (...a) => console.log(...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)));
const state = (p) => p.run(async () => { const f = await lab.files().catch((e) => ({ files: String(e) })); return { files: f.files, bytes: f.bytes, est: await navigator.storage.estimate().catch(() => null) }; });
const tryOpen = async (p, n) => { const t = Date.now(); const r = await p.open().then((o) => 'ok ' + o.installation.slice(0, 6), (e) => String(e.message).match(/Failed to run[^\n]*|database[^\n]*|Error[^\n]*/)?.[0]?.slice(0, 160)); say(n, r, `${Date.now() - t} ms`, await lab.browser ? '' : ''); return r; };
try {
  say('== varias a la vez, sin cerrar ninguna'); const kept = [];
  for (let i = 0; i < 8; i++) { const p = await lab.person(); const r = await tryOpen(p, `persona ${i}`); if (!r.startsWith('ok')) { say('  estado', await state(p)); await p.reload(); say('  recargada', await tryOpen(p, '  otra vez')); } kept.push(p); }
  for (const p of kept) await p.leave().catch(() => {});
  say('== de una en una, cerrando cada una');
  for (let i = 0; i < 12; i++) { const p = await lab.person(); const r = await tryOpen(p, `sola ${i}`); if (!r.startsWith('ok')) { say('  estado', await state(p)); await p.reload(); await tryOpen(p, '  otra vez'); } await p.leave(); }
  say('== esperando 1 s antes de abrir');
  for (let i = 0; i < 12; i++) { const p = await lab.person(); await new Promise((r) => setTimeout(r, 1000)); await tryOpen(p, `con espera ${i}`); await p.leave(); }
} catch (e) { say('ERROR', String(e.stack).slice(0, 600)); } finally { await lab.stop(); }
process.exit(0);
