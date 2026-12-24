/**
 * lib/communities/member-counts.ts (server only): how many people and channels each community of a list has.
 *
 * `_count` inside a findMany that returns a list makes Postgres count the members of every community that exists, then keep
 * the ones asked for: with 400,000 memberships, 60 ms per person that opened the tab, and more with each new member. This
 * counts only the ones of the list, by the index on communityId (24 Dec 2026). For one community, `_count` is fine.
 */
type Row = { communityId: string; _count: { _all: number } };
/** prisma.communityMember or prisma.communityChannel. */
type Counted = { groupBy: (args: never) => unknown };

export async function countByCommunity(model: Counted, ids: readonly string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const groupBy = model.groupBy.bind(model) as unknown as (args: object) => Promise<Row[]>;
  const rows = await groupBy({ by: ['communityId'], where: { communityId: { in: [...new Set(ids)] } }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.communityId, r._count._all]));
}
