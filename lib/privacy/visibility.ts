/**
 * lib/privacy/visibility.ts — who may see your photo and your info, and add you to groups
 * (6 Dec 2026).
 *
 * Settings → Privacy offers Everybody, My contacts or Nobody for the profile photo, the info (bio)
 * and group invites. Until now those choices were saved and never applied: the photo and the info
 * went to anyone who asked. The server applies them now (lib/privacy/visibility-server.ts, used by
 * /api/user/profiles, /api/user/profile and /api/user/privacy/invite).
 *
 * "My contacts" means the person has YOU in THEIR contacts (ChatContact owner = them, peer = you),
 * as in WhatsApp. This file is pure, so the rule is unit-tested without a database.
 */
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';

export type Audience = 'everybody' | 'contacts' | 'nobody';

export interface Audiences {
  photo: Audience;
  bio: Audience;
  groups: Audience;
}

/** What Settings shows to someone who never changed these choices. */
export const DEFAULT_AUDIENCES: Audiences = {
  photo: DEFAULT_PXE_SETTINGS.privacy_profile_photo,
  bio: DEFAULT_PXE_SETTINGS.privacy_bio,
  groups: DEFAULT_PXE_SETTINGS.privacy_group_invites,
};

const isAudience = (v: unknown): v is Audience => v === 'everybody' || v === 'contacts' || v === 'nobody';

/** The choices from a User.extendedSettings value (object or JSON text); anything else is the default. */
export function audiencesFrom(extendedSettings: unknown): Audiences {
  let ext: Record<string, unknown> = {};
  try {
    const v = typeof extendedSettings === 'string' ? JSON.parse(extendedSettings) : extendedSettings;
    if (v && typeof v === 'object' && !Array.isArray(v)) ext = v as Record<string, unknown>;
  } catch { /* unreadable: defaults */ }
  return {
    photo: isAudience(ext.privacy_profile_photo) ? ext.privacy_profile_photo : DEFAULT_AUDIENCES.photo,
    bio: isAudience(ext.privacy_bio) ? ext.privacy_bio : DEFAULT_AUDIENCES.bio,
    groups: isAudience(ext.privacy_group_invites) ? ext.privacy_group_invites : DEFAULT_AUDIENCES.groups,
  };
}

/** Audiences kept beside a cached public profile; null when missing or malformed (old cache entry). */
export function cachedAudiences(v: unknown): Audiences | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  return isAudience(a.photo) && isAudience(a.bio) && isAudience(a.groups) ? { photo: a.photo, bio: a.bio, groups: a.groups } : null;
}

/** Whether a viewer may see or do something the owner restricted to `audience`. You always see your own. */
export function allows(audience: Audience, viewer: { isSelf: boolean; isContact: boolean }): boolean {
  if (viewer.isSelf) return true;
  if (audience === 'everybody') return true;
  if (audience === 'contacts') return viewer.isContact;
  return false;
}

/** A public profile as one viewer may see it: the photo and the info go when the owner said so. */
export function visibleProfile<T extends { avatarUrl?: string | null; bio?: string | null }>(
  profile: T,
  audiences: Audiences,
  viewer: { isSelf: boolean; isContact: boolean },
): T {
  const out = { ...profile };
  if ('avatarUrl' in out && !allows(audiences.photo, viewer)) out.avatarUrl = null;
  if ('bio' in out && !allows(audiences.bio, viewer)) out.bio = null;
  return out;
}
