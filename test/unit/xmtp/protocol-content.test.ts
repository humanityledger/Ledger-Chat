/**
 * Our own protocol traffic never shows as a chat's preview or bubble (23 Dec 2026): a chat whose
 * last line was a post-quantum prekey showed `{"type":"hl.pq_prekey",…}` under the name and
 * opened empty.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isControlContent, isControlMessage, isHlPayload, isProtocolContent, isSealedPqEnvelope } from '@/lib/xmtp/message-kind';
import { PREKEY_TYPE, SESSION_TYPE } from '@/lib/crypto/pq-envelope/session';
import { ENVELOPE_TYPE } from '@/lib/crypto/pq-envelope/envelope';
import { SYNC_PREFIX } from '@/lib/sync/lww';
import { DEVHIST_CAP_PREFIX, DEVHIST_REQ_PREFIX } from '@/lib/sync/history-relay';

const prekey = JSON.stringify({ type: PREKEY_TYPE, version: 1, from: '0xinst', pk: 'AAAA', expires: 1 });
const session = JSON.stringify({ type: SESSION_TYPE, version: 1, from: '0xinst', epoch: 1, wraps: [] });
const sealed = JSON.stringify({ type: ENVELOPE_TYPE, version: 1, ct: 'AAAA' });

describe('protocol content', () => {
  it('the key exchange, device sync and history relays are control content, in every path', () => {
    for (const c of [prekey, ` ${session}`, `${SYNC_PREFIX}{}`, `${DEVHIST_REQ_PREFIX}x`, `${DEVHIST_CAP_PREFIX}x`, '__HL_HIST_REQ__::x']) {
      expect(isProtocolContent(c), c).toBe(true);
      expect(isControlContent(c), c).toBe(true);
      expect(isControlMessage({ content: c }), c).toBe(true);
    }
  });
  it('the sealed envelope is not hidden here: the post-quantum bridge opens it into a message', () => {
    expect(isControlContent(sealed)).toBe(false);
    expect(isSealedPqEnvelope(sealed)).toBe(true);
    expect(isSealedPqEnvelope(prekey)).toBe(false);
  });
  it('people writing about these things are never hidden', () => {
    for (const c of ['hl.pq_prekey', 'look: {"type":"hl.pq_prekey"}', 'my __HLSYNC1__ test', '{"type":"note"}', '']) {
      expect(isControlContent(c), c).toBe(false);
    }
    expect(isHlPayload('{"type":"hl.something_new","v":1}')).toBe(true);
    expect(isHlPayload('{"type":"other"}')).toBe(false);
  });
});

describe('the chat list', () => {
  const chat = readFileSync(join(process.cwd(), 'components/terminal/LedgerChatV2.tsx'), 'utf8');
  it('a protocol line counts as a system signal, so the row falls back to the last real message', () => {
    const start = chat.indexOf('export const isSystemSignal');
    expect(chat.slice(start, chat.indexOf('};', start))).toContain('isControlContent(content)');
  });
  it('a preview never shows our JSON raw', () => {
    expect(chat).toContain("if (isSealedPqEnvelope(cleanContent)) return 'Encrypted message';");
    expect(chat).toContain("if (isHlPayload(cleanContent)) return 'Message';");
  });
});
