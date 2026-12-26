import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { allows, audiencesFrom, type Audience } from '@/lib/privacy/visibility';
import { ownersWithContact } from '@/lib/privacy/visibility-server';

const ADDRESS = /^0x[0-9a-f]{40}$/;
const isAudience = (v: unknown): v is Audience => v === 'everybody' || v === 'contacts' || v === 'nobody';

/**
 * GET /api/user/privacy?address=0x...
 *
 * The public side of someone's Settings → Privacy, as the caller may see it. Missing choices are
 * the defaults Settings shows (lib/settings/schema.ts). The last-seen time goes only to whom the
 * owner allowed: "My contacts" needs a signed-in caller the owner has as a contact (6 Dec 2026:
 * it used to go to anyone unless the choice was Nobody). Signed-in callers only since 22 Dec 2026:
 * "everybody" means everybody on Ledger Chat, not anyone on the internet asking address by address.
 */
export async function GET(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const viewer = auth.walletAddress.toLowerCase();
  const address = (new URL(req.url).searchParams.get('address') || '').trim().toLowerCase();
  if (!ADDRESS.test(address)) return NextResponse.json({ error: 'Missing address parameter' }, { status: 400 });

  try {
    const user = await prisma.user.findUnique({ where: { walletAddress: address }, select: { extendedSettings: true, lastActive: true } });
    const raw = user?.extendedSettings;
    const ext: Record<string, unknown> = (() => {
      try {
        const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
      } catch { return {}; }
    })();
    const aud = audiencesFrom(ext);
    // Settings has two choices for this one, and shows an old "everybody" as "My contacts": it is that here too.
    const chosen: Audience = isAudience(ext.privacy_last_seen) ? ext.privacy_last_seen : DEFAULT_PXE_SETTINGS.privacy_last_seen;
    const lastSeen: Audience = chosen === 'everybody' ? 'contacts' : chosen;

    let lastActive: Date | null = null;
    if (user?.lastActive && lastSeen !== 'nobody') {
      const isContact = (await ownersWithContact([address], viewer)).has(address);
      if (allows(lastSeen, { isSelf: viewer === address, isContact })) lastActive = user.lastActive;
    }

    return NextResponse.json({
      showReadReceipts: typeof ext.show_read_receipts === 'boolean' ? ext.show_read_receipts : DEFAULT_PXE_SETTINGS.show_read_receipts,
      privacyLastSeen: lastSeen,
      privacyProfilePhoto: aud.photo,
      privacyBio: aud.bio,
      privacyGroupInvites: aud.groups,
      lastActive,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    console.error('[user/privacy] Error:', (e as Error)?.message);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
