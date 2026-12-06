-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "runCommand" TEXT,
ADD COLUMN     "runCommandEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "runCommandLabel" TEXT;
