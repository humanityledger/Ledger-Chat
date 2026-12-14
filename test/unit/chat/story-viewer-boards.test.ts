/** Designs 147 and 150 (14 Dec 2026): where a reply goes, and your story's time left and delete. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const viewer = fs.readFileSync('components/chat/status/StoryViewer.tsx', 'utf8');
const tab = fs.readFileSync('components/chat/LedgerUpdatesTab.tsx', 'utf8');
const api = fs.readFileSync('app/api/chat/stories/route.ts', 'utf8');
const expiry = fs.readFileSync('lib/chat/story-expiry.ts', 'utf8');

describe('StoryViewer', () => {
  it('says where a reply goes before it is written (147)', () => {
    expect(viewer).toContain("t('Your reply goes to your private chat with {name}.', { name: authorName })");
  });
  it('shows when your story was published and the hours left, on the same 24 h as the server (150)', () => {
    expect(api).toMatch(/const TTL_MS = 24 \* 60 \* 60 \* 1000;/);
    expect(expiry).toMatch(/const STORY_TTL_MS = 24 \* 60 \* 60 \* 1000;/);
    expect(viewer).toContain("import { hoursLeft, isExpired } from '@/lib/chat/story-expiry';");
    expect(viewer).toContain("t('Published {ago} · {h} h left'");
  });
  it('deletes your story only after a second tap, through the tab\'s delete', () => {
    expect(viewer).toMatch(/setConfirmDelete\(true\)/);
    expect(viewer).toMatch(/onClick=\{\(\) => \{ onDelete\(story\.id\); onClose\(\); \}\}/);
    expect(tab).toMatch(/onDelete=\{\(id\) => void remove\(id\)\}/);
  });
});

describe('story composer (148, 152, 155)', () => {
  it('chooses the kind with one segmented control, in the reader\'s language', () => {
    expect(tab).toMatch(/<LdSegmented[\s\S]{0,200}label=\{t\("Status type"\)\}/);
    expect(tab).toContain('{ value: \'text\', label: t("Text") }');
  });
  it('picks the audience as the API takes it: everyone, or a list, searchable', () => {
    expect(tab).toContain('data-testid="story-audience"');
    expect(tab).toMatch(/audience: picked \? Array\.from\(picked\) : \[\]/);
    expect(tab).toMatch(/role="checkbox"\s*aria-checked=\{on\}/);
  });
});
