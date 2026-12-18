/**
 * D15 (prompt "100 errores nuevos", 18 Dec 2026): acknowledging the server's offline queue.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { MAX_ACK_IDS, readAckRequest } from '@/lib/chat/queue-ack';

describe('DELETE /api/chat/queue', () => {
  it('an empty or missing list never empties the queue', () => {
    expect(readAckRequest({ ids: [] }).kind).toBe('invalid');
    expect(readAckRequest({}).kind).toBe('invalid');
    expect(readAckRequest(null).kind).toBe('invalid');
    expect(readAckRequest('x').kind).toBe('invalid');
  });
  it('emptying everything has to be asked for', () => {
    expect(readAckRequest({ all: true })).toEqual({ kind: 'all' });
    expect(readAckRequest({ all: 'yes' }).kind).toBe('invalid');
    expect(readAckRequest({ all: true, ids: [] }).kind).toBe('invalid');
  });
  it('a list is bounded, checked and de-duplicated', () => {
    expect(readAckRequest({ ids: ['a1', 'a1', 'b2'] })).toEqual({ kind: 'ids', ids: ['a1', 'b2'] });
    expect(readAckRequest({ ids: Array.from({ length: MAX_ACK_IDS + 1 }, (_, i) => `m${i}`) }).kind).toBe('invalid');
    expect(readAckRequest({ ids: ['ok', 7] }).kind).toBe('invalid');
    expect(readAckRequest({ ids: ['x'.repeat(200)] }).kind).toBe('invalid');
  });
  it('the route uses it and has no bulk delete on an empty list', () => {
    const route = fs.readFileSync('app/api/chat/queue/route.ts', 'utf8');
    expect(route).toMatch(/const ack = readAckRequest\(body\);/);
    expect(route).not.toMatch(/if \(ids\.length === 0\) \{/);
  });
});
