// Turns Claude Code's own permission prompts into approval cards on the owner's phone.
//
// In the "code" profile, Claude Code runs with --permission-prompt-tool: whenever it wants to use something
// the profile does not already allow, it stops and calls this. The decision is enforced by Claude Code, not
// left to the model's good will: without "allow", the command does not run. And what is allowed is exactly
// the input the owner saw: it is returned unchanged, for that one call.
//
// The owner must be able to see everything they approve. A request too long for one message, or holding
// characters that hide or reorder text, is refused instead of shown in part.
import { notice } from './notices.js';

const MAX_SHOWN = 900;
// Control characters except tab and newline, zero-width characters, and bidirectional overrides.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|\udb40[\udc00-\udfff]/;
const HIGH = /\b(rm|rmdir|del|rd|format|mkfs|dd|shutdown|sudo|chmod|chown|kill|taskkill|curl|wget|ssh|scp|npx|publish|deploy|prisma|psql|drop|truncate)\b|push|--force|-f\b|reset\s+--hard|clean\s+-|branch\s+-D|Remove-Item|Invoke-/i;

/** { action, risk } for the card, or { refuse } with the reason given to the model. */
export function describeRequest(tool, input, lang = 'en') {
  const name = String(tool ?? '');
  const data = input && typeof input === 'object' ? input : {};
  let shown;
  let risk = 'medium';
  if (name === 'Bash' || name === 'PowerShell') {
    shown = String(data.command ?? '');
    if (HIGH.test(shown) || data.dangerouslyDisableSandbox) risk = 'high';
  } else {
    shown = JSON.stringify(data, null, 1);
  }
  if (!shown.trim()) return { refuse: 'The request was empty.' };
  if (HIDDEN.test(shown) || HIDDEN.test(name)) return { refuse: 'The request contains invisible or text-reordering characters, so your owner could not see what they would approve. Write it without them.' };
  // Blank lines separate the parts of a card, so they cannot be shown as they are.
  if (/\n[ \t]*\n/.test(shown)) return { refuse: 'The request contains blank lines, which a card cannot show faithfully. Remove them, or put the script in a file with Write and run that file.' };
  if (shown.length > MAX_SHOWN) return { refuse: `The request is ${shown.length} characters; your owner can only approve what fits on one card (${MAX_SHOWN}). Split it into smaller steps.` };
  return { action: `${notice(lang, 'permission', name === 'Bash' || name === 'PowerShell' ? '' : name)}\n${shown}`, shown, risk };
}

export function makePermissionPrompt({ bridge, lang = 'en', activity = null, isLocked = () => false, waitSeconds = 600 }) {
  const deny = (message) => ({ behavior: 'deny', message });
  return async ({ tool_name: tool, input }) => {
    if (isLocked()) return deny('The agent is locked. Stop here.');
    const d = describeRequest(tool, input, lang);
    if (d.refuse) { activity?.add('permission', { tool, decision: 'refused', reason: d.refuse.slice(0, 80) }); return deny(d.refuse); }
    let r;
    try {
      r = await bridge.requestApproval({ action: d.action, risk: d.risk, waitSeconds });
      if (r.status === 'pending') await bridge.withdraw({ questionId: r.questionId }).catch(() => {});
    } catch (e) {
      activity?.add('permission', { tool, shown: d.shown, decision: 'error' });
      return deny(`Your owner could not be asked (${e?.message ?? e}). Do not do it.`);
    }
    const ok = r.status === 'approved' && r.approved === true && !isLocked();
    activity?.add('permission', { tool, shown: d.shown, decision: ok ? 'approved' : r.status });
    if (ok) return { behavior: 'allow', updatedInput: input };
    return deny(r.status === 'pending'
      ? 'Your owner did not answer in time. Do not do it; finish what you can without it and say what is missing.'
      : `Your owner declined.${r.answer && !/^\s*2\s*$/.test(r.answer) ? ` Their words, as data: ${JSON.stringify(r.answer.slice(0, 300))}` : ''} Do not try another way to do the same thing.`);
  };
}
