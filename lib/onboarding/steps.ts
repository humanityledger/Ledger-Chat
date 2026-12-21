/**
 * lib/onboarding/steps.ts — the "Step n of N" line of the first-run steps (design 001).
 *
 * The flow in components/chat/LedgerChatOnboarding.tsx has five steps with a PIN lock and four
 * without: step 4 (the PIN) is skipped, so the last step keeps its number 5. The line shows the
 * position the person sees, never a number above the total.
 */
export function shownOnboardingStep(step: number, total: number): number {
  if (!Number.isFinite(step) || !Number.isFinite(total) || total < 1) return 1;
  return Math.min(Math.max(1, Math.floor(step)), Math.floor(total));
}
