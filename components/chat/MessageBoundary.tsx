'use client';

/**
 * A boundary around one message, post or story. Its content was written by somebody else, with any
 * client: if drawing it throws, a short line takes its place and everything around it keeps working.
 * Without it the error climbs to the whole chat, and comes back each time the chat is opened, because
 * the message is stored.
 *
 * Nothing of the message or of the error is shown. The console gets the error's name only: its text
 * could quote the message.
 */
import React, { Component, type MouseEvent, type ReactNode } from 'react';
import { EyeOff } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

interface Props {
  children: ReactNode;
  /** What is drawn. When it changes (an edit, another message in the same place), it is tried again. */
  messageKey?: string;
  isMe?: boolean;
  /** Opens the message's own menu, where it can be deleted from this device. */
  onOptions?: (e: MouseEvent) => void;
}

function Unreadable({ isMe, onOptions }: Pick<Props, 'isMe' | 'onOptions'>) {
  const t = useT();
  return (
    <div className={`flex w-full px-4 py-1 ${isMe ? 'justify-end' : 'justify-start'}`} data-testid="message-unreadable">
      <div className="lg-recessed inline-flex max-w-[320px] items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[14px] text-[#626554]">
        <EyeOff size={15} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        <span>{t("This message could not be shown")}</span>
        {onOptions ? (
          <button type="button" onClick={onOptions} className="min-h-[24px] shrink-0 font-semibold text-[#141900] underline underline-offset-2">
            {t("More options")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export class MessageBoundary extends Component<Props, { failedKey: string | null }> {
  public state = { failedKey: null as string | null };

  public static getDerivedStateFromError() { return { failedKey: '' }; }

  public componentDidCatch(error: unknown) {
    this.setState({ failedKey: this.props.messageKey ?? '' });
    console.error('[message] drawing failed:', error instanceof Error ? error.name : 'unknown');
  }

  public componentDidUpdate(prev: Props) {
    if (this.state.failedKey !== null && prev.messageKey !== this.props.messageKey) this.setState({ failedKey: null });
  }

  public render() {
    if (this.state.failedKey === null) return this.props.children;
    return <Unreadable isMe={this.props.isMe} onOptions={this.props.onOptions} />;
  }
}
