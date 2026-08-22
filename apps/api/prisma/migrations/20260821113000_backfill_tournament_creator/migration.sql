UPDATE "tournaments"
SET "created_by_account_id" = "organizer_account_id"
WHERE "source" = 'ORGANIZER'
  AND "created_by_account_id" IS NULL
  AND "organizer_account_id" IS NOT NULL;
