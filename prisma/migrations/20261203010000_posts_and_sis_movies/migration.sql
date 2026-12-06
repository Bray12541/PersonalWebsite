-- AlterTable
ALTER TABLE "profiles" ADD COLUMN "sisPasswordHash" TEXT;

-- AlterTable
ALTER TABLE "videos" ADD COLUMN "sisOnly" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "posts" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "posts_profileId_createdAt_idx" ON "posts"("profileId", "createdAt");

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
