/**
 * lib/chat/video-meta.ts — the line under a video in the chat (design 102): "0:38 · 9.0 MB".
 *
 * The length comes from the video's own metadata (the element loads only that, preload="metadata");
 * the size from the attachment message or, for a video sent inline, from its data: URL. A part that
 * is not known is left out rather than guessed.
 */
import { formatCallDuration } from '@/lib/calls/format';
import { formatBytes } from '@/lib/chat/large-file';

/** Bytes held by a base64 data: URL, without decoding it; null for anything else. */
export function dataUrlBytes(src: string | null | undefined): number | null {
  if (typeof src !== 'string' || !src.startsWith('data:')) return null;
  const comma = src.indexOf(',');
  if (comma < 0 || !/;base64$/i.test(src.slice(0, comma))) return null;
  const b64 = src.slice(comma + 1).replace(/\s/g, '');
  if (!b64) return null;
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

/** "0:38 · 9.0 MB", "0:38" or "9.0 MB"; null when neither is known. */
export function videoMetaLabel(durationSec: number | null | undefined, bytes: number | null | undefined): string | null {
  const parts: string[] = [];
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) parts.push(formatCallDuration(durationSec));
  if (typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0) parts.push(formatBytes(bytes));
  return parts.length ? parts.join(' · ') : null;
}
