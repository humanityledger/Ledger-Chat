/**
 * 3 Dec 2026: community Apps and Governance were removed. Nothing in the running code may still
 * reach them: no component, library, route, frame policy, guard, environment variable or setting.
 * Old clients get 410 at the edge. History stays where it is history: old migrations, past
 * changelog entries, dated reports in docs/, the retired-routes list itself, and the one-off
 * export script that saved those tables before they were dropped.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';
import { manageRows, isWideView } from '@/components/communities/CommunityManage';
import { ROW_HELP } from '@/lib/communities/settings';

const ROOTS = ['app', 'components', 'lib', 'hooks', 'middleware.ts', 'next.config.js', 'public/sw.js', 'scripts', '.env.example', 'package.json', '.github'];
const SKIP = [/^lib\/security\/retiredRoutes\.ts$/, /^lib\/i18n\//, /^lib\/docs\/pages\/changelog\.ts$/, /^scripts\/export-before-drop\.ts$/, /node_modules/];

function files(p: string, out: string[] = []): string[] {
  if (!fs.existsSync(p)) return out;
  const st = fs.statSync(p);
  if (st.isFile()) { out.push(p.split(path.sep).join('/')); return out; }
  for (const n of fs.readdirSync(p)) files(path.join(p, n), out);
  return out;
}

const corpus = ROOTS.flatMap((r) => files(r))
  .filter((f) => /\.(tsx?|jsx?|mjs|cjs|json|ya?ml|sh|ps1|md|example)$|CODEOWNERS$|\.env\.example$/.test(f))
  .filter((f) => !SKIP.some((re) => re.test(f)));

describe('community Apps and Governance are gone', () => {
  it('their files do not exist', () => {
    for (const f of [
      'components/chat/community-apps', 'lib/community-apps', 'components/chat/CommunityGovernanceModal.tsx',
      'lib/communities/governance.ts', 'app/api/chat/communities/[id]/apps', 'app/api/chat/communities/[id]/proposals',
      'lib/security/eaf-guard.ts', 'test/eaf_isolation.adversarial.test.ts', 'app/api/relayer/execute/route.ts',
      'docs/EAF_KILLSWITCH.md', 'scripts/seed-governance.ts', 'prisma/seed-governance.cjs',
    ]) expect(fs.existsSync(f), f).toBe(false);
  });

  it('nothing in the running code, scripts or CI names them', () => {
    const NEEDLES = [/community-apps/, /CommunityApps?\b/, /CommunityGovernance/, /onDraftProposal/, /eaf-guard/, /eaf_isolation/, /APP_FRAME_(CSP|SANDBOX)/, /isAppFramePath/, /COMMUNITY_APPS_/, /\/apps\/generate/, /communities\/\[id\]\/proposals/, /marketProposal|proposalVote/];
    const hits: string[] = [];
    for (const f of corpus) {
      const src = fs.readFileSync(f, 'utf8');
      for (const re of NEEDLES) if (re.test(src)) hits.push(`${f}: ${re}`);
    }
    expect(hits).toEqual([]);
  });

  it('Manage offers neither, and no help text describes them', () => {
    const views = manageRows({ isOwner: true, isAdmin: true }).map((r) => r.view as string);
    expect(views).not.toContain('apps');
    expect(views).not.toContain('governance');
    expect(views).toContain('analytics');
    expect(isWideView('analytics')).toBe(true);
    expect(Object.keys(ROW_HELP)).not.toContain('apps');
    expect(Object.keys(ROW_HELP)).not.toContain('governance');
  });

  it('their old routes answer 410 at the edge', () => {
    for (const p of ['/api/chat/communities/c1/apps', '/api/chat/communities/c1/apps/generate', '/api/chat/communities/c1/apps/a1', '/api/chat/communities/c1/apps/a1/frame', '/api/chat/communities/c1/apps/a1/state', '/api/chat/communities/c1/proposals'])
      expect(isRetiredApiRoute(p), p).toBe(true);
    for (const p of ['/api/chat/communities/c1/posts', '/api/chat/communities/c1/members', '/api/chat/communities/c1/analytics'])
      expect(isRetiredApiRoute(p), p).toBe(false);
  });
});
