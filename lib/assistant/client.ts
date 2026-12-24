/**
 * lib/assistant/client.ts: the only file that talks to Anthropic, straight from this device.
 * The key travels in one header, to one address (config.ts), and is in no log, error or address.
 */
import { API_ORIGIN } from './config';
import { addUsage, NO_USAGE, type Usage } from './models';
import { API_VERSION, type ApiMessage, type Prepared } from './request';
import { Answer, readEvents, wordsOf } from './stream';
import type { Ending, Source } from './types';

export type Trouble =
  | 'offline' | 'key' | 'browser' | 'credit' | 'forbidden' | 'model' | 'large' | 'rate' | 'busy' | 'search' | 'declined';

export class AgentError extends Error {
  constructor(readonly trouble: Trouble, /** Seconds to wait, when Anthropic says so. */ readonly wait = 0, /** Anthropic's own words, for a request it turned down. */ readonly said = '') {
    super(trouble);
  }
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
const browserFetch: Fetch = (url, init) => fetch(url, init);

function call(f: Fetch, key: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  return f(`${API_ORIGIN}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': API_VERSION,
      // Anthropic's own name for "this comes from a browser and I know the key is in it": the key is the person's, on their device.
      'anthropic-dangerous-direct-browser-access': 'true',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
  });
}

/** What went wrong, in terms the page can explain. */
export function troubleOf(status: number, type: string, message: string): Trouble {
  if (/CORS requests are not allowed/i.test(message)) return 'browser';
  if (/credit balance|billing/i.test(message) || type === 'billing_error' || status === 402) return 'credit';
  if (/web search is not enabled/i.test(message)) return 'search';
  if (status === 401 || type === 'authentication_error') return 'key';
  if (status === 403 || type === 'permission_error') return 'forbidden';
  if (status === 404 || type === 'not_found_error') return 'model';
  if (status === 413 || type === 'request_too_large' || /prompt is too long/i.test(message)) return 'large';
  if (status === 429 || type === 'rate_limit_error') return 'rate';
  if (status >= 500 || type === 'overloaded_error' || type === 'api_error') return 'busy';
  return 'declined';
}

async function failure(res: Response): Promise<AgentError> {
  let type = ''; let message = '';
  try {
    const v = (await res.json()) as { error?: { type?: unknown; message?: unknown } };
    type = String(v?.error?.type ?? ''); message = String(v?.error?.message ?? '');
  } catch { type = ''; } // no JSON in the answer: the status says enough
  const wait = Number(res.headers.get('retry-after'));
  return new AgentError(troubleOf(res.status, type, message), Number.isFinite(wait) && wait > 0 ? Math.min(3600, Math.ceil(wait)) : 0, message.slice(0, 300));
}

const reach = async (go: () => Promise<Response>, signal?: AbortSignal): Promise<Response> => {
  let res: Response;
  try { res = await go(); } catch (e) { if (signal?.aborted) throw e; throw new AgentError('offline'); }
  if (!res.ok) throw await failure(res);
  return res;
};

/** Asks for the list of models: free, sends nothing of the person's, and fails if the key is wrong. */
export async function checkKey(key: string, f: Fetch = browserFetch): Promise<string[]> {
  const res = await reach(() => call(f, key, '/v1/models?limit=100'));
  const v = (await res.json()) as { data?: Array<{ id?: unknown }> };
  return (Array.isArray(v?.data) ? v.data : []).map((m) => String(m?.id ?? ''));
}

/** Anthropic's own count of a prompt, free. Used for documents, whose length cannot be guessed from their size. */
export async function countTokens(key: string, body: Prepared['body'], f: Fetch = browserFetch, signal?: AbortSignal): Promise<number> {
  const { model, system, messages, tools } = body;
  const res = await reach(() => call(f, key, '/v1/messages/count_tokens', { model, system, messages, ...(tools ? { tools } : {}) }, signal), signal);
  const n = Number(((await res.json()) as { input_tokens?: unknown })?.input_tokens);
  if (!Number.isFinite(n) || n <= 0) throw new AgentError('busy');
  return Math.ceil(n);
}

export interface Reply { text: string; sources: Source[]; usage: Usage; ending: Ending; trouble?: AgentError }
export interface Progress { text: string; sources: Source[]; searching: string | null; /** Counted so far: the prompt is paid for as soon as this is not empty. */ usage: Usage }

/** Anthropic pauses a long search and expects it back to go on. */
const MAX_PAUSES = 3;

/**
 * Sends the request and reports the answer as it arrives. Once words have arrived nothing is thrown: what there is
 * comes back with how it ended, because it was paid for.
 */
export async function ask(p: { key: string; body: Prepared['body']; signal?: AbortSignal; onProgress?: (x: Progress) => void; fetch?: Fetch }): Promise<Reply> {
  const f = p.fetch ?? browserFetch;
  const answers: Answer[] = [];
  let messages: ApiMessage[] = p.body.messages;
  const close = (ending: Ending, trouble?: AgentError): Reply => ({
    ...wordsOf(answers), ending, trouble,
    usage: answers.reduce((u, a) => addUsage(u, a.finished ? a.usage : { ...a.usage, output: Math.max(a.usage.output, Math.ceil(a.writtenChars / 2)) }), NO_USAGE),
  });
  for (;;) {
    const answer = new Answer();
    try {
      const res = await reach(() => call(f, p.key, '/v1/messages', { ...p.body, messages }, p.signal), p.signal);
      if (!res.body) throw new AgentError('busy');
      answers.push(answer);
      for await (const e of readEvents(res.body)) {
        if (e.type === 'error') {
          const err = e.error as { type?: unknown; message?: unknown } | undefined;
          throw new AgentError(troubleOf(0, String(err?.type ?? 'api_error'), String(err?.message ?? '')));
        }
        answer.add(e);
        p.onProgress?.({ ...wordsOf(answers), searching: answer.searching, usage: answers.reduce((u, a) => addUsage(u, a.usage), NO_USAGE) });
      }
    } catch (e) {
      const trouble = e instanceof AgentError ? e : new AgentError('offline');
      if (p.signal?.aborted) return close('stopped');
      // Something was counted, so something was paid: say what, with whatever arrived.
      if (answers.some((a) => a.usage.input + a.usage.cacheRead + a.usage.cacheWrite > 0)) return close('broken', trouble);
      throw trouble;
    }
    if (p.signal?.aborted) return close('stopped');
    if (!answer.finished) return close('broken', new AgentError('offline'));
    if (answer.stop === 'pause_turn' && answers.length <= MAX_PAUSES) {
      messages = [...messages, { role: 'assistant', content: answer.blocks.filter(Boolean) }];
      continue;
    }
    if (answer.stop === 'refusal') return close('refused');
    return close(answer.stop === 'end_turn' || answer.stop === 'stop_sequence' ? 'done' : 'cut');
  }
}
