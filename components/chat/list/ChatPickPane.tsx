'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { LedgerChatLogo } from '@/components/shared/LedgerChatLogo';
import { ChatCredit } from '@/components/chat/ChatCredit';
import { shortcutLabel } from '@/lib/chat/shortcut-keys';
import { useT } from '@/lib/i18n/client';
import { FirstSyncPanel, useFirstSync } from '@/components/chat/list/FirstSyncPanel';
import type { DeviceSetup } from '@/lib/sync/device-setup';

/**
 * Design 041 (15 Dec 2026): the content column on a wide screen when no chat is open.
 *
 * The board's structure: the app mark, «Choose a chat», one line on where messages are decrypted,
 * the two shortcuts that exist (Ctrl/⌘ K searches the open chat, Ctrl/⌘ / lists them all) and
 * «See all shortcuts». New chat stays beside it (it was here before the board). Every line is backed
 * by code: the XMTP client decrypts in this browser, and the key handler in LedgerChatV2 is the one
 * that toggles the in-chat search and the shortcuts guide. No animation, nothing on hover only.
 *
 * Design 030 (24 Dec 2026): while a new installation is bringing the chats here
 * (lib/sync/device-setup.ts), the same column shows FirstSyncPanel instead, then this again.
 */
export function ChatPickPane({
  onNewChat,
  onShowShortcuts,
  className = '',
  setup,
}: {
  onNewChat: () => void;
  onShowShortcuts: () => void;
  className?: string;
  /** Test-only (the chat list harness): a fixed device-setup state instead of the live one. */
  setup?: DeviceSetup;
}) {
  const tr = useT();
  const firstSync = useFirstSync(setup);
  // Read after mount: the server render has no navigator, and the label must not flicker on hydration.
  const [platform, setPlatform] = useState('');
  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    setPlatform(nav.userAgentData?.platform || nav.platform || '');
  }, []);

  return (
    <div className={`flex-1 flex flex-col lg-canvas relative overflow-y-auto ${className}`} data-chat-pick-pane="">
      <div className="flex-1 flex items-center justify-center p-6 md:p-12">
        {firstSync ? <FirstSyncPanel view={firstSync} onNewChat={onNewChat} /> : (
        <div className="w-full max-w-[420px] flex flex-col items-center text-center">
          <LedgerChatLogo variant="mark" size={56} />
          <h1 className="ld-title !mt-4">{tr("Choose a chat")}</h1>
          <p className="ld-meta !mt-1.5">{tr("Your messages are decrypted on this device.")}</p>
          <p className="ld-meta">
            {tr("With a chat open, {search} searches in it. {all} shows every shortcut.", {
              search: shortcutLabel('k', platform),
              all: shortcutLabel('/', platform),
            })}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
            <button type="button" onClick={onNewChat} className="ld-btn ld-btn--secondary">
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              {tr("New chat")}
            </button>
            <button type="button" onClick={onShowShortcuts} className="ld-btn ld-btn--text" data-testid="chat-pick-shortcuts">
              {tr("See all shortcuts")}
            </button>
          </div>
        </div>
        )}
      </div>
      <ChatCredit align="end" className="hidden md:flex absolute bottom-6 right-7 max-w-[340px]" />
    </div>
  );
}

export default ChatPickPane;
