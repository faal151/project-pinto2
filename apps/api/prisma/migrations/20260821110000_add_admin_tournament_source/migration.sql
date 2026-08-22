CREATE TYPE "TournamentSource" AS ENUM ('ORGANIZER', 'ADMIN');
ALTER TABLE "tournaments" ALTER COLUMN "organizer_account_id" DROP NOT NULL;
ALTER TABLE "tournaments" ADD COLUMN "created_by_account_id" UUID;
ALTER TABLE "tournaments" ADD COLUMN "source" "TournamentSource" NOT NULL DEFAULT 'ORGANIZER';
