#!/usr/bin/env node
/**
 * scripts/closure/verify-evidence.mjs — B8 gate: the closure criteria K1–K12
 * (docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md §4) checked against the evidence files.
 *
 *   node scripts/closure/verify-evidence.mjs                 reads docs/evidence/simultaneity/*.json
 *   node scripts/closure/verify-evidence.mjs --dir <dir>     another folder (tests use fixtures)
 *   --json                                                   machine-readable result
 *
 * Each criterion is PASS, FAIL or PENDING (no evidence yet). Exit 0 only when every criterion is
 * PASS, no file is unrecognised or unreadable, and no file looks like it holds an id, an address
 * or an amount: that is the condition to write the final declaration (§7 of the plan). Templates
 * in templates/ and anything in superseded/ are not read. Measured durations must be > 0, so a
 * template copied without measuring never passes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { budget } from '../load-tests/budget.mjs';
import { semverGte, MIN_RELEASE } from '../xmtp/check-sdk.mjs';
import { fileURLToPath } from 'node:url';

export const LIMITS = {
  chatsNewDeviceMs: 8_000,
  contactsNewDeviceMs: 8_000,
  messageOneWayP50Ms: 2_000,
  messageOneWayP95Ms: 3_000,
  manualMessageMaxS: 3,
  historyS: 120,
  minDevicePairs: 2,
  minProbePings: 20,
  loadTabs: 40_000,
  pollPerVisibleTab: 0.2,
  livePerVisibleTab: 0.06,
  cpuMaxPct: 70,
  pgPoolMaxPct: 80,
  redisCpuMaxPct: 50,
  fallbackS: 70,
  fullWithin8sShare: 0.95,
  historyFailedShare: 0.05,
  eventsFallbackShare: 0.02,
  productionDays: 7,
};

/** What evidence must never contain (README "Reglas"): hex addresses or ids, id or amount fields. */
export const PRIVACY_PATTERN = /0x[0-9a-f]{6,}|"(inboxId|installationId|address|amount|balance|txHash|nullifier)"\s*:/i;

export function loadEvidence(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      try { return { file: f, raw, data: JSON.parse(raw) }; }
      catch { return { file: f, raw, data: { kind: 'unreadable' } }; }
    });
}

const result = (id, title, status, detail) => ({ id, title, status, detail });
const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** A measured duration: a finite number above zero (0 is what an unfilled template says). */
const pos = (v) => n(v) !== null && v > 0;

