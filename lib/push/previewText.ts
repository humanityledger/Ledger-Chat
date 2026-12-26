/** The start of a message for the notice of this device, without the mark of a reply or a forward. Bounded: the text is somebody else's. */
export function previewText(content: string): string {
  return content.slice(0, 1_000).replace(/__[A-Z_]{1,32}__[^:]{0,300}::?/, '').slice(0, 100);
}
