CREATE UNIQUE INDEX "tournament_registrations_tournament_id_account_id_key"
ON "tournament_registrations"("tournament_id", "account_id");
