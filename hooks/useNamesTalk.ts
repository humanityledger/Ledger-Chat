'use client';

/**
 * hooks/useNamesTalk.ts: two contacts compare what the server showed them about the log of names
 * (lib/transparency/gossip.ts). Quiet while everything agrees, and nothing at all while names are not checked.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { copyText } from '@/lib/ui/copyText';
import { chatOpened, evidenceText, review, type Finding } from '@/lib/transparency/gossip';
import { namesAreChecked } from '@/lib/transparency/device';

const START_MS = 45_000;
const EVERY_MS = 3_600_000;

export function useNamesTalk(client: unknown): { opened: (inbox: string) => void } {
  const t = useT();
  const say = useCallback((found: Finding[]) => {
    for (const f of found) {
      const text = f.kind === 'two-histories'
        ? t("The server of Ledger Chat showed you and one of your contacts two different histories of usernames. Both carry its signature and they cannot both be true. Do not trust a search by username: compare safety numbers.")
        : t("The server of Ledger Chat has not shown that you and one of your contacts see the same history of usernames. Until it does, compare safety numbers with the people you found by username.");
      toast.error(text, { duration: Infinity, closeButton: true, action: { label: t("Copy the evidence"), onClick: () => { void copyText(evidenceText(f)); } } });
    }
  }, [t]);
  useEffect(() => {
    if (!client || !namesAreChecked()) return;
    let alive = true;
    const look = () => { void review().then((found) => { if (alive) say(found); }).catch(() => {}); };
    const first = setTimeout(look, START_MS);
    const again = setInterval(look, EVERY_MS);
    return () => { alive = false; clearTimeout(first); clearInterval(again); };
  }, [client, say]);
  const opened = useCallback((inbox: string) => { void chatOpened(client, inbox).catch(() => {}); }, [client]);
  return useMemo(() => ({ opened }), [opened]);
}
