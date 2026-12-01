-- AlterEnum
ALTER TYPE "JobAnalysisStatus" ADD VALUE 'NONE';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "interviewedAt" TIMESTAMP(3);

-- Applications already at an assessment, interview or offer reached that stage at some point we
-- didn't record; the best known date is when they were applied to (or found). Rejected and
-- withdrawn ones can't be told apart from "never heard back", so they stay null.
UPDATE "Job"
SET "interviewedAt" = COALESCE("appliedAt", "discoveredAt")
WHERE "status" IN ('ASSESSMENT', 'INTERVIEWING', 'OFFER');
