#!/usr/bin/env node
/**
 * scripts/ops/smoke.mjs: is what has just been deployed well? Asks public pages and reads the answer: it writes nothing, signs
 * in nobody and sends no data. Run by .github/workflows/post-deploy.yml after each deploy, and by hand:
 *
 *   node scripts/ops/smoke.mjs https://ledgerchat.org [commit]
 *
 * From a country where the app is closed (the runners of GitHub are in one) the pages say so instead of opening; that is
 * right, and it is told apart from a page that is broken. The pages Google Play asks for are the exception: they open everywhere
 * (lib/security/geoPolicy.ts), and closed is a failure. Google takes down an app whose child safety, account deletion or privacy
 * page does not load, and without assetlinks.json the Android app shows the browser's bar.
 */
const [base = 'https://ledgerchat.org', commit = ''] = process.argv.slice(2); const origin = new URL(base).origin;
const results = []; const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };
const get = async (path, headers = {}) => {
  for (let n = 0; ; n++) {
    try { const t = Date.now(); const r = await fetch(origin + path, { headers: { 'user-agent': 'ledgerchat-smoke/1 (+https://ledgerchat.org)', ...headers }, redirect: 'manual', signal: AbortSignal.timeout(20_000) }); return { status: r.status, headers: r.headers, text: await r.text(), ms: Date.now() - t }; } catch (e) { if (n >= 2) return { status: 0, headers: new Headers(), text: String(e?.name ?? e), ms: 0 }; await new Promise((ok) => setTimeout(ok, 3_000)); }
  }
};

const health = await get('/api/health?strict=1'); let body = {}; try { body = JSON.parse(health.text); } catch { /* said below */ }
check('health', health.status === 200 && body.ok === true, `${health.status} ${(body.degraded ?? []).join(', ')}`.trim());
if (commit) check('version', String(body.version?.commit ?? '').startsWith(commit.slice(0, 12)), `serves ${body.version?.commit ?? 'unknown'}, expected ${commit.slice(0, 12)}`);
const alpha = await get('/api/status/alpha'); let state = {}; try { state = JSON.parse(alpha.text); } catch { /* said below */ }
check('status', alpha.status === 200 && Array.isArray(state.alerts), String(alpha.status));

const CLOSED = [451, 403];
for (const lang of ['en', 'es', 'de', 'ru', 'zh']) {
  const r = await get('/connect', { 'accept-language': lang });
  if (CLOSED.includes(r.status)) { check(`/connect ${lang}`, r.text.length > 200, `closed in this country (${r.status}), with its page`); continue; }
  check(`/connect ${lang}`, r.status === 200 && r.text.includes('Ledger Chat') && new RegExp(`<html[^>]*lang="${lang}`).test(r.text), `${r.status} in ${r.ms} ms`);
  const file = /\/i18n\/[a-z]{2}\.[0-9a-f]{16}\.js/.exec(r.text)?.[0];
  if (lang === 'en') continue;
  const f = file ? await get(file) : null; check(`texts ${lang}`, f?.status === 200 && f.text.startsWith('self.__HL_I18N=') && f.text.length > 100_000, file ? `${f.status}, ${Math.round(f.text.length / 1000)} KB` : 'the page names no file');
}
const home = await get('/');
for (const [name, want] of [['strict-transport-security', /max-age=\d{7,}/], ['content-security-policy', /default-src/], ['x-content-type-options', /nosniff/]]) check(name, want.test(home.headers.get(name) ?? ''), home.headers.get(name) ? '' : 'missing');
for (const [path, words] of [['/child-safety', 'Child safety'], ['/account/delete', 'Delete'], ['/docs/privacy', 'Privacy']]) {
  const r = await get(path, { 'accept-language': 'en' }); check(`Google Play ${path}`, r.status === 200 && r.text.includes(words), String(r.status));
}
const links = await get('/.well-known/assetlinks.json'); let named = null; try { named = JSON.parse(links.text); } catch { /* said below */ }
check('Google Play assetlinks', links.status === 200 && Array.isArray(named), named?.length ? `names ${named[0]?.target?.package_name}` : `${links.status}, names no app yet`);
const failed = results.filter((x) => !x).length; console.log(`${results.length - failed} of ${results.length} well`); process.exit(failed ? 1 : 0);
