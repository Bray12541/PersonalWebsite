-- CreateTable
CREATE TABLE "movie_suggestions" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "likes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "movie_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movie_suggestions_profileId_status_likes_idx" ON "movie_suggestions"("profileId", "status", "likes");

-- AddForeignKey
ALTER TABLE "movie_suggestions" ADD CONSTRAINT "movie_suggestions_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
