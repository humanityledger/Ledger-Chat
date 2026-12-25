/**
 * lib/assistant/report.ts: reporting an answer of Ledger Chat Agent.
 *
 * The agent's page can talk to Anthropic and to nobody else (config.ts), so it cannot send a report itself. It leaves the
 * words in this tab and opens Support, where the person reads them, changes them and sends them, or does not. Read once.
 */
const KEY = 'hl:agent-report';
/** Room for the person's own words: a ticket holds 4,000 characters (lib/support/policy.ts). */
export const MAX_REPORTED = 3_000;
export const REPORT_PATH = '/support?category=abuse&from=agent';

export function keepForReport(answer: string): void {
  try { sessionStorage.setItem(KEY, answer.trim().slice(0, MAX_REPORTED)); } catch { /* storage closed: the form opens empty */ }
}

export function takeForReport(): string {
  try {
    const kept = sessionStorage.getItem(KEY) ?? '';
    sessionStorage.removeItem(KEY);
    return kept.slice(0, MAX_REPORTED);
  } catch { return ''; }
}
