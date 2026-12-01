-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "spotifyConnectedAt" TIMESTAMP(3),
ADD COLUMN     "spotifyRefreshToken" TEXT;
