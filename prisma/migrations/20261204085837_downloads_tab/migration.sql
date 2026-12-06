-- The "run command" feature was replaced by the Movies "download" tab (torrent
-- search). Drop the command columns; the enable flag stays as the tab toggle
-- (mapped to downloadsEnabled in the schema).
ALTER TABLE "profiles" DROP COLUMN "runCommand";
ALTER TABLE "profiles" DROP COLUMN "runCommandLabel";
