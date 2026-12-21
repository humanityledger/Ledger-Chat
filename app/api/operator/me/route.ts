import { NextRequest, NextResponse } from 'next/server';
import { operatorFor, NO_STORE } from '@/lib/moderation/operator';

/** GET /api/operator/me → { operator: boolean }. The operator list itself never leaves the server. */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return NextResponse.json({ operator: !!(await operatorFor(req)) }, { headers: NO_STORE });
}
