ALTER TABLE "videos" ADD COLUMN "torrentHash" TEXT;
CREATE INDEX "videos_torrentHash_idx" ON "videos"("torrentHash");
