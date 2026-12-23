'use client';
import { useState } from 'react';
import { useMediaUrl } from '@/lib/chat/media-url';
import { dataUrlBytes, videoMetaLabel } from '@/lib/chat/video-meta';
import { useT } from '@/lib/i18n/client';

/**
 * A video in the chat (design 102): the browser's own player, then its length and size on one line
 * ("0:38 · 9.0 MB"). A data: source is played from a blob: URL, which the CSP allows. Only the
 * metadata loads until the person presses play (preload="metadata"); the video was already
 * decrypted on this device with the message.
 */
export function InlineVideo({ src, className, bytes }: { src: string; className?: string; bytes?: number | null }) {
  const tr = useT();
  const url = useMediaUrl(src);
  const [duration, setDuration] = useState<number | null>(null);
  if (!url) return null;
  const meta = videoMetaLabel(duration, bytes ?? dataUrlBytes(src));
  return (
    <figure className="m-0 flex flex-col" style={{ background: '#141900' }} data-video-card="">
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className={className}
        aria-label={meta ? tr("Video, {details}", { details: meta }) : tr("Video")}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
      />
      {meta && (
        <figcaption className="tabular-nums" style={{ padding: '4px 10px 6px', fontSize: 12, lineHeight: '16px', fontWeight: 600, color: '#fff9f2', textAlign: 'right' }}>
          {meta}
        </figcaption>
      )}
    </figure>
  );
}
