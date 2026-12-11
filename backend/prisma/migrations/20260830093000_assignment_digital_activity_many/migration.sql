DROP INDEX IF EXISTS "assignments_digitalActivityId_key";

CREATE INDEX IF NOT EXISTS "assignments_digitalActivityId_idx" ON "assignments"("digitalActivityId");
