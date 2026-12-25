import { NextRequest, NextResponse } from 'next/server';
import { SiweMessage, SiweErrorType } from 'siwe';
import { verifyMessage as viemVerifyMessage } from 'viem';
import { prisma } from '@/lib/prisma';
import { getRedisClient } from '@/lib/redis';
import { redisOnceWithin } from '@/lib/redis/client';
import { logger } from '@/lib/logger';
import { openNonce, resolveSiweDomainForVerification, consumeNonceLocally, NONCE_TTL_SEC } from '@/lib/security/siweNonce';
import { verifyContractWalletSiwe } from '@/lib/security/siweContractWallet';
import { signInLimited } from '@/lib/security/signInLimit';
import { HUMAN_GATE_COOKIE, consumeHumanGateReceipt, humanGateRequiredFor, peekHumanGateCookie } from '@/lib/g8/humanGate';
import { readJson } from '@/lib/security/readJson';
import { checkSignIn, rememberKey, signInMode } from '@/lib/auth/signInKeyServer';
import { notifyOwnDevices } from '@/lib/push/notifyOwnDevices';

// Normalizes Secp256k1 malleable (non-canonical) signatures from various wallets (MetaMask, Rabby, Ledger)
function normalizeSignature(sig: string): string {
  if (typeof sig !== 'string' || !sig.startsWith('0x') || sig.length < 130) {
    return sig;
  }
  try {
    const raw = sig.slice(2);
    if (raw.length === 130) {
      const r = raw.slice(0, 64);
      const sHex = raw.slice(64, 128);
      let v = parseInt(raw.slice(128, 130), 16);
      const SECP256K1_N = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141');
      const HALF_N = SECP256K1_N / 2n;
      let s = BigInt('0x' + sHex);

      if (s > HALF_N) {
        s = SECP256K1_N - s;
        if (v === 27) v = 28;
        else if (v === 28) v = 27;
        else if (v === 0) v = 1;
        else if (v === 1) v = 0;
      }
      return '0x' + r + s.toString(16).padStart(64, '0') + v.toString(16).padStart(2, '0');
    }
  } catch {}
  return sig;
}

