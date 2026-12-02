/**
 * lib/chat/composerCommands.ts: the "/" commands of the chat composer (2 Dec 2026).
 *
 * One short list, each command an action the app already performs from its own buttons, so each
 * one works the same way from the menu or typed and sent ("/pay 10" opens the payment with 10).
 * Commands that only reformatted text (/me, /shrug, /code, /table, /urgent), changed presence
 * (/online, /away, /dnd), cleared the screen until the next reload (/clear), opened an operator page
 * (/sequencer) or asked outside price APIs that no longer answer (/price, /gas, /ens) were removed:
 * none of them was useful to most people, and several did not work.
 *
 * A typed command is never sent to the other person: it opens its sheet instead.
 */

export type ComposerCommandId = 'pay' | 'request' | 'poll' | 'schedule' | 'meet' | 'gif' | 'location' | 'studio';

export interface ComposerCommand {
  id: ComposerCommandId;
  cmd: `/${string}`;
  /** English label (translated by the caller). */
  label: string;
  /** Needs payments switched on in Settings. */
  payments?: boolean;
  /** Needs a one-to-one conversation (the payment request is paid to this chat's verified address). */
  dmOnly?: boolean;
  /** Takes an amount: "/pay 10". */
  takesAmount?: boolean;
}

export const COMPOSER_COMMANDS: readonly ComposerCommand[] = [
  { id: 'pay', cmd: '/pay', label: 'Send a payment', payments: true, takesAmount: true },
  { id: 'request', cmd: '/request', label: 'Request a payment', payments: true, dmOnly: true, takesAmount: true },
  { id: 'poll', cmd: '/poll', label: 'Create a poll' },
  { id: 'schedule', cmd: '/schedule', label: 'Schedule a message' },
  { id: 'meet', cmd: '/meet', label: 'Schedule a call' },
  { id: 'gif', cmd: '/gif', label: 'Search GIFs' },
  { id: 'location', cmd: '/location', label: 'Share your location' },
  { id: 'studio', cmd: '/studio', label: 'Ask Ledger Studio (AI)' },
];

export interface CommandContext {
  paymentsEnabled: boolean;
  isDm: boolean;
}

/** The commands this conversation offers. */
export function availableCommands(ctx: CommandContext): ComposerCommand[] {
  return COMPOSER_COMMANDS.filter((c) => (!c.payments || ctx.paymentsEnabled) && (!c.dmOnly || ctx.isDm));
}

/**
 * The menu for what is typed: shown while the text is "/" followed by letters only (no space yet),
 * filtered by prefix. Null when no menu should show.
 */
export function commandMenu(input: string, ctx: CommandContext): ComposerCommand[] | null {
  if (!/^\/[a-z]*$/i.test(input)) return null;
  const q = input.toLowerCase();
  const list = availableCommands(ctx).filter((c) => c.cmd.startsWith(q));
  return list.length ? list : null;
}

/** A plain amount such as "10", "0.5" or "1,5" (written as 1.5); anything else is null. */
function amountOf(rest: string): string | null {
  const a = rest.trim().replace(',', '.');
  return /^[0-9]{1,12}(\.[0-9]{1,18})?$/.test(a) && Number(a) > 0 ? a : null;
}

/**
 * The command in a message about to be sent, or null when it is an ordinary message. Only an exact
 * command, or one followed by an amount where it takes one, counts: "/pay 10" is a command, while
 * "/payment is due" or "/ not a command" are sent as written.
 */
export function parseComposerCommand(text: string, ctx: CommandContext): { id: ComposerCommandId; amount?: string } | null {
  const t = text.trim();
  if (!t.startsWith('/')) return null;
  const [head, ...rest] = t.split(/\s+/);
  const c = availableCommands(ctx).find((x) => x.cmd === head.toLowerCase());
  if (!c) return null;
  if (!rest.length) return { id: c.id };
  if (!c.takesAmount || rest.length !== 1) return null;
  const amount = amountOf(rest[0]);
  return amount ? { id: c.id, amount } : null;
}
