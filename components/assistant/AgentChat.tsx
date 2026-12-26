'use client';
/**
 * components/assistant/AgentChat.tsx: Claude on the phone (docs/design/AGENT_ON_PHONE.md).
 * It lives at /agent/chat, on its own or in a frame over a chat (AskSheet.tsx). In the second case the chat hands it one
 * message, and a draft can go back to the message box.
 */
import dynamic from 'next/dynamic';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { preconnect } from 'react-dom';
import { ArrowUp, ChevronLeft, FileText, Globe, Plus, Square, X } from 'lucide-react';
import { useLocale, useT } from '@/lib/i18n/client';
import { FileError, MAX_FILES, readyFile, type FileProblem, type Ready } from '@/lib/assistant/files';
import { API_ORIGIN } from '@/lib/assistant/config';
import { readToAgent, tellChat } from '@/lib/assistant/handoff';
import { plain } from '@/lib/assistant/markdown';
import { keepForReport, REPORT_PATH } from '@/lib/assistant/report';
import { modelOf, money } from '@/lib/assistant/models';
import { loadFile } from '@/lib/assistant/store';
import type { AgentTurn, FileMeta, Quote, UserTurn } from '@/lib/assistant/types';
import { detectSecret, loadWordlist } from '@/lib/safety/secret-guard';
import { Answer, type AnswerActions } from './Answer';
import { CopyButton } from './CopyButton';
import { useAgent, type Agent } from './useAgent';
import { useSpeech, type Speech } from './useSpeech';
import { FILE_PROBLEM, troubleText } from './words';
import s from './agent.module.css';

// Seen once, or from time to time: they are not in the first download.
const Setup = dynamic(() => import('./Setup').then((m) => m.Setup));
const Panel = dynamic(() => import('./Panel').then((m) => m.Panel));

type Added = Ready & { key: number; url?: string };
/** A photo or PDF of the chat: on its way, here, or impossible to open. */
type Incoming = 'wait' | File | 'failed' | null;

const STARTERS = [
  { title: 'Explain a letter or a contract', ask: 'Explain this in simple words. What does it ask me to do, and by when? Is there anything I should be careful with?', file: true },
  { title: 'Is this a scam?', ask: 'Could this be a scam? Tell me what gives it away and what I should do.', file: true },
  { title: 'Write a message for me', ask: 'Help me write a message. It is for: ', file: false },
  { title: 'Help me decide', ask: 'Help me choose between these options: ', file: false },
] as const;
const ABOUT_QUOTE = [
  { title: 'Explain it', ask: 'Explain this message in simple words.' },
  { title: 'Translate it', ask: 'Translate this message into the language I am writing in.' },
  { title: 'Write a reply', ask: 'Write a reply to this message for me.' },
  { title: 'Is this a scam?', ask: 'Could this be a scam? Tell me what gives it away and what I should do.' },
] as const;

const ABOUT_FILE = [
  { title: 'Explain it', ask: 'Explain this in simple words. What does it ask me to do, and by when? Is there anything I should be careful with?' },
  { title: 'Translate it', ask: 'Translate this into the language I am writing in.' },
  { title: 'Is this a scam?', ask: 'Could this be a scam? Tell me what gives it away and what I should do.' },
] as const;
const FOLLOW = [{ title: 'Shorter', ask: 'Say it again, shorter.' }, { title: 'Simpler', ask: 'Say it again in simpler words.' }] as const;

/** A photo of a past message, read from the store only when it is drawn. */
function Photo({ file }: { file: FileMeta }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null; let gone = false;
    void loadFile(file.id).then((b) => { if (b && !gone) { made = URL.createObjectURL(new Blob([b as BlobPart], { type: file.mime })); setUrl(made); } }, () => undefined);
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [file.id, file.mime]);
  // eslint-disable-next-line @next/next/no-img-element -- a picture made on this device, from memory
  return url ? <img className={s.photo} src={url} alt={t('Photo: {name}', { name: file.name })} width={file.width} height={file.height} /> : <span className={s.fileName}>{file.name}</span>;
}

function Mine({ turn }: { turn: UserTurn }) {
  const t = useT();
  return (
    <div className={s.mine}>
      {turn.quote && <blockquote className={s.quoted} dir="auto"><small>{turn.quote.mine ? t('Your message') : t('Message from your chat')}{turn.quote.before?.length ? ` · ${t('with the {n} before it', { n: turn.quote.before.length })}` : ''}</small>{turn.quote.text}</blockquote>}
      {turn.files?.map((f) => (f.kind === 'image' ? <Photo key={f.id} file={f} /> : <p key={f.id} className={s.fileName}><FileText size={16} aria-hidden="true" /> {f.name}</p>))}
      {turn.text && <p className={s.bubble} dir="auto">{turn.text}</p>}
    </div>
  );
}

