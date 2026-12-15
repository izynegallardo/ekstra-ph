-- AlterTable: add split name columns as nullable first for safe backfill
ALTER TABLE "users"
  ADD COLUMN "firstName" TEXT,
  ADD COLUMN "middleName" TEXT,
  ADD COLUMN "lastName" TEXT,
  ADD COLUMN "suffix" TEXT;

-- Backfill existing rows from fullName
UPDATE "users"
SET
  "firstName" = COALESCE(NULLIF(split_part(trim("fullName"), ' ', 1), ''), 'User'),
  "lastName" = CASE
    WHEN position(' ' in trim("fullName")) > 0
      THEN trim(substring(trim("fullName") from position(' ' in trim("fullName")) + 1))
    ELSE 'User'
  END;

-- Enforce NOT NULL on required name columns and drop legacy fullName
ALTER TABLE "users"
  ALTER COLUMN "firstName" SET NOT NULL,
  ALTER COLUMN "lastName" SET NOT NULL,
  DROP COLUMN "fullName";
