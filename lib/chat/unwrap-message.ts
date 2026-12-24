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

/**
 * Whether the text already carries a quote, in front or inside another wrapper. The composer puts the
 * quote on and hands the text to `executeSend`, which used to put it on a second time: the other person
 * read "__REPLY__story-image-…__SNIPPET____::Alo" (24 Dec 2026).
 */
export function hasQuote(content: string): boolean {
  let at = 0;
  for (;;) {
    if (content.startsWith('__REPLY__', at)) return content.indexOf(END, at) >= 0;
    const wrapper = WRAPPERS.find((w) => content.startsWith(w, at));
    const end = wrapper ? content.indexOf(END, at) : -1;
    if (end < 0) return false;
    at = end + END.length;
  }
}

/**
 * The body of a quoted reply, without the second quote that messages sent before 24 Dec 2026 carry
 * (and the disappearing wrapper that was left between the two). Walks the text once.
 */
export function dropRepeatedQuote(body: string): string {
  let at = 0, clean = 0;
  for (;;) {
    const quote = body.startsWith('__REPLY__', at);
    if (!quote && !body.startsWith('__BURN_', at)) return clean ? body.slice(clean) : body;
    const end = body.indexOf(END, at);
    if (end < 0) return clean ? body.slice(clean) : body;
    at = end + END.length;
    if (quote) clean = at;
  }
}
