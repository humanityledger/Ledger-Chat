import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { prisma } from '@/lib/prisma';
import { verifyJWT } from '@/lib/jwt';

// Helper to handle BigInt serialization from Prisma
function serializeData(data: any) {
  return JSON.parse(
    JSON.stringify(data, (_idx, value) =>
      typeof value === 'bigint' ? value.toString() : value
    )
  );
}
export async function GET(request: NextRequest) {
  try {
    //  Priority 1: System JWT session (human_session cookie) 
    const humanSession = request.cookies.get('human_session')?.value;
    if (humanSession) {
      try {
        const payload = await verifyJWT(humanSession);
        const { isSessionTokenRevoked } = await import('@/lib/security/sessionRevocation');
        if (await isSessionTokenRevoked(humanSession)) throw new Error('revoked');
        const walletAddress = (payload.address || payload.sub) as string | undefined;
        if (walletAddress) {
          const user = await prisma.user.findUnique({
            where: { walletAddress: walletAddress.toLowerCase() },
          });
          const subscription = await prisma.subscription.findUnique({
            where: { userId: walletAddress.toLowerCase() }
          });
          const userTransactions = await prisma.transaction.findMany({
            where: { fromAddress: walletAddress.toLowerCase(), type: 'SUBSCRIPTION_PAYMENT' },
            orderBy: { timestamp: 'desc' },
            take: 20
          });
          return NextResponse.json(serializeData({
            authenticated: true,
            user: {
              id: walletAddress,
              email: user?.email || '',
              tier: user?.tier || (payload.tier as string) || 'FREE',
              isZkVerified: user?.isZkVerified || false,
              humanityScore: user?.humanityScore || 0,
              walletAddress: walletAddress.toLowerCase(),
              subscription: subscription || null,
              transactions: userTransactions || [],
            },
          }));
        }
      } catch (e) {
        // JWT expired or invalid: fall through. The database not answering is another thing (Prisma errors have a clientVersion).
        if (typeof (e as { clientVersion?: unknown } | null)?.clientVersion === 'string') return storeUnavailable('auth/session GET', e);
      }
    }

    return NextResponse.json({ authenticated: false, user: null });
  } catch (error) {
    console.error('[Session API] Error:', error);
    return NextResponse.json({ authenticated: false, user: null });
  }
}

