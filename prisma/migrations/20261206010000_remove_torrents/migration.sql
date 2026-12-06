-- The torrent download feature was removed.
DROP INDEX IF EXISTS "videos_torrentHash_idx";
ALTER TABLE "videos" DROP COLUMN IF EXISTS "torrentHash";
ALTER TABLE "profiles" DROP COLUMN IF EXISTS "runCommandEnabled";
