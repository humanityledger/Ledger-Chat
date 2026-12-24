/** What went wrong, said so that the person knows what to do next. */
import type { Translate } from '@/lib/i18n/runtime';
import type { AgentError, Trouble } from '@/lib/assistant/client';
import type { FileProblem } from '@/lib/assistant/files';

const TROUBLE: Record<Trouble, string> = {
  offline: 'Anthropic could not be reached. Check your connection and try again.',
  key: 'Anthropic does not accept this key. It may have been deleted, or part of it is missing.',
  browser: 'Your organisation does not allow keys to be used from a browser. Use a personal key.',
  credit: 'There is no credit left in your Anthropic account. Add some in their Console.',
  forbidden: 'This key is not allowed to do that. Look at its permissions in the Console.',
  model: 'Your account does not have this model. Choose another one in the settings.',
  large: 'This is too long. Send a shorter document, or start a new conversation.',
  rate: 'Too many messages in a short time for your account. Wait a little and try again.',
  busy: 'Anthropic is busy right now. Try again in a moment.',
  search: 'Web search is turned off in your Anthropic account. Turn it on in the Console, or ask without it.',
  declined: 'Anthropic did not accept this message.',
};

export function troubleText(t: Translate, e: AgentError): string {
  const words = t(TROUBLE[e.trouble]);
  if (e.trouble === 'rate' && e.wait > 0) return `${words} ${t('Seconds to wait: {n}.', { n: e.wait })}`;
  return e.trouble === 'declined' && e.said ? `${words} ${t('It said: {words}', { words: e.said })}` : words;
}

export const FILE_PROBLEM: Record<FileProblem, string> = {
  kind: 'Only photos and PDF documents can be added.',
  'pdf-large': 'This PDF is too large. The limit is 10 MB.',
  'pdf-locked': 'This PDF is protected with a password. Remove it first.',
  image: 'This photo could not be opened.',
  many: 'Up to 5 files in one message.',
  chat: 'The file of this message could not be opened. It may no longer be available.',
};