export function evaluate(items, opts = {}) {
  const L = LIMITS;
  const of = (kind) => items.filter((i) => i.data?.kind === kind);
  const sdk = of('hl-sdk-evidence');
  const b4 = of('hl-sync-evidence').filter((i) => i.data.role === 'new');
  const az = of('hl-aztec-evidence');
  const k6 = of('k6-summary').filter((i) => !i.data.smoke);
  const status = items.filter((i) => i.data?.sync?.counts && i.data?.measuredAt);
  const out = [];
  const pairs = new Set(b4.map((i) => i.data.pair));
  const every = (list, pred) => list.length > 0 && list.every(pred);
  const failing = (list, pred) => list.filter((i) => !pred(i.data)).map((i) => i.file);

  // K1 SDK gate (B3). Evidence v2 from `check-sdk.mjs --release --out …`: everything the app calls,
  // native history, unchanged enum numbers, and package.json + package-lock pinned to the installed
  // version (≥ 7.0.0). v1 files (no lockfile check) are not accepted.
  const k1Title = 'SDK de XMTP con todo lo que la app usa y el historial nativo';
  const sdkProblems = (d) => {
    const p = [];
    if (d.v !== 2 || !d.lock) return ['evidencia v1: regenerar con check-sdk.mjs --release --out'];
    if (d.installed !== true) p.push('SDK no instalado');
    if (d.ok !== true) p.push(`faltan: ${[...(d.missing ?? []), ...(d.enumMismatch ?? [])].join(', ') || 'funciones'}`);
    if (d.nativeReady !== true) p.push('sin historial nativo');
    if (!semverGte(d.version, MIN_RELEASE)) p.push(`versión ${d.version} < ${MIN_RELEASE}`);
    if (d.lock.exact !== true || d.lock.matches !== true) p.push('package.json / package-lock no fijan la versión instalada');
    if (d.releaseReady !== true) p.push('releaseReady no es true');
    return p;
  };
  if (!sdk.length) out.push(result('K1', k1Title, 'PENDING', 'falta b3-sdk.json'));
  else {
    const bad = sdk.map((i) => [i.file, sdkProblems(i.data)]).filter(([, p]) => p.length);
    out.push(result('K1', k1Title, bad.length ? 'FAIL' : 'PASS', bad.length ? bad.map(([f, p]) => `${f}: ${p.join('; ')}`).join(' | ') : sdk.map((i) => `${i.data.version} (wasm-bindings ${i.data.lock.wasmBindings ?? '?'})`).join(', ')));
  }

  // K2–K7 two devices (B4)
  const enoughPairs = pairs.size >= L.minDevicePairs;
  const b4Pending = (id, title) => out.push(result(id, title, 'PENDING', b4.length ? `${pairs.size}/${L.minDevicePairs} pares de dispositivos` : 'falta b4-*.json'));
  const b4Check = (id, title, pred, detail) => {
    if (!b4.length) return b4Pending(id, title);
    const bad = failing(b4, pred);
    if (bad.length) return out.push(result(id, title, 'FAIL', `${detail}: ${bad.join(', ')}`));
    if (!enoughPairs) return b4Pending(id, title);
    out.push(result(id, title, 'PASS', `${pairs.size} pares`));
  };
  b4Check('K2', 'Todos los chats en el dispositivo nuevo < 8 s', (d) => pos(d.timings?.fullMs) && d.timings.fullMs < L.chatsNewDeviceMs && d.manual?.v2AllChats === true, 'fullMs ausente, 0 o ≥ 8000, o faltan chats');
  b4Check('K3', 'Contactos abiertos en el dispositivo nuevo < 8 s', (d) => pos(d.timings?.bootMs) && d.timings.bootMs < L.contactsNewDeviceMs, 'bootMs ausente, 0 o ≥ 8000');
  b4Check('K4', 'Mensajes entre dispositivos p50 < 2 s, p95 < 3 s', (d) => {
    const p = d.probe;
    return p && p.sent >= L.minProbePings && p.answered === p.sent && pos(p.oneWayMs?.p50) && pos(p.oneWayMs?.p95) && p.oneWayMs.p50 < L.messageOneWayP50Ms && p.oneWayMs.p95 < L.messageOneWayP95Ms
      && d.manual?.v4AllDelivered === true && pos(d.manual?.v4MaxS) && d.manual.v4MaxS < L.manualMessageMaxS && pos(d.manual?.v5ReadS) && d.manual.v5ReadS < L.manualMessageMaxS;
  }, 'sonda o medida manual fuera de umbral');
  const withHistory = b4.filter((i) => n(i.data.manual?.historyS) !== null);
  if (!withHistory.length) out.push(result('K5', 'Historial antiguo con el dispositivo antiguo en línea < 2 min', 'PENDING', 'sin medida (necesita PR-1 y el flag)'));
  else {
    const bad = failing(withHistory, (d) => pos(d.manual.historyS) && d.manual.historyS < L.historyS);
    out.push(result('K5', 'Historial antiguo con el dispositivo antiguo en línea < 2 min', bad.length ? 'FAIL' : 'PASS', bad.length ? bad.join(', ') : `${withHistory.length} medidas`));
  }
  b4Check('K6', 'Sin chats fantasma ni duplicados', (d) => d.manual?.v6NoGhost === true, 'chat reaparecido o duplicado');
  b4Check('K7', 'Recuperación: red cortada y pestaña cerrada a mitad', (d) => d.manual?.v9Recovered === true && d.manual?.v10Resumed === true, 'no se recuperó');

  // K8 Aztec on a new device (B6)
  const azKeys = ['a1SameAddress', 'a2BalanceMatches', 'a3Sent', 'a3OldSeesBalance', 'a4G7Verified', 'a5OneRejectedClearly', 'a6FeeJuiceVisible', 'a7NoAmountsOrIds'];
  if (!az.length) out.push(result('K8', 'Aztec idéntico en el dispositivo nuevo (A1–A7)', 'PENDING', 'falta b6-*.json'));
  else {
    // A1–A7 all true, the PXE time measured (> 0 s) and the run on Alpha, where the protocol is defined.
    const why = (d) => [...azKeys.filter((k) => d[k] !== true), ...(pos(d.a2PxeSyncS) ? [] : ['a2PxeSyncS']), ...(d.network === 'alpha' ? [] : [`network ${d.network ?? '-'} (debe ser alpha)`])];
    const bad = az.filter((i) => why(i.data).length);
    out.push(result('K8', 'Aztec idéntico en el dispositivo nuevo (A1–A7)', bad.length ? 'FAIL' : 'PASS', bad.length ? bad.map((i) => `${i.file}: ${why(i.data).join(', ')}`).join('; ') : `PXE ${az.map((i) => `${i.data.a2PxeSyncS} s`).join(', ')}`));
  }

  // K9 budget of the code
  const b = opts.budget ?? budget(L.loadTabs);
  const within = b.poll.perVisibleTab < L.pollPerVisibleTab && (!b.live || b.live.perVisibleTab < L.livePerVisibleTab);
  out.push(result('K9', 'Presupuesto de peticiones del código dentro del plan', within ? 'PASS' : 'FAIL', `poll ${b.poll.perVisibleTab.toFixed(3)}${b.live ? `, live ${b.live.perVisibleTab.toFixed(3)}` : ''} pet./s`));

  // K10–K11 load test (B5). Evidence v2 from chat-tabs-40k.js: the run must have completed its planned
  // duration and reached its target VUs; a v1 summary cannot show either, so it is not accepted.
  const loadCheck = (id, title, mode, extra) => {
    const runs = k6.filter((i) => i.data.mode === mode && i.data.tabs >= L.loadTabs);
    if (!runs.length) return out.push(result(id, title, 'PENDING', `falta k6 ${mode} con ${L.loadTabs} pestañas`));
    const why = (d) => {
      if (d.v !== 2 || !d.run) return 'evidencia v1: repetir con el chat-tabs-40k.js actual';
      const r = [];
      if (d.thresholdsOk !== true) r.push(`umbrales: ${(d.failedThresholds ?? []).join(', ') || 'thresholdsOk false'}`);
      if (d.run.completed !== true) r.push(`incompleta (${d.run.ranMin}/${d.run.plannedMin} min)`);
      if (d.run.reachedVus !== true) r.push(`VUs ${d.run.peakVus}/${d.run.targetVus}`);
      if (extra && !extra(d)) r.push('medidas manuales fuera de umbral o vacías');
      return r.join('; ');
    };
    const bad = runs.map((i) => [i.file, why(i.data)]).filter(([, w]) => w);
    out.push(result(id, title, bad.length ? 'FAIL' : 'PASS', bad.length ? bad.map(([f, w]) => `${f}: ${w}`).join(' | ') : runs.map((i) => i.data.at).join(', ')));
  };
  loadCheck('K10', 'Carga de 40k pestañas con sondeos', 'poll');
  loadCheck('K11', 'Carga de 40k pestañas con SSE, infraestructura y cortes', 'live', (d) => {
    const m = d.manual ?? {};
    return n(m.cpuMaxPct) !== null && m.cpuMaxPct < L.cpuMaxPct && n(m.pgPoolMaxPct) !== null && m.pgPoolMaxPct < L.pgPoolMaxPct
      && n(m.redisCpuMaxPct) !== null && m.redisCpuMaxPct < L.redisCpuMaxPct && m.memoryStable === true
      && n(m.step5FallbackS) !== null && m.step5FallbackS < L.fallbackS && m.step6Degraded === true;
  });

  // K12 production telemetry: one saved /api/status/alpha answer (a 24 h window) per day, on
  // ≥ 7 distinct UTC days spanning ≥ 6 days, every day within the thresholds and with both flags at
  // 100 % (the answer's `rollout` block). A failing day is FAIL.
  const k12Title = 'Telemetría de producción (7 días): chats < 8 s ≥ 95 %, historial y SSE estables';
  const dayProblems = (d) => {
    const c = d.sync.counts;
    const sum = (prefix) => Object.entries(c).filter(([k]) => k.startsWith(prefix)).reduce((s2, [, v]) => s2 + (Number(v) || 0), 0);
    const full = sum('full_');
    const within = (Number(c.full_lt2s) || 0) + (Number(c.full_lt8s) || 0);
    const sent = Number(c.history_sent) || 0;
    const live = Number(c.events_live) || 0;
    const reasons = [];
    if (d.window !== undefined && d.window !== '24h') reasons.push(`ventana ${d.window}`);
    if (!d.rollout) reasons.push('sin rollout: guardar la respuesta de un despliegue con este verificador');
    else if (d.rollout.nativeHistory !== 100 || d.rollout.eventsSse !== 100) reasons.push(`flags al ${d.rollout.nativeHistory} % / ${d.rollout.eventsSse} %, no al 100 %`);
    if (!full) reasons.push('sin full_*');
    else if (within / full < L.fullWithin8sShare) reasons.push(`chats < 8 s: ${(100 * within / full).toFixed(1)} %`);
    if (sent && (Number(c.history_failed) || 0) / sent >= L.historyFailedShare) reasons.push('history_failed ≥ 5 %');
    if (live && (Number(c.events_fallback) || 0) / live >= L.eventsFallbackShare) reasons.push('events_fallback ≥ 2 %');
    return { reasons, full, within };
  };
  if (!status.length) out.push(result('K12', k12Title, 'PENDING', 'falta b8-status-*.json'));
  else {
    const days = new Map(); // UTC day → last capture of that day
    for (const i of [...status].sort((a, b2) => String(a.data.measuredAt).localeCompare(String(b2.data.measuredAt)))) {
      const day = String(i.data.measuredAt).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) days.set(day, i);
    }
    const checked = [...days.entries()].map(([day, i]) => ({ day, file: i.file, ...dayProblems(i.data) }));
    const failed = checked.filter((c) => c.reasons.length);
    const sorted = [...days.keys()].sort();
    const spanDays = sorted.length ? (Date.parse(sorted.at(-1)) - Date.parse(sorted[0])) / 86_400_000 : 0;
    const total = checked.reduce((s2, c) => s2 + c.full, 0);
    const within = checked.reduce((s2, c) => s2 + c.within, 0);
    if (failed.length) out.push(result('K12', k12Title, 'FAIL', failed.map((c) => `${c.day}: ${c.reasons.join('; ')}`).join(' | ')));
    else if (days.size < L.productionDays || spanDays < L.productionDays - 1) out.push(result('K12', k12Title, 'PENDING', `${days.size}/${L.productionDays} días (${sorted[0] ?? '-'} → ${sorted.at(-1) ?? '-'})`));
    else out.push(result('K12', k12Title, 'PASS', `${days.size} días, ${total} dispositivos nuevos, ${(100 * within / total).toFixed(1)} % < 8 s`));
  }

  const unknown = items.filter((i) => !['hl-sdk-evidence', 'hl-sync-evidence', 'hl-aztec-evidence', 'k6-summary'].includes(i.data?.kind) && !(i.data?.sync?.counts && i.data?.measuredAt)).map((i) => i.file);
  const privacyViolations = items.filter((i) => PRIVACY_PATTERN.test(i.raw ?? JSON.stringify(i.data))).map((i) => i.file);
  return {
    criteria: out,
    allPass: out.every((r) => r.status === 'PASS') && unknown.length === 0 && privacyViolations.length === 0,
    unknownFiles: unknown,
    privacyViolations,
  };
}

// Entry check that also works on Windows ("D:\\…" in argv, "file:///D:/…" in import.meta.url).
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const i = process.argv.indexOf('--dir');
  const dir = i > 0 ? process.argv[i + 1] : path.join(process.cwd(), 'docs', 'evidence', 'simultaneity');
  const r = evaluate(loadEvidence(dir));
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const c of r.criteria) console.log(`${c.status.padEnd(7)} ${c.id.padEnd(4)} ${c.title}${c.detail ? `  (${c.detail})` : ''}`);
    if (r.unknownFiles.length) console.log(`unrecognised or unreadable files (block the closure): ${r.unknownFiles.join(', ')}`);
    if (r.privacyViolations.length) console.log(`files that look like they hold ids, addresses or amounts (block the closure): ${r.privacyViolations.join(', ')}`);
    console.log(r.allPass ? 'All criteria pass: the closure declaration can be written.' : 'Not closed yet.');
  }
  process.exit(r.allPass ? 0 : 1);
}