function Theirs({ turn, last, agent, actions, speech }: { turn: AgentTurn; last: boolean; agent: Agent; actions: AnswerActions; speech: Speech }) {
  const t = useT();
  const locale = useLocale();
  const id = String(turn.at);
  const ending = { done: '', stopped: t('You stopped it here.'), broken: t('It was cut off here.'), cut: t('It reached its maximum length.'), refused: t('Claude did not want to answer this. Try to say it in another way, or start a new conversation.') }[turn.ending];
  return (
    <div className={s.theirs}>
      {turn.text && <Answer text={turn.text} sources={turn.sources} actions={actions} />}
      {turn.sources.length > 0 && (
        <details className={s.sources}>
          <summary>{t('Sources: {n}', { n: turn.sources.length })}</summary>
          <ol>{turn.sources.map((x) => <li key={x.url}><a className="brand-link" href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> <span className={s.host}>{new URL(x.url).hostname}</span></li>)}</ol>
        </details>
      )}
      {ending && <p className={s.small}>{ending}</p>}
      <div className={s.after}>
        {turn.text && <CopyButton text={plain(turn.text)} />}
        {turn.text && speech.can(turn.text) && (speech.reading === id
          ? <button type="button" className={s.plainButton} onClick={speech.stop}>{t('Stop reading')}</button>
          : <button type="button" className={s.plainButton} onClick={() => speech.read(id, plain(turn.text))} data-testid="agent-listen">{t('Listen')}</button>)}
        {last && turn.ending === 'done' && turn.text.length > 200 && FOLLOW.map((x) => <button key={x.title} type="button" className={s.plainButton} onClick={() => void agent.send({ text: t(x.ask) })}>{t(x.title)}</button>)}
        {last && turn.ending === 'cut' && turn.text && <button type="button" className={s.plainButton} onClick={() => void agent.send({ text: t('Go on') })}>{t('Go on')}</button>}
        {last && (turn.ending === 'broken' || turn.ending === 'stopped') && !agent.halt && <button type="button" className={s.plainButton} onClick={() => void agent.again()}>{t('Try again')}</button>}
        {/* Opens Support in this tab, over the chat it may be framed in. Nothing is sent before the person sends it there. */}
        {turn.text && <a className={s.plainButton} href={REPORT_PATH} target="_top" onClick={() => keepForReport(plain(turn.text))} data-testid="agent-report">{t('Report this answer')}</a>}
        <span className={s.price}>{t(modelOf(turn.model).label)} · {money(turn.micro, locale)}</span>
      </div>
    </div>
  );
}

function Halted({ agent, onSettings }: { agent: Agent; onSettings: () => void }) {
  const t = useT();
  const locale = useLocale();
  const h = agent.halt;
  if (!h) return null;
  if (h.kind === 'cost') return (
    <div className={s.halt} role="alert" data-testid="agent-halt">
      <p>{t('This is long: only reading it costs about {price}. Send it?', { price: money(h.micro, locale) })}</p>
      <button type="button" className={s.button} onClick={() => void agent.again(true)}>{t('Send it')}</button>
    </div>
  );
  if (h.kind === 'limit') return (
    <div className={s.halt} role="alert" data-testid="agent-halt">
      <p>{t('Not sent: it could pass your limit of {cap} a month. There is {left} left.', { cap: money(agent.prefs.cap, locale), left: money(h.left, locale) })}</p>
      <div className={s.row}>
        <button type="button" className={s.quiet} onClick={onSettings}>{t('Change the limit')}</button>
        <button type="button" className={s.quiet} onClick={() => void agent.again()}>{t('Try again')}</button>
      </div>
    </div>
  );
  const fix = h.error.trouble === 'key' || h.error.trouble === 'browser' ? <button type="button" className={s.quiet} onClick={() => void agent.dropKey()}>{t('Use another key')}</button>
    : h.error.trouble === 'model' ? <button type="button" className={s.quiet} onClick={onSettings}>{t('Choose another model')}</button>
      : h.error.trouble === 'credit' || h.error.trouble === 'forbidden' ? <a className={s.quiet} href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer">{t('Open the Console')}</a>
        : h.error.trouble === 'search' ? <button type="button" className={s.quiet} onClick={() => agent.setPrefs({ search: false })}>{t('Turn search off')}</button> : null;
  return (
    <div className={s.halt} role="alert" data-testid="agent-halt">
      <p>{troubleText(t, h.error)}</p>
      <div className={s.row}>{fix}<button type="button" className={s.quiet} onClick={() => void agent.again()}>{t('Try again')}</button></div>
    </div>
  );
}

