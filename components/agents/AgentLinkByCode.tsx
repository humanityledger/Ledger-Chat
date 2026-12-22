'use client';
/**
 * Link an agent by its short code (docs/design/AGENT_BRIDGE.md §5): the computer shows a QR and a
 * code, this screen says who is asking and what it could do, and one tap approves. Nothing is copied:
 * the key goes sealed to that computer. Used in Settings > AI agents and on /agent, where the QR leads.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Monitor, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { refreshLinkedAgents } from '@/lib/agents/linked-agents';

export const LINK_COMMAND = 'ledgerchat-agent link';
const ERRORS: Record<string, string> = {
  CODE_NOT_FOUND: 'That code does not exist, was already used or has expired. Run the command again to get a new one.',
  TOO_MANY_AGENTS: 'You can link up to 5 agents. Revoke one first.',
  SELF_LINK: 'That is your own address. Paste the address of the agent.',
  RATE_LIMITED: 'Too many attempts. Try again in an hour.',
  NOT_CONFIGURED: 'Agents are not available on this server yet.',
};
const GENERIC = 'The agent was not linked. Check your connection and try again.';

type Asking = { address: string; name: string; computer: string; relink: boolean };

/** "abcd2345" -> "ABCD-2345" while typing. */
export function formatCode(raw: string): string {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export function AgentLinkByCode({ initialCode = '' }: { initialCode?: string }) {
  const t = useT();
  const [code, setCode] = useState(formatCode(initialCode));
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ approved: boolean; name: string; end?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const complete = code.replace('-', '').length === 8;

  const call = useCallback(async (path: 'lookup' | 'approve', body: object) => {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/agents/pair/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => null);
      if (res.ok) return d;
      setError(ERRORS[d?.error] ?? GENERIC);
    } catch {
      setError(GENERIC);
    } finally {
      setBusy(false);
    }
    return null;
  }, []);

  const lookup = useCallback(async (c: string) => {
    setDone(null);
    setAsking((await call('lookup', { code: c })) as Asking | null);
  }, [call]);

  // Arriving from the QR: the code is already here, so ask straight away.
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || formatCode(initialCode).length !== 9) return;
    auto.current = true;
    setCode(formatCode(initialCode));
    void lookup(initialCode);
  }, [initialCode, lookup]);

  const answer = async (approve: boolean) => {
    if (!asking || busy) return;
    const name = asking.name;
    const r = await call('approve', { code, approve });
    if (!r) return;
    setAsking(null); setCode(''); setDone({ approved: approve, name, end: String(r.owner ?? '').slice(-4) });
    if (approve) void refreshLinkedAgents();
  };

  return (
    <div className="lg-card rounded-[20px] border border-[#e4e7ec] bg-white p-5 space-y-3" data-testid="agent-link-code">
      <p className="text-[14px] font-semibold text-[#15171c]">{t('Link an agent')}</p>
      {done ? (
        <div className="space-y-3" role="status">
          <p className="text-[14px] leading-relaxed text-[#15171c]">
            {done.approved ? t('Approved. On the computer, confirm that the account shown ends in {end}. Then {name} is linked.', { name: done.name, end: done.end ?? '' }) : t('Refused. Nothing was linked.')}
          </p>
          <button type="button" onClick={() => setDone(null)} className="min-h-[44px] w-full rounded-full border border-[#e4e7ec] text-[14px] font-semibold text-[#15171c]">{t('Done')}</button>
        </div>
      ) : asking ? (
        <div className="space-y-3" data-testid="agent-link-ask">
          <p className="flex items-start gap-2 text-[15px] leading-snug text-[#15171c]">
            <Monitor size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('Link {name} on {computer}?', { name: asking.name, computer: asking.computer })}</span>
          </p>
          <ul className="space-y-1.5 text-[13.5px] leading-snug text-[#3f4552]">
            <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#15171c]" aria-hidden="true" />{t('It can write to you here and read what you answer it.')}</li>
            <li className="flex gap-2"><X size={15} className="mt-0.5 shrink-0 text-[#b3261e]" aria-hidden="true" />{t('It cannot read your other chats, send money or act as you.')}</li>
          </ul>
          <p className="text-[13px] leading-snug text-[#3f4552]">{t('What you write to it is read by the AI service that runs it, such as Anthropic for Claude Code.')}</p>
          <p className="text-[13px] font-semibold leading-snug text-[#15171c]">{t('Approve only if you ran the command yourself, on your own computer, just now.')}</p>
          {asking.relink && <p className="text-[13px] leading-snug text-[#3f4552]">{t('This agent was linked before. Its old key stops working.')}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => void answer(false)} className="min-h-[44px] rounded-full border border-[#e4e7ec] text-[14px] font-semibold text-[#15171c] disabled:opacity-50">{t('Refuse')}</button>
            <button type="button" disabled={busy} onClick={() => void answer(true)} className="lg-ink min-h-[44px] rounded-full bg-[#15171c] text-[14px] font-semibold text-white disabled:opacity-50">{busy ? t('Linking…') : t('Approve')}</button>
          </div>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (complete && !busy) void lookup(code); }}>
          <p className="text-[13.5px] leading-snug text-[#3f4552]">{t('On your computer, run this command. It shows a QR to scan, or a code to type here.')}</p>
          <div className="flex items-center gap-2 rounded-[12px] bg-[#f7f8fa] px-3 py-2">
            <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-[#15171c]">{LINK_COMMAND}</code>
            <button type="button" className="inline-flex min-h-[32px] items-center gap-1 text-[13px] font-semibold text-[#15171c]" onClick={() => { void navigator.clipboard?.writeText(LINK_COMMAND).then(() => setCopied(true)); }}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied ? t('Copied') : t('Copy')}
            </button>
          </div>
          <label className="block text-[13px] text-[#3f4552]">
            {t('Code shown on the computer')}
            <input value={code} onChange={(e) => setCode(formatCode(e.target.value))} placeholder="XXXX-XXXX" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} inputMode="text"
              className="mt-1 w-full rounded-[12px] border border-[#e4e7ec] px-3 py-3 text-center font-mono text-[20px] tracking-[0.18em]" />
          </label>
          <button type="submit" disabled={!complete || busy} className="lg-ink min-h-[44px] w-full rounded-full bg-[#15171c] text-[14px] font-semibold text-white disabled:opacity-50">{busy ? t('Checking…') : t('Continue')}</button>
        </form>
      )}
      {error && <p className="text-[13px] text-[#b3261e]" role="alert">{t(error)}</p>}
    </div>
  );
}
