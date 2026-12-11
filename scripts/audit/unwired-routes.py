# Lists app/api routes that no client code references (docs/audit/UNWIRED_ROUTES_2026-12-11.md).
# A route built from a variable is not caught: treat the output as a list to check, not a verdict.
import os, re, subprocess, sys
root = sys.argv[1] if len(sys.argv) > 1 else "."
os.chdir(root)
routes = []
for d, _, fs in os.walk('app/api'):
    if 'route.ts' in fs:
        routes.append(d[len('app'):])
retired = open('lib/security/retiredRoutes.ts').read()
out = subprocess.run(['git', 'grep', '-h', '-o', '-E', r"""['"`]/api/[]A-Za-z0-9_./${}[-]*""", '--', 'components', 'lib', 'app', 'hooks', 'context', 'middleware.ts', ':!app/api', ':!lib/security/retiredRoutes.ts'], capture_output=True, text=True).stdout
used = set()
for u in out.split('\n'):
    if not u: continue
    u = u[1:]
    u = re.sub(r'\$\{[^}]*\}', 'X', u).split('?')[0].rstrip('/')
    used.add(u)
# also server-to-server or route usage inside app/api counts as "backend", not UI
unwired = []
for r in sorted(routes):
    if f"'{r}'" in retired:
        continue
    pat = re.compile('^' + re.sub(r'\\\[[^\]]+\\\]', '[^/]+', re.escape(r)) + '$')
    prefix = re.sub(r'/\[.*$', '', r)
    hit = any(pat.match(u) or u == r or (('[' in r) and (u == prefix or u.startswith(prefix + '/'))) or (u.endswith('/X') is False and u.startswith(r + '/X')) for u in used)
    if not hit:
        # dynamic prefix use like `/api/foo/${x}`
        hit = any(u.startswith(r + '/') for u in used)
    if not hit:
        unwired.append(r)
print(len(routes), 'routes;', len(unwired), 'not referenced by client code')
for r in unwired: print(r)
