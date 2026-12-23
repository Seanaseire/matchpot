-- AlterTable
ALTER TABLE "PaintSubmission" ADD COLUMN     "newBrand" TEXT,
ALTER COLUMN "brandId" DROP NOT NULL;
