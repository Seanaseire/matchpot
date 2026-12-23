-- AlterTable
ALTER TABLE "Brand" ADD COLUMN     "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];
