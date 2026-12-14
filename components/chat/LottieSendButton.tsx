'use client';
import React from 'react';
import { ArrowUp, Send } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

interface LottieSendButtonProps {
  onTrigger?: () => void;
  disabled?: boolean;
  className?: string;
  'data-key'?: number;
}

/**
 * The send button. On phones a dark circle with an arrow; on wide screens a
 * blue rounded square with a paper plane, beside the message field.
 */
export function LottieSendButton({ onTrigger, disabled, className = '' }: LottieSendButtonProps) {
  const t = useT();
  return (
    <button
      type="submit"
      disabled={disabled}
      onClick={onTrigger}
      className={`icon-btn w-10 h-10 mb-[2px] md:w-12 md:h-12 md:mb-0 rounded-full md:rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
        disabled
          ? 'bg-[#e4e7ec] text-[#5b606b] md:bg-[#2456e6]/35 md:text-white cursor-not-allowed'
          : 'bg-[#15171c] lg-ink text-white hover:bg-[#2b2f38] md:bg-[#2456e6] md:hover:bg-[#1d47c4] active:scale-95'
      } ${className}`}
      aria-label={t("Send message")}
    >
      <ArrowUp size={20} strokeWidth={2.2} className="md:hidden" aria-hidden="true" />
      <Send size={19} strokeWidth={1.9} className="hidden md:block -translate-x-[1px] translate-y-[1px]" aria-hidden="true" />
    </button>
  );
}
