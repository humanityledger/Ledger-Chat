/**
 * Design 288 (ficha docs/plan/fichas/288-articulos-de-ayuda.md): short help articles inside the
 * app, in Settings › Help articles. They are code, so they read the same offline and nothing is
 * requested to show them.
 *
 * Every step names only what the app has, by the name it shows (test/unit/settings/
 * help-articles-board-288.test.ts looks each name up in the code):
 *  - the offline bar of LedgerChatV2;
 *  - Settings › Privacy › Blocked addresses (messages from a blocked account are dropped);
 *  - a muted chat receives its messages without an alert (`ledger_muted_<chat>`);
 *  - Contact requests › Filtered, where the privacy shield holds a stranger's first message
 *    (lib/g8/quarantine.ts);
 *  - Contact info › Verify encryption (the safety number);
 *  - Settings › Notifications: This device, Message notifications, Do not disturb, Muted chats.
 * The board's «send the diagnostics from Help» is design 282, not built: the last step points to
 * Settings › Support and reports (/support) instead.
 *
 * The strings are the English keys of lib/i18n/messages; the panel passes each one through t().
 */

export interface HelpArticle {
  readonly id: string;
  readonly title: string;
  readonly steps: readonly string[];
}

/** Where the last step of every article sends you. */
export const SUPPORT_HREF = '/support';

export const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    id: 'messages-not-arriving',
    title: 'Messages from someone do not arrive',
    steps: [
      'Check that you are online: while a bar says “You are offline”, nothing arrives or leaves.',
      'A first message from someone new can wait in Contact requests › Filtered until you accept it.',
      'Check that you did not block them in Settings › Privacy › Blocked addresses. A muted chat still gets its messages, without an alert.',
      'If one of you changed device, compare your safety numbers: in the chat, tap their name and then Verify encryption.',
      'If it still happens, write to us from Settings › Support and reports.',
    ],
  },
  {
    id: 'alerts-not-arriving',
    title: 'Message alerts do not arrive',
    steps: [
      'In Settings › Notifications, This device has to say that it receives alerts. If it says Blocked, allow them in the browser’s site settings.',
      'In the same place, Message notifications has to be on and Do not disturb off.',
      'A muted chat does not alert you: check Settings › Notifications › Muted chats.',
      'On iPhone and iPad, alerts arrive with Ledger Chat closed only after you add it to the Home Screen.',
      'If it still happens, write to us from Settings › Support and reports.',
    ],
  },
];

/** The article with this id, or null. */
export function helpArticle(id: string | null | undefined): HelpArticle | null {
  if (!id) return null;
  return HELP_ARTICLES.find((a) => a.id === id) ?? null;
}

/** Every string the articles show, for the dictionaries. */
export function helpArticleStrings(articles: readonly HelpArticle[] = HELP_ARTICLES): string[] {
  return articles.flatMap((a) => [a.title, ...a.steps]);
}
