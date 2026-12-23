/**
 * The text inside the wrappers a message can carry: reply, disappearing, thread and forward. Each one is
 * "__NAME__data__::" in front of the rest, in any order.
 *
 * It walks the text once. The preview used to split and join the whole message for every wrapper, so the time
 * grew with the square of its length: one 256 KB message made only of wrappers held the tab for 12 seconds each
 * time the chat list was drawn, and anybody who can write to you could send it (AT-011, 24 Dec 2026).
 */
const WRAPPERS = ['__REPLY__', '__BURN_', '__THREAD__', '__FORWARD__'] as const;
const END = '__::';

export function unwrapMessage(content: string): { text: string; burn: boolean } {
  let at = 0, burn = false;
  for (;;) {
    const wrapper = WRAPPERS.find((w) => content.startsWith(w, at));
    const end = wrapper ? content.indexOf(END, at) : -1;
    if (end < 0) return { text: at ? content.slice(at) : content, burn };
    if (wrapper === '__BURN_') burn = true;
    at = end + END.length;
  }
}
