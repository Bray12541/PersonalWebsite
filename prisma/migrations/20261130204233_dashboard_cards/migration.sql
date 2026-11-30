-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "currentGameImageUrl" TEXT NOT NULL DEFAULT '/gaming-cover.jpg',
ADD COLUMN     "handle" TEXT NOT NULL DEFAULT 'Personal',
ADD COLUMN     "interests" TEXT NOT NULL DEFAULT 'Gaming, Music, Photography, Tech, Cars, Travel',
ADD COLUMN     "setupDetails" TEXT NOT NULL DEFAULT 'PC: Custom Build
GPU: NVIDIA RTX 3060 12GB
CPU: Ryzen 7 5700G
RAM: 32GB',
ADD COLUMN     "setupImageUrl" TEXT NOT NULL DEFAULT '/setup-pc.jpg',
ADD COLUMN     "setupLoads" TEXT NOT NULL DEFAULT '42, 58, 61';
