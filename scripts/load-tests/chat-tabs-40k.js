/**
 * k6 load scenario: 40,000 open Ledger Chat tabs (phase 4, 2 Dec 2026, docs/ops/LOAD_TEST_40K.md).
 *
 * One virtual user is one signed-in tab. It asks Ledger Chat's own server exactly what the real tab
 * asks, on the same timers (CONFIG below; test/unit/scale/load-test-spec.test.ts keeps CONFIG equal
 * to the code). Messages, payments and calls are not here: they go over XMTP and Aztec, never
 * through this server.
 *
 *   MODE=poll  the polling budget of docs/SCALABILITY_PLAN.md §6 (event stream off)
 *   MODE=live  phase 3: one /api/chat/events stream per tab plus the safety-net polls of §7
 *
 * Staging only, with test accounts. Never production, never real people's sessions.
 *
 *   k6 run -e BASE_URL=https://staging.example -e SESSIONS_FILE=./sessions.json -e MODE=live \
 *          -e TABS=40000 scripts/load-tests/chat-tabs-40k.js
 *   SMOKE=1 runs 4 tabs for 1 minute. HOLD=30m sets the sustained stage. SUMMARY_FILE=<path> writes the
 *   evidence JSON (docs/evidence/simultaneity/templates/b5-load.json) for scripts/closure/verify-evidence.mjs.
 *   COMMIT=<sha> records the deployed commit in it. Run scripts/load-tests/preflight.mjs first: it prints
 *   this exact command for the step (B5, docs/ops/LOAD_TEST_40K.md §3–§4).
 *
 * The evidence (v2) says whether the run completed its planned duration, reached its target VUs and
 * sent traffic of every kind; a run stopped early or with empty metrics never counts as a pass.
 *
 * sessions.json: ["<hl_session value>", ...], one per test account (more accounts = more realistic
 * Redis fan-out; at least TABS / 4). Several tabs may share an account, like phone + PC.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Rate, Trend } from 'k6/metrics';

export const CONFIG = {
  presenceMs: 25000,
  hiddenShare: 0.3,
  poll: { devkeyVisibleMs: 30000, devkeyHiddenMs: 120000, settingsMs: 30000, contactsMs: 60000, inboxMs: 60000, welcomeMs: 20000, welcomeHiddenMs: 60000 },
  live: { devkeyMs: 300000, settingsMs: 600000, contactsMs: 600000, inboxMs: 600000, welcomeMs: 300000, rotateMs: 600000 },
};

const BASE = (__ENV.BASE_URL || '').replace(/\/+$/, '');
const MODE = __ENV.MODE || 'poll';
const TABS = Number(__ENV.TABS || 40000);
const SMOKE = __ENV.SMOKE === '1';
const HOLD = __ENV.HOLD || '30m';

/** Same function as in scripts/load-tests/preflight.mjs (a test keeps them identical). */
function isProductionTarget(url) {
  const host = (String(url).match(/^https?:\/\/([^/:?#]+)/i) || [])[1];
  if (!host) return false;
  const h = host.toLowerCase();
  if (h === 'ledgerchat.org' || h.endsWith('.ledgerchat.org')) return !/(^|[.-])(staging|stg|preview|loadtest)([.-]|$)/.test(h.slice(0, -'ledgerchat.org'.length));
  if (h.endsWith('.up.railway.app')) return /production/.test(h);
  return false;
}

/** "90s", "5m", "1h", "1h30m" → ms. */
export function durationMs(d) {
  let ms = 0;
  const re = /(\d+(?:\.\d+)?)(ms|s|m|h)/g;
  let m;
  while ((m = re.exec(String(d)))) ms += Number(m[1]) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[m[2]];
  return ms;
}

// Guard rails (init stage: k6 stops before sending anything).
if (!BASE) throw new Error('BASE_URL is required (staging only)');
if (isProductionTarget(BASE)) throw new Error('refusing to load-test production');
if (MODE !== 'poll' && MODE !== 'live') throw new Error(`MODE must be poll or live, got ${MODE}`);
if (!Number.isInteger(TABS) || TABS < 1) throw new Error(`TABS must be a positive integer, got ${__ENV.TABS}`);

const sessions = new SharedArray('sessions', () => {
  const f = __ENV.SESSIONS_FILE;
  if (!f) return [];
  const list = JSON.parse(open(f));
  return Array.isArray(list) ? list.filter((s) => typeof s === 'string' && s.length > 0) : [];
});

const streamOpened = new Rate('hl_stream_opened');
const streamRejected = new Rate('hl_stream_rejected');
const pollLatency = new Trend('hl_poll_ms', true);

const ramp = (n) => (SMOKE ? [{ duration: '1m', target: 4 }] : [
  { duration: '5m', target: Math.round(n * 0.1) },
  { duration: '10m', target: Math.round(n * 0.25) },
  { duration: '10m', target: Math.round(n * 0.5) },
  { duration: '15m', target: n },
  { duration: HOLD, target: n }, // hold
  { duration: '5m', target: 0 },
]);

export const options = {
  scenarios: Object.assign(
    { tabs: { executor: 'ramping-vus', exec: 'tab', startVUs: 0, stages: ramp(TABS), gracefulRampDown: '30s' } },
    MODE === 'live' ? { streams: { executor: 'ramping-vus', exec: 'stream', startVUs: 0, stages: ramp(TABS), gracefulRampDown: '30s' } } : {},
  ),
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // Pass criteria (docs/ops/LOAD_TEST_40K.md §6) and one abort: 5 % errors for 2 minutes stops the run
    // so staging is not hammered while broken.
    http_req_failed: [{ threshold: 'rate<0.005' }, { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '2m' }],
    'http_req_duration{kind:poll}': ['p(95)<300', 'p(99)<1000'],
    'http_req_duration{kind:presence}': ['p(95)<200', 'p(99)<800'],
    'http_req_duration{endpoint:devkey}': ['p(95)<300'],
    'http_req_duration{endpoint:settings}': ['p(95)<300'],
    'http_req_duration{endpoint:contacts}': ['p(95)<300'],
    'http_req_duration{endpoint:inbox}': ['p(95)<300'],
    'http_req_duration{endpoint:welcome}': ['p(95)<300'],
    // Empty metrics must not pass: every kind of traffic has to have happened.
    'http_reqs{kind:poll}': ['count>0'],
    ...(MODE === 'live' ? { 'http_reqs{kind:stream}': ['count>0'] } : { 'http_reqs{kind:presence}': ['count>0'] }),
    ...(MODE === 'live' ? { hl_stream_opened: ['rate>0.995'], hl_stream_rejected: ['rate<0.01'] } : {}),
  },
};

/** Planned length of the run (ramp + hold + ramp-down) and the VUs it must reach. */
const PLANNED_MS = ramp(TABS).reduce((s, st) => s + durationMs(st.duration), 0);
const TARGET_VUS = (SMOKE ? 4 : TABS) * (MODE === 'live' ? 2 : 1);

function cookie() {
  if (!sessions.length) throw new Error('SESSIONS_FILE with test-account sessions is required');
  return `hl_session=${sessions[(__VU - 1) % sessions.length]}`;
}

// Per-VU state (each VU has its own copy): when each timer is next due.
let due = null;
const hidden = () => (__VU % 100) < CONFIG.hiddenShare * 100;

function periods() {
  const p = CONFIG.poll;
  if (MODE === 'live') {
    const l = CONFIG.live;
    return { devkey: l.devkeyMs, settings: l.settingsMs, contacts: l.contactsMs, inbox: l.inboxMs, welcome: l.welcomeMs, presence: hidden() ? 0 : CONFIG.presenceMs };
  }
  return hidden()
    ? { devkey: p.devkeyHiddenMs, settings: p.settingsMs, contacts: 0, inbox: 0, welcome: p.welcomeHiddenMs, presence: 0 }
    : { devkey: p.devkeyVisibleMs, settings: p.settingsMs, contacts: p.contactsMs, inbox: p.inboxMs, welcome: p.welcomeMs, presence: CONFIG.presenceMs };
}

const ROUTES = {
  devkey: ['GET', '/api/auth/device-key/pending'],
  settings: ['GET', '/api/chat/settings'],
  contacts: ['GET', '/api/chat/contacts/request?direction=incoming'],
  inbox: ['GET', '/api/notifications/inbox'],
  welcome: ['GET', '/api/chat/communities/welcome-queue'],
  presence: ['POST', '/api/chat/presence'],
};

export function tab() {
  const per = periods();
  const now = Date.now();
  if (!due) {
    // Opening the tab asks everything once, spread over the first seconds like real page loads.
    due = {};
    for (const k of Object.keys(per)) due[k] = now + Math.random() * 5000;
  }
  const headers = { Cookie: cookie(), 'Content-Type': 'application/json' };
  for (const k of Object.keys(per)) {
    if (!per[k] || now < due[k]) continue;
    const [method, path] = ROUTES[k];
    const tags = { kind: k === 'presence' ? 'presence' : 'poll', endpoint: k };
    const res = method === 'GET'
      ? http.get(`${BASE}${path}`, { headers, tags })
      : http.post(`${BASE}${path}`, JSON.stringify({ state: 'active' }), { headers, tags });
    pollLatency.add(res.timings.duration, tags);
    check(res, { [`${k} 2xx`]: (r) => r.status >= 200 && r.status < 300 });
    due[k] = now + per[k] * (0.95 + Math.random() * 0.1);
  }
  sleep(1);
}

export function stream() {
  // Holds one stream open until the server rotates it (≈10 min), then reconnects, like the tab.
  const res = http.get(`${BASE}/api/chat/events`, {
    headers: { Cookie: cookie(), Accept: 'text/event-stream' },
    timeout: `${Math.round((CONFIG.live.rotateMs * 1.3) / 1000)}s`,
    responseType: 'none',
    tags: { kind: 'stream' },
  });
  streamRejected.add(res.status === 503);
  streamOpened.add(res.status === 200);
  if (res.status !== 200) sleep(15); // the client's first reconnect delay
}

const pick = (data, name, stat) => {
  const m = data.metrics[name];
  return m && m.values && m.values[stat] !== undefined ? Math.round(m.values[stat] * 1000) / 1000 : null;
};

/** Evidence for scripts/closure/verify-evidence.mjs (no session values, no ids). */
export function handleSummary(data) {
  const failedThresholds = [];
  for (const [name, m] of Object.entries(data.metrics)) {
    for (const [t, r] of Object.entries(m.thresholds || {})) if (!r.ok) failedThresholds.push(`${name} ${t}`);
  }
  const ranMs = (data.state && data.state.testRunDurationMs) || 0;
  const vusMax = pick(data, 'vus_max', 'max'); // allocated: equals the target even if the run stopped early
  const vusPeak = pick(data, 'vus', 'max');    // active: what the run really reached
  const out = {
    kind: 'k6-summary',
    v: 2,
    at: new Date().toISOString(),
    mode: MODE,
    tabs: SMOKE ? 4 : TABS,
    smoke: SMOKE,
    thresholdsOk: failedThresholds.length === 0,
    failedThresholds,
    run: {
      plannedMin: Math.round(PLANNED_MS / 6000) / 10,
      ranMin: Math.round(ranMs / 6000) / 10,
      // Stopped early (abortOnFail, Ctrl+C, generator lost): not a complete run.
      completed: ranMs >= PLANNED_MS * 0.98,
      targetVus: TARGET_VUS,
      peakVus: vusPeak,
      reachedVus: vusPeak !== null && vusPeak >= TARGET_VUS * 0.98,
    },
    metrics: {
      httpReqFailedRate: pick(data, 'http_req_failed', 'rate'),
      pollP95Ms: pick(data, 'http_req_duration{kind:poll}', 'p(95)'),
      pollP99Ms: pick(data, 'http_req_duration{kind:poll}', 'p(99)'),
      presenceP95Ms: pick(data, 'http_req_duration{kind:presence}', 'p(95)'),
      presenceP99Ms: pick(data, 'http_req_duration{kind:presence}', 'p(99)'),
      streamOpenedRate: pick(data, 'hl_stream_opened', 'rate'),
      streamRejectedRate: pick(data, 'hl_stream_rejected', 'rate'),
      vusMax,
      requests: pick(data, 'http_reqs', 'count'),
    },
    // Filled in by hand from the dashboards (LOAD_TEST_40K.md §5–§6). null = not measured yet.
    manual: MODE === 'live'
      ? { cpuMaxPct: null, pgPoolMaxPct: null, redisCpuMaxPct: null, memoryStable: null, step5FallbackS: null, step6Degraded: null, commit: __ENV.COMMIT || null }
      : { cpuMaxPct: null, pgPoolMaxPct: null, redisCpuMaxPct: null, commit: __ENV.COMMIT || null },
  };
  const file = __ENV.SUMMARY_FILE || `k6-chat-tabs-${MODE}.json`;
  return { [file]: JSON.stringify(out, null, 2), stdout: `${JSON.stringify(out)}\n` };
}
