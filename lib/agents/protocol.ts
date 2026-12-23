/**
 * lib/agents/protocol.ts: the agent message grammar, version 1 (21 Dec 2026, docs/design/AGENT_BRIDGE.md).
 *
 * An agent linked with packages/ledgerchat-agent writes plain XMTP text that any client can read,
 * in a shape Ledger Chat can recognise and turn into a card with buttons:
 *
 *   [Name] <text>                                  a notice
 *   [Name] Urgent: <text>                          an urgent notice
 *   [Name] Question K7Q2\n<question>\n\n1) A   2) B\n\n<hint>
 *   [Name] Approval K7Q2\n<what>\n\nRisk: high\n\n1) Approve   2) Decline\n\n<hint>
 *   [Name] Question K7Q2 withdrawn.                the agent no longer needs the answer
 *   [Name] <text>\n\n→ /stop T7Q2                  a notice with one action (ledgerchat-agent 3.2):
 *                                                  "→ /stop T7Q2" (stop task T7Q2) or "→ /more T7Q2"
 *                                                  (the rest of that answer); a button sends the command
 *
 * The person replies with plain text: "K7Q2 1", or their own words. The package
 * (packages/ledgerchat-agent/src/bridge.js) formats exactly this; test/unit/agents/protocol.test.ts
 * parses the package's real output so the two sides cannot drift apart.
 *
 * Pure: no I/O, no React. A message is only ever shown as an agent card when its sender is one of the
 * signed-in person's own linked agents (lib/agents/linked-agents.ts): text alone proves nothing.
 */

export const AGENT_PROTOCOL_VERSION = 1;
export const AGENT_CODE_RE = /^[A-HJ-NP-Z2-9]{4}$/;
export const MAX_AGENT_OPTIONS = 6;

export type AgentRisk = 'low' | 'medium' | 'high';

/** The commands a notice may offer as a button. The package (src/notices.js ACTIONS) sends only these. */
export const AGENT_ACTIONS = ['/more', '/stop'] as const;
export type AgentAction = (typeof AGENT_ACTIONS)[number];
const ACTION_BLOCK = /\n\n→ (\/more|\/stop)(?: ([A-HJ-NP-Z2-9]{4}))?$/;

export type AgentMessage =
  | { kind: 'notice'; agent: string; body: string; urgent: boolean; action?: AgentAction; actionId?: string }
  | { kind: 'question'; agent: string; code: string; question: string; options: string[] }
  | { kind: 'approval'; agent: string; code: string; question: string; risk: AgentRisk | null; options: string[] }
  | { kind: 'withdrawn'; agent: string; code: string };

const NAME = '[\\p{L}\\p{N} ._-]{1,40}';
const HEAD = new RegExp(`^\\[(${NAME})\\] `, 'u');
const ASK_HEAD = /^(Question|Approval) ([A-HJ-NP-Z2-9]{4})$/;
const WITHDRAWN = /^Question ([A-HJ-NP-Z2-9]{4}) withdrawn\.$/;
const OPTIONS_LINE = /^1\) .+/;
const RISK_LINE = /^Risk: (low|medium|high)$/;
const HINT_LINE = /^(Reply with the number or in your own words\.|Reply in your own words\.|Reply 1 to approve\. Anything else declines\.)$/;
const MAX_LEN = 4000;

/** Split "1) Yes   2) No, keep it   3) Later" into its options; null if the numbering is not 1..n. */
export function parseOptionsLine(line: string): string[] | null {
  const parts = line.split(/\s{3}(?=\d\) )/);
  if (parts.length < 1 || parts.length > MAX_AGENT_OPTIONS) return null;
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i].match(/^(\d)\) (.+)$/);
    if (!m || Number(m[1]) !== i + 1) return null;
    const text = m[2].trim();
    if (!text || text.length > 80) return null;
    out.push(text);
  }
  return out;
}

