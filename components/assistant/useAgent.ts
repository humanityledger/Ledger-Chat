'use client';
/**
 * components/assistant/useAgent.ts: everything the agent's page does, without how it looks.
 * The key is read from the store for each message and dropped; it is never in React state.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ASK_FIRST_MICRO, MAX_ANSWER, monthOf, planSend } from '@/lib/assistant/budget';
import { AgentError, ask, checkKey, countTokens, type Progress } from '@/lib/assistant/client';
import { toBase64, type Ready } from '@/lib/assistant/files';
import { keyTail, readKey, type KeyProblem } from '@/lib/assistant/key';
import { costMicro, modelOf, NO_USAGE } from '@/lib/assistant/models';
import { prepare, windowOf } from '@/lib/assistant/request';
import {
  addSpend, CONSENT, DEFAULT_PREFS, deleteAllChats, deleteChat, eraseAll, forgetKey, listChats, loadFile, loadKey, loadPrefs, newId, saveChat, saveFile, saveKey, savePrefs, spentIn,
} from '@/lib/assistant/store';
import type { AgentTurn, Chat, FileMeta, Prefs, Quote, Turn, UserTurn } from '@/lib/assistant/types';

/** A conversation left less than six hours ago is the one that opens. */
const RECENT_MS = 6 * 3_600_000;
export type Phase = 'loading' | 'setup' | 'ready' | 'nostore';
/** What stands between a message and its answer. "limit": it could pass the month's limit. "cost": it is dear, and waits for a yes. */
export type Halt = { kind: 'trouble'; error: AgentError } | { kind: 'limit'; left: number } | { kind: 'cost'; micro: number };
export type KeyResult = 'ok' | KeyProblem | AgentError;

const blank = (): Chat => ({ id: newId(), at: Date.now(), turns: [] });

