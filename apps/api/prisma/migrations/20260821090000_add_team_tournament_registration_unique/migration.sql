CREATE UNIQUE INDEX "tournament_registrations_tournament_id_team_id_key"
ON "tournament_registrations"("tournament_id", "team_id");
