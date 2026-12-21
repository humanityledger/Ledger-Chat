'use client';
/**
 * E-1005: "Copy diagnostics" for support. Copies formatSafeDiagnostics (allowlisted version, network and phase, and
 * the last error ids from memory): no keys, amounts, addresses or raw errors. No network request.
 */
import React, { useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { formatSafeDiagnostics } from '@/lib/errors/catalog';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyDiagnostics({ network, phase }: { network: string; phase: string }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    // No build version reaches the browser today (follow-up: expose one without a new env variable).
    const text = formatSafeDiagnostics({ version: 'unknown', network, phase });
    setState((await copyText(text)) ? 'copied' : 'failed');
    setTimeout(() => setState('idle'), 2500);
  };
  return (
    <div className="px-1 py-2 flex items-center justify-between gap-3 text-[13px] text-[#5b606b]" data-testid="copy-diagnostics">
      <span>{t('For support: version, network and recent error codes. No keys, amounts or addresses.')}</span>
      <button type="button" className="shrink-0 underline font-medium text-[#15171c]" onClick={() => void copy()} aria-live="polite">
        {state === 'copied' ? t('Copied') : state === 'failed' ? t('Could not copy') : t('Copy diagnostics')}
      </button>
    </div>
  );
}
