// Content checks on the sender's device, and file safety helpers.
//
// What moderateContent does, and no more: it blocks a message that is one character repeated 2,000
// times or more (spam), or one that carries more than ten phone numbers (bulk harvesting of
// personal data). It does not recognise abuse, exploitation or extremism in text: direct messages
// are end to end encrypted, so no server reads them, and a word list here would only give a false
// sense of safety. Harmful content is handled by reports and blocks (ReportMessageSheet, Contact info ›
// Report account, /api/moderation/report, the Escudo antiestafas on the device) and, for what our
// servers hold, by moderation there. Until 14 Dec 2026 this file matched marker words such as
// "csam_indicator" and called that App Store compliance; that matched no real message and was removed.

/**
 * Returns null if the message may be sent, or the reason shown to the sender if it is blocked.
 */
export function moderateContent(text: string): string | null {
  if (typeof text !== 'string' || !text.trim()) return null;

  // Check for extremely long repetitive spam (>2000 chars same char)
  if (/(.)\1{1999,}/.test(text)) {
    return 'Message blocked: spam detected.';
  }

  // Check for phone number harvesting patterns at scale (10+ phone numbers in one message)
  const phonePattern = /\b\d{3}[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
  const phones = text.match(phonePattern);
  if (phones && phones.length > 10) {
    return 'Message blocked: bulk personal data sharing is not allowed.';
  }

  return null;
}

// ─── File Security ───────────────────────────────────────────────────────────

/**
 * Sanitizes a raw filename to prevent path traversal, XSS, and other attacks.
 */
export function sanitizeFilename(filename: string): string {
  if (!filename) return 'file';

  let safe = filename
    // Remove null bytes
    .replace(/\0/g, '')
    // Remove path traversal sequences
    .replace(/\.\.\//g, '')
    .replace(/\.\.\\/g, '')
    // Strip non-ASCII characters
    .replace(/[^\x20-\x7E]/g, '')
    // Replace spaces with underscores
    .replace(/\s+/g, '_')
    // Remove leading dots (hidden files)
    .replace(/^\.+/, '')
    // Remove dangerous characters for filenames on all OSes
    .replace(/[<>:"/\\|?*]/g, '');

  // Enforce max length (ext preserved)
  if (safe.length > 255) {
    const ext = safe.lastIndexOf('.');
    if (ext > 0) {
      const extension = safe.slice(ext);
      safe = safe.slice(0, 255 - extension.length) + extension;
    } else {
      safe = safe.slice(0, 255);
    }
  }

  return safe || 'file';
}

/**
 * MIME type allowlist — prevents RCE and malware via file uploads.
 */
const ALLOWED_MIME_TYPES = new Set([
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/svg+xml',
  // Video
  'video/mp4',
  'video/webm',
  'video/ogg',
  // Audio
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/mp4',
  'audio/webm',
  'audio/flac',
  // Documents
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',       // .xlsx
]);

export function isAllowedMimeType(mime: string): boolean {
  return ALLOWED_MIME_TYPES.has(mime.toLowerCase().split(';')[0].trim());
}

// ─── Rate Limiting ───────────────────────────────────────────────────────────

const rateLimitStore = new Map<string, number[]>();

/**
 * Returns true if the user is within rate limit, false if they've exceeded it.
 * Tracks message timestamps in memory (resets on page reload).
 */
export function checkRateLimit(
  userId: string,
  maxMessages: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const timestamps = (rateLimitStore.get(userId) ?? []).filter(
    ts => now - ts < windowMs
  );

  if (timestamps.length >= maxMessages) {
    rateLimitStore.set(userId, timestamps);
    return false; // rate limited
  }

  timestamps.push(now);
  rateLimitStore.set(userId, timestamps);
  return true; // allowed
}

/**
 * Resets rate limit for a specific user (e.g., admin override).
 */
export function resetRateLimit(userId: string): void {
  rateLimitStore.delete(userId);
}
