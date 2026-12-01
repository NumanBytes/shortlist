-- CreateTable
CREATE TABLE "ApplicationAnswers" (
    "userId" TEXT NOT NULL,
    "noticePeriod" TEXT,
    "earliestStart" TEXT,
    "expectedSalary" TEXT,
    "currentSalary" TEXT,
    "workAuthorization" TEXT,
    "relocation" TEXT,
    "whyLooking" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationAnswers_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "ApplicationAnswers" ADD CONSTRAINT "ApplicationAnswers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
