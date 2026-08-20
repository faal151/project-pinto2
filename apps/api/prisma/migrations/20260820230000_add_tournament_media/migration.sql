ALTER TABLE "tournaments" ADD COLUMN "banner_media_id" UUID;
ALTER TABLE "tournaments" ADD COLUMN "poster_media_id" UUID;
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_banner_media_id_fkey" FOREIGN KEY ("banner_media_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_poster_media_id_fkey" FOREIGN KEY ("poster_media_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "tournaments_banner_media_id_idx" ON "tournaments"("banner_media_id");
CREATE INDEX "tournaments_poster_media_id_idx" ON "tournaments"("poster_media_id");
