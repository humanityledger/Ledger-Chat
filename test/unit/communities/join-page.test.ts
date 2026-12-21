/**
 * Designs 126 and 133 (14 Dec 2026): the community invitation in a browser, and the one that no
 * longer works. The page says only what the code does.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const page = fs.readFileSync('app/join/[code]/page.tsx', 'utf8');

describe('/join/<code>', () => {
  it('has both boards: the invitation and the expired link', () => {
    expect(page).toContain('data-testid="join-invite"');
    expect(page).toContain('data-testid="join-expired"');
    expect(page).toContain('href={`/chat?join=${code}`}');
  });
  it('says end-to-end encrypted only for MLS communities', () => {
    expect(page).toMatch(/const encrypted = community\.communityMls === true;/);
    expect(page).toMatch(/encrypted\s*\?\s*t\("Posts in this community are end-to-end encrypted/);
  });
  it('drops the claims the code does not back', () => {
    expect(page).not.toMatch(/Connect with your Ethereum wallet|cryptographically verified|Sovereign Protocol|requires admin approval/);
  });
});
