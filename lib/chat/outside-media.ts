/**
 * lib/chat/outside-media.ts — what a message may make this device ask of another site (26 Dec 2026).
 *
 * A picture that loads by itself tells the site it comes from that the chat was opened, when, and from which IP address.
 * If whoever writes the message chooses the site, they learn it about whoever reads. So by itself a message only loads:
 *  - its own encrypted attachments, from our server (remote-attachment.ts, large-file.ts);
 *  - a GIF from GIPHY, the only place our own search gives them from (app/api/gifs/route.ts);
 *  - what an old attachment or voice note carries inside the message itself;
 *  - the map of a location, from OpenStreetMap.
 * The preview of a link is apart: it has its setting, which says that the linked site sees the IP address
 * (components/chat/LedgerLinkPreview.tsx). Any other address in a message stays as text.
 */
import { renderableAs, sniffType } from './file-sniff';
import { cleanFilename } from './remote-attachment';

const GIPHY = /^https:\/\/media\d*\.giphy\.com\/[^\s"'<>\\]+$/;

/** The address of a GIF message, or null when it is not one from GIPHY. */
export function gifUrl(content: unknown): string | null {
  if (typeof content !== 'string' || !content.startsWith('[GIF]')) return null;
  const url = content.slice('[GIF]'.length).trim();
  return GIPHY.test(url) ? url : null;
}

/** The first bytes of a data: address in base 64. */
function beginning(url: string): Uint8Array {
  const at = url.indexOf(',');
  try {
    return /;base64$/i.test(url.slice(0, at)) ? Uint8Array.from(atob(url.slice(at + 1, at + 45)), (c) => c.charCodeAt(0)) : new Uint8Array();
  } catch { return new Uint8Array(); }
}

/**
 * An attachment in the old format, with its bytes in the message, or null: also when it brings an address instead.
 * `draw`: what its bytes are, whatever its name says. A list of videos (HLS) called a video would ask its site for them.
 */
export function inlineAttachment(content: unknown): { mime: string; url: string; name: string; draw: 'image' | 'video' | null } | null {
  if (typeof content !== 'string') return null;
  const m = /^\[ATTACHMENT:([^\]]*)\](data:[^|]*)\|(.*)$/is.exec(content);
  if (!m) return null;
  const type = sniffType(beginning(m[2]), 'video');
  return { mime: m[1] || 'application/octet-stream', url: m[2], name: cleanFilename(m[3], 'file'), draw: renderableAs(type, 'image') ? 'image' : renderableAs(type, 'video') ? 'video' : null };
}

/** An old voice note, with its sound in the message, or null: also when it brings an address instead. */
export function inlineVoice(content: unknown): string | null {
  return typeof content === 'string' && /^__AUDIO__data:audio\//.test(content) ? content.slice('__AUDIO__'.length) : null;
}
