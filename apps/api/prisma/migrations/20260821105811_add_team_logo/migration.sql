-- AlterTable
ALTER TABLE "teams" ADD COLUMN     "logo_media_id" UUID;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_logo_media_id_fkey" FOREIGN KEY ("logo_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
