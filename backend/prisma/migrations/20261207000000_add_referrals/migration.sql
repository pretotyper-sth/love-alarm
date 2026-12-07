-- AlterTable
ALTER TABLE "User" ADD COLUMN     "rewardNotificationsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ReferralParticipant" (
    "identity" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "userId" TEXT,
    "firstJoinedAt" TIMESTAMP(3) NOT NULL,
    "milestoneGranted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ReferralParticipant_pkey" PRIMARY KEY ("identity")
);

-- CreateTable
CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "inviterKey" TEXT NOT NULL,
    "inviteeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralNotification" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReferralParticipant_code_key" ON "ReferralParticipant"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ReferralParticipant_userId_key" ON "ReferralParticipant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Referral_inviteeKey_key" ON "Referral"("inviteeKey");

-- CreateIndex
CREATE INDEX "Referral_inviterKey_createdAt_idx" ON "Referral"("inviterKey", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReferralNotification_reference_key" ON "ReferralNotification"("reference");

-- CreateIndex
CREATE INDEX "ReferralNotification_status_nextAttemptAt_idx" ON "ReferralNotification"("status", "nextAttemptAt");

-- AddForeignKey
ALTER TABLE "ReferralParticipant" ADD CONSTRAINT "ReferralParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_inviterKey_fkey" FOREIGN KEY ("inviterKey") REFERENCES "ReferralParticipant"("identity") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_inviteeKey_fkey" FOREIGN KEY ("inviteeKey") REFERENCES "ReferralParticipant"("identity") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralNotification" ADD CONSTRAINT "ReferralNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

