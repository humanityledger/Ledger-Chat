#!/usr/bin/env node
/**
 * The API surface, read from the code: one row per route and method (audit prompt, track G-A).
 *
 *   node scripts/audit/surface.mjs            prints the table that docs/audit/AUDITORIA_TOTAL/SUPERFICIE.md keeps
 *   node scripts/audit/surface.mjs --json     the same rows as JSON
 *
 * It reads text, it runs nothing: a cell is a lead for a person, not a verdict. What each route really does
 * without a session is proved by test/unit/security/route-perimeter.test.ts. "own" limit means a limiter in
 * the route itself; every /api request also has the edge limit in middleware.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const IDENTITY = [
  ['requireOperator', /\brequireOperator\(/], ['requireAdmin', /\brequireAdmin\(/], ['requireWallet', /\brequireWallet\(/],
  ['getVerifiedCaller', /\bgetVerifiedCaller\(/], ['resolveVerifiedCaller', /\bresolveVerifiedCaller\(/], ['callerSession', /\bcallerSession\(/],
  ['validateSecureRequest', /\bvalidateSecureRequest\(/], ['getSession', /\bget(?:Server)?Session\(/], ['verifyJWT', /\bverifyJWT\(/],
  ['signature', /createHmac|constructEvent|verifyWebhookSignature|timingSafeEqual/],
];
const LIMIT = /\b(?:checkRateLimit|withRateLimit|signInLimited|rateLimit\w*|enforce\w*Limit|\w*[lL]imited)\s*\(/;
const WRITE = /\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\(\s*\{|\$executeRaw/;

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === 'route.ts' ? [path.join(dir, e.name)] : []));

export function rowsFor(file, src) {
  const route = '/' + path.dirname(file).split(path.sep).join('/').replace(/^app\//, '');
  const parts = src.split(/(?=^export (?:async )?(?:function|const) (?:GET|POST|PUT|PATCH|DELETE)\b)/m).filter((p) => /^export (?:async )?(?:function|const) (?:GET|POST|PUT|PATCH|DELETE)\b/.test(p));
  return parts.map((body) => {
    const method = /^export (?:async )?(?:function|const) (\w+)/.exec(body)[1];
    const identity = IDENTITY.filter(([, re]) => re.test(src)).map(([n]) => n);
    // 410 and nothing else: the route is retired but its file is still here.
    const gone = /410/.test(src) && !WRITE.test(body) && !/await req|readJson|prisma/.test(body);
    return {
      route, method, gone, identity,
      ownLimit: LIMIT.test(src),
      writes: WRITE.test(body),
      anyPrisma: (body.match(/\(prisma as any\)/g) ?? []).length,
      outbound: /\bfetch\(/.test(body),
      leaksError: /(?:error|message|details?|reason)\s*:\s*(?:err|error|e)\??\.(?:message|stack)|\$\{(?:err|error|e)\.message\}/.test(body.replace(/(?:console|logger)\.\w+\([^;]*;/g, '')),
    };
  }).filter((r) => METHODS.includes(r.method));
}

export function surface(root = '.') {
  return walk(path.join(root, 'app/api')).sort().flatMap((f) => rowsFor(path.relative(root, f), readFileSync(f, 'utf8')));
}

/** Rows a person should look at first, with the reason. */
export const leads = (rows) => rows.filter((r) => !r.gone).flatMap((r) => [
  r.method === 'GET' && r.writes && 'GET que escribe',
  r.method !== 'GET' && !r.ownLimit && 'sin límite propio',
  r.leaksError && 'devuelve el texto del error',
  !r.identity.length && r.method !== 'GET' && 'escritura sin extractor de identidad',
].filter(Boolean).map((why) => ({ key: `${r.method} ${r.route}`, why })));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = surface();
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    const why = new Map();
    for (const l of leads(rows)) why.set(l.key, [...(why.get(l.key) ?? []), l.why]);
    console.log('| Ruta | Método | Identidad | Límite propio | Escribe | `prisma as any` | Red | Pista |\n|---|---|---|---|---|---|---|---|');
    for (const r of rows) console.log(`| \`${r.route}\` | ${r.method} | ${r.gone ? '410' : r.identity.join(', ') || 'ninguna'} | ${r.gone ? '' : r.ownLimit ? 'sí' : 'no'} | ${r.writes ? 'sí' : ''} | ${r.anyPrisma || ''} | ${r.outbound ? 'sí' : ''} | ${(why.get(`${r.method} ${r.route}`) ?? []).join('; ')} |`);
  }
}
