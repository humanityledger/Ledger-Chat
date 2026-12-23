/**
 * Designs 148, 149, 152 and 153 (14 Dec 2026): the story composer, who sees it as its own step,
 * the note for a photo or video, and a story whose 24 hours are over. Only what the API does:
 * everyone or a list (no "except…", replies or screenshot alerts), 24 h on the server.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { hoursLeft, isExpired } from '@/lib/chat/story-expiry';

const tab = fs.readFileSync('components/chat/LedgerUpdatesTab.tsx', 'utf8');
const viewer = fs.readFileSync('components/chat/status/StoryViewer.tsx', 'utf8');
const css = fs.readFileSync('components/chat/status/StoryViewer.module.css', 'utf8');
const media = fs.readFileSync('app/api/chat/stories/media/route.ts', 'utf8');
const mediaGet = fs.readFileSync('app/api/chat/stories/media/[id]/route.ts', 'utf8');
const composer = tab.slice(tab.indexOf('<Sheet\n        open={composer}'), tab.indexOf('</Sheet>'));
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')) as Record<string, string>);

const H = 3_600_000;

describe('isExpired (153)', () => {
  const t0 = Date.parse('2026-12-14T10:00:00Z');
  it('is false inside the 24 hours and true from the 24th hour on', () => {
    expect(isExpired(t0, t0)).toBe(false);
    expect(isExpired(t0, t0 + 24 * H - 1)).toBe(false);
    expect(isExpired(t0, t0 + 24 * H)).toBe(true);
    expect(isExpired(new Date(t0).toISOString(), t0 + 30 * H)).toBe(true);
  });
  it('never calls a story expired on a date it cannot read', () => {
    expect(isExpired('not a date', t0)).toBe(false);
  });
  it('agrees with the hours left shown on your own story (150)', () => {
    expect(hoursLeft(t0, t0 + 24 * H - 1)).toBe(1);
    expect(isExpired(t0, t0 + 24 * H - 1)).toBe(false);
  });
});

describe('expired story in the viewer (153)', () => {
  it('shows the gone state instead of loading the media, and pauses', () => {
    expect(viewer).toContain('const expired = story ? isExpired(story.createdAt) : false;');
    // Design 156 adds Options, which pauses too; an expired story still pauses.
    expect(viewer).toMatch(/const paused = held \|\| viewersOpen \|\| (?:optionsOpen \|\| )?(?:repliesOpen \|\| )?expired;/);
    expect(viewer).toMatch(/\{expired \? \([\s\S]{0,200}data-testid="story-expired"[\s\S]*?<Media /);
    expect(viewer).toContain("t('This story is no longer here')");
    expect(viewer).toContain("t('Stories last 24 hours. {name} can share a new one at any time.', { name: authorName })");
  });
  it('has one way out, above the tap halves, and no reply or views on a gone story', () => {
    expect(viewer).toMatch(/className=\{s\.expiredBtn\} onClick=\{onClose\}/);
    expect(css).toMatch(/\.expired \{[^}]*position: relative;[^}]*z-index: 1;/);
    expect(css).toMatch(/\.expiredBtn \{[^}]*min-height: 48px;/);
    expect(viewer).toContain('{expired ? null : isMine ? (');
  });
  it('nothing in it moves: no animation in the new rules', () => {
    const block = css.slice(css.indexOf('Design 153'));
    expect(block).not.toMatch(/animation|transition|@keyframes/);
  });
});

describe('composer (148, 149, 152)', () => {
  it('is a new story with one primary action that says how long it stays', () => {
    expect(composer).toContain('t("New story")');
    expect(composer).toContain('t("Post for 24 hours")');
    expect(composer).toMatch(/<PrimaryButton onClick=\{post\} disabled=\{!canPost \|\| posting\}>/);
    expect((composer.match(/<PrimaryButton/g) || []).length).toBe(2); // one per step
  });
  it('who sees it is a row that opens its own step (149), back with Done or Escape', () => {
    expect(composer).toContain('data-testid="story-audience-row"');
    expect(composer).toContain("onClick={() => setStep('audience')}");
    expect(composer).toContain("onClose={step === 'audience' ? () => setStep('compose') : resetComposer}");
    expect(composer).toContain('t("Who sees your story")');
    expect(composer).toMatch(/onClick=\{\(\) => setStep\('compose'\)\} disabled=\{picked !== null && picked\.size === 0\}/);
    expect(tab).toContain("setAudienceQuery(''); setStep('compose');");
  });
  it('sends the same audience to the API as before', () => {
    expect(tab).toMatch(/audience: picked \? Array\.from\(picked\) : \[\]/);
  });
  it('does not offer what the API does not do', () => {
    // Named only in a code comment, never as a visible text.
    expect(composer).not.toMatch(/t\("[^"]*(except|allow replies|screenshot)/i);
  });
  it('says where a photo or video goes and for how long (152), as the server does', () => {
    expect(composer).toContain('data-testid="story-media-note"');
    expect(composer).toContain('The photo is stored on our server, encrypted at rest, and stops being available after 24 hours.');
    expect(media).toMatch(/const TTL_MS = 24 \* 60 \* 60 \* 1000;/);
    expect(mediaGet).toMatch(/row\.expiresAt\.getTime\(\) <= Date\.now\(\)\) return NextResponse\.json\(\{ error: 'Not found' \}, \{ status: 404 \}\)/);
  });
  it('keeps the not end-to-end encrypted note and uses design tokens, not raw greys', () => {
    expect(composer).toContain('is not end-to-end encrypted');
    expect(composer).toContain('className="ld-note mt-3"');
    expect(composer).not.toMatch(/text-\[#5b606b\]|text-\[#15171c\]|text-\[#4a505c\]|border-\[#d9dde3\]/);
  });
});

describe('texts', () => {
  const keys = [
    'New story',
    'Post for 24 hours',
    'Who sees your story',
    'The photo is stored on our server, encrypted at rest, and stops being available after 24 hours.',
    'The video is stored on our server, encrypted at rest, and stops being available after 24 hours.',
    'This story is no longer here',
    'Stories last 24 hours. You can share a new one at any time.',
    'Stories last 24 hours. {name} can share a new one at any time.',
  ];
  it('every new text is in es, de, ru and zh, with its placeholders', () => {
    for (const d of dicts) {
      for (const k of keys) {
        expect(d[k], k).toBeTruthy();
        if (k.includes('{name}')) expect(d[k]).toContain('{name}');
      }
    }
  });
});
