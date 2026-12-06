import { redirect } from 'next/navigation';

/**
 * Settings live in one screen, inside the chat (components/chat/LedgerSettingsFull.tsx). This
 * address used to show an older, separate panel with its own store; old links and bookmarks now
 * open the real one (6 Dec 2026).
 */
export default function SettingsPage(): never {
  redirect('/chat?settings=1');
}