function Talk({ agent, quote, setQuote, incoming, setIncoming, canDraft, onSettings }: { agent: Agent; quote: Quote | null; setQuote: (q: Quote | null) => void; incoming: Incoming; setIncoming: (x: Incoming) => void; canDraft: boolean; onSettings: () => void }) {
  const t = useT();
  const speech = useSpeech(useLocale());
  const [withBefore, setWithBefore] = useState(false);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Added[]>([]);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [secret, setSecret] = useState(false);
  const [opening, setOpening] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const count = useRef(0);
  const { chat, live } = agent;
  const busy = live !== null;
  const waiting = opening > 0 || incoming === 'wait';
  const ready = !busy && !waiting && (text.trim().length > 0 || files.length > 0);

  useEffect(() => () => { for (const f of files) if (f.url) URL.revokeObjectURL(f.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only when leaving
  useEffect(() => { setProblem(null); setSecret(false); }, [chat.id]);
  useLayoutEffect(() => {
    const el = input.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 180)}px`; }
  }, [text]);
  // Follows the answer while the person is at the end, and leaves them alone when they have gone up to read.
  useLayoutEffect(() => { if (stuck.current && log.current) log.current.scrollTop = log.current.scrollHeight; }, [chat, live, agent.halt]);

  const drop = (key: number) => setFiles((all) => all.filter((f) => { if (f.key !== key) return true; if (f.url) URL.revokeObjectURL(f.url); return false; }));
  const add = useCallback(async (list: Iterable<File>) => {
    setProblem(null);
    for (const file of list) {
      if (count.current >= MAX_FILES) { setProblem('many'); break; }
      count.current += 1; setOpening((n) => n + 1);
      try {
        const r = await readyFile(file);
        setFiles((all) => [...all, { ...r, key: Date.now() + Math.random(), url: r.kind === 'image' ? URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: r.mime })) : undefined }]);
      } catch (e) { setProblem(e instanceof FileError ? e.problem : 'image'); } finally { setOpening((n) => n - 1); }
    }
  }, []);
  useEffect(() => { count.current = files.length + opening; }, [files.length, opening]);
  useEffect(() => {
    if (incoming === null || incoming === 'wait') return;
    setIncoming(null);
    if (incoming === 'failed') setProblem('chat'); else void add([incoming]);
  }, [incoming, setIncoming, add]);

  const submit = useCallback(async (words = text, sure = false) => {
    if (busy || waiting || (!words.trim() && !files.length)) return;
    const said = quote ? { text: quote.text, mine: quote.mine, ...(withBefore && quote.before?.length ? { before: quote.before } : {}) } : undefined;
    if (!sure && detectSecret([words, said?.text ?? '', ...(said?.before ?? []).map((m) => m.text)].join('\n\n'), await loadWordlist())) { setSecret(true); return; }
    setSecret(false); setProblem(null); setText(''); setWithBefore(false); stuck.current = true; speech.stop();
    const with_ = files.map(({ key: _k, url, ...f }) => { if (url) URL.revokeObjectURL(url); return f; });
    setFiles([]); setQuote(null);
    void agent.send({ text: words, quote: said, files: with_ });
  }, [agent, busy, files, quote, setQuote, speech, text, waiting, withBefore]);

  const begin = (x: (typeof STARTERS)[number]) => { setText(t(x.ask)); if (x.file) picker.current?.click(); else input.current?.focus(); };
  const lastTurn = chat.turns[chat.turns.length - 1];
  const { about } = agent.prefs; const { setPrefs } = agent;
  const actions = useMemo<AnswerActions>(() => ({ about, onAbout: (next) => setPrefs({ about: next }), onDraft: canDraft ? (d) => tellChat({ type: 'ledger-agent:draft', text: d }) : undefined }), [about, setPrefs, canDraft]);

  return (
    <>
      <div className={s.log} ref={log} onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }} data-testid="agent-log">
        <div className={s.column}>
          {chat.turns.length === 0 && !quote && !files.length && !waiting && (
            <div className={s.empty}>
              <h1 className={`brand-display ${s.h1}`}>{t('What do you need?')}</h1>
              <div className={s.starters}>{STARTERS.map((x) => <button key={x.title} type="button" className={s.rowButton} onClick={() => begin(x)}>{t(x.title)}</button>)}</div>
            </div>
          )}
          {agent.left > 0 && <p className={s.small}>{t('The conversation is long. The oldest messages are no longer sent.')}</p>}
          <div role="log" aria-live="off" className={s.turns}>
            {chat.turns.map((x, i) => (x.role === 'user' ? <Mine key={i} turn={x} /> : <Theirs key={i} turn={x} last={i === chat.turns.length - 1 && !busy} agent={agent} actions={actions} speech={speech} />))}
            {live && (
              <div className={s.theirs} data-testid="agent-live">
                {live.text ? <Answer text={live.text} sources={live.sources} /> : null}
                <p className={s.small}>{live.searching !== null ? (live.searching ? t('Searching the web: {query}', { query: live.searching }) : t('Searching the web…')) : live.text ? t('Writing…') : t('Thinking…')}</p>
              </div>
            )}
          </div>
          {!busy && lastTurn?.role === 'user' && !agent.halt && (
            <div className={s.halt}><p>{t('This message has no answer yet.')}</p><button type="button" className={s.quiet} onClick={() => void agent.again()}>{t('Try again')}</button></div>
          )}
          <Halted agent={agent} onSettings={onSettings} />
        </div>
      </div>
      <p className={s.hidden} role="status">{busy ? t('Thinking…') : lastTurn?.role === 'assistant' ? t('The answer is ready.') : ''}</p>

      <form className={s.composer} data-alone={chat.turns.length === 0 && !!quote ? '' : undefined} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className={s.column}>
          {quote && (
            <div className={s.quoteCard} data-testid="agent-quote">
              <div className={s.quoteTop}><small>{quote.mine ? t('Your message') : t('Message from your chat')}</small><button type="button" className={s.icon} onClick={() => setQuote(null)} aria-label={t('Remove')}><X size={16} aria-hidden="true" /></button></div>
              {withBefore && quote.before && <ol className={s.before} data-testid="agent-before">{quote.before.map((m, i) => <li key={i} dir="auto"><b>{m.who === 0 ? t('You') : t('Them')}</b> {m.text}</li>)}</ol>}
              <p dir="auto">{quote.text}</p>
              {!!quote.before?.length && <button type="button" className={s.toggle} aria-pressed={withBefore} onClick={() => setWithBefore((x) => !x)} data-testid="agent-add-before"><span>{t('Add the messages before it: {n}', { n: quote.before.length })}</span></button>}
              {!text && !busy && <div className={s.chips}>{ABOUT_QUOTE.map((x) => <button key={x.title} type="button" className={s.chip} onClick={() => void submit(t(x.ask))}>{t(x.title)}</button>)}</div>}
              <small>{withBefore ? t('What you see here goes to Anthropic, without names.') : quote.mine ? t('Only this message goes to Anthropic.') : t('Someone else wrote it. Only this message goes to Anthropic, without their name.')}</small>
            </div>
          )}
          {(files.length > 0 || waiting) && (
            <ul className={s.added}>
              {files.map((f) => (
                <li key={f.key}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a picture made on this device, from memory */}
                  {f.url ? <img src={f.url} alt="" /> : <FileText size={18} aria-hidden="true" />}<span>{f.name}</span>
                  <button type="button" className={s.icon} onClick={() => drop(f.key)} aria-label={`${t('Remove')}: ${f.name}`}><X size={16} aria-hidden="true" /></button>
                </li>
              ))}
              {waiting && <li><span>{t('Opening…')}</span></li>}
            </ul>
          )}
          {files.length > 0 && !quote && !text && !busy && <div className={s.chips} data-testid="agent-file-chips">{ABOUT_FILE.map((x) => <button key={x.title} type="button" className={s.chip} onClick={() => void submit(t(x.ask))}>{t(x.title)}</button>)}</div>}
          {files.some((f) => f.kind === 'pdf') && <p className={s.small}>{t('A PDF goes whole, with its hidden details, such as its author. Photos go without place or date.')}</p>}
          {problem && <p className={s.problem} role="alert">{t(FILE_PROBLEM[problem])}</p>}
          {secret && (
            <div className={s.halt} role="alertdialog" aria-label={t('This looks like a recovery phrase or a private key')} data-testid="agent-secret">
              <p><b>{t('This looks like a recovery phrase or a private key')}</b><br />{t('Whoever has it can take your money. No assistant needs it.')}</p>
              <div className={s.row}>
                <button type="button" className={s.button} autoFocus onClick={() => { setSecret(false); input.current?.focus(); }}>{t('Do not send it')}</button>
                <button type="button" className={s.plainButton} onClick={() => void submit(text, true)}>{t('It is not one, send it')}</button>
              </div>
            </div>
          )}
          <div className={s.box}>
            <textarea ref={input} rows={1} value={text} dir="auto" aria-label={t('Your message')} placeholder={t('Ask anything')} enterKeyHint="enter" data-testid="agent-input"
              // The way to Anthropic is opened while the person writes, so the answer starts sooner. They have agreed by then.
              onFocus={() => preconnect(API_ORIGIN, { crossOrigin: 'anonymous' })}
              onChange={(e) => { setText(e.target.value); setSecret(false); }}
              onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void add(e.clipboardData.files); } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void submit(); } }} />
            <div className={s.tools}>
              <button type="button" className={s.icon} onClick={() => picker.current?.click()} aria-label={t('Add a photo or a PDF')}><Plus size={20} aria-hidden="true" /></button>
              <button type="button" className={s.toggle} aria-pressed={agent.prefs.search} onClick={() => agent.setPrefs({ search: !agent.prefs.search })} data-testid="agent-search"><Globe size={16} aria-hidden="true" /><span>{t('Search the web')}</span></button>
              <span className={s.space} />
              {busy
                ? <button type="button" className={s.stop} onClick={agent.stop} aria-label={t('Stop')} data-testid="agent-stop"><Square size={14} fill="currentColor" aria-hidden="true" /></button>
                : <button type="submit" className={s.send} disabled={!ready} aria-label={t('Send')} data-testid="agent-send"><ArrowUp size={20} aria-hidden="true" /></button>}
            </div>
          </div>
          <input ref={picker} type="file" hidden multiple accept="image/*,application/pdf,.pdf" onChange={(e) => { if (e.target.files) void add([...e.target.files]); e.target.value = ''; }} data-testid="agent-file" />
        </div>
      </form>
    </>
  );
}

/** The height that is really visible: on a phone the keyboard covers part of the page without telling it. */
function useVisibleHeight(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => { ref.current?.style.setProperty('--agent-height', `${Math.round(v.height)}px`); };
    fit();
    v.addEventListener('resize', fit);
    return () => v.removeEventListener('resize', fit);
  }, [ref]);
}

export function AgentChat() {
  const t = useT();
  const locale = useLocale();
  const [embedded, setEmbedded] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [canDraft, setCanDraft] = useState(false);
  const [incoming, setIncoming] = useState<Incoming>(null);
  const [panel, setPanel] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const [fresh] = useState(() => typeof window !== 'undefined' && window.parent !== window);
  const agent = useAgent(fresh);
  useVisibleHeight(page);

  useEffect(() => {
    if (window.parent === window) return;
    setEmbedded(true);
    const hear = (e: MessageEvent) => { const m = readToAgent(e); if (!m) return; if (m.kind === 'file') { setIncoming(m.file ?? 'failed'); return; } setCanDraft(m.draft); if (m.quote) setQuote(m.quote); if (m.file) setIncoming('wait'); };
    window.addEventListener('message', hear);
    tellChat({ type: 'ledger-agent:ready' });
    return () => window.removeEventListener('message', hear);
  }, []);

  return (
    <div className={s.page} ref={page} data-testid="agent-page" data-phase={agent.phase} onKeyDown={(e) => { if (e.key === 'Escape' && embedded && !panel) tellChat({ type: 'ledger-agent:close' }); }}>
      <header className={s.bar} inert={panel}>
        {embedded
          ? <button type="button" className={s.plainButton} onClick={() => tellChat({ type: 'ledger-agent:close' })} data-testid="agent-close">{t('Close')}</button>
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: the chat has another policy (middleware.ts)
          : <a className={s.icon} href="/chat" aria-label={t('Back to the chat')}><ChevronLeft size={24} aria-hidden="true" /></a>}
        <p className={s.title}>Ledger Chat Agent{agent.phase === 'ready' && <small>{t('{spent} this month', { spent: money(agent.spent, locale) })}</small>}</p>
        {agent.phase === 'ready'
          ? <button type="button" className={s.plainButton} onClick={() => setPanel(true)} data-testid="agent-menu">{t('Menu')}</button>
          : <span className={s.space} />}
      </header>
      {agent.phase === 'nostore' && <p className={s.halt} role="alert">{t('This browser is not letting the page keep anything, so the agent cannot work here. A private window does that.')}</p>}
      {agent.phase === 'setup' && <main id="main-content" className={s.log}><div className={s.column}><Setup agent={agent} /></div></main>}
      {agent.phase === 'ready' && <main id="main-content" className={s.talk} inert={panel}><Talk agent={agent} quote={quote} setQuote={setQuote} incoming={incoming} setIncoming={setIncoming} canDraft={canDraft} onSettings={() => setPanel(true)} /></main>}
      {panel && <Panel agent={agent} onClose={() => setPanel(false)} />}
    </div>
  );
}
