import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma, prismaRead } from '@/lib/prisma';
import { z } from 'zod';
import { bindingForWallet } from '@/lib/personhood/store';
import { validateSecureRequest } from '@/lib/security/premium-security';
import { safeRedisGet, safeRedisSet } from '@/lib/redis';
import { isR2Enabled, parseAvatarDataUrl, putAvatarObject } from '@/lib/storage/chat-attachment-store';
import { audiencesFrom, cachedAudiences, type Audiences } from '@/lib/privacy/visibility';
import { applyProfilePrivacy } from '@/lib/privacy/visibility-server';
import { readJson } from '@/lib/security/readJson';

/** Someone else's profile as this viewer may see it (Settings → Privacy: photo, info). */
async function forViewer(owner: string, viewer: string | null, profile: Record<string, any>, aud: Audiences | null) {
  const pub = { ...profile };
  delete pub.aud;
  const out = await applyProfilePrivacy({ [owner]: pub }, viewer, aud ? new Map([[owner, aud]]) : new Map());
  return out[owner];
}

const PROFILE_CACHE_TTL_S = 120;
function publicProfileKey(addr: string) {
  return `profile:pub:${addr.toLowerCase()}`;
}

async function resolveStoredAvatarUrl(avatarUrl: string | undefined): Promise<string | undefined> {
  if (avatarUrl === undefined || avatarUrl === '') return avatarUrl;
  if (avatarUrl.startsWith('/') || !isR2Enabled()) return avatarUrl;
  const parsed = parseAvatarDataUrl(avatarUrl);
  if (!parsed) return avatarUrl;
  const id = crypto.randomBytes(16).toString('hex');
  await putAvatarObject(id, parsed.bytes, parsed.mime);
  return `/api/chat/avatars/${id}`;
}

