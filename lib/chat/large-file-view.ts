/**
 * lib/chat/large-file-view.ts — what the large-file card shows while it downloads (design 059):
 * how far it is in percent and in pieces ("9 of 20 pieces"). Pure, so the card stays dumb.
 */
import { PIECE_BYTES } from '@/lib/chat/large-file';

export interface LargeFileProgressView {
  pct: number;
  piecesDone: number;
  pieces: number;
}

export function largeFileProgress(contentLength: number, doneBytes: number, pieceBytes: number = PIECE_BYTES): LargeFileProgressView {
  const total = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;
  const pieces = total ? Math.ceil(total / pieceBytes) : 0;
  const done = Math.min(Math.max(Number.isFinite(doneBytes) ? doneBytes : 0, 0), total);
  // The last piece is usually shorter than the others: a finished download is every piece.
  const piecesDone = !total ? 0 : done >= total ? pieces : Math.min(pieces, Math.floor(done / pieceBytes));
  const pct = total ? Math.floor((done / total) * 100) : 0;
  return { pct, piecesDone, pieces };
}
