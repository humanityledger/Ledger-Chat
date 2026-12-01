import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { viewDecision, viewersList } from '@/lib/chat/story-views';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const future = new Date(Date.now() + 3_600_000);
const AUTHOR = '0x' + 'a'.repeat(40);
const ME = '0x' + 'b'.repeat(40);

describe('Status views, as in Signal', () => {
  it('counts a view only from someone who may see the Status', () => {
    expect(viewDecision({ authorAddress: AUTHOR, audience: [], expiresAt: future }, ME, true)).toBe('record');
    expect(viewDecision({ authorAddress: AUTHOR, audience: [ME], expiresAt: future }, ME.toUpperCase().replace('0X', '0x'), true)).toBe('record');
    expect(viewDecision({ authorAddress: AUTHOR, audience: ['0x' + 'c'.repeat(40)], expiresAt: future }, ME, true)).toBe('not-allowed');
    expect(viewDecision({ authorAddress: AUTHOR, audience: [], expiresAt: future }, ME, false)).toBe('not-allowed');
    expect(viewDecision({ authorAddress: AUTHOR, audience: [], expiresAt: new Date(Date.now() - 1) }, ME, true)).toBe('expired');
    expect(viewDecision({ authorAddress: AUTHOR, audience: [], expiresAt: future }, AUTHOR, true)).toBe('own');
    expect(viewDecision(null, ME, true)).toBe('missing');
  });

  it('lists each viewer once, newest first, with a readable name', () => {
    const rows = viewersList(
      [
        { viewerAddress: ME, viewedAt: '2026-12-01T10:00:00Z' },
        { viewerAddress: AUTHOR, viewedAt: '2026-12-01T11:00:00Z' },
        { viewerAddress: ME.toUpperCase().replace('0X', '0x'), viewedAt: '2026-12-01T09:00:00Z' },
      ],
      { [AUTHOR]: { name: 'Ana', avatarUrl: null } },
    );
    expect(rows.map(r => r.name)).toEqual(['Ana', `${ME.slice(0, 6)}…${ME.slice(-4)}`]);
  });

  it('only the author can read the list; views go with the Status', () => {
    const route = read('app/api/chat/stories/[id]/views/route.ts');
    expect(route).toMatch(/story\.authorAddress\.toLowerCase\(\) !== caller\.toLowerCase\(\)/);
    expect(route).toMatch(/if \(decision !== 'record'\)/);
    expect(route).toMatch(/viewedAt: \{ lt: new Date\(Date\.now\(\) - VIEW_TTL_MS\) \}/);
    expect(read('prisma/schema.prisma')).toMatch(/model StoryView \{[\s\S]*@@id\(\[storyId, viewerAddress\]\)/);
    expect(read('prisma/migrations/20261201120000_story_views/migration.sql')).not.toMatch(/DROP|ALTER COLUMN|RENAME/i);
  });

  it('the viewer records a view only with read receipts on, and the tab shows the count', () => {
    const viewer = read('components/chat/status/StoryViewer.tsx');
    expect(viewer).toMatch(/if \(isMine \|\| !sendViewReceipts \|\| recorded\.current\.has\(story\.id\)\) return;/);
    expect(viewer).not.toMatch(/lucide-react/);
    const tab = read('components/chat/LedgerUpdatesTab.tsx');
    expect(tab).toMatch(/<StoryViewer/);
    expect(tab).toMatch(/\{n\} views/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toMatch(/sendViewReceipts=\{ledgerSettings\?\.show_read_receipts !== false\}/);
    expect(read('app/api/chat/stories/route.ts')).toMatch(/storyView\.groupBy\(/);
  });
});
