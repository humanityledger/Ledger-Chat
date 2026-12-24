#!/usr/bin/env node
/**
 * scripts/ops/expiries.mjs: what ends on a date and takes the app with it. The domain, the certificate, and the DNS records that keep
 * our mail out of spam. Reads public data only. Run once a week by .github/workflows/expiries.yml; by hand:
 *
 *   node scripts/ops/expiries.mjs ledgerchat.org
 *
 * Exit 1 when something ends in less than 30 days or cannot be read twice, so scheduled-failures.yml opens an issue. The mail records
 * only warn: which ones are right depends on the provider.
 */
import { resolveTxt } from 'node:dns/promises';
import { connect } from 'node:tls';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DAYS = 30;
export const daysLeft = (date, now = Date.now()) => Math.floor((new Date(date).getTime() - now) / 86_400_000);
/** RDAP (RFC 9083): the date the registration ends, or null. */
export const domainEnds = (rdap) => rdap?.events?.find((e) => e.eventAction === 'expiration')?.eventDate ?? null;
export function verdict(name, date, now = Date.now()) {
  const d = date ? daysLeft(date, now) : NaN;
  if (!Number.isFinite(d)) return { ok: false, line: `${name}: the date could not be read` };
  return { ok: d >= DAYS, line: `${name}: ${d} days left (${new Date(date).toISOString().slice(0, 10)})` };
}
/** What is missing among SPF, DKIM (Resend signs with the selector "resend") and DMARC. */
export function mailGaps({ root, dkim, dmarc }) {
  const has = (rows, re) => (rows ?? []).some((r) => re.test(Array.isArray(r) ? r.join('') : r));
  return [has(root, /^v=spf1/i) ? '' : 'SPF', has(dkim, /p=[A-Za-z0-9+/]{40,}/) ? '' : 'DKIM', has(dmarc, /^v=DMARC1/i) ? '' : 'DMARC'].filter(Boolean);
}

const twice = async (f) => { try { return await f(); } catch { await new Promise((r) => setTimeout(r, 5000)); return f().catch(() => null); } };
const certificate = (host) => new Promise((ok, bad) => {
  const s = connect({ host, port: 443, servername: host, timeout: 15_000 }, () => { ok(s.getPeerCertificate().valid_to); s.end(); });
  s.on('error', bad); s.on('timeout', () => s.destroy(new Error('timeout')));
});
const rdap = async (domain) => domainEnds(await (await fetch(`https://rdap.org/domain/${domain}`, { signal: AbortSignal.timeout(20_000) })).json());

async function main(domain) {
  const out = [verdict('domain', await twice(() => rdap(domain))), verdict('certificate', await twice(() => certificate(domain)))];
  const txt = (name) => resolveTxt(name).catch(() => []);
  const send = await txt(`send.${domain}`); const root = [...(await txt(domain)), ...send];
  const gaps = mailGaps({ root, dkim: await txt(`resend._domainkey.${domain}`), dmarc: await txt(`_dmarc.${domain}`) });
  for (const v of out) console.log(`${v.ok ? 'ok  ' : 'FAIL'} ${v.line}`);
  console.log(gaps.length ? `::warning::Mail from ${domain} may land in spam. Not found: ${gaps.join(', ')}` : 'ok   mail: SPF, DKIM and DMARC are published');
  process.exit(out.every((v) => v.ok) ? 0 : 1);
}
let direct = false; try { direct = realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url)); } catch { /* imported */ }
if (direct) await main(process.argv[2] ?? 'ledgerchat.org');
