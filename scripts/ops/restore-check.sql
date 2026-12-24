-- scripts/ops/restore-check.sql: what a restored copy holds. Only reads, and gives counts and dates: nothing about anybody.
-- Run it on the restored database and on the live one, and compare (docs/runbooks/backup.md).
BEGIN READ ONLY;
SELECT migration_name AS last_migration, finished_at FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name DESC LIMIT 1;
SELECT 'User' AS what, count(*) AS rows, max("createdAt") AS newest FROM "User"
UNION ALL SELECT 'PersonhoodBinding', count(*), max("createdAt") FROM "PersonhoodBinding"
UNION ALL SELECT 'ChatContact', count(*), max("updatedAt") FROM "ChatContact"
UNION ALL SELECT 'Community', count(*), max("createdAt") FROM "Community"
UNION ALL SELECT 'CommunityMember', count(*), max("joinedAt") FROM "CommunityMember"
UNION ALL SELECT 'CommunityPost', count(*), max("createdAt") FROM "CommunityPost"
UNION ALL SELECT 'CusdcBetaMember', count(*), NULL FROM "CusdcBetaMember"
UNION ALL SELECT 'UserSettings', count(*), max("lastSyncedAt") FROM "UserSettings"
ORDER BY 1;
SELECT pg_size_pretty(pg_database_size(current_database())) AS size;
ROLLBACK;
