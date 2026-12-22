import { NextRequest, NextResponse } from 'next/server';
import { BACKDROPS, GIFTS, SYMBOLS, giftParts, readGiftId } from '@/lib/gifts/catalogue';

const SITE = 'https://ledgerchat.org';

/** What marketplaces and wallets read about a gift (ERC-721 metadata). It depends only on its number, so it never changes. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = readGiftId((await params).id), g = id === null ? null : giftParts(id);
  if (!g) return NextResponse.json({ error: 'No such gift' }, { status: 404 });
  const gift = GIFTS[g.gift], finish = gift.finishes[g.finish];
  return NextResponse.json({
    name: `${gift.name}, ${finish.name}`, description: `A gift from Ledger Chat. ${gift.line} There is only one with this finish, backdrop and symbol.`, image: `${SITE}/api/gifts/meta/${id}/image`, external_url: SITE,
    attributes: [{ trait_type: 'Gift', value: gift.name }, { trait_type: 'Finish', value: finish.name }, { trait_type: 'Backdrop', value: BACKDROPS[g.backdrop].name }, { trait_type: 'Symbol', value: SYMBOLS[g.symbol].name }],
  }, { headers: { 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' } });
}
