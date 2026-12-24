'use client';
/**
 * Design 081, a thread of replies: the message that started it and every reply to it, from the
 * messages this chat holds on this device (lib/chat/reply-thread.ts). It reads nothing new and sends
 * nothing by itself; «Reply in thread» arms the chat's existing reply-in-thread and goes back to the
 * composer, so the reply is sent, encrypted, like any other message of the chat.
 */
import React from 'react';
import { MessagesSquare } from 'lucide-react';
import { Sheet } from '@/components/chat/ui/kit';
import { useT } from '@/lib/i18n/client';

export interface ThreadEntry {
  id: string;
  /** Who wrote it; empty when unknown. Your own messages show no name, as in the chat. */
  name: string;
  isMe: boolean;
  /** Already formatted for the reader, like «19:30». */
  time: string;
  /** What the message says, as the chat list would show it. */
  text: string;
}

export interface ReplyThreadSheetProps {
  open: boolean;
  onClose: () => void;
  /** The chat's name, under the title. */
  chatName: string;
  /** The first message, or null when it is not loaded on this device. */
  root: ThreadEntry | null;
  replies: ThreadEntry[];
  /** Go back to the chat with «Reply in thread» armed for this thread. */
  onReply: () => void;
}

export function ReplyThreadSheet({ open, onClose, chatName, root, replies, onReply }: ReplyThreadSheetProps) {
  const t = useT();
  const count = replies.length;
  const subtitle = `${count === 1 ? t('1 reply') : t('{count} replies', { count })} · ${chatName}`;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('Thread')}
      subtitle={subtitle}
      wide
      footer={(
        <button type="button" className="ld-btn ld-btn--primary" onClick={onReply} data-testid="thread-reply">
          <MessagesSquare size={18} strokeWidth={1.9} aria-hidden="true" />
          {t('Reply in thread')}
        </button>
      )}
    >
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="reply-thread">
        {root ? (
          <article className="ld-card px-4 py-3" aria-label={t('First message')}>
            <p className="ld-meta">{root.isMe ? t('You') : (root.name || t('Someone in this chat'))} · <span className="tabular-nums">{root.time}</span></p>
            <p className="ld-body !mt-1 whitespace-pre-wrap break-words select-text">{root.text}</p>
          </article>
        ) : (
          <p className="ld-note" role="note">{t('The message that started this thread is not loaded on this device.')}</p>
        )}

        <h3 className="ld-label !mt-2">{t('Replies')}</h3>
        {count === 0 ? (
          <p className="ld-meta">{t('No replies yet.')}</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label={t('Replies')}>
            {replies.map((r) => (
              <li key={r.id} className={`flex flex-col max-w-[85%] ${r.isMe ? 'self-end items-end' : 'self-start items-start'}`}>
                {!r.isMe && <span className="ld-meta font-medium">{r.name || t('Someone in this chat')}</span>}
                <p
                  className="ld-body px-3.5 py-2 rounded-2xl whitespace-pre-wrap break-words select-text"
                  // Inline, so .ld-body's ink colour does not hide your own reply on its ink bubble.
                  style={r.isMe ? { background: 'var(--ld-ink)', color: 'var(--ld-surface)' } : { background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }}
                >{r.text}</p>
                <span className="ld-small tabular-nums !mt-0.5">{r.time}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

export default ReplyThreadSheet;
