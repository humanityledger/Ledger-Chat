'use client';
/**
 * Settings > Ledger Agent (docs/design/AGENT_BRIDGE.md §3): link an agent, see when each was last used,
 * revoke one. The agent key is shown once, right after linking, and never again.
 */
import React, { useState } from 'react';
import { Bot, Copy, Check, Trash2 } from 'lucide-react';
import { AGENT_CHAT_PATH } from '@/lib/assistant/config';
import { useAgentEntry } from '@/lib/assistant/pilot';
import { useT } from '@/lib/i18n/client';
import { useLinkedAgents } from '@/lib/agents/linked-agents';
import { AgentInstall } from './AgentInstall';
import { AgentLinkByCode } from './AgentLinkByCode';

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const NAME_RE = /^[\p{L}\p{N} ._-]{1,40}$/u;

const ERRORS: Record<string, string> = {
  BAD_ADDRESS: 'That is not an agent address. Run "ledgerchat-agent init" and paste the address it prints.',
  BAD_NAME: 'Use up to 40 letters, numbers, spaces, dots, dashes or underscores.',
  SELF_LINK: 'That is your own address. Paste the address of the agent.',
  ALREADY_LINKED: 'This agent is already linked.',
  TOO_MANY_AGENTS: 'You can link up to 5 agents. Revoke one first.',
  RATE_LIMITED: 'Too many attempts. Try again in an hour.',
  NOT_CONFIGURED: 'Agents are not available on this server yet.',
};

function short(a: string) { return `${a.slice(0, 6)}…${a.slice(-4)}`; }

export function AgentsSettingsPanel() {
  const agentEntry = useAgentEntry();
  const t = useT();
  const { status, agents, refresh } = useLinkedAgents();
  const [address, setAddress] = useState('');
  const [name, setName] = useState('Claude Code');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const active = agents.filter((a) => !a.revokedAt);
  const valid = ADDRESS_RE.test(address.trim()) && NAME_RE.test(name.trim());

  async function link() {
    if (!valid || busy) return;
    setBusy(true); setError(null); setNewKey(null);
    try {
      const res = await fetch('/api/agents', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: address.trim(), name: name.trim() }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) { setError(ERRORS[body?.error] ?? 'The agent was not linked. Try again.'); return; }
      setNewKey(String(body.agentKey));
      setAddress('');
      await refresh();
    } catch {
      setError('The agent was not linked. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!res.ok) setError('The agent was not revoked. Try again.');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto w-full px-4 py-5 pb-16 space-y-5" data-testid="agents-settings">
      <div className="lg-card rounded-[20px] border border-[#e8e8e6] bg-white p-5 space-y-2">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-[#141900]"><Bot size={18} strokeWidth={2} aria-hidden="true" />Ledger Agent</p>
        <p className="text-[14px] leading-relaxed text-[#4b4f3b]">{t('A linked agent, such as Claude Code on your computer, can message you here and ask before risky steps. It has its own identity, sees only your chat with it, and cannot send money or act as you.')}</p>
      </div>

      {agentEntry && (
        <div className="lg-card rounded-[20px] border border-[#e8e8e6] bg-white p-5 space-y-3">
          <p className="text-[15px] font-semibold text-[#141900]">{t('Ask on this device')}</p>
          <p className="text-[14px] leading-relaxed text-[#4b4f3b]">{t('Claude answers here with your own Anthropic key, with no computer. Your questions go straight to Anthropic, not through Ledger Chat.')}</p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: that page has its own policy (middleware.ts) */}
          <a href={AGENT_CHAT_PATH} className="lg-ink inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#141900] text-[14px] font-semibold text-white" data-testid="open-agent-chat">{t('Open Ledger Agent')}</a>
        </div>
      )}

      {status === 'off' ? (
        <p className="text-[14px] text-[#626554]">{t('Agents are not available on this server yet.')}</p>
      ) : (
        <>
          <AgentInstall />
          <AgentLinkByCode />

          <details className="lg-card rounded-[20px] border border-[#e8e8e6] bg-white p-5">
            <summary className="min-h-[28px] cursor-pointer text-[14px] font-semibold text-[#141900]">{t('Link by hand instead')}</summary>
            <div className="mt-3 space-y-3">
            <label className="block text-[13px] text-[#4b4f3b]">
              {t('Agent address')}
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x…" spellCheck={false} autoComplete="off" className="mt-1 w-full rounded-[12px] border border-[#e8e8e6] px-3 py-2 font-mono text-[13px]" />
            </label>
            <label className="block text-[13px] text-[#4b4f3b]">
              {t('Name shown on its messages')}
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1 w-full rounded-[12px] border border-[#e8e8e6] px-3 py-2 text-[14px]" />
            </label>
            <button type="button" disabled={!valid || busy} onClick={link} className="lg-ink min-h-[44px] w-full rounded-full bg-[#141900] text-[14px] font-semibold text-white disabled:opacity-50">{busy ? t('Linking…') : t('Link agent')}</button>
            </div>
          </details>
          {error && <p className="text-[13px] text-[#c0362c]" role="alert">{t(error)}</p>}

          {newKey && (
            <div className="rounded-[20px] border border-[#141900] bg-[#f9f3ea] p-5 space-y-2" data-testid="agent-key-once">
              <p className="text-[14px] font-semibold text-[#141900]">{t('Agent key')}</p>
              <p className="text-[13px] text-[#4b4f3b]">{t('Copy it into LEDGERCHAT_AGENT_KEY on the computer where the agent runs. Ledger Chat will not show this again.')}</p>
              <code className="block break-all rounded-[10px] bg-white p-3 font-mono text-[12.5px] text-[#141900]">{newKey}</code>
              <button type="button" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#141900]" onClick={() => { void navigator.clipboard?.writeText(newKey).then(() => setCopied(true)); }}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied ? t('Copied') : t('Copy')}
              </button>
            </div>
          )}

          <div className="lg-card rounded-[20px] border border-[#e8e8e6] bg-white p-5 space-y-3">
            <p className="text-[14px] font-semibold text-[#141900]">{t('Linked agents')}</p>
            {active.length === 0 ? (
              <p className="text-[13.5px] text-[#626554]">{t('No agents linked.')}</p>
            ) : (
              <ul className="divide-y divide-[#f2ede4]">
                {active.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-[#141900]">{a.name}</p>
                      <p className="font-mono text-[12px] text-[#626554]">{short(a.agentAddress)} · {a.lastUsedAt ? t('Last used {date}', { date: new Date(a.lastUsedAt).toLocaleString() }) : t('Not used yet')}</p>
                    </div>
                    <button type="button" disabled={busy} onClick={() => revoke(a.id)} className="inline-flex items-center gap-1 rounded-full border border-[#e8e8e6] px-3 py-1.5 text-[13px] font-semibold text-[#c0362c] disabled:opacity-50">
                      <Trash2 size={14} aria-hidden="true" />{t('Revoke')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
