'use client';

/**
 * hooks/useOwnNameWatch.ts: once a day, and when the chat opens, this device asks the log of names whether my
 * username pointed to somebody else (lib/transparency). It is what makes a lie of the server to one of my
 * contacts visible to me. Nothing runs while names are not checked.
 */
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { strangersOnMyName } from '@/lib/chat/useUsername';
import { namesAreChecked } from '@/lib/transparency/device';

const EVERY_MS = 24 * 3_600_000;
const START_MS = 20_000;

export function useOwnNameWatch(address: string | null | undefined): void {
  const t = useT();
  useEffect(() => {
    if (!address || !namesAreChecked()) return;
    let alive = true;
    const look = async () => {
      const r = await strangersOnMyName(address);
      // It stays on the screen until it is closed: this is said once, and it matters.
      if (alive && r && r.times > 0) toast.error(t("Your username @{username} pointed to another account since this device last looked. If you did not give it up, tell your contacts to compare the safety number with you, and write to us from Settings.", { username: r.username }), { duration: Infinity, closeButton: true });
    };
    const first = setTimeout(look, START_MS);
    const daily = setInterval(look, EVERY_MS);
    return () => { alive = false; clearTimeout(first); clearInterval(daily); };
  }, [address, t]);
}
