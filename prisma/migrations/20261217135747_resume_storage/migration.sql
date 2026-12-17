-- AlterTable
ALTER TABLE "Resume" ADD COLUMN     "storageKey" TEXT,
ALTER COLUMN "data" DROP NOT NULL;