export function useAgent(startFresh: boolean) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [tail, setTail] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(blank);
  const [chats, setChats] = useState<Chat[]>([]);
  const [spent, setSpent] = useState(0);
  const [live, setLive] = useState<Progress | null>(null);
  const [halt, setHalt] = useState<Halt | null>(null);
  const [left, setLeft] = useState(0);
  const running = useRef<AbortController | null>(null);
  /** The conversation on the screen, for an answer that ends after the person has gone to another one. */
  const onScreen = useRef(chat.id);
  onScreen.current = chat.id;
  /** Conversations erased while an answer was being written: it must not bring them back. */
  const erased = useRef(new Set<string>());

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const [p, key, all, used] = [await loadPrefs(), await loadKey(), await listChats(), await spentIn(monthOf())];
        if (gone) return;
        setPrefsState(p); setTail(key ? keyTail(key) : null); setChats(all); setSpent(used);
        if (!startFresh && all[0] && Date.now() - all[0].at < RECENT_MS) setChat(all[0]);
        setPhase(key && p.consent === CONSENT ? 'ready' : 'setup');
      } catch { if (!gone) setPhase('nostore'); }
    })();
    return () => { gone = true; running.current?.abort(); };
  }, [startFresh]);

  const setPrefs = useCallback((change: Partial<Prefs>) => {
    setPrefsState((p) => { const next = { ...p, ...change }; void savePrefs(next).catch(() => setPhase('nostore')); return next; });
    setHalt((h) => (h?.kind === 'limit' ? null : h));
  }, []);

  /** Saved only after Anthropic says it works. The person has agreed by then: the button asks for it. */
  const takeKey = useCallback(async (raw: string): Promise<KeyResult> => {
    const read = readKey(raw);
    if (!read.ok) return read.why;
    try { await checkKey(read.key); } catch (e) { return e instanceof AgentError ? e : new AgentError('offline'); }
    await saveKey(read.key);
    // Ask the browser not to clear this on its own when space runs low. It may say no.
    void navigator.storage?.persist?.().catch(() => false);
    setTail(keyTail(read.key)); setPrefs({ consent: CONSENT }); setHalt(null); setPhase('ready');
    return 'ok';
  }, [setPrefs]);

  const keep = useCallback(async (c: Chat) => {
    if (erased.current.has(c.id)) return;
    if (onScreen.current === c.id) setChat(c);
    await saveChat(c);
    // Erased in the moment it was being written.
    if (erased.current.has(c.id)) { await deleteChat(c); return; }
    setChats((all) => [c, ...all.filter((x) => x.id !== c.id)].sort((a, b) => b.at - a.at));
  }, []);

  /** Answers the last message of `c`. */
  const answer = useCallback(async (asked: Chat, agreed = false) => {
    if (running.current) return;
    let c = asked;
    const stop = new AbortController();
    running.current = stop;
    setHalt(null); setLive({ text: '', sources: [], searching: null, usage: NO_USAGE });
    const month = monthOf();
    let paid = 0;
    const pay = async (micro: number) => { const more = micro - paid; if (more <= 0) return; paid = micro; const total = await addSpend(month, more); setSpent(total); };
    // The person can leave this conversation, or erase it, at any moment: what is shown is then no longer about it.
    const here = () => running.current === stop;
    const tell = (h: Halt) => { if (here()) setHalt(h); };
    try {
      const key = await loadKey();
      if (!key) { setTail(null); setPhase('setup'); return; }
      const model = modelOf(prefs.model);
      const data = new Map<string, string>();
      for (const t of windowOf(c.turns)) for (const f of (t.role === 'user' && t.files) || []) { const b = await loadFile(f.id); if (b) data.set(f.id, toBase64(b)); }
      const make = (maxTokens: number) => prepare({ turns: c.turns, model: model.id, about: prefs.about, search: prefs.search, maxTokens, data: (id) => data.get(id) });
      const first = make(MAX_ANSWER);
      setLeft(first.left);
      const uncounted = windowOf(c.turns).flatMap((t) => (t.role === 'user' ? (t.files ?? []) : [])).filter((f) => f.kind === 'pdf' && !f.counted);
      let promptTokens = first.promptTokens;
      if (uncounted.length) {
        const all = await countTokens(key, first.body, undefined, stop.signal);
        const guess = uncounted.reduce((n, f) => n + f.tokens, 0);
        const each = Math.ceil(Math.max(500, all - (first.promptTokens - guess)) / uncounted.length);
        promptTokens = Math.max(all, first.promptTokens - guess);
        const known = new Set(uncounted.map((f) => f.id));
        c = { ...c, turns: c.turns.map((t) => (t.role === 'user' && t.files ? { ...t, files: t.files.map((f) => (known.has(f.id) ? { ...f, tokens: each, counted: true } : f)) } : t)) };
        await keep(c);
      }
      const plan = planSend({ model, promptTokens, search: prefs.search, spent: await spentIn(month), cap: prefs.cap });
      if (!plan.ok) { tell({ kind: 'limit', left: plan.left }); return; }
      const reading = costMicro(model, { ...NO_USAGE, input: promptTokens });
      if (reading >= ASK_FIRST_MICRO && !agreed) { tell({ kind: 'cost', micro: reading }); return; }
      if (stop.signal.aborted) return;

      let frame = 0;
      const reply = await ask({
        key, body: { ...first.body, max_tokens: plan.maxTokens }, signal: stop.signal,
        onProgress: (p) => {
          // The prompt is paid for from the first event: noted at once, in case the page is closed half way.
          if (!paid && p.usage.input + p.usage.cacheRead + p.usage.cacheWrite > 0) void pay(costMicro(model, { ...p.usage, output: 0 }));
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => { if (here()) setLive(p); });
        },
      });
      cancelAnimationFrame(frame);
      const micro = costMicro(model, reply.usage);
      await pay(micro);
      if (reply.text.trim() || reply.ending === 'refused' || reply.ending === 'cut') {
        const turn: AgentTurn = { role: 'assistant', text: reply.text, sources: reply.sources, model: model.id, micro, ending: reply.ending, at: Date.now() };
        await keep({ ...c, at: turn.at, turns: [...c.turns, turn] });
      }
      if (reply.trouble) tell({ kind: 'trouble', error: reply.trouble });
    } catch (e) {
      if (!stop.signal.aborted) tell({ kind: 'trouble', error: e instanceof AgentError ? e : new AgentError('offline') });
    } finally {
      if (here()) { running.current = null; setLive(null); }
    }
  }, [prefs, keep]);

  const send = useCallback(async (m: { text: string; quote?: Quote; files?: Ready[] }) => {
    if (running.current) return;
    try {
      const files: FileMeta[] = [];
      for (const { bytes, ...f } of m.files ?? []) { const id = newId(); await saveFile(id, bytes); files.push({ ...f, id, size: bytes.length }); }
      const turn: UserTurn = { role: 'user', text: m.text.trim(), at: Date.now(), ...(m.quote ? { quote: m.quote } : {}), ...(files.length ? { files } : {}) };
      const next = { ...chat, at: turn.at, turns: [...chat.turns, turn] };
      await keep(next);
      await answer(next);
    } catch { setPhase('nostore'); }
  }, [chat, keep, answer]);

  /** The last message again. What a broken answer had is dropped: it is written anew. */
  const again = useCallback(async (agreed = false) => {
    const turns: Turn[] = [...chat.turns];
    while (turns.length && turns[turns.length - 1].role !== 'user') turns.pop();
    if (turns.length) await answer({ ...chat, turns }, agreed);
  }, [chat, answer]);

  /** Leaves what is being written: its words so far are kept in its own conversation. */
  const show = useCallback((c: Chat) => {
    const old = running.current;
    running.current = null; onScreen.current = c.id;
    setLive(null); setHalt(null); setLeft(0); setChat(c);
    old?.abort();
  }, []);
  const remove = useCallback(async (c: Chat) => {
    erased.current.add(c.id);
    await deleteChat(c);
    setChats((all) => all.filter((x) => x.id !== c.id));
    if (c.id === chat.id) show(blank());
  }, [chat.id, show]);
  const forgetAll = useCallback(() => { for (const c of [chat, ...chats]) erased.current.add(c.id); show(blank()); }, [chat, chats, show]);
  const removeAll = useCallback(async () => { forgetAll(); await deleteAllChats(); setChats([]); }, [forgetAll]);
  const dropKey = useCallback(async () => { running.current?.abort(); await forgetKey(); setTail(null); setPhase('setup'); }, []);
  const erase = useCallback(async () => {
    forgetAll();
    await eraseAll();
    setChats([]); setSpent(0); setTail(null); setPrefsState(DEFAULT_PREFS); setPhase('setup');
  }, [forgetAll]);

  return {
    phase, prefs, setPrefs, tail, takeKey, dropKey, erase,
    chat, chats, fresh: () => show(blank()), show, remove, removeAll,
    send, again, stop: () => running.current?.abort(), live, halt, spent, left,
  };
}
export type Agent = ReturnType<typeof useAgent>;
