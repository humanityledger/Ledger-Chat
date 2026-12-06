/**
 * Settings → Privacy → Profile photo, Info and Groups are applied (6 Dec 2026). They used to be
 * saved and never enforced: the photo and the info went to anyone who asked.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { allows, audiencesFrom, cachedAudiences, DEFAULT_AUDIENCES, visibleProfile } from '@/lib/privacy/visibility';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const stranger = { isSelf: false, isContact: false };
const contact = { isSelf: false, isContact: true };
const self = { isSelf: true, isContact: false };

describe('the rule', () => {
  it('everybody, my contacts, nobody; you always see your own', () => {
    expect(allows('everybody', stranger)).toBe(true);
    expect(allows('contacts', stranger)).toBe(false);
    expect(allows('contacts', contact)).toBe(true);
    expect(allows('nobody', contact)).toBe(false);
    expect(allows('nobody', self)).toBe(true);
  });

  it('defaults are what Settings shows to someone who never changed them', () => {
    expect(DEFAULT_AUDIENCES).toEqual({ photo: DEFAULT_PXE_SETTINGS.privacy_profile_photo, bio: DEFAULT_PXE_SETTINGS.privacy_bio, groups: DEFAULT_PXE_SETTINGS.privacy_group_invites });
    expect(audiencesFrom(null)).toEqual(DEFAULT_AUDIENCES);
    expect(audiencesFrom('not json')).toEqual(DEFAULT_AUDIENCES);
    expect(audiencesFrom({ privacy_profile_photo: 'everybody', privacy_bio: 'weird' })).toEqual({ ...DEFAULT_AUDIENCES, photo: 'everybody' });
    expect(audiencesFrom(JSON.stringify({ privacy_group_invites: 'nobody' })).groups).toBe('nobody');
  });

  it('drops the photo and the info for whom the owner did not allow', () => {
    const p = { displayName: 'Ana', avatarUrl: '/a.png', bio: 'hi' };
    expect(visibleProfile(p, { photo: 'contacts', bio: 'nobody', groups: 'contacts' }, stranger)).toEqual({ displayName: 'Ana', avatarUrl: null, bio: null });
    expect(visibleProfile(p, { photo: 'contacts', bio: 'everybody', groups: 'contacts' }, contact)).toEqual(p);
    expect(visibleProfile({ displayName: 'Ana', avatarUrl: '/a.png' }, { photo: 'nobody', bio: 'nobody', groups: 'nobody' }, stranger)).toEqual({ displayName: 'Ana', avatarUrl: null });
  });

  it('cached audiences are read back only when complete', () => {
    expect(cachedAudiences({ photo: 'nobody', bio: 'contacts', groups: 'everybody' })).toEqual({ photo: 'nobody', bio: 'contacts', groups: 'everybody' });
    expect(cachedAudiences({ photo: 'nobody' })).toBeNull();
    expect(cachedAudiences(undefined)).toBeNull();
  });
});

describe('where it is applied', () => {
  it('batch and single profile routes filter for the viewer, with the choices kept in the cache', () => {
    const batch = read('app/api/user/profiles/route.ts');
    expect(batch).toMatch(/const visible = await applyProfilePrivacy\(profiles, sessionAddress, known\);/);
    expect(batch).toMatch(/avatarUrl: u\.avatarUrl, aud \}\)/);
    const single = read('app/api/user/profile/route.ts');
    expect(single).toMatch(/JSON\.stringify\(\{ \.\.\.user, aud \}\)/);
    expect(single).toMatch(/data: await forViewer\(addrLower, viewer, parsed, cachedAudiences\(parsed\.aud\)\)/);
    expect(single).toMatch(/delete user\.extendedSettings;/);
  });

  it('fails closed: unreadable choices show less, never more', () => {
    const server = read('lib/privacy/visibility-server.ts');
    expect(server).toMatch(/\{ photo: 'nobody', bio: 'nobody', groups: 'nobody' \}/);
  });

  it('a changed choice drops the cached profile at once', () => {
    expect(read('app/api/user/settings/apply/route.ts')).toMatch(/key === 'privacy_profile_photo' \|\| key === 'privacy_bio' \|\| key === 'privacy_group_invites'[\s\S]{0,80}safeRedisDel\(`profile:pub:/);
  });

  it('groups: the server answers for this caller; the group screen refuses when not allowed or unknown', () => {
    const invite = read('app/api/user/privacy/invite/route.ts');
    expect(invite).toMatch(/const auth = await requireWallet\(req\);/);
    expect(invite).toMatch(/allowed: allows\(audience, \{ isSelf: target === me, isContact \}\)/);
    const modal = read('components/chat/CreateGroupModal.tsx');
    expect(modal).toMatch(/fetch\(`\/api\/user\/privacy\/invite\?address=\$\{encodeURIComponent\(addr\)\}`/);
    expect(modal).toMatch(/Unknown means no/);
  });
});
