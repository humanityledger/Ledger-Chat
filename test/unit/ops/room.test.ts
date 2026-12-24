/** The watch speaks before Postgres or Redis are full: a full disk is silent until it stops everything (docs/runbooks/gameday.md). */
import { describe, expect, it } from 'vitest';
import { redisMemory, roomProblems, type Room } from '@/lib/ops/room';

const GB = 1024 ** 3; const fine: Room = { dbBytes: 2 * GB, connections: 20, maxConnections: 100, redisBytes: 10, redisMax: null };
const keys = (r: Partial<Room>, gb?: number) => roomProblems({ ...fine, ...r }, gb).map((p) => p.key);

describe('the room left', () => {
  it('says nothing while there is room, or while nobody gave the size of the disk', () => {
    expect(keys({})).toEqual([]); expect(keys({}, 5)).toEqual([]);
    expect(keys({ dbBytes: 900 * GB }, Number(undefined))).toEqual([]); expect(keys({ dbBytes: 900 * GB }, 0)).toEqual([]);
  });
  it('the size asked for, 80 % of the connections and 80 % of a Redis with a limit', () => {
    expect(roomProblems({ ...fine, dbBytes: 5.5 * GB }, 5)).toEqual([{ key: 'database_size', detail: '5,5 GB; el aviso está en 5' }]);
    expect(keys({ connections: 79 })).toEqual([]); expect(keys({ connections: 80 })).toEqual(['database_connections']);
    expect(keys({ redisBytes: 81, redisMax: 100 })).toEqual(['cache_memory']);
  });
  it('reads INFO as Redis writes it, and a Redis without a limit never alarms', () => {
    expect(redisMemory('# Memory\r\nused_memory:2048\r\nused_memory_human:2K\r\nmaxmemory:4096\r\n')).toEqual({ redisBytes: 2048, redisMax: 4096 });
    expect(redisMemory('used_memory:2048\r\nmaxmemory:0\r\n')).toEqual({ redisBytes: 2048, redisMax: null }); expect(redisMemory('')).toEqual({ redisBytes: null, redisMax: null });
  });
});
