-- CreateTable
CREATE TABLE "game_sessions" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "gameKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "coverUrl" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "game_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "game_sessions_profileId_endedAt_idx" ON "game_sessions"("profileId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "game_sessions_profileId_gameKey_startedAt_key" ON "game_sessions"("profileId", "gameKey", "startedAt");

-- AddForeignKey
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
