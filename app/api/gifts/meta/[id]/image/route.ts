import { readFile } from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { giftParts, readGiftId } from '@/lib/gifts/catalogue';
import { backdropSvg, stillOf } from '@/lib/gifts/picture';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = readGiftId((await params).id), g = id === null ? null : giftParts(id);
  if (!g) return NextResponse.json({ error: 'No such gift' }, { status: 404 });
  const still = await readFile(path.join(process.cwd(), 'public', stillOf(g)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="1000" height="1000">${backdropSvg(g, 'g')}<image href="data:image/webp;base64,${still.toString('base64')}" x="20" y="20" width="360" height="360"/></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'", 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' } });
}