export async function POST(req: NextRequest) {
  try {
    // 30 attempts a minute per person who passed the human check, 1,200 per public address (lib/security/signInLimit.ts).
    const wait = await signInLimited(req, { prefix: 'rl:siwe_verify', windowSec: 60, perClient: 30, perAddress: 1200, key: peekHumanGateCookie(req)?.id, sealed: true });
    if (wait) {
      return NextResponse.json(
        { ok: false, error: 'Too many sign-in attempts. Please wait and try again.' },
        { status: 429, headers: { 'Retry-After': String(wait) } },
      );
    }
    const { body, refused } = await readJson<any>(req);
    if (refused) return refused;
    const { message, signature } = body ?? {};
    // G8 HumanGate (lib/g8/humanGate.ts): when the server requires it, or the new /connect flow
    // says it ran, a valid single-use receipt cookie must be present. Consumed right before the
    // session is minted, so a failed signature does not cost the person a new check.
    const gateRequired = humanGateRequiredFor(body);
    const gateReceipt = gateRequired ? peekHumanGateCookie(req) : null;
    if (gateRequired && !gateReceipt) {
      return NextResponse.json({ ok: false, error: 'Complete the human presence check first.', detail: 'human_gate' }, { status: 403 });
    }
    // The cookie is MAC-sealed by /api/siwe/nonce (lib/security/siweNonce.ts),
    // so a client cannot choose the nonce it is checked against.
    const nonce = openNonce(req.cookies.get('siwe-nonce')?.value);

    if (!nonce) {
      return NextResponse.json({ ok: false, error: 'No nonce in session. Request a new nonce.' }, { status: 400 });
    }

    // Single-use nonce enforcement:
    // 1. In-memory local consume check (prevents replay during Redis outages)
    if (!consumeNonceLocally(nonce)) {
      logger.warn('[SIWE] Nonce replay detected locally');
      return NextResponse.json({ ok: false, error: 'Nonce expired or already used.' }, { status: 401 });
    }

    // 2. Distributed single-use check across replicas. The nonce cookie is
    //    MAC-sealed, so the server already knows it issued this nonce; Redis
    //    only has to record that it has now been used. SET NX succeeds once.
    //    Before, verify required the nonce to have been *stored* in Redis when
    //    it was issued: whenever that write failed (Redis connecting after a
    //    cold start, a blip, or the in-memory fallback on another replica),
    //    every sign-in failed with "Nonce expired or already used".
    try {
      const redis = await getRedisClient();
      const firstUse = await redisOnceWithin(() => redis.set(`siwe:used:${nonce}`, '1', 'EX', NONCE_TTL_SEC, 'NX'), 1_000);
      if (firstUse === null) {
        logger.warn('[SIWE] Nonce replay detected in Redis');
        return NextResponse.json({ ok: false, error: 'Nonce expired or already used.' }, { status: 401 });
      }
    } catch (err) {
      logger.warn({ err }, 'Redis nonce check failed — local in-memory registry protected nonce');
    }

    // Cryptographic signature verification with malleability normalization
    const normalizedSig = normalizeSignature(signature);
    const siweMessage = new SiweMessage(message);
    const domain = resolveSiweDomainForVerification(siweMessage.domain, req.headers.get('host'));
    if (!domain) {
      logger.error({ received: siweMessage.domain, host: req.headers.get('host') }, '[SIWE] Domain verification rejected');
      return NextResponse.json({ ok: false, error: 'Sign-in domain is not authorized on this server.' }, { status: 401 });
    }
    
    // `suppressExceptions` ensures verification results are captured gracefully
    let { data: fields, error: siweErr } = await siweMessage.verify(
      { signature: normalizedSig, nonce, domain },
      { suppressExceptions: true },
    );

    // Fallback 1: Viem ECDSA verification for non-canonical/malleable signatures
    if (siweErr) {
      try {
        const rawMsg = typeof message === 'string' ? message : siweMessage.prepareMessage();
        const validViem = await viemVerifyMessage({
          address: siweMessage.address as `0x${string}`,
          message: rawMsg,
          signature: signature as `0x${string}`,
        });
        if (validViem) {
          fields = siweMessage;
          siweErr = undefined as any;
        }
      } catch (viemErr) {
        // Continue to contract wallet verification
      }
    }

    // Smart-contract wallets (Safe, Coinbase Smart Wallet, Argent...) sign with
    // ERC-1271 / ERC-6492, which the EOA check above cannot verify. Only when
    // everything but the signature matched, ask the wallet's own chain.
    if (siweErr && (siweErr as any)?.type === SiweErrorType.INVALID_SIGNATURE) {
      const ok = await verifyContractWalletSiwe({
        chainId: siweMessage.chainId,
        address: siweMessage.address,
        message: typeof message === 'string' ? message : siweMessage.prepareMessage(),
        signature,
      });
      if (ok) {
        fields = siweMessage;
        siweErr = undefined as any;
      }
    }

    if (siweErr) {
      logger.error(
        { type: (siweErr as any)?.type, expected: (siweErr as any)?.expected, received: (siweErr as any)?.received },
        '[SIWE] Verification rejected',
      );
    }

    if (siweErr || !fields) {
      const type = (siweErr as any)?.type;
      return NextResponse.json(
        {
          ok: false,
          error:
            type === SiweErrorType.DOMAIN_MISMATCH
              ? 'Domain mismatch between the signed message and this server.'
              : type === SiweErrorType.NONCE_MISMATCH
                ? 'Nonce mismatch — request a new sign-in.'
                : type === SiweErrorType.EXPIRED_MESSAGE
                  ? 'Signature challenge expired — request a new sign-in.'
                  : type === SiweErrorType.NOT_YET_VALID_MESSAGE
                    ? 'Signature not yet valid — check your device clock.'
                    : 'Invalid signature.',
          detail: type ?? 'unknown',
        },
        { status: 401 },
      );
    }

    // Any EVM chain id is accepted. An EOA signature does not depend on the
    // chain, and the wallet modal offers chains (BNB, Linea, Avalanche,
    // zkSync, World Chain, ...) that an older allow-list here rejected with
    // "Unsupported chain", so wallets on those networks could not sign in.
    if (!Number.isSafeInteger(fields.chainId) || fields.chainId <= 0) {
      return NextResponse.json({ ok: false, error: 'The signed message has no valid chain id.' }, { status: 401 });
    }

    if (fields.nonce !== nonce) {
      return NextResponse.json({ ok: false, error: 'Nonce mismatch — replay attack rejected.' }, { status: 401 });
    }

    // Temporal validations with 60s clock skew tolerance
    const now = Date.now();
    const CLOCK_TOLERANCE_MS = 60 * 1000;

    const issuedAt = fields.issuedAt ? new Date(fields.issuedAt).getTime() : 0;
    if (issuedAt && issuedAt - now > CLOCK_TOLERANCE_MS) {
      return NextResponse.json({ ok: false, error: 'Message issued in future — check your device clock.' }, { status: 401 });
    }
    if (issuedAt && now - issuedAt > 10 * 60 * 1000) {
      return NextResponse.json({ ok: false, error: 'Signature challenge expired — request a new sign-in.' }, { status: 401 });
    }

    if (fields.expirationTime) {
      const exp = new Date(fields.expirationTime).getTime();
      if (now - exp > CLOCK_TOLERANCE_MS) {
        return NextResponse.json({ ok: false, error: 'Signature challenge expired.' }, { status: 401 });
      }
    }

    if (fields.notBefore) {
      const notBefore = new Date(fields.notBefore).getTime();
      if (notBefore - now > CLOCK_TOLERANCE_MS) {
        return NextResponse.json({ ok: false, error: 'Signature not yet valid.' }, { status: 401 });
      }
    }

    const normalizedAddress = fields.address.toLowerCase();

    // The second signature (lib/auth/signInKeyServer.ts, PQ_SIGNIN, off): an account that has a post-quantum key does not
    // enter with the classical signature alone.
    const mode = signInMode();
    const second = mode === 'off' ? null : await checkSignIn({ mode, wallet: normalizedAddress, message, canonical: siweMessage.prepareMessage(), resources: siweMessage.resources, proof: body?.pq });
    if (second && !second.ok) {
      const down = second.code === 'CHECK_UNAVAILABLE';
      return NextResponse.json({ ok: false, error: down ? 'Sign-in is not available right now. Try again in a minute.' : 'This account signs in with its passkey and an up-to-date Ledger Chat. Reload the page and use your passkey.', detail: second.code }, { status: down ? 503 : 401 });
    }

    // One check, one entry: the receipt is spent before anything is written.
    if (gateReceipt && !(await consumeHumanGateReceipt(gateReceipt))) {
      return NextResponse.json({ ok: false, error: 'Complete the human presence check first.', detail: 'human_gate' }, { status: 403 });
    }

    // Upsert System User
    let user: any = null;
    try {
      user = await prisma.user.upsert({
        where:  { walletAddress: normalizedAddress },
        update:  { lastActive: new Date() },
        create:  { walletAddress: normalizedAddress, lastActive: new Date() },
      });
    } catch (dbErr) {
      logger.warn({ dbErr }, '[SIWE] Database sync warning — continuing with authenticated cryptographic session');
    }

    if (second?.remember) {
      const kept = await rememberKey(normalizedAddress, second.remember).catch(() => null);
      if (kept === 'other') return NextResponse.json({ ok: false, error: 'Sign-in failed. Try again.', detail: 'PQ_INVALID' }, { status: 401 });
      if (kept === 'new') void notifyOwnDevices(normalizedAddress, { title: 'Ledger Chat: a second key', body: 'A sign-in to your account added its post-quantum key. If it was not you, write to support from Settings.', url: '/chat' });
    }

    // Mint Sovereign System JWT
    const { mintJWT } = await import('@/lib/jwt');
    const sessionToken = await mintJWT({
      sub: normalizedAddress,
      address: normalizedAddress,
      walletAddress: normalizedAddress,
      chainId: fields.chainId || 1,
      domain: fields.domain,
      clearance: 'Private',
      tier: user?.tier || 'FREE',
    });

    const res = NextResponse.json({
      ok: true,
      address: fields.address,
      chainId: fields.chainId,
    });

    // SameSite=None is required for iOS Safari deep-link return flows.
    // When a user signs in via MetaMask (deep-link out of Safari then back),
    // Safari treats the POST as cross-site and strips SameSite=Lax cookies.
    // Using None; Secure allows the session cookies to be sent after the
    // wallet round-trip. In development (HTTP) fall back to Lax.
    const isProd = process.env.NODE_ENV === 'production';
    const sameSiteVal: 'none' | 'lax' = isProd ? 'none' : 'lax';
    const httpOnlyCookieOptions = {
      httpOnly: true,
      secure: isProd,
      sameSite: sameSiteVal,
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    };

    const clientReadableCookieOptions = {
      httpOnly: false,
      secure: isProd,
      sameSite: sameSiteVal,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    };

    // B-007: Primary session cookie hl_session + legacy compatibility
    res.cookies.set('hl_session', sessionToken, httpOnlyCookieOptions);
    if (gateReceipt) res.cookies.set(HUMAN_GATE_COOKIE, '', { ...httpOnlyCookieOptions, maxAge: 0 });
    res.cookies.set('human_session', sessionToken, httpOnlyCookieOptions);
    res.cookies.set('ledger_session', sessionToken, httpOnlyCookieOptions);

    // Client-side synchronization cookies
    res.cookies.set('system_handshake', normalizedAddress, clientReadableCookieOptions);
    res.cookies.set('wallet-auth', fields.address, clientReadableCookieOptions);

    // Consume nonce cookie immediately
    res.cookies.delete('siwe-nonce');

    logger.info({ address: fields.address }, '[SIWE] Verified and session issued');
    return res;
  } catch (e: any) {
    logger.error({ e }, '[SIWE] Verify error');
    return NextResponse.json({ ok: false, error: 'Verification failed.' }, { status: 400 });
  }
}
