import { NextRequest, NextResponse } from 'next/server';
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readJson } from '@/lib/security/readJson';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.email) {
            return NextResponse.json({ addresses: [] }, { status: 200 });
        }

        const user = await prisma.user.findUnique({
            where: { email: session.user.email },
            include: { watchedWallets: true }
        });

        if (!user) {
            return NextResponse.json({ addresses: [] }); // User hasn't set up main wallet profile yet
        }

        return NextResponse.json({
            addresses: user.watchedWallets.map(w => w.address)
        });

    } catch (error) {
        console.error('[Ledger Watch GET]', error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.email) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const read = await readJson<any>(req);
        if (read.refused) return read.refused;
        const { address, toggle } = read.body;

        // Get the User associated with the AuthUser's email
        const user = await prisma.user.findUnique({
            where: { email: session.user.email }
        });

        if (!user) {
            return NextResponse.json({ error: "User wallet profile not found" }, { status: 404 });
        }

        if (toggle) {
            // Add to watchlist
            await prisma.watchedWallet.upsert({
                where: {
                    userId_address: {
                        userId: user.walletAddress,
                        address: address
                    }
                },
                update: {
                    alertsEnabled: true,
                    isLedger: true
                },
                create: {
                    userId: user.walletAddress,
                    address: address,
                    label: `Ledger_${address.slice(0, 8)}`,
                    isLedger: true,
                    alertsEnabled: true
                }
            });
        } else {
            // Remove from watchlist
            await prisma.watchedWallet.deleteMany({
                where: {
                    userId: user.walletAddress,
                    address: address
                }
            });
        }

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('[Ledger Watch POST]', error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}


