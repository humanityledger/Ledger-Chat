'use client';
/**
 * A message from one of the signed-in person's own linked agents (docs/design/AGENT_BRIDGE.md §3).
 *
 * Shown only when the DM's peer address is an active AgentLink of this account: the text alone
 * proves nothing. The label always uses the name the person gave the link, never the name the agent
 * writes in its message, so an agent cannot pass for another. Agents never get the gold tick.
 *
 * Buttons send the reply as plain text ("K7Q2 2", or a notice's "/stop" and "/more") through the chat's normal send path
 * (AGENT_REPLY_EVENT, handled in components/terminal/LedgerChatV2.tsx), so what the agent receives
 * is exactly what the person sees in the chat.
 */
import React, { useState } from 'react';
import { Bot, ChevronDown, ShieldAlert, Square } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { AGENT_REPLY_EVENT, type AgentReplyDetail } from '@/lib/agents/linked-agents';
import { agentActionText, agentReply, type AgentMessage } from '@/lib/agents/protocol';

const CARD = 'lg-card rounded-[18px] border border-[#e8e8e6] bg-white px-4 py-3 max-w-[340px] text-left';

export function sendAgentReply(peerAddress: string, text: string) {
  const detail: AgentReplyDetail = { text, peerAddress: peerAddress.toLowerCase() };
  window.dispatchEvent(new CustomEvent<AgentReplyDetail>(AGENT_REPLY_EVENT, { detail }));
}

export function AgentLabel({ name }: { name: string }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f2ede4] px-2 py-0.5 text-[11.5px] font-semibold text-[#4b4f3b]" data-testid="agent-label">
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
        <p className="mt-2 text-[13.5px] text-[#626554]">{t('The agent withdrew question {code}. No answer is needed.', { code: message.code })}</p>
      </div>
    );
  }

  if (message.kind === 'notice') {
    return (
      <div className={CARD} data-testid="agent-notice">
        <div className="flex items-center gap-2">
          <AgentLabel name={linkName} />
          {message.urgent && <span className="rounded-full bg-[#fdeeec] px-2 py-0.5 text-[11.5px] font-semibold text-[#c0362c]">{t('Urgent')}</span>}
        </div>
        <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#141900]">{message.body}</p>
        {message.action && agentActionText(message) && (sent ? (
          <p className="mt-3 text-[13px] text-[#4b4f3b]" role="status">{t('Sent: {action}', { action: sent })}</p>
        ) : (
          // ledgerchat-agent 3.2: the one action the notice offers, sent as the plain command it names
          // ("/stop T7Q2"); the id keeps an old card from stopping a newer task.
          <button
            type="button"
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e8e8e6] px-4 text-[13.5px] font-semibold text-[#141900]"
            onClick={() => reply(agentActionText(message)!, message.action === '/stop' ? t('Stop the task') : t('Show more'))}
            data-testid={message.action === '/stop' ? 'agent-action-stop' : 'agent-action-more'}
          >
            {message.action === '/stop' ? <Square size={14} strokeWidth={2.2} aria-hidden="true" /> : <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />}
            {message.action === '/stop' ? t('Stop the task') : t('Show more')}
          </button>
        ))}
      </div>
    );
  }

  const isApproval = message.kind === 'approval';
  return (
    <div className={CARD} data-testid={isApproval ? 'agent-approval' : 'agent-question'}>
      <div className="flex flex-wrap items-center gap-2">
        <AgentLabel name={linkName} />
        <span className="text-[11.5px] font-mono tracking-[0.06em] text-[#626554]">{message.code}</span>
        {isApproval && message.risk && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${message.risk === 'high' ? 'bg-[#fdeeec] text-[#c0362c]' : message.risk === 'medium' ? 'bg-[#fdf5e6] text-[#8f5b00]' : 'bg-[#f2ede4] text-[#4b4f3b]'}`}>
            <ShieldAlert size={12} strokeWidth={2.2} aria-hidden="true" />
            {message.risk === 'high' ? t('High risk') : message.risk === 'medium' ? t('Medium risk') : t('Low risk')}
          </span>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#141900]">{message.question}</p>

      {sent ? (
        <p className="mt-3 text-[13px] text-[#4b4f3b]" role="status">{t('You answered: {answer}', { answer: sent })}</p>
      ) : isApproval ? (
        confirming ? (
          <div className="mt-3 space-y-2">
            <p className="text-[13px] text-[#4b4f3b]">{t('Approve? The agent goes ahead as soon as it reads this.')}</p>
            <div className="flex gap-2">
              <button type="button" className="lg-ink min-h-[40px] flex-1 rounded-full bg-[#141900] text-[13.5px] font-semibold text-white" onClick={() => reply(agentReply(message.code, 1), t('Approve'))}>{t('Yes, approve')}</button>
              <button type="button" className="min-h-[40px] flex-1 rounded-full border border-[#e8e8e6] text-[13.5px] font-semibold text-[#141900]" onClick={() => setConfirming(false)}>{t('Back')}</button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <button type="button" className="lg-ink min-h-[40px] flex-1 rounded-full bg-[#141900] text-[13.5px] font-semibold text-white" onClick={() => setConfirming(true)}>{t('Approve')}</button>
            <button type="button" className="min-h-[40px] flex-1 rounded-full border border-[#e8e8e6] text-[13.5px] font-semibold text-[#141900]" onClick={() => reply(agentReply(message.code, 2), t('Decline'))}>{t('Decline')}</button>
          </div>
        )
      ) : message.options.length ? (
        <div className="mt-3 flex flex-col gap-2">
          {message.options.map((o, i) => (
            <button key={i} type="button" className="min-h-[40px] w-full rounded-[12px] border border-[#e8e8e6] px-3 text-left text-[13.5px] font-medium text-[#141900] hover:bg-[#f9f3ea]" onClick={() => reply(agentReply(message.code, i + 1), o)}>
              <span className="mr-2 font-mono text-[#626554]">{i + 1}</span>{o}
            </button>
          ))}
        </div>
      ) : null}

      {!sent && (
        <p className="mt-2 text-[12px] text-[#626554]">{t('You can also reply in your own words, starting with {code}.', { code: message.code })}</p>
      )}
    </div>
  );
});
