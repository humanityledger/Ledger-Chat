'use client';
/**
 * Ledger Chat Agent on the computer, installed with one line and nothing before it: no npm, no Node.js (docs/design/AGENT_BRIDGE.md
 * §6). In Settings > Ledger Chat Agent and on /agent/computer. On a phone it gives the address to open on the computer.
 */
import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { AGENT_COMPUTER_PATH, AGENT_INSTALL_ORIGIN, COMPUTERS, computerOf, installLine, type ComputerOs } from '@/lib/agents/install';

const OPEN: Record<ComputerOs, string> = {
  windows: 'Press the Windows key, type PowerShell and press Enter.',
  mac: 'Press Command and the space bar, type Terminal and press Enter.',
  linux: 'Open a terminal.',
};

function Line({ text }: { text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => { setCopied(false); }, [text]);
  return (
    <div className="flex items-center gap-2 rounded-[12px] bg-[#f9f3ea] px-3 py-1.5">
      <code className="min-w-0 flex-1 select-all break-all py-2 font-mono text-[13px] leading-snug text-[#141900]" data-testid="agent-install-line">{text}</code>
      <button type="button" className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-[13px] font-semibold text-[#141900]" onClick={() => { void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => undefined); }}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied ? t('Copied') : t('Copy')}
      </button>
    </div>
  );
}

export function AgentInstall() {
  const t = useT();
  const [os, setOs] = useState<ComputerOs>('windows');
  const [phone, setPhone] = useState(false);
  useEffect(() => { const here = computerOf(navigator); if (here) setOs(here); else setPhone(true); }, []);

  return (
    <div className="lg-card rounded-[20px] border border-[#e8e8e6] bg-white p-5 space-y-4" data-testid="agent-install">
      <div className="space-y-1.5">
        <p className="text-[15px] font-semibold text-[#141900]">{t('On your computer')}</p>
        <p className="text-[14px] leading-relaxed text-[#4b4f3b]">{t('Claude Code works on your computer and you give it tasks from this chat. It changes nothing unless you allow it.')}</p>
      </div>
      {phone ? (
        <div className="space-y-2">
          <p className="text-[14px] leading-relaxed text-[#141900]">{t('Open this address on the computer:')}</p>
          <Line text={`${AGENT_INSTALL_ORIGIN.replace('https://', '')}${AGENT_COMPUTER_PATH}`} />
        </div>
      ) : (
        <>
          <div className="flex gap-2" role="group" aria-label={t('Your computer')}>
            {COMPUTERS.map((c) => (
              <button key={c.os} type="button" aria-pressed={os === c.os} onClick={() => setOs(c.os)} className={`min-h-[44px] flex-1 rounded-full border text-[14px] font-semibold ${os === c.os ? 'lg-ink border-[#141900] bg-[#141900] text-white' : 'border-[#e8e8e6] text-[#141900]'}`}>{c.name}</button>
            ))}
          </div>
          <ol className="list-decimal space-y-3 pl-5 text-[14px] leading-relaxed text-[#141900]">
            <li>{t(OPEN[os])}</li>
            <li><span className="mb-2 block">{t('Paste this line and press Enter:')}</span><Line text={installLine(os)} /></li>
            <li>{t('Scan the QR it shows with your phone and approve. Then choose the folder it may look at.')}</li>
          </ol>
          <p className="text-[13px] leading-relaxed text-[#4b4f3b]">{t('Next time, open it with the Ledger Chat Agent icon.')}</p>
        </>
      )}
      <p className="text-[13px] leading-relaxed text-[#4b4f3b]">{t('It downloads about 250 MB and needs no administrator. If Claude Code is missing, it offers to install it: that takes a paid Claude plan or an Anthropic Console account.')}</p>
      <p className="text-[13px] font-semibold leading-relaxed text-[#141900]">{t('Never paste in a terminal a line that someone sends you. Copy it only from ledgerchat.org.')}</p>
    </div>
  );
}
