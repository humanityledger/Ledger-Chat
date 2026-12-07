'use client';

/**
 * The visible step "Second check by a hardware enclave" of a payment through Oxide (prompt F2.3).
 * A failure always says that nothing was sent, and offers to try again; there is no path around the
 * enclave (lib/aztec/oxide/enclave.ts ENCLAVE_MESSAGES).
 */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import { Notice, TextButton } from '@/components/zk/wallet/WalletUI';
import { ENCLAVE_MESSAGES, type EnclaveFailure } from '@/lib/aztec/oxide/enclave';

export type SecondCheckState = { kind: 'checking' } | { kind: 'passed' } | { kind: 'failed'; reason: EnclaveFailure };

export const SECOND_CHECK_TEXT = {
  checking: 'Second check by a hardware enclave…',
  passed: 'Second check passed: the enclave signed this payment.',
  retry: 'Try again',
} as const;

export function OxideSecondCheck({ state, onRetry }: { state: SecondCheckState; onRetry: () => void }) {
  const t = useT();
  if (state.kind === 'failed') {
    return (
      <div data-testid="oxide-second-check" data-state="failed">
        <Notice tone="bad" action={<TextButton onClick={onRetry}>{t(SECOND_CHECK_TEXT.retry)}</TextButton>}>
          {t(ENCLAVE_MESSAGES[state.reason])}
        </Notice>
      </div>
    );
  }
  return (
    <div data-testid="oxide-second-check" data-state={state.kind} role="status" className="text-[14px]">
      {t(state.kind === 'checking' ? SECOND_CHECK_TEXT.checking : SECOND_CHECK_TEXT.passed)}
    </div>
  );
}