/** Recognise an agent message. Returns null for anything that does not follow the grammar exactly. */
export function parseAgentMessage(raw: unknown): AgentMessage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_LEN) return null;
  const text = raw.replace(/\r\n/g, '\n');
  const head = text.match(HEAD);
  if (!head) return null;
  const agent = head[1].trim();
  if (!agent) return null;
  const rest = text.slice(head[0].length);
  const lines = rest.split('\n');
  const first = lines[0];

  const w = first.match(WITHDRAWN);
  if (w && lines.length === 1) return { kind: 'withdrawn', agent, code: w[1] };

  const ask = first.match(ASK_HEAD);
  if (ask) {
    const kind = ask[1] === 'Approval' ? 'approval' : 'question';
    const code = ask[2];
    // Body: question lines, then optional blocks separated by blank lines (risk, options, hint).
    const blocks = lines.slice(1).join('\n').split(/\n\n/);
    const question = (blocks.shift() ?? '').trim();
    if (!question) return null;
    let options: string[] = [];
    let risk: AgentRisk | null = null;
    for (const b of blocks) {
      const s = b.trim();
      if (!s) continue;
      const r = s.match(RISK_LINE);
      if (r) { if (risk) return null; risk = r[1] as AgentRisk; continue; }
      if (OPTIONS_LINE.test(s) && !s.includes('\n')) {
        if (options.length) return null;
        const o = parseOptionsLine(s);
        if (!o) return null;
        options = o;
        continue;
      }
      if (HINT_LINE.test(s)) continue;
      return null; // anything else breaks the grammar: show it as ordinary text
    }
    if (kind === 'approval') {
      if (options.length !== 2 || options[0] !== 'Approve' || options[1] !== 'Decline') return null;
      return { kind, agent, code, question, risk, options };
    }
    if (risk) return null;
    return { kind, agent, code, question, options };
  }

  // A malformed question or approval is shown as plain text, never as a notice that looks answered.
  if (/^(Question|Approval) /.test(first)) return null;
  const urgent = first.startsWith('Urgent: ');
  let body = (urgent ? rest.slice('Urgent: '.length) : rest).trim();
  // A last block "→ /more" or "→ /stop" becomes a button; anything else after "→ " stays text.
  const act = body.match(ACTION_BLOCK);
  if (act) body = body.slice(0, act.index).trim();
  if (!body) return null;
  if (!act) return { kind: 'notice', agent, body, urgent };
  return act[2] ? { kind: 'notice', agent, body, urgent, action: act[1] as AgentAction, actionId: act[2] } : { kind: 'notice', agent, body, urgent, action: act[1] as AgentAction };
}

/** What a notice's button sends: "/stop T7Q2", so the agent acts on that task or answer and on no other. */
export function agentActionText(m: { action?: AgentAction; actionId?: string }): string | null {
  if (!m.action || !AGENT_ACTIONS.includes(m.action)) return null;
  if (m.actionId !== undefined && !AGENT_CODE_RE.test(m.actionId)) return null;
  return m.actionId ? `${m.action} ${m.actionId}` : m.action;
}

/** The reply a button sends: "K7Q2 2". The package reads the code, then the option number. */
export function agentReply(code: string, choice: number | string): string {
  if (!AGENT_CODE_RE.test(code)) throw new Error('bad agent question code');
  if (typeof choice === 'number') {
    if (!Number.isInteger(choice) || choice < 1 || choice > MAX_AGENT_OPTIONS) throw new Error('bad option number');
    return `${code} ${choice}`;
  }
  const t = String(choice).trim();
  if (!t) throw new Error('empty reply');
  return `${code} ${t}`.slice(0, 2000);
}

/** The code a reply answers, if it starts with one ("K7Q2 yes", "#k7q2: yes"). */
export function replyCode(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const m = text.match(/^#?([A-HJ-NP-Z2-9]{4})\b/i);
  return m ? m[1].toUpperCase() : null;
}
