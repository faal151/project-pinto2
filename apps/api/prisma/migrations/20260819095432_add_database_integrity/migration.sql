/*
  Warnings:

  - You are about to drop the column `mediaAssetId` on the `team_members` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "RosterType" AS ENUM ('MAIN', 'SUBSTITUTE');

-- DropForeignKey
ALTER TABLE "team_members" DROP CONSTRAINT "team_members_mediaAssetId_fkey";

-- AlterTable
ALTER TABLE "team_members" DROP COLUMN "mediaAssetId";

-- AlterTable
ALTER TABLE "tournaments" ALTER COLUMN "entry_fee" SET DATA TYPE DECIMAL(18,2),
ALTER COLUMN "prize_pool" SET DATA TYPE DECIMAL(18,2),
ALTER COLUMN "platform_fee_amount" SET DATA TYPE DECIMAL(18,2);

-- CreateTable
CREATE TABLE "team_applications" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_invitations" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "invited_by" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_rosters" (
    "id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_rosters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_roster_members" (
    "id" UUID NOT NULL,
    "roster_id" UUID NOT NULL,
    "game_profile_id" UUID NOT NULL,
    "roster_type" "RosterType" NOT NULL,
    "played" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "tournament_roster_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" UUID NOT NULL,
    "challenger_account_id" UUID NOT NULL,
    "challenged_account_id" UUID NOT NULL,
    "game_id" UUID NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" UUID,
    "action_url" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsor_placements" (
    "id" UUID NOT NULL,
    "sponsor_id" UUID NOT NULL,
    "placement_type" TEXT NOT NULL,
    "tournament_id" UUID,
    "region_id" UUID,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "sponsor_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_fee_configs" (
    "id" UUID NOT NULL,
    "percentage" DECIMAL(5,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_fee_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_fee_records" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "percentage_snapshot" DECIMAL(5,2) NOT NULL,
    "prize_pool_snapshot" DECIMAL(18,2) NOT NULL,
    "fee_amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "tournament_fee_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_account_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "before_data" JSONB,
    "after_data" JSONB,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_applications_team_id_account_id_key" ON "team_applications"("team_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_invitations_team_id_account_id_key" ON "team_invitations"("team_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_rosters_registration_id_key" ON "tournament_rosters"("registration_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_roster_members_roster_id_game_profile_id_key" ON "tournament_roster_members"("roster_id", "game_profile_id");

-- CreateIndex
CREATE INDEX "challenges_challenged_account_id_status_idx" ON "challenges"("challenged_account_id", "status");

-- CreateIndex
CREATE INDEX "notifications_account_id_read_at_created_at_idx" ON "notifications"("account_id", "read_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sponsors_name_key" ON "sponsors"("name");

-- CreateIndex
CREATE INDEX "sponsor_placements_placement_type_region_id_tournament_id_i_idx" ON "sponsor_placements"("placement_type", "region_id", "tournament_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_fee_records_tournament_id_key" ON "tournament_fee_records"("tournament_id");

-- CreateIndex
CREATE INDEX "game_profiles_account_id_idx" ON "game_profiles"("account_id");

-- CreateIndex
CREATE INDEX "game_profiles_game_id_idx" ON "game_profiles"("game_id");

-- CreateIndex
CREATE INDEX "game_profiles_current_tier_id_idx" ON "game_profiles"("current_tier_id");

-- CreateIndex
CREATE INDEX "game_profiles_open_to_team_idx" ON "game_profiles"("open_to_team");

-- CreateIndex
CREATE INDEX "seasons_game_id_region_id_status_idx" ON "seasons"("game_id", "region_id", "status");

-- CreateIndex
CREATE INDEX "team_members_account_id_game_id_status_idx" ON "team_members"("account_id", "game_id", "status");

-- CreateIndex
CREATE INDEX "team_members_team_id_idx" ON "team_members"("team_id");

-- CreateIndex
CREATE INDEX "teams_game_id_region_id_status_idx" ON "teams"("game_id", "region_id", "status");

-- CreateIndex
CREATE INDEX "teams_current_tier_id_idx" ON "teams"("current_tier_id");

-- CreateIndex
CREATE INDEX "tournament_registrations_tournament_id_status_idx" ON "tournament_registrations"("tournament_id", "status");

-- CreateIndex
CREATE INDEX "tournament_registrations_account_id_idx" ON "tournament_registrations"("account_id");

-- CreateIndex
CREATE INDEX "tournament_registrations_game_profile_id_idx" ON "tournament_registrations"("game_profile_id");

-- CreateIndex
CREATE INDEX "tournament_registrations_team_id_idx" ON "tournament_registrations"("team_id");

-- CreateIndex
CREATE INDEX "tournament_registrations_payment_status_idx" ON "tournament_registrations"("payment_status");

-- CreateIndex
CREATE INDEX "tournaments_game_id_region_id_status_start_at_idx" ON "tournaments"("game_id", "region_id", "status", "start_at");

-- CreateIndex
CREATE INDEX "tournaments_registration_close_at_idx" ON "tournaments"("registration_close_at");

-- CreateIndex
CREATE INDEX "tournaments_is_featured_idx" ON "tournaments"("is_featured");

-- AddForeignKey
ALTER TABLE "team_applications" ADD CONSTRAINT "team_applications_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_applications" ADD CONSTRAINT "team_applications_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_rosters" ADD CONSTRAINT "tournament_rosters_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "tournament_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_roster_members" ADD CONSTRAINT "tournament_roster_members_roster_id_fkey" FOREIGN KEY ("roster_id") REFERENCES "tournament_rosters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_roster_members" ADD CONSTRAINT "tournament_roster_members_game_profile_id_fkey" FOREIGN KEY ("game_profile_id") REFERENCES "game_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_challenger_account_id_fkey" FOREIGN KEY ("challenger_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_challenged_account_id_fkey" FOREIGN KEY ("challenged_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsor_placements" ADD CONSTRAINT "sponsor_placements_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsor_placements" ADD CONSTRAINT "sponsor_placements_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsor_placements" ADD CONSTRAINT "sponsor_placements_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_fee_records" ADD CONSTRAINT "tournament_fee_records_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PostgreSQL integrity checks not expressible in Prisma schema.
ALTER TABLE "profiles"
  ADD CONSTRAINT "chk_profiles_activity_xp_nonnegative" CHECK ("activity_xp_cached" >= 0),
  ADD CONSTRAINT "chk_profiles_activity_level_positive" CHECK ("activity_level" >= 1);

ALTER TABLE "game_profiles"
  ADD CONSTRAINT "chk_game_profiles_cp_nonnegative" CHECK ("competitive_cp_cached" >= 0),
  ADD CONSTRAINT "chk_game_profiles_distinct_roles" CHECK ("primary_role_id" IS NULL OR "secondary_role_id" IS NULL OR "primary_role_id" <> "secondary_role_id");

ALTER TABLE "teams"
  ADD CONSTRAINT "chk_teams_cp_nonnegative" CHECK ("competitive_cp_cached" >= 0);

ALTER TABLE "tiers"
  ADD CONSTRAINT "chk_tiers_minimum_cp_nonnegative" CHECK ("minimum_cp" >= 0),
  ADD CONSTRAINT "chk_tiers_maximum_cp_valid" CHECK ("maximum_cp" IS NULL OR "maximum_cp" >= "minimum_cp"),
  ADD CONSTRAINT "chk_tiers_rank_order_positive" CHECK ("rank_order" > 0);

ALTER TABLE "seasons"
  ADD CONSTRAINT "chk_seasons_dates_valid" CHECK ("start_at" < "end_at");

ALTER TABLE "tournaments"
  ADD CONSTRAINT "chk_tournaments_entry_fee_nonnegative" CHECK ("entry_fee" >= 0),
  ADD CONSTRAINT "chk_tournaments_prize_pool_nonnegative" CHECK ("prize_pool" >= 0),
  ADD CONSTRAINT "chk_tournaments_max_participants_positive" CHECK ("max_participants" > 0),
  ADD CONSTRAINT "chk_tournaments_registration_window_valid" CHECK ("registration_open_at" < "registration_close_at"),
  ADD CONSTRAINT "chk_tournaments_registration_before_start" CHECK ("registration_close_at" <= "start_at"),
  ADD CONSTRAINT "chk_tournaments_minimum_cp_nonnegative" CHECK ("minimum_cp" IS NULL OR "minimum_cp" >= 0),
  ADD CONSTRAINT "chk_tournaments_maximum_cp_valid" CHECK ("maximum_cp" IS NULL OR "minimum_cp" IS NULL OR "maximum_cp" >= "minimum_cp"),
  ADD CONSTRAINT "chk_tournaments_roster_bounds_valid" CHECK ("min_roster" IS NULL OR ("min_roster" > 0 AND ("max_roster" IS NULL OR "max_roster" >= "min_roster"))),
  ADD CONSTRAINT "chk_tournaments_main_player_count_positive" CHECK ("main_player_count" IS NULL OR "main_player_count" > 0),
  ADD CONSTRAINT "chk_tournaments_substitute_count_nonnegative" CHECK ("substitute_count" IS NULL OR "substitute_count" >= 0);

ALTER TABLE "sponsor_placements"
  ADD CONSTRAINT "chk_sponsor_placements_dates_valid" CHECK ("start_at" < "end_at");

ALTER TABLE "platform_fee_configs"
  ADD CONSTRAINT "chk_platform_fee_configs_percentage_valid" CHECK ("percentage" BETWEEN 0 AND 100);

ALTER TABLE "tournament_fee_records"
  ADD CONSTRAINT "chk_tournament_fee_records_percentage_valid" CHECK ("percentage_snapshot" BETWEEN 0 AND 100),
  ADD CONSTRAINT "chk_tournament_fee_records_prize_nonnegative" CHECK ("prize_pool_snapshot" >= 0),
  ADD CONSTRAINT "chk_tournament_fee_records_amount_nonnegative" CHECK ("fee_amount" >= 0);

-- A registration has either an individual participant or a team, never both.
ALTER TABLE "tournament_registrations"
  ADD CONSTRAINT "chk_tournament_registrations_participant_identity"
  CHECK (("team_id" IS NOT NULL AND "account_id" IS NULL AND "game_profile_id" IS NULL) OR ("team_id" IS NULL AND "account_id" IS NOT NULL AND "game_profile_id" IS NOT NULL));

-- game_id is denormalized in team_members solely to protect this cross-team invariant.
-- NestJS transaction must verify team_members.game_id equals teams.game_id before write.
CREATE UNIQUE INDEX "uq_team_members_active_account_game"
  ON "team_members" ("account_id", "game_id")
  WHERE "status" = 'ACTIVE';
