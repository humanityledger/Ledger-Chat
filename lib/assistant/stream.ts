/**
 * lib/assistant/stream.ts: reads Anthropic's server-sent events and builds the answer.
 * Unknown events and blocks are ignored, as Anthropic asks: new ones can appear at any time.
 */
import { cite, CITE } from './request';
import { NO_USAGE, type Usage } from './models';
import type { Source } from './types';

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** The JSON of each event, however the network cuts the bytes. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Json> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  const parse = (chunk: string): Json | null => {
    const data = chunk.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
    if (!data) return null;
    try { const v: unknown = JSON.parse(data); return isObj(v) ? v : null; } catch { return null; }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
      rest = rest.replace(/\r\n/g, '\n');
      for (let at = rest.indexOf('\n\n'); at >= 0; at = rest.indexOf('\n\n')) {
        const event = parse(rest.slice(0, at));
        rest = rest.slice(at + 2);
        if (event) yield event;
      }
      if (done) { const last = parse(rest); if (last) yield last; return; }
    }
  } finally {
    // The caller may have stopped half way: let go of the connection.
    reader.cancel().then(() => reader.releaseLock(), () => undefined);
  }
}

/** Only addresses a person can safely open. */
export function webUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  try { const u = new URL(v); return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : null; } catch { return null; }
}

/** One request's answer as it grows. */
export class Answer {
  /** The blocks exactly as they came, to hand back when Anthropic pauses a long search. */
  readonly blocks: Json[] = [];
  usage: Usage = NO_USAGE;
  stop: string | null = null;
  finished = false;
  private partial = new Map<number, string>();

  add(e: Json): void {
    const i = typeof e.index === 'number' ? e.index : -1;
    switch (e.type) {
      case 'message_start': if (isObj(e.message)) this.count(e.message.usage); break;
      case 'content_block_start': if (i >= 0 && isObj(e.content_block)) this.blocks[i] = { ...e.content_block }; break;
      case 'content_block_delta': if (isObj(e.delta) && this.blocks[i]) this.grow(i, this.blocks[i], e.delta); break;
      case 'content_block_stop': this.close(i); break;
      case 'message_delta':
        if (isObj(e.delta) && typeof e.delta.stop_reason === 'string') this.stop = e.delta.stop_reason;
        this.count(e.usage);
        break;
      case 'message_stop': this.finished = true; break;
    }
  }

  private grow(i: number, b: Json, d: Json): void {
    const more = (field: string, v: unknown) => { if (typeof v === 'string') b[field] = `${typeof b[field] === 'string' ? b[field] : ''}${v}`; };
    if (d.type === 'text_delta') more('text', d.text);
    else if (d.type === 'thinking_delta') more('thinking', d.thinking);
    else if (d.type === 'signature_delta') more('signature', d.signature);
    else if (d.type === 'input_json_delta' && typeof d.partial_json === 'string') this.partial.set(i, (this.partial.get(i) ?? '') + d.partial_json);
    else if (d.type === 'citations_delta' && isObj(d.citation)) b.citations = [...(Array.isArray(b.citations) ? b.citations : []), d.citation];
  }

  private close(i: number): void {
    const json = this.partial.get(i);
    this.partial.delete(i);
    if (json && this.blocks[i]) { try { this.blocks[i].input = JSON.parse(json); } catch { this.blocks[i].input = {}; } }
  }

  /** The figures are running totals, and the last ones win. */
  private count(u: unknown): void {
    if (!isObj(u)) return;
    const has = (k: string) => k in u;
    const tools = isObj(u.server_tool_use) ? u.server_tool_use : null;
    this.usage = {
      input: has('input_tokens') ? num(u.input_tokens) : this.usage.input,
      output: has('output_tokens') ? num(u.output_tokens) : this.usage.output,
      cacheWrite: has('cache_creation_input_tokens') ? num(u.cache_creation_input_tokens) : this.usage.cacheWrite,
      cacheRead: has('cache_read_input_tokens') ? num(u.cache_read_input_tokens) : this.usage.cacheRead,
      searches: tools ? num(tools.web_search_requests) : this.usage.searches,
    };
  }

  /** What it is searching for right now, or null. */
  get searching(): string | null {
    const last = this.blocks[this.blocks.length - 1];
    if (!last || last.type !== 'server_tool_use' || last.name !== 'web_search') return null;
    return isObj(last.input) && typeof last.input.query === 'string' ? last.input.query : '';
  }

  /** Tokens written so far, thinking included: the answer's own count arrives only at the end. */
  get writtenChars(): number {
    return this.blocks.reduce((n, b) => n + (typeof b?.text === 'string' ? b.text.length : 0) + (typeof b?.thinking === 'string' ? b.thinking.length : 0), 0);
  }
}

/** The words of one or more requests of the same answer, with each source numbered once. */
export function wordsOf(answers: readonly Answer[]): { text: string; sources: Source[] } {
  const sources: Source[] = [];
  let text = ''; let gap = false;
  for (const b of answers.flatMap((a) => a.blocks)) {
    if (!b) continue;
    if (b.type !== 'text' || typeof b.text !== 'string') { gap = gap || b.type !== 'thinking'; continue; }
    // The marks are ours: a model or a page that writes them gets them removed.
    const words = b.text.replace(CITE, '').replace(/[\uE000\uE001]/g, '');
    if (!words) continue;
    text += `${gap && text ? '\n\n' : ''}${words}`;
    gap = false;
    const marks = new Set<number>();
    for (const c of Array.isArray(b.citations) ? b.citations : []) {
      const url = isObj(c) ? webUrl(c.url) : null;
      if (!url) continue;
      let n = sources.findIndex((x) => x.url === url);
      if (n < 0) { sources.push({ url, title: String((c as Json).title ?? '').slice(0, 200) || new URL(url).hostname }); n = sources.length - 1; }
      marks.add(n + 1);
    }
    text += [...marks].map(cite).join('');
  }
  return { text, sources };
}
