'use client';
/**
 * A message from one of the signed-in person's own linked agents (docs/design/AGENT_BRIDGE.md §3).
 *
 * Shown only when the DM's peer address is an active AgentLink of this account: the text alone
 * proves nothing. The label always uses the name the person gave the link, never the name the agent
 * writes in its message, so an agent cannot pass for another. Agents never get the gold tick.
 *
 * Buttons send the reply as plain text ("K7Q2 2") through the chat's normal send path
 * (AGENT_REPLY_EVENT, handled in components/terminal/LedgerChatV2.tsx), so what the agent receives
 * is exactly what the person sees in the chat.
 */
import React, { useState } from 'react';
import { Bot, ShieldAlert } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { AGENT_REPLY_EVENT, type AgentReplyDetail } from '@/lib/agents/linked-agents';
import { agentReply, type AgentMessage } from '@/lib/agents/protocol';

const CARD = 'lg-card rounded-[18px] border border-[#e4e7ec] bg-white px-4 py-3 max-w-[340px] text-left';

export function sendAgentReply(peerAddress: string, text: string) {
  const detail: AgentReplyDetail = { text, peerAddress: peerAddress.toLowerCase() };
  window.dispatchEvent(new CustomEvent<AgentReplyDetail>(AGENT_REPLY_EVENT, { detail }));
}

export function AgentLabel({ name }: { name: string }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef0f3] px-2 py-0.5 text-[11.5px] font-semibold text-[#3f4552]" data-testid="agent-label">
      <Bot size={12} strokeWidth={2.2} aria-hidden="true" />
      {t('Agent · {name}', { name })}
    </span>
  );
}

export interface AgentMessageCardProps {
  message: AgentMessage;
  /** The name the person gave this agent when linking it. */
  linkName: string;
  /** The agent's address: replies go only to this conversation. */
  peerAddress: string;
}

export const AgentMessageCard = React.memo(function AgentMessageCard({ message, linkName, peerAddress }: AgentMessageCardProps) {
  const t = useT();
  const [sent, setSent] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const reply = (text: string, shown: string) => {
    if (sent) return;
    setSent(shown);
    sendAgentReply(peerAddress, text);
  };

  if (message.kind === 'withdrawn') {
    return (
      <div className={CARD} data-testid="agent-withdrawn">
        <AgentLabel name={linkName} />
        <p className="mt-2 text-[13.5px] text-[#5f6673]">{t('The agent withdrew question {code}. No answer is needed.', { code: message.code })}</p>
      </div>
    );
  }

  if (message.kind === 'notice') {
    return (
      <div className={CARD} data-testid="agent-notice">
        <div className="flex items-center gap-2">
          <AgentLabel name={linkName} />
          {message.urgent && <span className="rounded-full bg-[#fdecea] px-2 py-0.5 text-[11.5px] font-semibold text-[#b3261e]">{t('Urgent')}</span>}
        </div>
        <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#15171c]">{message.body}</p>
      </div>
    );
  }

  const isApproval = message.kind === 'approval';
  return (
    <div className={CARD} data-testid={isApproval ? 'agent-approval' : 'agent-question'}>
      <div className="flex flex-wrap items-center gap-2">
        <AgentLabel name={linkName} />
        <span className="text-[11.5px] font-mono tracking-[0.06em] text-[#5f6673]">{message.code}</span>
        {isApproval && message.risk && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${message.risk === 'high' ? 'bg-[#fdecea] text-[#b3261e]' : message.risk === 'medium' ? 'bg-[#fff4e0] text-[#8a5300]' : 'bg-[#eef0f3] text-[#3f4552]'}`}>
            <ShieldAlert size={12} strokeWidth={2.2} aria-hidden="true" />
            {message.risk === 'high' ? t('High risk') : message.risk === 'medium' ? t('Medium risk') : t('Low risk')}
          </span>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#15171c]">{message.question}</p>

      {sent ? (
        <p className="mt-3 text-[13px] text-[#3f4552]" role="status">{t('You answered: {answer}', { answer: sent })}</p>
      ) : isApproval ? (
        confirming ? (
          <div className="mt-3 space-y-2">
            <p className="text-[13px] text-[#3f4552]">{t('Approve? The agent goes ahead as soon as it reads this.')}</p>
            <div className="flex gap-2">
              <button type="button" className="lg-ink min-h-[40px] flex-1 rounded-full bg-[#15171c] text-[13.5px] font-semibold text-white" onClick={() => reply(agentReply(message.code, 1), t('Approve'))}>{t('Yes, approve')}</button>
              <button type="button" className="min-h-[40px] flex-1 rounded-full border border-[#e4e7ec] text-[13.5px] font-semibold text-[#15171c]" onClick={() => setConfirming(false)}>{t('Back')}</button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <button type="button" className="lg-ink min-h-[40px] flex-1 rounded-full bg-[#15171c] text-[13.5px] font-semibold text-white" onClick={() => setConfirming(true)}>{t('Approve')}</button>
            <button type="button" className="min-h-[40px] flex-1 rounded-full border border-[#e4e7ec] text-[13.5px] font-semibold text-[#15171c]" onClick={() => reply(agentReply(message.code, 2), t('Decline'))}>{t('Decline')}</button>
          </div>
        )
      ) : message.options.length ? (
        <div className="mt-3 flex flex-col gap-2">
          {message.options.map((o, i) => (
            <button key={i} type="button" className="min-h-[40px] w-full rounded-[12px] border border-[#e4e7ec] px-3 text-left text-[13.5px] font-medium text-[#15171c] hover:bg-[#f7f8fa]" onClick={() => reply(agentReply(message.code, i + 1), o)}>
              <span className="mr-2 font-mono text-[#5f6673]">{i + 1}</span>{o}
            </button>
          ))}
        </div>
      ) : null}

      {!sent && (
        <p className="mt-2 text-[12px] text-[#5f6673]">{t('You can also reply in your own words, starting with {code}.', { code: message.code })}</p>
      )}
    </div>
  );
});
