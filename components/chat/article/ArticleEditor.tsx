'use client';
/**
 * The article editor (29 Nov 2026): write a long piece and send it as one end-to-end encrypted
 * message (lib/chat/article.ts). Block based, like a document: headings, paragraphs, quotes, callouts,
 * lists and checklists, code with its language, LaTeX formulas with a live preview, tables, two or three
 * columns, toggles and dividers. Text is formatted with the toolbar or by typing the marks
 * (**bold**, *italic*, ++underline++, ~~strike~~, `code`, ==highlight==, ^sup^, [link](url), $x^2$).
 *
 * Shortcuts: Ctrl/Cmd+B, I, U, K (link), E (inline code), M (inline formula), Z / Shift+Z (undo, redo),
 * Ctrl/Cmd+Enter (new paragraph below). At the start of a paragraph: "# ", "## ", "### ", "- ", "1. ",
 * "[] ", "> ", "```", "$$" and "---" turn it into that block. The draft is kept on this device per chat.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowUp, Bold, CheckSquare, ChevronRight, Code, Columns2, Columns3, Copy as CopyIcon,
  Eye, Heading1, Heading2, Heading3, Highlighter, Italic, Link2, List, ListOrdered, Minus, PenLine, Plus, Quote, Redo2, Send, Sigma, Strikethrough,
  Superscript, Table, Trash2, Underline, Undo2, X, Info, SquareFunction, ChevronsDownUp, Pilcrow, Lock, Save, AlertTriangle,
} from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import {
  ARTICLE_MAX_BYTES, ARTICLE_MAX_BLOCKS, CODE_LANGS, cleanBlocks, encodeArticle, encodedSize, isEmptyBlock, newBlock, readingMinutes, wordCount,
  type Article, type ArticleBlock, type BlockType, type CalloutTone,
} from '@/lib/chat/article';
import { ArticleBody, TeX } from './ArticleView';
import { ScrollRow } from '@/components/shared/ScrollRow';

type Snapshot = { title: string; subtitle: string; blocks: ArticleBlock[] };
type Field = { key: string; el: HTMLTextAreaElement | HTMLInputElement; set: (v: string) => void };

const DRAFT = (k: string) => `hl_article_draft_v1:${k}`;

const BLOCKS: { type: BlockType; label: string; hint: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { type: 'paragraph', label: 'Text', hint: 'A paragraph', Icon: Pilcrow },
  { type: 'heading', label: 'Heading', hint: 'A section title', Icon: Heading2 },
  { type: 'list', label: 'List', hint: 'Bullets, numbers or a checklist', Icon: List },
  { type: 'quote', label: 'Quote', hint: 'With who said it', Icon: Quote },
  { type: 'callout', label: 'Callout', hint: 'Note, tip, warning or success', Icon: Info },
  { type: 'code', label: 'Code', hint: 'With its language', Icon: Code },
  { type: 'math', label: 'Formula', hint: 'LaTeX, drawn as you type', Icon: SquareFunction },
  { type: 'table', label: 'Table', hint: 'Rows and columns', Icon: Table },
  { type: 'columns', label: 'Columns', hint: 'Two or three side by side', Icon: Columns2 },
  { type: 'toggle', label: 'Toggle', hint: 'A title that opens to more text', Icon: ChevronsDownUp },
  { type: 'divider', label: 'Divider', hint: 'A break between parts', Icon: Minus },
];

const MATH_SNIPPETS: [string, string][] = [
  ['\\frac{a}{b}', 'a/b'], ['\\sqrt{x}', '√x'], ['x^{2}', 'x²'], ['x_{i}', 'xᵢ'], ['\\sum_{i=1}^{n}', 'Σ'], ['\\int_{a}^{b}', '∫'],
  ['\\lim_{x \\to \\infty}', 'lim'], ['\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '( )'], ['\\alpha', 'α'], ['\\beta', 'β'], ['\\pi', 'π'],
  ['\\theta', 'θ'], ['\\infty', '∞'], ['\\leq', '≤'], ['\\geq', '≥'], ['\\neq', '≠'], ['\\approx', '≈'], ['\\cdot', '·'], ['\\rightarrow', '→'],
];

function AutoText({ value, onChange, placeholder, className, fieldKey, onField, onKeyDown, rows = 1, ariaLabel, mono = false }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string; fieldKey: string;
  onField: (f: Field) => void; onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; rows?: number; ariaLabel?: string; mono?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      data-field={fieldKey}
      value={value}
      rows={rows}
      aria-label={ariaLabel ?? placeholder}
      placeholder={placeholder}
      spellCheck={!mono}
      onFocus={(e) => onField({ key: fieldKey, el: e.currentTarget, set: onChange })}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      className={`w-full resize-none bg-transparent outline-none placeholder:text-[#b6b8b0] ${mono ? 'font-mono' : ''} ${className ?? ''}`}
    />
  );
}

function ToolButton({ label, onClick, children, active = false, disabled = false }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`w-9 h-9 shrink-0 rounded-[12px] flex items-center justify-center transition-colors disabled:opacity-35 ${active ? 'bg-[#141900] text-white' : 'text-[#292e17] hover:bg-[#f2ede4]'}`}
    >
      {children}
    </button>
  );
}

function Seg<V extends string | number>({ value, options, onChange, label }: { value: V; options: { v: V; label: string; icon?: React.ReactNode }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="lg-recessed inline-flex items-center gap-0.5 p-0.5 rounded-[12px] bg-[#f2ede4]">
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={value === o.v} title={o.label} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(o.v)}
          className={`h-8 px-2.5 rounded-[10px] text-[12.5px] font-medium inline-flex items-center gap-1 ${value === o.v ? 'bg-white text-[#141900] shadow-sm' : 'text-[#4b4f3b]'}`}>
          {o.icon}{o.icon ? <span className="sr-only">{o.label}</span> : o.label}
        </button>
      ))}
    </div>
  );
}

export default function ArticleEditor({ draftKey, onSend, onClose, encrypted = true, whoReads }: {
  draftKey: string;
  onSend: (message: string) => Promise<boolean> | boolean | void;
  onClose: () => void;
  /** False only for a community channel that still posts through our server (not an encrypted group). */
  encrypted?: boolean;
  /** What the channel says about who can read it, when it is not an encrypted group. */
  whoReads?: string;
}) {
  const t = useT();
  const initial = useMemo<Snapshot>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(DRAFT(draftKey)) || 'null');
      const blocks = raw ? cleanBlocks(raw.blocks) : [];
      if (raw) return { title: String(raw.title || '').slice(0, 200), subtitle: String(raw.subtitle || '').slice(0, 300), blocks: blocks.length ? blocks : [newBlock('paragraph')] };
    } catch { /* no draft */ }
    return { title: '', subtitle: '', blocks: [newBlock('paragraph')] };
  }, [draftKey]);
  const [doc, setDoc] = useState<Snapshot>(initial);
  const [preview, setPreview] = useState(false);
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<Field | null>(null);
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const lastPush = useRef(0);
  const [, force] = useState(0);

  const article: Article = useMemo(() => ({ v: 1, title: doc.title, subtitle: doc.subtitle, blocks: doc.blocks }), [doc]);
  const bytes = useMemo(() => encodedSize(article), [article]);
  const words = useMemo(() => wordCount(article), [article]);
  const empty = !doc.title.trim() && doc.blocks.every(isEmptyBlock);
  const tooBig = bytes > ARTICLE_MAX_BYTES;

  // Keep the draft on this device (per chat), a moment after each change.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        if (empty) localStorage.removeItem(DRAFT(draftKey));
        else localStorage.setItem(DRAFT(draftKey), JSON.stringify(doc));
      } catch { /* storage full or unavailable */ }
    }, 400);
    return () => clearTimeout(id);
  }, [doc, draftKey, empty]);

  /** Every change goes through here; typing is grouped into one undo step per pause. */
  const commit = useCallback((next: Snapshot | ((d: Snapshot) => Snapshot), structural = false) => {
    setDoc((cur) => {
      const n = typeof next === 'function' ? (next as (d: Snapshot) => Snapshot)(cur) : next;
      const now = Date.now();
      if (structural || now - lastPush.current > 900) {
        past.current.push(cur);
        if (past.current.length > 200) past.current.shift();
        lastPush.current = now;
      }
      future.current = [];
      return n;
    });
  }, []);
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    setDoc((cur) => { future.current.push(cur); return prev; });
    lastPush.current = 0;
    force((x) => x + 1);
  }, []);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    setDoc((cur) => { past.current.push(cur); return next; });
    force((x) => x + 1);
  }, []);

  const setBlock = useCallback((id: string, patch: Partial<ArticleBlock> | ((b: ArticleBlock) => ArticleBlock), structural = false) => {
    commit((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? (typeof patch === 'function' ? patch(b) : ({ ...b, ...patch } as ArticleBlock)) : b)) }), structural);
  }, [commit]);
  const insertBlock = useCallback((index: number, type: BlockType) => {
    if (doc.blocks.length >= ARTICLE_MAX_BLOCKS) return;
    const b = newBlock(type);
    commit((d) => {
      const blocks = [...d.blocks];
      blocks.splice(index, 0, b);
      if (type === 'divider' && index === blocks.length - 1) blocks.push(newBlock('paragraph'));
      return { ...d, blocks };
    }, true);
    setInsertAt(null);
    setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(`[data-field^="${b.id}"]`)?.focus();
    }, 30);
  }, [commit, doc.blocks.length]);
  const removeBlock = useCallback((id: string) => {
    commit((d) => {
      const blocks = d.blocks.filter((b) => b.id !== id);
      return { ...d, blocks: blocks.length ? blocks : [newBlock('paragraph')] };
    }, true);
  }, [commit]);
  const moveBlock = useCallback((id: string, dir: -1 | 1) => {
    commit((d) => {
      const i = d.blocks.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= d.blocks.length) return d;
      const blocks = [...d.blocks];
      [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
      return { ...d, blocks };
    }, true);
  }, [commit]);
  const duplicateBlock = useCallback((id: string) => {
    commit((d) => {
      const i = d.blocks.findIndex((b) => b.id === id);
      if (i < 0) return d;
      const copy = { ...JSON.parse(JSON.stringify(d.blocks[i])), id: newBlock('paragraph').id } as ArticleBlock;
      const blocks = [...d.blocks];
      blocks.splice(i + 1, 0, copy);
      return { ...d, blocks };
    }, true);
  }, [commit]);

  /** Wraps the selection of the focused field in a mark (or inserts the template); again removes it. */
  const wrap = useCallback((open: string, close = open, placeholder = '') => {
    const f = field.current;
    if (!f || !document.contains(f.el)) return;
    const el = f.el;
    const v = el.value;
    const s = el.selectionStart ?? v.length;
    const e = el.selectionEnd ?? v.length;
    const sel = v.slice(s, e) || placeholder;
    const already = v.slice(s - open.length, s) === open && v.slice(e, e + close.length) === close;
    const next = already ? v.slice(0, s - open.length) + sel + v.slice(e + close.length) : v.slice(0, s) + open + sel + close + v.slice(e);
    f.set(next);
    requestAnimationFrame(() => {
      el.focus();
      const a = already ? s - open.length : s + open.length;
      el.setSelectionRange(a, a + sel.length);
    });
  }, []);
  const link = useCallback(() => {
    const url = window.prompt(t('Link address (https://…)'), 'https://');
    if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
    wrap('[', `](${url.trim()})`, t('link text'));
  }, [t, wrap]);

  const onKeys = useCallback((e: React.KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (k === 'y') { e.preventDefault(); redo(); }
    else if (k === 'b') { e.preventDefault(); wrap('**'); }
    else if (k === 'i') { e.preventDefault(); wrap('*'); }
    else if (k === 'u') { e.preventDefault(); wrap('++'); }
    else if (k === 'e') { e.preventDefault(); wrap('`'); }
    else if (k === 'm') { e.preventDefault(); wrap('$', '$', 'x^2'); }
    else if (k === 'k') { e.preventDefault(); link(); }
  }, [link, redo, undo, wrap]);

  /** Markdown-style shortcuts typed at the start of an empty paragraph. */
  const paragraphChange = useCallback((b: Extract<ArticleBlock, { type: 'paragraph' }>, v: string) => {
    const shortcuts: [RegExp, () => ArticleBlock][] = [
      [/^### $/, () => ({ id: b.id, type: 'heading', level: 3, text: '' })],
      [/^## $/, () => ({ id: b.id, type: 'heading', level: 2, text: '' })],
      [/^# $/, () => ({ id: b.id, type: 'heading', level: 1, text: '' })],
      [/^[-*] $/, () => ({ id: b.id, type: 'list', style: 'bullet', items: [{ text: '' }] })],
      [/^1\. $/, () => ({ id: b.id, type: 'list', style: 'number', items: [{ text: '' }] })],
      [/^\[ ?\] $/, () => ({ id: b.id, type: 'list', style: 'check', items: [{ text: '' }] })],
      [/^> $/, () => ({ id: b.id, type: 'quote', text: '' })],
      [/^```$/, () => ({ id: b.id, type: 'code', lang: 'text', code: '' })],
      [/^\$\$$/, () => ({ id: b.id, type: 'math', tex: '' })],
      [/^---$/, () => ({ id: b.id, type: 'divider' })],
    ];
    if (!b.text) {
      for (const [re, make] of shortcuts) {
        if (re.test(v)) {
          setBlock(b.id, make, true);
          if (re.source === '^---$') insertBlock(doc.blocks.findIndex((x) => x.id === b.id) + 1, 'paragraph');
          else setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[data-field^="${b.id}"]`)?.focus(), 30);
          return;
        }
      }
    }
    setBlock(b.id, { text: v });
  }, [doc.blocks, insertBlock, setBlock]);

  const send = useCallback(async () => {
    if (empty || tooBig || sending) return;
    setSending(true);
    setError(null);
    try {
      const ok = await onSend(encodeArticle(article));
      if (ok === false) { setError(t('The article was not sent. Check your connection and try again.')); return; }
      try { localStorage.removeItem(DRAFT(draftKey)); } catch { /* fine */ }
      onClose();
    } finally {
      setSending(false);
    }
  }, [article, draftKey, empty, onClose, onSend, sending, t, tooBig]);

  /** Writes the draft now, not after the pause, so nothing typed just before closing is lost. */
  const saveDraft = useCallback(() => {
    try {
      if (empty) localStorage.removeItem(DRAFT(draftKey));
      else localStorage.setItem(DRAFT(draftKey), JSON.stringify(doc));
    } catch { /* storage full or unavailable */ }
  }, [doc, draftKey, empty]);

  const discard = useCallback(() => {
    // The draft stays on this device: closing never loses what was written (design 094: "Save draft" does the same).
    saveDraft();
    onClose();
  }, [onClose, saveDraft]);

  const onField = useCallback((f: Field) => { field.current = f; }, []);
  const card = 'rounded-[20px] bg-white ring-1 ring-black/[0.06]';

  const renderControls = (b: ArticleBlock, i: number) => (
    <div className="flex items-center gap-0.5">
      <ToolButton label={t('Move up')} onClick={() => moveBlock(b.id, -1)} disabled={i === 0}><ArrowUp size={15} /></ToolButton>
      <ToolButton label={t('Move down')} onClick={() => moveBlock(b.id, 1)} disabled={i === doc.blocks.length - 1}><ArrowDown size={15} /></ToolButton>
      <ToolButton label={t('Duplicate')} onClick={() => duplicateBlock(b.id)}><CopyIcon size={15} /></ToolButton>
      <ToolButton label={t('Delete block')} onClick={() => removeBlock(b.id)}><Trash2 size={15} /></ToolButton>
    </div>
  );

  const renderBlock = (b: ArticleBlock, i: number) => {
    const k = (s: string) => `${b.id}:${s}`;
    switch (b.type) {
      case 'paragraph':
        return (
          <div className="space-y-2">
            <AutoText fieldKey={k('t')} onField={onField} value={b.text} onChange={(v) => paragraphChange(b, v)} placeholder={t('Write, or type # for a heading, - for a list, $$ for a formula…')}
              className="text-[16.5px] leading-[1.75] text-[#292e17]" onKeyDown={(e) => { onKeys(e); if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); insertBlock(i + 1, 'paragraph'); } }} />
            {b.text ? (
              <Seg label={t('Alignment')} value={b.align ?? 'left'} onChange={(v) => setBlock(b.id, { align: v === 'left' ? undefined : v } as Partial<ArticleBlock>, true)}
                options={[{ v: 'left', label: t('Left'), icon: <AlignLeft size={15} /> }, { v: 'center', label: t('Centre'), icon: <AlignCenter size={15} /> }, { v: 'right', label: t('Right'), icon: <AlignRight size={15} /> }, { v: 'justify', label: t('Justify'), icon: <AlignJustify size={15} /> }]} />
            ) : null}
          </div>
        );
      case 'heading':
        return (
          <div className="space-y-2">
            <Seg label={t('Heading size')} value={b.level} onChange={(v) => setBlock(b.id, { level: v } as Partial<ArticleBlock>, true)}
              options={[{ v: 1, label: 'H1', icon: <Heading1 size={15} /> }, { v: 2, label: 'H2', icon: <Heading2 size={15} /> }, { v: 3, label: 'H3', icon: <Heading3 size={15} /> }]} />
            <AutoText fieldKey={k('t')} onField={onField} value={b.text} onChange={(v) => setBlock(b.id, { text: v })} placeholder={t('Heading')} onKeyDown={onKeys}
              className={`${b.level === 1 ? 'text-[26px] font-bold' : b.level === 2 ? 'text-[21px] font-semibold' : 'text-[17.5px] font-semibold'} tracking-[-0.02em] text-[#141900]`} />
          </div>
        );
      case 'quote':
        return (
          <div className="relative rounded-2xl bg-[#f9f3ea] pl-5 pr-3 py-3 before:absolute before:left-0 before:top-3 before:bottom-3 before:w-[3px] before:rounded-full before:bg-[#141900]">
            <AutoText fieldKey={k('t')} onField={onField} value={b.text} onChange={(v) => setBlock(b.id, { text: v })} placeholder={t('Quote')} onKeyDown={onKeys} className="text-[16px] italic leading-[1.7] text-[#292e17]" />
            <AutoText fieldKey={k('c')} onField={onField} value={b.cite ?? ''} onChange={(v) => setBlock(b.id, { cite: v } as Partial<ArticleBlock>)} placeholder={t('Who said it (optional)')} onKeyDown={onKeys} className="mt-1 text-[13px] text-[#626554]" />
          </div>
        );
      case 'callout':
        return (
          <div className="space-y-2">
            <Seg label={t('Callout kind')} value={b.tone} onChange={(v) => setBlock(b.id, { tone: v as CalloutTone } as Partial<ArticleBlock>, true)}
              options={[{ v: 'info', label: t('Note') }, { v: 'tip', label: t('Tip') }, { v: 'warning', label: t('Warning') }, { v: 'success', label: t('Success') }]} />
            <div className={`rounded-2xl px-4 py-3 ring-1 ring-inset ${b.tone === 'info' ? 'bg-[#faffe6] ring-[#faffe6]' : b.tone === 'tip' ? 'bg-[#faffe6] ring-[#faffe6]' : b.tone === 'warning' ? 'bg-[#fdf5e6] ring-[#f1dcb0]' : 'bg-[#faffe6] ring-[#ecffa8]'}`}>
              <AutoText fieldKey={k('t')} onField={onField} value={b.text} onChange={(v) => setBlock(b.id, { text: v })} placeholder={t('What the reader should not miss')} onKeyDown={onKeys} className="text-[15.5px] leading-[1.7] text-[#292e17]" />
            </div>
          </div>
        );
      case 'list':
        return (
          <div className="space-y-2">
            <Seg label={t('List style')} value={b.style} onChange={(v) => setBlock(b.id, { style: v } as Partial<ArticleBlock>, true)}
              options={[{ v: 'bullet', label: t('Bullets'), icon: <List size={15} /> }, { v: 'number', label: t('Numbers'), icon: <ListOrdered size={15} /> }, { v: 'check', label: t('Checklist'), icon: <CheckSquare size={15} /> }]} />
            <ul className="space-y-1">
              {b.items.map((it, ii) => (
                <li key={ii} className="flex items-start gap-2.5">
                  {b.style === 'check' ? (
                    <button type="button" aria-label={it.done ? t('Mark as not done') : t('Mark as done')} onClick={() => setBlock(b.id, (x) => (x.type === 'list' ? { ...x, items: x.items.map((y, yi) => (yi === ii ? { ...y, done: !y.done } : y)) } : x), true)}
                      className={`mt-[6px] w-[18px] h-[18px] rounded-[6px] shrink-0 ${it.done ? 'bg-[#141900]' : 'ring-1 ring-inset ring-[#d3d4ce]'}`} />
                  ) : (
                    <span className="mt-[3px] w-6 shrink-0 text-right text-[15px] text-[#626554] tabular-nums">{b.style === 'number' ? `${ii + 1}.` : '•'}</span>
                  )}
                  <AutoText fieldKey={k(`i${ii}`)} onField={onField} value={it.text} placeholder={t('List item')}
                    onChange={(v) => setBlock(b.id, (x) => (x.type === 'list' ? { ...x, items: x.items.map((y, yi) => (yi === ii ? { ...y, text: v } : y)) } : x))}
                    onKeyDown={(e) => {
                      onKeys(e);
                      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
                        e.preventDefault();
                        setBlock(b.id, (x) => (x.type === 'list' ? { ...x, items: [...x.items.slice(0, ii + 1), { text: '' }, ...x.items.slice(ii + 1)] } : x), true);
                        setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[data-field="${k(`i${ii + 1}`)}"]`)?.focus(), 30);
                      } else if (e.key === 'Backspace' && !it.text && b.items.length > 1) {
                        e.preventDefault();
                        setBlock(b.id, (x) => (x.type === 'list' ? { ...x, items: x.items.filter((_, yi) => yi !== ii) } : x), true);
                        setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[data-field="${k(`i${Math.max(0, ii - 1)}`)}"]`)?.focus(), 30);
                      }
                    }}
                    className={`text-[16px] leading-[1.7] ${it.done ? 'text-[#626554] line-through' : 'text-[#292e17]'}`} />
                </li>
              ))}
            </ul>
          </div>
        );
      case 'code':
        return (
          <div className="rounded-2xl bg-[#141900] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 h-10 border-b border-white/[0.06]">
              <select value={b.lang} onChange={(e) => setBlock(b.id, { lang: e.target.value } as Partial<ArticleBlock>, true)} aria-label={t('Language')}
                className="h-7 rounded-[9px] bg-white/[0.06] px-2 text-[12px] text-[#d3d4ce] outline-none">
                {CODE_LANGS.map((l) => <option key={l} value={l} className="text-black">{l}</option>)}
              </select>
            </div>
            <AutoText fieldKey={k('code')} onField={onField} mono value={b.code} onChange={(v) => setBlock(b.id, { code: v } as Partial<ArticleBlock>)} placeholder={t('Paste or write code')}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const s = el.selectionStart;
                  const v = el.value;
                  setBlock(b.id, { code: v.slice(0, s) + '  ' + v.slice(el.selectionEnd) } as Partial<ArticleBlock>);
                  requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                } else onKeys(e);
              }}
              className="px-4 py-3 text-[13.5px] leading-[1.65] text-[#e8e8e6] placeholder:text-[#626554]" rows={3} />
          </div>
        );
      case 'math':
        return (
          <div className="rounded-2xl ring-1 ring-black/[0.06] overflow-hidden">
            <div className="px-4 py-3 bg-[#f9f3ea] min-h-[56px] flex items-center justify-center text-[18px] text-[#141900]">
              {b.tex.trim() ? <TeX tex={b.tex} display /> : <span className="text-[14px] text-[#626554]">{t('The formula appears here as you type')}</span>}
            </div>
            <div className="px-3 py-2 border-t border-black/[0.05]">
              <AutoText fieldKey={k('tex')} onField={onField} mono value={b.tex} onChange={(v) => setBlock(b.id, { tex: v } as Partial<ArticleBlock>)} placeholder={'E = mc^2'} ariaLabel={t('Formula in LaTeX')} onKeyDown={onKeys}
                className="text-[14px] leading-[1.6] text-[#141900]" />
              <ScrollRow className="mt-1.5" rowClassName="gap-1 pb-1" ariaLabel={t('Formula snippets')}>
                {MATH_SNIPPETS.map(([tex, label]) => (
                  <button key={tex} type="button" title={tex} onMouseDown={(e) => e.preventDefault()} onClick={() => setBlock(b.id, { tex: (b.tex ? `${b.tex} ` : '') + tex } as Partial<ArticleBlock>)}
                    className="lg-recessed h-8 min-w-[36px] px-2 shrink-0 rounded-[10px] bg-[#f2ede4] text-[13px] text-[#292e17] hover:bg-[#e8e8e6]">{label}</button>
                ))}
              </ScrollRow>
            </div>
          </div>
        );
      case 'table': {
        const cols = b.rows[0]?.length ?? 1;
        const setRows = (rows: string[][], structural = true) => setBlock(b.id, { rows } as Partial<ArticleBlock>, structural);
        const btn = 'lg-recessed h-8 px-3 rounded-[10px] bg-[#f2ede4] text-[12.5px] font-medium text-[#292e17] disabled:opacity-40';
        return (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className={btn} onClick={() => setRows([...b.rows, Array(cols).fill('')])} disabled={b.rows.length >= 200}>{t('+ Row')}</button>
              <button type="button" className={btn} onClick={() => setRows(b.rows.map((r) => [...r, '']))} disabled={cols >= 40}>{t('+ Column')}</button>
              <button type="button" className={btn} onClick={() => setRows(b.rows.slice(0, -1))} disabled={b.rows.length <= 1}>{t('− Row')}</button>
              <button type="button" className={btn} onClick={() => setRows(b.rows.map((r) => r.slice(0, -1)))} disabled={cols <= 1}>{t('− Column')}</button>
              <label className="ml-auto inline-flex items-center gap-2 text-[12.5px] text-[#4b4f3b]">
                <input type="checkbox" checked={b.header} onChange={(e) => setBlock(b.id, { header: e.target.checked } as Partial<ArticleBlock>, true)} />{t('Header row')}
              </label>
            </div>
            <div className="overflow-x-auto rounded-2xl ring-1 ring-[#e8e8e6]">
              <table className="w-full border-collapse text-[14px]">
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((c, ci) => (
                        <td key={ci} className={`min-w-[120px] align-top border-[#e8e8e6] ${ri ? 'border-t' : ''} ${ci ? 'border-l' : ''} ${b.header && ri === 0 ? 'bg-[#f9f3ea]' : ''}`}>
                          <AutoText fieldKey={k(`c${ri}-${ci}`)} onField={onField} value={c} placeholder={b.header && ri === 0 ? t('Column') : ''} onKeyDown={onKeys} ariaLabel={t('Row {r}, column {c}', { r: ri + 1, c: ci + 1 })}
                            onChange={(v) => setRows(b.rows.map((row, x) => (x === ri ? row.map((cell, y) => (y === ci ? v : cell)) : row)), false)}
                            className={`px-3 py-2 ${b.header && ri === 0 ? 'font-semibold text-[#141900]' : 'text-[#292e17]'}`} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }
      case 'columns':
        return (
          <div className="space-y-2">
            <Seg label={t('Number of columns')} value={b.cols.length} onChange={(n) => setBlock(b.id, { cols: n === 3 ? [...b.cols, ''].slice(0, 3) : b.cols.slice(0, 2) } as Partial<ArticleBlock>, true)}
              options={[{ v: 2, label: t('Two columns'), icon: <Columns2 size={15} /> }, { v: 3, label: t('Three columns'), icon: <Columns3 size={15} /> }]} />
            <div className={`grid gap-3 ${b.cols.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              {b.cols.map((c, ci) => (
                <div key={ci} className="rounded-2xl bg-[#f9f3ea] px-3.5 py-3">
                  <AutoText fieldKey={k(`col${ci}`)} onField={onField} value={c} onChange={(v) => setBlock(b.id, (x) => (x.type === 'columns' ? { ...x, cols: x.cols.map((y, yi) => (yi === ci ? v : y)) } : x))} placeholder={t('Column {n}', { n: ci + 1 })} onKeyDown={onKeys} rows={3} className="text-[15px] leading-[1.7] text-[#292e17]" />
                </div>
              ))}
            </div>
          </div>
        );
      case 'toggle':
        return (
          <div className="rounded-2xl ring-1 ring-[#e8e8e6] px-3.5 py-2.5">
            <div className="flex items-start gap-2">
              <ChevronRight size={17} className="mt-[5px] shrink-0 text-[#626554]" aria-hidden="true" />
              <AutoText fieldKey={k('s')} onField={onField} value={b.summary} onChange={(v) => setBlock(b.id, { summary: v } as Partial<ArticleBlock>)} placeholder={t('Title the reader taps')} onKeyDown={onKeys} className="font-semibold text-[15.5px] text-[#141900]" />
            </div>
            <div className="pl-[25px]">
              <AutoText fieldKey={k('t')} onField={onField} value={b.text} onChange={(v) => setBlock(b.id, { text: v } as Partial<ArticleBlock>)} placeholder={t('What opens under it')} onKeyDown={onKeys} className="text-[15px] leading-[1.7] text-[#292e17]" />
            </div>
          </div>
        );
      case 'divider':
        return <div className="py-3 flex justify-center gap-2" aria-label={t('Divider')}><span className="w-1.5 h-1.5 rounded-full bg-[#d3d4ce]" /><span className="w-1.5 h-1.5 rounded-full bg-[#d3d4ce]" /><span className="w-1.5 h-1.5 rounded-full bg-[#d3d4ce]" /></div>;
    }
  };

  const renderInsertMenu = (index: number) => (
    <div className={`${card} p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-0.5 shadow-[0_24px_48px_-16px_rgba(20,25,0,.25)]`} role="menu" aria-label={t('Add a block')}>
      {BLOCKS.map(({ type, label, hint, Icon }) => (
        <button key={type} type="button" role="menuitem" onClick={() => insertBlock(index, type)} className="flex items-center gap-3 px-2.5 py-2 rounded-[14px] text-left hover:bg-[#f2ede4]">
          <span className="lg-recessed w-9 h-9 rounded-[11px] bg-[#f2ede4] flex items-center justify-center text-[#292e17] shrink-0"><Icon size={17} /></span>
          <span className="min-w-0"><span className="block text-[14px] font-medium text-[#141900]">{t(label)}</span><span className="block text-[12px] text-[#626554] truncate">{t(hint)}</span></span>
        </button>
      ))}
    </div>
  );

  return (
    <BodyPortal>
      <div className="fixed inset-0 z-[255000] bg-[#141900]/40 backdrop-blur-sm sm:p-5 flex items-stretch sm:items-center justify-center">
        <section role="dialog" aria-modal="true" aria-label={t('Write an article')} onKeyDown={(e) => { if (e.key === 'Escape' && insertAt !== null) { e.stopPropagation(); setInsertAt(null); } }}
          className="relative w-full sm:max-w-[860px] h-full sm:h-[min(94dvh,1040px)] bg-[#f9f3ea] sm:rounded-[32px] shadow-[0_40px_90px_-30px_rgba(20,25,0,.5)] flex flex-col overflow-hidden">
          <header className="flex items-center gap-2 px-3 sm:px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 border-b shrink-0" style={{ background: 'var(--ld-surface)', borderColor: 'var(--ld-line)' }}>
            <button type="button" onClick={discard} aria-label={t('Close')} title={t('Close. The draft stays on this device.')} className="ld-icon-btn"><X size={21} aria-hidden="true" /></button>
            <div className="flex-1 min-w-0">
              {/* Design 094: the screen's title is its only h1 (the preview shows the article's own title as h2). */}
              <h1 className="ld-title truncate">{t('Write an article')}</h1>
              {tooBig ? (
                <p className="ld-small !mt-0.5 inline-flex items-center gap-1" role="status" style={{ color: 'var(--ld-danger)' }}>
                  <AlertTriangle size={14} aria-hidden="true" />{t('Too long to send in one message: shorten it')}
                </p>
              ) : (
                <p className="ld-small !mt-0.5 tabular-nums truncate">
                  {encrypted
                    ? t('{w} words · {n} min read · encrypted end to end', { w: words, n: readingMinutes(article) })
                    : t('{w} words · {n} min read', { w: words, n: readingMinutes(article) })}
                </p>
              )}
            </div>
            <button type="button" onClick={() => setPreview((v) => !v)} aria-pressed={preview} aria-label={preview ? t('Edit') : t('Preview')}
              className="ld-btn ld-btn--secondary" style={preview ? { background: 'var(--ld-subtle)' } : undefined}>
              {preview ? <PenLine size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}<span className="hidden sm:inline">{preview ? t('Edit') : t('Preview')}</span>
            </button>
            <button type="button" onClick={discard} disabled={empty} aria-label={t('Save draft')} className="ld-btn ld-btn--secondary" data-testid="article-save-draft">
              <Save size={16} aria-hidden="true" /><span className="hidden sm:inline">{t('Save draft')}</span>
            </button>
            <button type="button" onClick={() => void send()} disabled={empty || tooBig || sending}
              className="ld-btn ld-btn--primary" style={{ width: 'auto', height: 40, padding: '0 16px', fontSize: 14 }}>
              <Send size={15} aria-hidden="true" />{sending ? t('Sending…') : t('Send')}
            </button>
          </header>

          {!preview ? (
            <ScrollRow className="bg-white border-b border-black/[0.05] shrink-0" rowClassName="items-center gap-0.5 px-2 sm:px-3 py-1.5" role="toolbar" ariaLabel={t('Formatting')}>
              <ToolButton label={t('Undo')} onClick={undo} disabled={!past.current.length}><Undo2 size={17} /></ToolButton>
              <ToolButton label={t('Redo')} onClick={redo} disabled={!future.current.length}><Redo2 size={17} /></ToolButton>
              <span className="w-px h-6 bg-[#e8e8e6] mx-1 shrink-0" />
              <ToolButton label={t('Bold')} onClick={() => wrap('**')}><Bold size={17} /></ToolButton>
              <ToolButton label={t('Italic')} onClick={() => wrap('*')}><Italic size={17} /></ToolButton>
              <ToolButton label={t('Underline')} onClick={() => wrap('++')}><Underline size={17} /></ToolButton>
              <ToolButton label={t('Strikethrough')} onClick={() => wrap('~~')}><Strikethrough size={17} /></ToolButton>
              <ToolButton label={t('Highlight')} onClick={() => wrap('==')}><Highlighter size={17} /></ToolButton>
              <ToolButton label={t('Superscript')} onClick={() => wrap('^')}><Superscript size={17} /></ToolButton>
              <ToolButton label={t('Inline code')} onClick={() => wrap('`')}><Code size={17} /></ToolButton>
              <ToolButton label={t('Inline formula')} onClick={() => wrap('$', '$', 'x^2')}><Sigma size={17} /></ToolButton>
              <ToolButton label={t('Link')} onClick={link}><Link2 size={17} /></ToolButton>
              <span className="w-px h-6 bg-[#e8e8e6] mx-1 shrink-0" />
              <ToolButton label={t('Heading')} onClick={() => insertBlock(doc.blocks.length, 'heading')}><Heading2 size={17} /></ToolButton>
              <ToolButton label={t('List')} onClick={() => insertBlock(doc.blocks.length, 'list')}><List size={17} /></ToolButton>
              <ToolButton label={t('Table')} onClick={() => insertBlock(doc.blocks.length, 'table')}><Table size={17} /></ToolButton>
              <ToolButton label={t('Formula')} onClick={() => insertBlock(doc.blocks.length, 'math')}><SquareFunction size={17} /></ToolButton>
              <ToolButton label={t('Columns')} onClick={() => insertBlock(doc.blocks.length, 'columns')}><Columns2 size={17} /></ToolButton>
              <ToolButton label={t('Code')} onClick={() => insertBlock(doc.blocks.length, 'code')}><Code size={17} /></ToolButton>
              <ToolButton label={t('Quote')} onClick={() => insertBlock(doc.blocks.length, 'quote')}><Quote size={17} /></ToolButton>
            </ScrollRow>
          ) : null}

          <div className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 py-5 pb-[max(48px,env(safe-area-inset-bottom))]">
            <div className={`${card} mx-auto max-w-[720px] px-5 sm:px-10 py-7 sm:py-9`}>
              {preview ? (
                <>
                  {doc.title ? <h2 className="ld-display">{doc.title}</h2> : <p className="ld-meta">{t('No title yet')}</p>}
                  {doc.subtitle ? <p className="mt-3 text-[18px] leading-[1.55] text-[#626554]">{doc.subtitle}</p> : null}
                  <div className="mt-8"><ArticleBody article={article} /></div>
                </>
              ) : (
                <>
                  <AutoText fieldKey="title" onField={onField} value={doc.title} onChange={(v) => commit((d) => ({ ...d, title: v.replace(/\n/g, ' ').slice(0, 200) }))} placeholder={t('Title')} onKeyDown={onKeys}
                    className="text-[30px] sm:text-[36px] font-bold tracking-[-0.035em] leading-[1.15] text-[#141900]" />
                  <AutoText fieldKey="subtitle" onField={onField} value={doc.subtitle} onChange={(v) => commit((d) => ({ ...d, subtitle: v.replace(/\n/g, ' ').slice(0, 300) }))} placeholder={t('Subtitle (optional)')} onKeyDown={onKeys}
                    className="mt-2 text-[18px] leading-[1.5] text-[#626554]" />
                  <div className="mt-6 space-y-1">
                    {doc.blocks.map((b, i) => (
                      <div key={b.id} className="group relative rounded-[18px] -mx-3 px-3 py-2 hover:bg-[#fff9f2] focus-within:bg-[#fff9f2]">
                        <div className="flex items-center justify-between gap-2 mb-1 min-h-[28px]">
                          <span className="text-[12px] font-semibold uppercase tracking-[.08em] text-[#626554]">{t(BLOCKS.find((x) => x.type === b.type)?.label ?? 'Text')}</span>
                          {renderControls(b, i)}
                        </div>
                        {renderBlock(b, i)}
                        <div className="relative flex justify-center h-6 -mb-2">
                          <button type="button" onClick={() => setInsertAt(insertAt === i + 1 ? null : i + 1)} aria-label={t('Add a block here')} aria-expanded={insertAt === i + 1}
                            className={`w-7 h-7 rounded-full flex items-center justify-center ring-1 ring-black/[0.08] bg-white text-[#4b4f3b] ${insertAt === i + 1 ? 'rotate-45' : ''}`}>
                            <Plus size={15} />
                          </button>
                        </div>
                        {insertAt === i + 1 ? <div className="relative z-10 mt-3">{renderInsertMenu(i + 1)}</div> : null}
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={() => setInsertAt(insertAt === doc.blocks.length ? null : doc.blocks.length)}
                    className="mt-5 w-full h-12 rounded-[16px] border border-dashed border-[#d3d4ce] text-[14px] font-medium text-[#4b4f3b] inline-flex items-center justify-center gap-2 hover:bg-[#f9f3ea]">
                    <Plus size={17} />{t('Add a block')}
                  </button>
                  {insertAt === doc.blocks.length ? <div className="mt-3">{renderInsertMenu(doc.blocks.length)}</div> : null}
                </>
              )}
            </div>
            {/* Design 094: who can read it, said before it is sent. A channel that still posts through our server says so instead. */}
            <p className="ld-note mx-auto max-w-[720px] mt-3" data-testid="article-privacy-note">
              {encrypted ? <Lock size={16} className="mt-[2px] shrink-0" aria-hidden="true" /> : null}
              <span>{encrypted
                ? t('The article is end-to-end encrypted, like a message. Only the members of the chat or community where you publish it can read it.')
                : whoReads ?? t('People in this community can read what you write here. It is not a private conversation.')}</span>
            </p>
            {error ? (
              <p role="alert" className="mx-auto max-w-[720px] mt-3 rounded-[12px] px-4 py-3 text-[14px] leading-[20px] flex items-start gap-2" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-danger)' }}>
                <AlertTriangle size={16} className="mt-[2px] shrink-0" aria-hidden="true" /><span>{error}</span>
              </p>
            ) : null}
            {!preview ? (
              <p className="mx-auto max-w-[720px] mt-3 px-2 text-[12.5px] leading-relaxed text-[#626554]">
                {t('Marks: **bold**, *italic*, ++underline++, ~~strike~~, ==highlight==, `code`, ^sup^, [link](https://…), $formula$. The draft is kept on this device until you send it.')}
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </BodyPortal>
  );
}
