import { z } from 'zod';
import { getGbAllRpc } from '@/lib/blockchain/getblock-registry';

//  Tipos 

type SupportedChain = 'SOLANA' | 'ETHEREUM' | 'BSC' | 'POLYGON' | 'BASE' | 'ARB' | 'OP';

interface RPCEndpoint {
    url: string;
    chain: SupportedChain;
    latencyMs: number;
    health: 'HEALTHY' | 'DEGRADED' | 'DEAD';
    errorCount: number;
}

//  Validación 

const RpcSchema = z.string().url();

function safeParseRPC(envValue: string | undefined, fallback: string): string {
    const res = RpcSchema.safeParse(envValue);
    return res.success ? res.data : fallback;
}

//  Pool  GetBlock primary + public fallbacks 
/**
 * Para ETH y chains cubiertas por el registry:
 *   - Prioridad 1: endpoints activos del GetBlock Registry
 *   - Prioridad 2: fallbacks públicos
 *
 * Para SOL: no hay registry EVM, usamos directamente las GB vars + públicos.
 */
const RPC_POOL: Record<string, RPCEndpoint[]> = {
    SOLANA: [
        { url: safeParseRPC(process.env.GB_SOL_RPC_1, 'https://api.mainnet-beta.solana.com'), chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: safeParseRPC(process.env.GB_SOL_RPC_2 ?? process.env.SOLANA_RPC_2, 'https://api.mainnet-beta.solana.com'), chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: safeParseRPC(process.env.GB_SOL_RPC_3 ?? '', 'https://api.mainnet-beta.solana.com'), chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: safeParseRPC(process.env.GB_SOL_RPC_B1 ?? '', 'https://api.mainnet-beta.solana.com'), chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://api.mainnet-beta.solana.com', chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://ssc-dao.genesysgo.net',       chain: 'SOLANA' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ].filter((ep, idx, arr) => arr.findIndex(e => e.url === ep.url) === idx && ep.url.startsWith('http')), // deduplica + limpia URLs vacías

    ETHEREUM: [
        // GetBlock Archive slots 1 + 2 desde el registry
        ...getGbAllRpc('eth').map(url => ({
            url, chain: 'ETHEREUM' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        // Públicos de emergencia
        { url: 'https://cloudflare-eth.com', chain: 'ETHEREUM' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://ethereum-rpc.publicnode.com', chain: 'ETHEREUM' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://eth.llamarpc.com',   chain: 'ETHEREUM' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],

    BSC: [
        //  Todos los slots activos de GetBlock (primarios + backup) via registry
        ...getGbAllRpc('bsc').map(url => ({
            url, chain: 'BSC' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        // Fallbacks públicos de emergencia
        { url: 'https://bsc-dataseed1.binance.org', chain: 'BSC' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://bsc-dataseed2.binance.org', chain: 'BSC' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://bsc.publicnode.com',          chain: 'BSC' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],

    POLYGON: [
        //  Todos los slots activos de GetBlock (primarios + backup) via registry
        ...getGbAllRpc('polygon').map(url => ({
            url, chain: 'POLYGON' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        // Fallbacks públicos de emergencia
        { url: 'https://polygon-rpc.com',           chain: 'POLYGON' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://polygon.publicnode.com',      chain: 'POLYGON' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://polygon.llamarpc.com',       chain: 'POLYGON' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],

    BASE: [
        //  Todos los slots activos de GetBlock (primarios + backup) via registry
        ...getGbAllRpc('base').map(url => ({
            url, chain: 'BASE' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        // Fallbacks públicos de emergencia
        { url: 'https://mainnet.base.org',          chain: 'BASE' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://base.publicnode.com',         chain: 'BASE' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://base.llamarpc.com',          chain: 'BASE' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],

    ARB: [
        ...getGbAllRpc('arb').map(url => ({
            url, chain: 'ARB' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        { url: 'https://arb1.arbitrum.io/rpc',      chain: 'ARB' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://arbitrum.publicnode.com',     chain: 'ARB' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],

    OP: [
        //  Slot GetBlock Optimism (cuenta única)
        ...getGbAllRpc('op').map(url => ({
            url, chain: 'OP' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0,
        })),
        { url: 'https://mainnet.optimism.io',        chain: 'OP' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
        { url: 'https://optimism.publicnode.com',      chain: 'OP' as SupportedChain, latencyMs: 0, health: 'HEALTHY' as const, errorCount: 0 },
    ],
};

export class GlobalRPCRouter {
    /** Lista completa del pool para debugging */
    static getPoolStatus(): Record<string, { url: string; health: string; errors: number; latencyMs: number }[]> {
        return Object.fromEntries(
            Object.entries(RPC_POOL).map(([chain, pool]) => [
                chain,
                pool.map(n => ({
                    url: n.url.replace(/\/([a-f0-9]{20,})/, '/****'),
                    health: n.health,
                    errors: n.errorCount,
                    latencyMs: n.latencyMs,
                })),
            ])
        );
    }
}
