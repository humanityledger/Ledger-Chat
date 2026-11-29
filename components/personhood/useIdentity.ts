'use client';
import { useCallback, useEffect, useState } from 'react';
import { loadLocalIdentity, type LocalIdentity } from '@/lib/personhood/identity-local';

/** Server status (verified, since) plus the card kept on this device. */
export function usePersonhoodIdentity(wallet: string | null | undefined) {
  const [state, setState] = useState<{ loading: boolean; verified: boolean; since: string | null; identity: LocalIdentity | null; name?: string | null; needsName?: boolean }>({ loading: true, verified: false, since: null, identity: null });
  const refresh = useCallback(async () => {
    const w = String(wallet || '').toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(w)) { setState({ loading: false, verified: false, since: null, identity: null }); return; }
    const res = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
    const st = (await res?.json().catch(() => null)) as { verified?: boolean; since?: string | null; name?: string | null; needsName?: boolean } | null;
    const identity = await loadLocalIdentity(w);
    setState({ loading: false, verified: !!st?.verified, since: st?.since ?? null, identity, name: st?.name ?? null, needsName: !!st?.needsName });
  }, [wallet]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { ...state, refresh };
}
