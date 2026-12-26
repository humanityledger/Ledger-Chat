import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { readJson } from '@/lib/security/readJson';
import { MAX_SETTINGS_BYTES, settingsTooLarge, splitSettings } from '@/lib/account/settings-write';

const DB_TO_STORE: Record<string, string> = {
    layoutDensity: 'density',
};

const SAFE_COLUMNS = ['theme', 'currency', 'language', 'showBalances', 'stealthMode', 'allowAnalytics', 'soundEffects', 'testnetMode', 'hardwareAcceleration'];

// Helper to convert DB user record back to settings object
function mapDbToStore(data: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    
    // First, map direct columns
    for (const [dbKey, val] of Object.entries(data)) {
        if (dbKey === 'chatPinHash' || dbKey === 'extendedSettings' || dbKey === 'id' || dbKey === 'walletAddress' || dbKey === 'createdAt' || dbKey === 'updatedAt' || dbKey === 'enclavePinHash' || dbKey === 'enclaveOtpHash' || dbKey === 'enclaveOtpExpiresAt' || dbKey === 'otpLastSentAt' || dbKey === 'enclaveClearanceToken' || dbKey === 'enclaveClearanceTs') continue;
        
        const storeKey = DB_TO_STORE[dbKey] ?? dbKey;
        if (val !== null && val !== undefined) {
            out[storeKey] = val;
        }
    }
    
    // Alias support
    if ('soundEffects' in out) {
        out['audioAlerts'] = out['soundEffects'];
    }

    // Merge extendedSettings (JSON) back into the root level
    if (data.extendedSettings) {
        try {
            const ext = typeof data.extendedSettings === 'string' ? JSON.parse(data.extendedSettings) : data.extendedSettings;
            for (const [extKey, extVal] of Object.entries(ext)) {
                // A stored key never stands in for a real column (tier, isZkVerified…).
                if (!(extKey in data) && !(extKey in out)) out[extKey] = extVal;
            }
        } catch (e) {
            console.error('Failed to parse extendedSettings', e);
        }
    }

    return out;
}

export async function GET(req: any) {
    try {
        const auth = await requireWallet(req);
        if (auth.errorResponse) return auth.errorResponse;
        const address = auth.walletAddress;

        let user: any = null;

        try {
            // Full schema retrieval (including extendedSettings)
            user = await prisma.user.findUnique({
                where: { walletAddress: address },
            });
        } catch {
            // Fallback for minimal unmigrated schema
            user = await prisma.user.findUnique({
                where: { walletAddress: address },
                select: {
                    theme: true, currency: true, language: true,
                    showBalances: true, stealthMode: true,
                    allowAnalytics: true, soundEffects: true,
                    testnetMode: true, hardwareAcceleration: true,
                },
            });
        }

        if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
        
        return NextResponse.json({ settings: mapDbToStore(user) });
    } catch (e: any) {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

async function handleUpdate(req: any) {
    try {
        const auth = await requireWallet(req);
        if (auth.errorResponse) return auth.errorResponse;
        const address = auth.walletAddress;

        const rl = await checkRateLimit(address, { max: 120, windowSec: 60, prefix: 'rl:user-settings' });
        if (!rl.allowed) return NextResponse.json({ error: 'Too many changes. Wait a minute.' }, { status: 429, headers: retryAfter(rl) });
        const { body, refused } = await readJson(req, { maxBytes: MAX_SETTINGS_BYTES });
        if (refused) return refused;

        // A closed list of columns; everything else goes to extendedSettings (lib/account/settings-write.ts).
        const split = splitSettings(body);
        if (!split.ok) return NextResponse.json({ error: 'Invalid value', key: split.key }, { status: 400 });
        const updateData: Record<string, any> = { ...split.columns };
        const extData = split.extended;

        let updatedUser: any = null;
        
        try {
            // First fetch existing extendedSettings to merge
            const current = await prisma.user.findUnique({
                where: { walletAddress: address },
                select: { extendedSettings: true }
            });
            
            let currentExt = {};
            if (current?.extendedSettings) {
                currentExt = typeof current.extendedSettings === 'string' 
                    ? JSON.parse(current.extendedSettings) 
                    : current.extendedSettings;
            }
            
            // Merge with new extended settings
            const mergedExt = { ...currentExt, ...extData };
            
            if (settingsTooLarge(currentExt, mergedExt)) {
                return NextResponse.json({ error: 'The settings are too large to store.', code: 'TOO_LARGE' }, { status: 413 });
            }
            if (Object.keys(mergedExt).length > 0) {
                updateData.extendedSettings = mergedExt;
            }

            updatedUser = await prisma.user.upsert({
                where: { walletAddress: address },
                update: updateData,
                create: {
                    walletAddress: address,
                    ...updateData,
                },
            });
        } catch (err) {
            // Extended columns not yet migrated  write only safe columns
            const safeData: Record<string, any> = {};
            for (const k of Object.keys(updateData)) {
                if (SAFE_COLUMNS.includes(k)) safeData[k] = updateData[k];
            }
            if (Object.keys(safeData).length > 0) {
                updatedUser = await prisma.user.upsert({
                    where: { walletAddress: address },
                    update: safeData,
                    create: {
                        walletAddress: address,
                        ...safeData,
                    },
                });
            }
        }

        // Non-blocking audit log
        if (updatedUser) {
            try {
                await prisma.auditLog.create({
                    data: {
                        userId: updatedUser.id,
                        action: 'SETTINGS_UPDATED',
                        resource: 'User',
                        // Which settings changed, not their values: the row already holds those.
                        metadata: { keys: Object.keys({ ...split.columns, ...extData }).slice(0, 100).map((k) => k.slice(0, 64)) },
                    }
                });
            } catch { /* audit log non-critical */ }
        }

        return NextResponse.json({ success: true, settings: mapDbToStore(updatedUser || updateData) });
    } catch (e: any) {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function PATCH(req: any) {
    return handleUpdate(req);
}

export async function PUT(req: any) {
    return handleUpdate(req);
}