const updateProfileSchema = z.object({
  walletAddress: z.string().min(10),
  displayName: z.string().max(50).optional(),
  chatName: z.string().max(50).optional(),
  // Same rule as /api/user/register: no third-party image URLs, because a
  // remote avatar reports the IP of everyone who views the profile.
  avatarUrl: z.string().max(500_000)
    .refine(v => v === '' || /^\/(?!\/)[\w\-./]{1,300}$/.test(v) || /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v), 'The avatar must be an uploaded image.')
    .optional(),
  bio: z.string().max(250).optional().or(z.literal('')),
  theme: z.string().optional(),
  currency: z.string().optional(),
  language: z.string().optional(),
  displayUnit: z.string().optional(),
  gasPreset: z.string().optional(),
  mevProtection: z.boolean().optional(),
  stealthMode: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const validation = await validateSecureRequest(req);

    const { searchParams } = new URL(req.url);
    const walletAddress = searchParams.get('walletAddress');
    if (!walletAddress) return NextResponse.json({ error: 'walletAddress required' }, { status: 400 });

    const addrLower = walletAddress.trim().toLowerCase();
    const isOwner = validation.valid && validation.userId?.toLowerCase() === addrLower;
    const viewer = validation.valid && validation.userId ? validation.userId.toLowerCase() : null;

    if (!isOwner) {
      const cached = await safeRedisGet(publicProfileKey(addrLower));
      if (cached && cached !== 'TIMEOUT') {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') {
            return NextResponse.json({ success: true, data: await forViewer(addrLower, viewer, parsed, cachedAudiences(parsed.aud)) }, { headers: { 'Cache-Control': 'private, max-age=60' } });
          }
        } catch {}
      }
    }

    const dbRead = prismaRead ?? prisma;
    // Exact lowercase match uses the unique B-tree index on User.walletAddress.
    let user: any = null;
    try {
      user = await (dbRead as any).user.findUnique({ where: { walletAddress: addrLower },
        select: { 
          id: true, walletAddress: true, displayName: true, chatName: true, avatarUrl: true, bio: true, isPro: true, tier: true,
          theme: true, currency: true, language: true, displayUnit: true, gasPreset: true, mevProtection: true, stealthMode: true,
          creditsBalance: true, humanityScore: true, extendedSettings: true
        }
      });
    } catch {
      try {
        user = await dbRead.user.findUnique({ where: { walletAddress: addrLower },
          select: { id: true, walletAddress: true }
        });
        if (user) user = { ...user, displayName: null, chatName: null, avatarUrl: null, bio: null, isPro: false, tier: 'basic' };
      } catch {
        console.warn('[API] GET User Profile: Database unavailable, returning ephemeral profile.');
        user = { id: addrLower, walletAddress: addrLower, displayName: null, chatName: null, avatarUrl: null, bio: null, isPro: false, tier: 'basic' };
      }
    }

    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    // The verified name wins over any name saved before verification (29 Nov 2026).
    const vb = await bindingForWallet(addrLower).catch(() => null);
    if (vb?.displayName) user = { ...user, displayName: vb.displayName };
    if (vb) user = { ...user, verified: true };

    // The owner's privacy choices, kept beside the public profile in the cache; never sent as such.
    const aud = audiencesFrom(user.extendedSettings);
    delete user.extendedSettings;

    // Strip private fields if not owner
    if (!isOwner) {
        delete user.id;
        delete user.creditsBalance;
        delete user.isPro;
        delete user.tier;
        delete user.humanityScore;
        delete user.theme;
        delete user.currency;
        delete user.language;
        delete user.displayUnit;
        delete user.gasPreset;
        delete user.mevProtection;
        delete user.stealthMode;
        await safeRedisSet(publicProfileKey(addrLower), JSON.stringify({ ...user, aud }), 'EX', PROFILE_CACHE_TTL_S);
        return NextResponse.json({ success: true, data: await forViewer(addrLower, viewer, user, aud) }, { headers: { 'Cache-Control': 'private, max-age=60' } });
    }

    return NextResponse.json({ success: true, data: user });
  } catch (error: any) {
    console.warn('[API] GET User Profile Error (fallback):', error?.message || error);
    return NextResponse.json({ success: true, data: { walletAddress: null, tier: 'basic' } });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const validation = await validateSecureRequest(req);
    if (!validation.valid || !validation.userId) {
        return NextResponse.json({ error: 'Unauthorized: Authentication required to modify profile.' }, { status: 401 });
    }

    const { body, refused } = await readJson<any>(req, { maxBytes: 600_000 });
    if (refused) return refused;
    const result = updateProfileSchema.safeParse(body);
    if (!result.success) return NextResponse.json({ error: 'Invalid payload', details: result.error.format() }, { status: 400 });

    const { walletAddress, displayName: requestedDisplayName, chatName, avatarUrl, bio, theme, currency, language, displayUnit, gasPreset, mevProtection, stealthMode } = result.data;

    let authorizedUserId = validation.userId.toLowerCase();
    
    // UUID mapping for email users
    if (authorizedUserId.includes('-') && authorizedUserId.length > 30) {
      const authUser = await prisma.authUser.findUnique({ where: { id: validation.userId } });
      if (authUser?.walletAddress) {
        authorizedUserId = authUser.walletAddress.toLowerCase();
      } else if (authUser?.email) {
        // Fallback to email if no wallet connected
        authorizedUserId = authUser.email.toLowerCase();
      }
    }

    const addrLower = walletAddress.trim().toLowerCase();
    if (authorizedUserId !== addrLower) {
        return NextResponse.json({ error: 'Forbidden: You can only modify your own profile.' }, { status: 403 });
    }

    // 29 Nov 2026: an account verified with ZKPassport is named by its document (given name + surname
    // initial, lib/personhood/keys.ts verifiedDisplayName). Whatever the request says, that name stays.
    const verifiedName = (await bindingForWallet(addrLower).catch(() => null))?.displayName ?? null;
    const displayName = verifiedName ?? requestedDisplayName;

    const storedAvatarUrl = await resolveStoredAvatarUrl(avatarUrl);

    // Usernames are unique, case-insensitively (see /api/user/register).
    if (chatName) {
      const taken = await (prisma as any).user.findFirst({
        where: { chatName: { equals: chatName, mode: 'insensitive' }, NOT: { walletAddress: addrLower } },
        select: { id: true },
      }).catch(() => null);
      if (taken) return NextResponse.json({ error: 'That username is taken.' }, { status: 409 });
    }

    // Try full upsert with all profile columns
    try {
      const user = await (prisma as any).user.upsert({
        where:  { walletAddress: addrLower },
        update: {
          ...(displayName !== undefined && { displayName }),
          ...(chatName !== undefined && { chatName }),
          ...(storedAvatarUrl !== undefined && { avatarUrl: storedAvatarUrl === '' ? null : storedAvatarUrl }),
          ...(bio !== undefined && { bio: bio === '' ? null : bio }),
          ...(theme !== undefined && { theme }),
          ...(currency !== undefined && { currency }),
          ...(language !== undefined && { language }),
          ...(displayUnit !== undefined && { displayUnit }),
          ...(gasPreset !== undefined && { gasPreset }),
          ...(mevProtection !== undefined && { mevProtection }),
          ...(stealthMode !== undefined && { stealthMode }),
        },
        create: {
          walletAddress: addrLower,
          displayName: displayName || null,
          chatName: chatName || null,
          avatarUrl: storedAvatarUrl === '' ? null : (storedAvatarUrl || null),
          bio: bio === '' ? null : (bio || null),
          theme: theme || "light",
          currency: currency || "USD",
          language: language || "en-US",
          displayUnit: displayUnit || "FIAT",
          gasPreset: gasPreset || "STANDARD",
          mevProtection: mevProtection ?? false,
          stealthMode: stealthMode ?? false,
          creditsBalance: 0, // No welcome bonus
        }
      });
      await safeRedisSet(publicProfileKey(addrLower), '', 'EX', 1);
      return NextResponse.json({ success: true, data: user });
    } catch {
      try {
        const publicOnly = {
          ...(displayName !== undefined && { displayName }),
          ...(chatName !== undefined && { chatName }),
          ...(storedAvatarUrl !== undefined && { avatarUrl: storedAvatarUrl === '' ? null : storedAvatarUrl }),
          ...(bio !== undefined && { bio: bio === '' ? null : bio }),
        };
        const user = await (prisma as any).user.upsert({
          where: { walletAddress: addrLower },
          update: publicOnly,
          create: { walletAddress: addrLower, ...publicOnly },
          select: { walletAddress: true, displayName: true, chatName: true, avatarUrl: true, bio: true },
        });
        await safeRedisSet(publicProfileKey(addrLower), '', 'EX', 1);
        return NextResponse.json({ success: true, data: user, warning: 'Preferences were not saved: their columns are missing in this database.' });
      } catch { /* fall through */ }
      const askedPublic = displayName !== undefined || chatName !== undefined || avatarUrl !== undefined || bio !== undefined;
      const fallbackUser = await prisma.user.upsert({
        where:  { walletAddress: addrLower },
        update: {},
        create: { walletAddress: addrLower }
      });
      if (askedPublic) {
        // Nothing the person asked for was saved: say so, so the app does not claim others can see it.
        return NextResponse.json({ error: 'Your profile could not be saved on the server yet.' }, { status: 503 });
      }
      return NextResponse.json({ success: true, data: fallbackUser, warning: 'Profile columns not yet in DB  run /api/admin/sync-db' });
    }
  } catch (error: any) {
    console.error('[API] PUT User Profile Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
