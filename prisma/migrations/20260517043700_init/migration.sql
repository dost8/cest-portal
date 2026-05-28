-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TrackingStatus" AS ENUM ('PSTO', 'ORD', 'TO', 'ARD', 'RPMO');

-- CreateEnum
CREATE TYPE "TrackingRouteType" AS ENUM ('PSTO_INITIATED', 'TO_INITIATED');

-- CreateEnum
CREATE TYPE "LogClassification" AS ENUM ('INCOMING', 'OUTGOING', 'INTERNAL');

-- CreateEnum
CREATE TYPE "ExpenditureType" AS ENUM ('PS', 'MOOE', 'CO');

-- CreateEnum
CREATE TYPE "ExpenditureCategory" AS ENUM ('SALARIES_WAGES', 'OTHER_PERSONNEL_BENEFITS', 'TRAVELING_EXPENSES', 'TRAINING_EXPENSES', 'OFFICE_SUPPLIES', 'FUEL_OIL_LUBRICANTS', 'COMMUNICATION_EXPENSES', 'REPAIRS_MAINTENANCE', 'INSURANCE_PREMIUMS', 'REPRESENTATION_EXPENSES', 'RENT_LEASE', 'SUBSCRIPTION_EXPENSES', 'OTHER_MOOE', 'EQUIPMENT_LGU', 'CAPITAL_EQUIPMENT', 'CAPITAL_INFRASTRUCTURE', 'CAPITAL_OTHER', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'DATA_MANAGER',
    "province" TEXT,
    "mobile" TEXT,
    "avatar" TEXT,
    "department" TEXT,
    "position" TEXT,
    "location" TEXT,
    "bio" TEXT,
    "linkedIn" TEXT,
    "preferences" TEXT DEFAULT '{}',
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFactorSecret" TEXT,
    "loginCount" INTEGER NOT NULL DEFAULT 0,
    "lastLogin" TIMESTAMP(3),
    "lastActiveAt" TIMESTAMP(3),
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "language" TEXT NOT NULL DEFAULT 'en',
    "notifications" TEXT DEFAULT '{}',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "roleId" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "attachmentName" TEXT,
    "attachmentUrl" TEXT,
    "channels" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "module" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "cestCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "province" TEXT NOT NULL,
    "implementingAgency" TEXT NOT NULL,
    "projectLeader" TEXT NOT NULL,
    "projectLeaderEmail" TEXT,
    "projectLeaderMobile" TEXT,
    "secondaryImplementingAgency" TEXT,
    "secondaryProjectLeader" TEXT,
    "secondaryProjectLeaderEmail" TEXT,
    "secondaryProjectLeaderMobile" TEXT,
    "agencyEmail" TEXT,
    "agencyContactPerson" TEXT,
    "agencyMobile" TEXT,
    "fundSource" TEXT NOT NULL,
    "amountDisbursed" DOUBLE PRECISION,
    "internallyManaged" TEXT,
    "projectType" TEXT,
    "dostFunding" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "counterpartFundingSource" TEXT,
    "counterpartFunding" DOUBLE PRECISION,
    "secondaryFundingSource" TEXT,
    "secondaryFunding" DOUBLE PRECISION,
    "totalFunding" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dateOfFundRelease" TIMESTAMP(3),
    "checkLddapNo" TEXT,
    "projectStart" TIMESTAMP(3),
    "projectEnd" TIMESTAMP(3),
    "extensionRealignment" TEXT,
    "semestralDeadline" TIMESTAMP(3),
    "firstSemestralDeadline" TEXT,
    "secondSemestralDeadline" TEXT,
    "semestralReportingDeadline" TIMESTAMP(3),
    "firstSemestralReport" TEXT,
    "secondSemestralReport" TEXT,
    "liquidationDueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ONGOING',
    "liquidationStatus" TEXT NOT NULL DEFAULT 'FOR_LIQUIDATION',
    "donationStatus" TEXT NOT NULL DEFAULT 'NOT_APPLICABLE',
    "technologyDeployed" TEXT NOT NULL DEFAULT '[]',
    "noOfTechnologiesDeployed" INTEGER,
    "specificTechDeployed" TEXT,
    "cestEntryPoints" TEXT NOT NULL DEFAULT '[]',
    "cestHealth" BOOLEAN NOT NULL DEFAULT false,
    "cestEconomic" BOOLEAN NOT NULL DEFAULT false,
    "cestDrrm" BOOLEAN NOT NULL DEFAULT false,
    "cestEnvironmental" BOOLEAN NOT NULL DEFAULT false,
    "cestHrd" BOOLEAN NOT NULL DEFAULT false,
    "trainingToBeConducted" TEXT,
    "nameOfGroupBeneficiaries" TEXT,
    "isGIDA" BOOLEAN NOT NULL DEFAULT false,
    "isConflictArea" BOOLEAN NOT NULL DEFAULT false,
    "isWomensOrg" BOOLEAN NOT NULL DEFAULT false,
    "isIndigenousPeople" BOOLEAN NOT NULL DEFAULT false,
    "isMarginalizedCommunity" BOOLEAN NOT NULL DEFAULT false,
    "noOfCommunities" INTEGER,
    "noOfGroupBeneficiaries" INTEGER,
    "individualBeneficiariesMale" INTEGER,
    "individualBeneficiariesFemale" INTEGER,
    "noOfIndividualBeneficiaries" INTEGER,
    "pwdBeneficiaries" INTEGER,
    "seniorCitizenBeneficiaries" INTEGER,
    "farmerBeneficiaries" INTEGER,
    "fisherfolkBeneficiaries" INTEGER,
    "personsDeprivedOfLiberty" INTEGER,
    "fourPsCount" INTEGER,
    "noOf4PsBeneficiaries" INTEGER,
    "incomeBefore" DOUBLE PRECISION,
    "incomeAfter" DOUBLE PRECISION,
    "incomeChangePercent" DOUBLE PRECISION,
    "productionBefore" DOUBLE PRECISION,
    "productionAfter" DOUBLE PRECISION,
    "productionChangePercent" DOUBLE PRECISION,
    "employmentBefore" DOUBLE PRECISION,
    "employmentAfter" DOUBLE PRECISION,
    "employmentChangePercent" DOUBLE PRECISION,
    "dateLiquidated" TIMESTAMP(3),
    "amountLiquidated" DOUBLE PRECISION,
    "unexpendedBudget" DOUBLE PRECISION,
    "utilizationOfFundsStatus" TEXT,
    "utilizationRate" DOUBLE PRECISION,
    "driveLink" TEXT,
    "objectives" TEXT,
    "accomplishments" TEXT,
    "impactToLocality" TEXT,
    "remarks" TEXT,
    "isDraft" BOOLEAN NOT NULL DEFAULT false,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "municipality" TEXT,
    "barangay" TEXT,
    "locationDescription" TEXT,
    "geoTagMethod" TEXT,
    "geoTaggedAt" TIMESTAMP(3),
    "geoTaggedBy" TEXT,
    "geoReviewStatus" TEXT NOT NULL DEFAULT 'UNREVIEWED',
    "geoReviewedAt" TIMESTAMP(3),
    "geoReviewedBy" TEXT,
    "geoReviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RpmoProject" (
    "id" TEXT NOT NULL,
    "projectNo" INTEGER NOT NULL,
    "cestCode" TEXT,
    "province" TEXT,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "implementingAgency" TEXT,
    "projectLeader" TEXT,
    "dateOfFundRelease" TEXT,
    "checkLddapNo" TEXT,
    "fundSource" TEXT,
    "projectStart" TEXT,
    "projectEnd" TEXT,
    "extensionRealignment" TEXT,
    "firstSemestralReport" TEXT,
    "secondSemestralReport" TEXT,
    "amountDisbursed" DOUBLE PRECISION,
    "internallyManaged" TEXT,
    "dostFunding" DOUBLE PRECISION,
    "counterpartFundingSource" TEXT,
    "counterpartFunding" DOUBLE PRECISION,
    "totalFunding" DOUBLE PRECISION,
    "municipality" TEXT,
    "barangay" TEXT,
    "nameOfBeneficiaries" TEXT,
    "isGIDA" BOOLEAN NOT NULL DEFAULT false,
    "isConflictArea" BOOLEAN NOT NULL DEFAULT false,
    "isWomensOrg" BOOLEAN NOT NULL DEFAULT false,
    "isIndigenousPeople" BOOLEAN NOT NULL DEFAULT false,
    "isMarginalizedCommunity" BOOLEAN NOT NULL DEFAULT false,
    "noOfCommunities" INTEGER,
    "noOfGroupBeneficiaries" INTEGER,
    "individualBeneficiariesMale" INTEGER,
    "individualBeneficiariesFemale" INTEGER,
    "noOfIndividualBeneficiaries" INTEGER,
    "pwdBeneficiaries" INTEGER,
    "seniorCitizenBeneficiaries" INTEGER,
    "farmerBeneficiaries" INTEGER,
    "fisherfolkBeneficiaries" INTEGER,
    "personsDeprivedOfLiberty" INTEGER,
    "fourPsCount" INTEGER,
    "noOf4PsBeneficiaries" INTEGER,
    "noOfTechnologiesDeployed" INTEGER,
    "specificTechDeployed" TEXT,
    "cestHealth" BOOLEAN NOT NULL DEFAULT false,
    "cestEconomic" BOOLEAN NOT NULL DEFAULT false,
    "cestDrrm" BOOLEAN NOT NULL DEFAULT false,
    "cestEnvironmental" BOOLEAN NOT NULL DEFAULT false,
    "cestHrd" BOOLEAN NOT NULL DEFAULT false,
    "incomeBefore" DOUBLE PRECISION,
    "incomeAfter" DOUBLE PRECISION,
    "incomeChangePercent" DOUBLE PRECISION,
    "productionBefore" DOUBLE PRECISION,
    "productionAfter" DOUBLE PRECISION,
    "productionChangePercent" DOUBLE PRECISION,
    "employmentBefore" DOUBLE PRECISION,
    "employmentAfter" DOUBLE PRECISION,
    "employmentChangePercent" DOUBLE PRECISION,
    "dateLiquidated" TEXT,
    "amountLiquidated" DOUBLE PRECISION,
    "unexpendedBudget" DOUBLE PRECISION,
    "utilizationOfFundsStatus" TEXT,
    "donationStatus" TEXT,
    "impactToLocality" TEXT,
    "objectives" TEXT,
    "accomplishments" TEXT,
    "fundCharging" TEXT,
    "amount" DOUBLE PRECISION,
    "projectDuration" TEXT,
    "semestralDue" TEXT,
    "liquidationDueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ONGOING',
    "liquidationStatus" TEXT NOT NULL DEFAULT 'FOR_LIQUIDATION',
    "driveLink" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RpmoProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DonationRegistry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "seqNo" INTEGER,
    "province" TEXT NOT NULL,
    "letterRequest" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "letterRequestUrl" TEXT,
    "endorsement" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "endorsementUrl" TEXT,
    "equipmentList" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "equipmentListUrl" TEXT,
    "par" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "parUrl" TEXT,
    "tafr" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "tafrUrl" TEXT,
    "ptr" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "ptrUrl" TEXT,
    "itr" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "itrUrl" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DonationRegistry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectRequirementChecklist" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "entries" TEXT NOT NULL DEFAULT '{}',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectRequirementChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "ruleId" TEXT,
    "triggerType" TEXT,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "errorMsg" TEXT,
    "retriedAt" TIMESTAMP(3),
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "metadata" TEXT DEFAULT '{}',

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL DEFAULT 'project',
    "resourceId" TEXT NOT NULL,
    "projectId" TEXT,
    "userId" TEXT NOT NULL,
    "userName" TEXT,
    "field" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "action" TEXT NOT NULL DEFAULT 'UPDATE',
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiquidationDocChecklist" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "seqNo" INTEGER,
    "dateReleased" TIMESTAMP(3),
    "implementationStart" TIMESTAMP(3),
    "implementationEnd" TEXT,
    "afr" BOOLEAN NOT NULL DEFAULT false,
    "terminalReports" BOOLEAN NOT NULL DEFAULT false,
    "par" BOOLEAN NOT NULL DEFAULT false,
    "lep" BOOLEAN NOT NULL DEFAULT false,
    "personnelList" BOOLEAN NOT NULL DEFAULT false,
    "rci" BOOLEAN NOT NULL DEFAULT false,
    "rd" BOOLEAN NOT NULL DEFAULT false,
    "copyOfOr" BOOLEAN NOT NULL DEFAULT false,
    "jev" BOOLEAN NOT NULL DEFAULT false,
    "insuranceWarranty" BOOLEAN NOT NULL DEFAULT false,
    "scheduleAP" BOOLEAN NOT NULL DEFAULT false,
    "reportIncome" BOOLEAN NOT NULL DEFAULT false,
    "certCompletion" BOOLEAN NOT NULL DEFAULT false,
    "form14" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "forDonation" TEXT,
    "acctAfr" BOOLEAN NOT NULL DEFAULT false,
    "acctLep" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiquidationDocChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistDocument" (
    "id" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "documentType" TEXT,
    "uploadedBy" TEXT NOT NULL,
    "uploadedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BudgetAllocation" (
    "id" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "allotted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ciiGia" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "leverageFund" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dostInvested" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualUtilized" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "counterpart" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cest2" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "others" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BudgetAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationRule" (
    "id" TEXT NOT NULL,
    "triggerType" TEXT NOT NULL,
    "name" TEXT DEFAULT '',
    "description" TEXT DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "leadDays" TEXT NOT NULL DEFAULT '[]',
    "customLeadDays" TEXT DEFAULT '[]',
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "scheduleStart" TEXT DEFAULT '09:00',
    "scheduleEnd" TEXT DEFAULT '18:00',
    "weekdaysOnly" BOOLEAN NOT NULL DEFAULT true,
    "timezone" TEXT DEFAULT 'Asia/Manila',
    "minIntervalHours" INTEGER DEFAULT 24,
    "maxDailyNotifications" INTEGER DEFAULT 3,
    "escalateTo" TEXT,
    "escalateEmail" TEXT,
    "escalateMobile" TEXT,
    "escalationLevel" INTEGER NOT NULL DEFAULT 1,
    "maxEscalationLevels" INTEGER NOT NULL DEFAULT 3,
    "conditions" TEXT DEFAULT '{}',
    "emailTemplateId" TEXT,
    "category" TEXT DEFAULT 'general',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "templateUses" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationEscalation" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "triggerType" TEXT NOT NULL,
    "delayHours" INTEGER NOT NULL,
    "escalateTo" TEXT,
    "escalateEmail" TEXT,
    "escalateMobile" TEXT,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "conditions" TEXT DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationEscalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Logbook" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "province" TEXT,
    "code" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT NOT NULL,
    "documentTitle" TEXT NOT NULL,
    "documentType" TEXT,
    "amount" DOUBLE PRECISION,
    "source" TEXT,
    "releasedBy" TEXT,
    "receivedBy" TEXT,
    "releasedTo" TEXT,
    "checkAda" TEXT,
    "dateReleasedCheck" TIMESTAMP(3),
    "proofLink" TEXT,
    "comment" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Ongoing',
    "remarks" TEXT,
    "attachmentLinks" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Logbook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "filters" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "filters" TEXT NOT NULL,
    "chartType" TEXT,
    "layout" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginVerificationChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeTokenHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resendAvailableAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginVerificationChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reauthenticatedAt" TIMESTAMP(3),

    CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT,
    "resourceId" TEXT,
    "metadata" TEXT DEFAULT '{}',
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT,
    "isSecret" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "InspectionReport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "inspectedBy" TEXT NOT NULL,
    "inspectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "overallRating" TEXT NOT NULL DEFAULT 'GOOD',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InspectionReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspectionItem" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "description" TEXT,
    "photoUrl" TEXT,
    "rating" TEXT NOT NULL DEFAULT 'GOOD',
    "remarks" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InspectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Psto" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,

    CONSTRAINT "Psto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportQuarter" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "ReportQuarter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrCestKpi" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isSexDisaggregated" BOOLEAN NOT NULL DEFAULT false,
    "isIntervention" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "QrCestKpi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrCestEntry" (
    "id" SERIAL NOT NULL,
    "quarterId" INTEGER NOT NULL,
    "kpiId" INTEGER NOT NULL,
    "pstoId" INTEGER NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "male" INTEGER,
    "female" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrCestEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrCestJobsGenerated" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "province" TEXT NOT NULL DEFAULT 'BILIRAN',
    "projectTitle" TEXT NOT NULL,
    "q1Male" INTEGER NOT NULL DEFAULT 0,
    "q1Female" INTEGER NOT NULL DEFAULT 0,
    "q2Male" INTEGER NOT NULL DEFAULT 0,
    "q2Female" INTEGER NOT NULL DEFAULT 0,
    "q3Male" INTEGER NOT NULL DEFAULT 0,
    "q3Female" INTEGER NOT NULL DEFAULT 0,
    "q4Male" INTEGER NOT NULL DEFAULT 0,
    "q4Female" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrCestJobsGenerated_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrFourPsEntry" (
    "id" SERIAL NOT NULL,
    "quarterId" INTEGER NOT NULL,
    "agency" TEXT NOT NULL,
    "program" TEXT NOT NULL,
    "interventionType" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "dateConducted" TEXT NOT NULL,
    "beneficiariesServed" INTEGER NOT NULL DEFAULT 0,
    "graduatingExitedServed" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrFourPsEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrFourPsEngagement" (
    "id" SERIAL NOT NULL,
    "quarterId" INTEGER NOT NULL,
    "activityName" TEXT NOT NULL,
    "objectiveDateVenue" TEXT,
    "issuesConcerns" TEXT,
    "actionsTaken" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrFourPsEngagement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrEpahpProgram" (
    "id" SERIAL NOT NULL,
    "demandClusterProgram" TEXT NOT NULL,
    "targetDescription" TEXT NOT NULL,

    CONSTRAINT "QrEpahpProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrEpahpEntry" (
    "id" SERIAL NOT NULL,
    "quarterId" INTEGER NOT NULL,
    "programId" INTEGER NOT NULL,
    "cboNumber" INTEGER NOT NULL,
    "cboName" TEXT,
    "members" INTEGER NOT NULL DEFAULT 0,
    "areaAddress" TEXT,
    "trainingTitle" TEXT,
    "amount" TEXT NOT NULL DEFAULT 'NA',
    "status" TEXT,
    "challenge" TEXT,
    "waysForward" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrEpahpEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrElcacProject" (
    "id" SERIAL NOT NULL,
    "papName" TEXT NOT NULL,

    CONSTRAINT "QrElcacProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrElcacLgeEntry" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "activities" INTEGER NOT NULL DEFAULT 0,
    "attendees" INTEGER NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "issuesConcerns" TEXT,
    "narrative" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrElcacLgeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrElcacPrlecEntry" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "beneficiaries" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrElcacPrlecEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestDocument" (
    "id" SERIAL NOT NULL,
    "documentNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "formLink" TEXT,
    "origin" "TrackingStatus" NOT NULL,
    "currentStatus" "TrackingStatus" NOT NULL,
    "routeType" "TrackingRouteType" NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CestDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicLogbookUpdateToken" (
    "id" TEXT NOT NULL,
    "documentNo" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicLogbookUpdateToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestTrackingLog" (
    "id" SERIAL NOT NULL,
    "documentId" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fromStatus" "TrackingStatus" NOT NULL,
    "toStatus" "TrackingStatus" NOT NULL,
    "classification" "LogClassification" NOT NULL,
    "userId" TEXT,
    "name" TEXT,
    "remarks" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CestTrackingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'DIRECT',
    "name" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'blue',
    "customEmoji" TEXT NOT NULL DEFAULT '+1',

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversationParticipant" (
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMP(3),
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "nickname" TEXT,

    CONSTRAINT "ConversationParticipant_pkey" PRIMARY KEY ("conversationId","userId")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "content" TEXT,
    "replyToId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isForwarded" BOOLEAN NOT NULL DEFAULT false,
    "deletedByUsers" TEXT NOT NULL DEFAULT '[]',

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageAttachment" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSize" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockedUser" (
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockedUser_pkey" PRIMARY KEY ("blockerId","blockedId")
);

-- CreateTable
CREATE TABLE "MessageReaction" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundUtilization" (
    "id" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "fundSource" TEXT NOT NULL DEFAULT 'CEST',
    "projectTitle" TEXT,
    "implementingOffice" TEXT,
    "totalAllotment" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalPlannedPS" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalPlannedMOOE" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalPlannedCO" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalActualPS" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalActualMOOE" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalActualCO" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "utilizationRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "remarks" TEXT,
    "preparedBy" TEXT,
    "preparedByName" TEXT,
    "approvedBy" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundUtilization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundUtilizationComponent" (
    "id" TEXT NOT NULL,
    "fundUtilizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "totalPlanned" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalActual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundUtilizationComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundUtilizationExpenditure" (
    "id" TEXT NOT NULL,
    "fundUtilizationId" TEXT NOT NULL,
    "componentId" TEXT,
    "type" "ExpenditureType" NOT NULL,
    "category" "ExpenditureCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "totalAllotment" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedJan" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedFeb" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedMar" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedApr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedMay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedJun" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedJul" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedAug" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedSep" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedOct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedNov" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedDec" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualJan" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualFeb" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualMar" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualApr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualMay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualJun" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualJul" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualAug" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualSep" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualOct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualNov" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualDec" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedQ1" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedQ2" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedQ3" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedQ4" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualQ1" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualQ2" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualQ3" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualQ4" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "plannedTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundUtilizationExpenditure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestImplementationImportBatch" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "importedById" TEXT,
    "importedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CestImplementationImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestImplementationPlanRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "province" TEXT,
    "title" TEXT NOT NULL,
    "projectLeader" TEXT,
    "ps" DOUBLE PRECISION,
    "mooe" DOUBLE PRECISION,
    "co" DOUBLE PRECISION,
    "total" DOUBLE PRECISION,
    "level" TEXT NOT NULL,
    "sourceFile" TEXT,
    "sourceRowId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CestImplementationPlanRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestImplementationMonitoringRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "section" TEXT,
    "particulars" TEXT NOT NULL,
    "allotment" DOUBLE PRECISION,
    "recorded" DOUBLE PRECISION,
    "isTotal" BOOLEAN NOT NULL DEFAULT false,
    "sourceFile" TEXT,
    "sourceRowId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "year" INTEGER NOT NULL,

    CONSTRAINT "CestImplementationMonitoringRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestImplementationStatusRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "province" TEXT,
    "title" TEXT NOT NULL,
    "projectCost" DOUBLE PRECISION,
    "obligated" DOUBLE PRECISION,
    "balance" DOUBLE PRECISION,
    "utilizationRate" DOUBLE PRECISION,
    "remarks" TEXT,
    "sourceFile" TEXT,
    "sourceRowId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "year" INTEGER NOT NULL,

    CONSTRAINT "CestImplementationStatusRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CestImplementationExpectedExpense" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "particulars" TEXT NOT NULL,
    "amount" DOUBLE PRECISION,
    "sourceFile" TEXT,
    "sourceRowId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "year" INTEGER NOT NULL,

    CONSTRAINT "CestImplementationExpectedExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_roleId_idx" ON "User"("roleId");

-- CreateIndex
CREATE INDEX "User_active_idx" ON "User"("active");

-- CreateIndex
CREATE INDEX "User_province_idx" ON "User"("province");

-- CreateIndex
CREATE INDEX "User_deleted_createdAt_idx" ON "User"("deleted", "createdAt");

-- CreateIndex
CREATE INDEX "User_deleted_active_idx" ON "User"("deleted", "active");

-- CreateIndex
CREATE INDEX "User_deleted_role_idx" ON "User"("deleted", "role");

-- CreateIndex
CREATE INDEX "User_deleted_province_idx" ON "User"("deleted", "province");

-- CreateIndex
CREATE INDEX "Announcement_status_createdAt_idx" ON "Announcement"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Announcement_createdById_idx" ON "Announcement"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE INDEX "Role_isSystem_name_idx" ON "Role"("isSystem", "name");

-- CreateIndex
CREATE INDEX "Role_updatedAt_idx" ON "Role"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_action_key" ON "Permission"("action");

-- CreateIndex
CREATE INDEX "Permission_module_idx" ON "Permission"("module");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "Project_cestCode_key" ON "Project"("cestCode");

-- CreateIndex
CREATE INDEX "Project_province_idx" ON "Project"("province");

-- CreateIndex
CREATE INDEX "Project_status_idx" ON "Project"("status");

-- CreateIndex
CREATE INDEX "Project_year_idx" ON "Project"("year");

-- CreateIndex
CREATE INDEX "Project_liquidationStatus_idx" ON "Project"("liquidationStatus");

-- CreateIndex
CREATE INDEX "Project_donationStatus_idx" ON "Project"("donationStatus");

-- CreateIndex
CREATE INDEX "Project_province_year_idx" ON "Project"("province", "year");

-- CreateIndex
CREATE INDEX "Project_province_status_idx" ON "Project"("province", "status");

-- CreateIndex
CREATE INDEX "Project_status_year_idx" ON "Project"("status", "year");

-- CreateIndex
CREATE INDEX "Project_isDraft_idx" ON "Project"("isDraft");

-- CreateIndex
CREATE INDEX "Project_updatedAt_idx" ON "Project"("updatedAt");

-- CreateIndex
CREATE INDEX "Project_deleted_updatedAt_idx" ON "Project"("deleted", "updatedAt");

-- CreateIndex
CREATE INDEX "Project_deleted_status_year_idx" ON "Project"("deleted", "status", "year");

-- CreateIndex
CREATE INDEX "Project_deleted_province_year_idx" ON "Project"("deleted", "province", "year");

-- CreateIndex
CREATE INDEX "Project_deleted_province_status_year_idx" ON "Project"("deleted", "province", "status", "year");

-- CreateIndex
CREATE INDEX "Project_deleted_province_updatedAt_idx" ON "Project"("deleted", "province", "updatedAt");

-- CreateIndex
CREATE INDEX "Project_deleted_projectLeaderEmail_idx" ON "Project"("deleted", "projectLeaderEmail");

-- CreateIndex
CREATE INDEX "Project_deleted_secondaryProjectLeaderEmail_idx" ON "Project"("deleted", "secondaryProjectLeaderEmail");

-- CreateIndex
CREATE INDEX "Project_deleted_geoReviewStatus_idx" ON "Project"("deleted", "geoReviewStatus");

-- CreateIndex
CREATE INDEX "Project_deleted_liquidationDueDate_idx" ON "Project"("deleted", "liquidationDueDate");

-- CreateIndex
CREATE INDEX "Project_deleted_semestralDeadline_idx" ON "Project"("deleted", "semestralDeadline");

-- CreateIndex
CREATE INDEX "Project_status_liquidationDueDate_idx" ON "Project"("status", "liquidationDueDate");

-- CreateIndex
CREATE INDEX "Project_status_semestralDeadline_idx" ON "Project"("status", "semestralDeadline");

-- CreateIndex
CREATE INDEX "Project_status_semestralReportingDeadline_idx" ON "Project"("status", "semestralReportingDeadline");

-- CreateIndex
CREATE INDEX "Project_status_dateOfFundRelease_idx" ON "Project"("status", "dateOfFundRelease");

-- CreateIndex
CREATE INDEX "Project_status_projectEnd_idx" ON "Project"("status", "projectEnd");

-- CreateIndex
CREATE INDEX "Project_deleted_donationStatus_province_idx" ON "Project"("deleted", "donationStatus", "province");

-- CreateIndex
CREATE INDEX "Project_deleted_projectType_province_year_idx" ON "Project"("deleted", "projectType", "province", "year");

-- CreateIndex
CREATE INDEX "Project_deleted_latitude_longitude_idx" ON "Project"("deleted", "latitude", "longitude");

-- CreateIndex
CREATE INDEX "Project_deleted_province_municipality_idx" ON "Project"("deleted", "province", "municipality");

-- CreateIndex
CREATE INDEX "Project_projectType_idx" ON "Project"("projectType");

-- CreateIndex
CREATE UNIQUE INDEX "RpmoProject_cestCode_key" ON "RpmoProject"("cestCode");

-- CreateIndex
CREATE INDEX "RpmoProject_year_idx" ON "RpmoProject"("year");

-- CreateIndex
CREATE INDEX "RpmoProject_province_idx" ON "RpmoProject"("province");

-- CreateIndex
CREATE INDEX "RpmoProject_status_idx" ON "RpmoProject"("status");

-- CreateIndex
CREATE INDEX "RpmoProject_liquidationStatus_idx" ON "RpmoProject"("liquidationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "DonationRegistry_projectId_key" ON "DonationRegistry"("projectId");

-- CreateIndex
CREATE INDEX "DonationRegistry_province_idx" ON "DonationRegistry"("province");

-- CreateIndex
CREATE INDEX "DonationRegistry_province_seqNo_idx" ON "DonationRegistry"("province", "seqNo");

-- CreateIndex
CREATE INDEX "DonationRegistry_province_updatedAt_idx" ON "DonationRegistry"("province", "updatedAt");

-- CreateIndex
CREATE INDEX "DonationRegistry_seqNo_idx" ON "DonationRegistry"("seqNo");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectRequirementChecklist_projectId_key" ON "ProjectRequirementChecklist"("projectId");

-- CreateIndex
CREATE INDEX "ProjectRequirementChecklist_projectId_idx" ON "ProjectRequirementChecklist"("projectId");

-- CreateIndex
CREATE INDEX "ProjectRequirementChecklist_updatedAt_idx" ON "ProjectRequirementChecklist"("updatedAt");

-- CreateIndex
CREATE INDEX "NotificationLog_projectId_idx" ON "NotificationLog"("projectId");

-- CreateIndex
CREATE INDEX "NotificationLog_ruleId_idx" ON "NotificationLog"("ruleId");

-- CreateIndex
CREATE INDEX "NotificationLog_status_idx" ON "NotificationLog"("status");

-- CreateIndex
CREATE INDEX "NotificationLog_sentAt_idx" ON "NotificationLog"("sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_projectId_sentAt_idx" ON "NotificationLog"("projectId", "sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_ruleId_sentAt_idx" ON "NotificationLog"("ruleId", "sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_status_sentAt_idx" ON "NotificationLog"("status", "sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_channel_sentAt_idx" ON "NotificationLog"("channel", "sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_triggerType_sentAt_idx" ON "NotificationLog"("triggerType", "sentAt");

-- CreateIndex
CREATE INDEX "NotificationLog_triggerType_ruleId_sentAt_idx" ON "NotificationLog"("triggerType", "ruleId", "sentAt");

-- CreateIndex
CREATE INDEX "AuditLog_resourceType_resourceId_idx" ON "AuditLog"("resourceType", "resourceId");

-- CreateIndex
CREATE INDEX "AuditLog_projectId_idx" ON "AuditLog"("projectId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_changedAt_idx" ON "AuditLog"("changedAt");

-- CreateIndex
CREATE UNIQUE INDEX "LiquidationDocChecklist_projectId_key" ON "LiquidationDocChecklist"("projectId");

-- CreateIndex
CREATE INDEX "LiquidationDocChecklist_status_idx" ON "LiquidationDocChecklist"("status");

-- CreateIndex
CREATE INDEX "LiquidationDocChecklist_seqNo_idx" ON "LiquidationDocChecklist"("seqNo");

-- CreateIndex
CREATE INDEX "LiquidationDocChecklist_status_seqNo_idx" ON "LiquidationDocChecklist"("status", "seqNo");

-- CreateIndex
CREATE INDEX "LiquidationDocChecklist_implementationStart_status_idx" ON "LiquidationDocChecklist"("implementationStart", "status");

-- CreateIndex
CREATE INDEX "LiquidationDocChecklist_createdAt_idx" ON "LiquidationDocChecklist"("createdAt");

-- CreateIndex
CREATE INDEX "ChecklistDocument_checklistId_idx" ON "ChecklistDocument"("checklistId");

-- CreateIndex
CREATE INDEX "ChecklistDocument_checklistId_createdAt_idx" ON "ChecklistDocument"("checklistId", "createdAt");

-- CreateIndex
CREATE INDEX "BudgetAllocation_year_province_idx" ON "BudgetAllocation"("year", "province");

-- CreateIndex
CREATE INDEX "BudgetAllocation_updatedAt_idx" ON "BudgetAllocation"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BudgetAllocation_province_year_key" ON "BudgetAllocation"("province", "year");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationRule_triggerType_key" ON "NotificationRule"("triggerType");

-- CreateIndex
CREATE INDEX "NotificationRule_enabled_idx" ON "NotificationRule"("enabled");

-- CreateIndex
CREATE INDEX "NotificationRule_category_idx" ON "NotificationRule"("category");

-- CreateIndex
CREATE INDEX "NotificationRule_triggerType_idx" ON "NotificationRule"("triggerType");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationEscalation_ruleId_level_key" ON "NotificationEscalation"("ruleId", "level");

-- CreateIndex
CREATE INDEX "Logbook_type_idx" ON "Logbook"("type");

-- CreateIndex
CREATE INDEX "Logbook_province_idx" ON "Logbook"("province");

-- CreateIndex
CREATE INDEX "Logbook_province_type_date_idx" ON "Logbook"("province", "type", "date");

-- CreateIndex
CREATE INDEX "Logbook_date_idx" ON "Logbook"("date");

-- CreateIndex
CREATE INDEX "Logbook_code_idx" ON "Logbook"("code");

-- CreateIndex
CREATE INDEX "Logbook_status_idx" ON "Logbook"("status");

-- CreateIndex
CREATE INDEX "Logbook_type_date_time_idx" ON "Logbook"("type", "date", "time");

-- CreateIndex
CREATE INDEX "Logbook_type_status_date_idx" ON "Logbook"("type", "status", "date");

-- CreateIndex
CREATE INDEX "Logbook_type_code_idx" ON "Logbook"("type", "code");

-- CreateIndex
CREATE INDEX "Logbook_type_documentTitle_date_idx" ON "Logbook"("type", "documentTitle", "date");

-- CreateIndex
CREATE INDEX "Logbook_documentType_idx" ON "Logbook"("documentType");

-- CreateIndex
CREATE INDEX "Logbook_updatedAt_idx" ON "Logbook"("updatedAt");

-- CreateIndex
CREATE INDEX "SavedView_userId_updatedAt_idx" ON "SavedView"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedView_userId_name_key" ON "SavedView"("userId", "name");

-- CreateIndex
CREATE INDEX "SavedReport_userId_createdAt_idx" ON "SavedReport"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedReport_userId_name_key" ON "SavedReport"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordReset_token_key" ON "PasswordReset"("token");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_idx" ON "PasswordReset"("userId");

-- CreateIndex
CREATE INDEX "PasswordReset_expiresAt_idx" ON "PasswordReset"("expiresAt");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_used_expiresAt_idx" ON "PasswordReset"("userId", "used", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoginVerificationChallenge_challengeTokenHash_key" ON "LoginVerificationChallenge"("challengeTokenHash");

-- CreateIndex
CREATE INDEX "LoginVerificationChallenge_userId_expiresAt_idx" ON "LoginVerificationChallenge"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "LoginVerificationChallenge_expiresAt_idx" ON "LoginVerificationChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserSession_token_key" ON "UserSession"("token");

-- CreateIndex
CREATE INDEX "UserSession_userId_idx" ON "UserSession"("userId");

-- CreateIndex
CREATE INDEX "UserSession_isActive_idx" ON "UserSession"("isActive");

-- CreateIndex
CREATE INDEX "UserSession_expiresAt_idx" ON "UserSession"("expiresAt");

-- CreateIndex
CREATE INDEX "UserSession_userId_isActive_expiresAt_idx" ON "UserSession"("userId", "isActive", "expiresAt");

-- CreateIndex
CREATE INDEX "UserSession_userId_lastSeen_idx" ON "UserSession"("userId", "lastSeen");

-- CreateIndex
CREATE INDEX "UserSession_userId_reauthenticatedAt_idx" ON "UserSession"("userId", "reauthenticatedAt");

-- CreateIndex
CREATE INDEX "UserActivity_userId_idx" ON "UserActivity"("userId");

-- CreateIndex
CREATE INDEX "UserActivity_createdAt_idx" ON "UserActivity"("createdAt");

-- CreateIndex
CREATE INDEX "UserActivity_action_idx" ON "UserActivity"("action");

-- CreateIndex
CREATE INDEX "UserActivity_userId_createdAt_idx" ON "UserActivity"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UserActivity_action_createdAt_idx" ON "UserActivity"("action", "createdAt");

-- CreateIndex
CREATE INDEX "SystemSetting_updatedAt_idx" ON "SystemSetting"("updatedAt");

-- CreateIndex
CREATE INDEX "InspectionReport_projectId_idx" ON "InspectionReport"("projectId");

-- CreateIndex
CREATE INDEX "InspectionReport_projectId_inspectedAt_idx" ON "InspectionReport"("projectId", "inspectedAt");

-- CreateIndex
CREATE INDEX "InspectionItem_reportId_idx" ON "InspectionItem"("reportId");

-- CreateIndex
CREATE INDEX "InspectionItem_reportId_category_sortOrder_idx" ON "InspectionItem"("reportId", "category", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Psto_name_key" ON "Psto"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ReportQuarter_year_quarter_key" ON "ReportQuarter"("year", "quarter");

-- CreateIndex
CREATE UNIQUE INDEX "QrCestKpi_name_key" ON "QrCestKpi"("name");

-- CreateIndex
CREATE INDEX "QrCestEntry_quarterId_idx" ON "QrCestEntry"("quarterId");

-- CreateIndex
CREATE INDEX "QrCestEntry_kpiId_idx" ON "QrCestEntry"("kpiId");

-- CreateIndex
CREATE INDEX "QrCestEntry_pstoId_idx" ON "QrCestEntry"("pstoId");

-- CreateIndex
CREATE UNIQUE INDEX "QrCestEntry_quarterId_kpiId_pstoId_key" ON "QrCestEntry"("quarterId", "kpiId", "pstoId");

-- CreateIndex
CREATE INDEX "QrCestJobsGenerated_year_idx" ON "QrCestJobsGenerated"("year");

-- CreateIndex
CREATE INDEX "QrCestJobsGenerated_province_idx" ON "QrCestJobsGenerated"("province");

-- CreateIndex
CREATE INDEX "QrCestJobsGenerated_year_sortOrder_idx" ON "QrCestJobsGenerated"("year", "sortOrder");

-- CreateIndex
CREATE INDEX "QrCestJobsGenerated_year_province_sortOrder_idx" ON "QrCestJobsGenerated"("year", "province", "sortOrder");

-- CreateIndex
CREATE INDEX "QrFourPsEntry_quarterId_idx" ON "QrFourPsEntry"("quarterId");

-- CreateIndex
CREATE INDEX "QrFourPsEngagement_quarterId_idx" ON "QrFourPsEngagement"("quarterId");

-- CreateIndex
CREATE INDEX "QrEpahpEntry_quarterId_idx" ON "QrEpahpEntry"("quarterId");

-- CreateIndex
CREATE INDEX "QrEpahpEntry_programId_idx" ON "QrEpahpEntry"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "QrElcacProject_papName_key" ON "QrElcacProject"("papName");

-- CreateIndex
CREATE INDEX "QrElcacLgeEntry_projectId_idx" ON "QrElcacLgeEntry"("projectId");

-- CreateIndex
CREATE INDEX "QrElcacLgeEntry_year_projectId_month_idx" ON "QrElcacLgeEntry"("year", "projectId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "QrElcacLgeEntry_projectId_year_month_key" ON "QrElcacLgeEntry"("projectId", "year", "month");

-- CreateIndex
CREATE INDEX "QrElcacPrlecEntry_projectId_idx" ON "QrElcacPrlecEntry"("projectId");

-- CreateIndex
CREATE INDEX "QrElcacPrlecEntry_year_projectId_month_idx" ON "QrElcacPrlecEntry"("year", "projectId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "QrElcacPrlecEntry_projectId_year_month_key" ON "QrElcacPrlecEntry"("projectId", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "CestDocument_documentNo_key" ON "CestDocument"("documentNo");

-- CreateIndex
CREATE INDEX "CestDocument_documentNo_idx" ON "CestDocument"("documentNo");

-- CreateIndex
CREATE INDEX "CestDocument_currentStatus_idx" ON "CestDocument"("currentStatus");

-- CreateIndex
CREATE INDEX "CestDocument_createdAt_idx" ON "CestDocument"("createdAt");

-- CreateIndex
CREATE INDEX "CestDocument_currentStatus_createdAt_idx" ON "CestDocument"("currentStatus", "createdAt");

-- CreateIndex
CREATE INDEX "CestDocument_isCompleted_createdAt_idx" ON "CestDocument"("isCompleted", "createdAt");

-- CreateIndex
CREATE INDEX "CestDocument_routeType_createdAt_idx" ON "CestDocument"("routeType", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PublicLogbookUpdateToken_tokenHash_key" ON "PublicLogbookUpdateToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PublicLogbookUpdateToken_documentNo_expiresAt_idx" ON "PublicLogbookUpdateToken"("documentNo", "expiresAt");

-- CreateIndex
CREATE INDEX "PublicLogbookUpdateToken_documentNo_revokedAt_idx" ON "PublicLogbookUpdateToken"("documentNo", "revokedAt");

-- CreateIndex
CREATE INDEX "PublicLogbookUpdateToken_expiresAt_idx" ON "PublicLogbookUpdateToken"("expiresAt");

-- CreateIndex
CREATE INDEX "CestTrackingLog_documentId_idx" ON "CestTrackingLog"("documentId");

-- CreateIndex
CREATE INDEX "CestTrackingLog_timestamp_idx" ON "CestTrackingLog"("timestamp");

-- CreateIndex
CREATE INDEX "CestTrackingLog_classification_idx" ON "CestTrackingLog"("classification");

-- CreateIndex
CREATE INDEX "CestTrackingLog_userId_idx" ON "CestTrackingLog"("userId");

-- CreateIndex
CREATE INDEX "CestTrackingLog_documentId_timestamp_idx" ON "CestTrackingLog"("documentId", "timestamp");

-- CreateIndex
CREATE INDEX "CestTrackingLog_classification_timestamp_idx" ON "CestTrackingLog"("classification", "timestamp");

-- CreateIndex
CREATE INDEX "CestTrackingLog_toStatus_timestamp_idx" ON "CestTrackingLog"("toStatus", "timestamp");

-- CreateIndex
CREATE INDEX "Conversation_lastMessageAt_idx" ON "Conversation"("lastMessageAt");

-- CreateIndex
CREATE INDEX "Conversation_lastMessageAt_id_idx" ON "Conversation"("lastMessageAt", "id");

-- CreateIndex
CREATE INDEX "ConversationParticipant_userId_idx" ON "ConversationParticipant"("userId");

-- CreateIndex
CREATE INDEX "ConversationParticipant_userId_deleted_archived_idx" ON "ConversationParticipant"("userId", "deleted", "archived");

-- CreateIndex
CREATE INDEX "ConversationParticipant_conversationId_deleted_idx" ON "ConversationParticipant"("conversationId", "deleted");

-- CreateIndex
CREATE INDEX "Message_conversationId_idx" ON "Message"("conversationId");

-- CreateIndex
CREATE INDEX "Message_createdAt_idx" ON "Message"("createdAt");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_id_idx" ON "Message"("conversationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Message_conversationId_isPinned_createdAt_idx" ON "Message"("conversationId", "isPinned", "createdAt");

-- CreateIndex
CREATE INDEX "Message_senderId_createdAt_idx" ON "Message"("senderId", "createdAt");

-- CreateIndex
CREATE INDEX "MessageAttachment_messageId_idx" ON "MessageAttachment"("messageId");

-- CreateIndex
CREATE INDEX "MessageAttachment_messageId_createdAt_idx" ON "MessageAttachment"("messageId", "createdAt");

-- CreateIndex
CREATE INDEX "MessageAttachment_createdAt_id_idx" ON "MessageAttachment"("createdAt", "id");

-- CreateIndex
CREATE INDEX "MessageReaction_messageId_idx" ON "MessageReaction"("messageId");

-- CreateIndex
CREATE INDEX "MessageReaction_userId_idx" ON "MessageReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MessageReaction_messageId_userId_emoji_key" ON "MessageReaction"("messageId", "userId", "emoji");

-- CreateIndex
CREATE INDEX "FundUtilization_province_idx" ON "FundUtilization"("province");

-- CreateIndex
CREATE INDEX "FundUtilization_year_idx" ON "FundUtilization"("year");

-- CreateIndex
CREATE INDEX "FundUtilization_status_idx" ON "FundUtilization"("status");

-- CreateIndex
CREATE INDEX "FundUtilization_province_year_idx" ON "FundUtilization"("province", "year");

-- CreateIndex
CREATE INDEX "FundUtilization_year_province_idx" ON "FundUtilization"("year", "province");

-- CreateIndex
CREATE INDEX "FundUtilization_status_year_idx" ON "FundUtilization"("status", "year");

-- CreateIndex
CREATE INDEX "FundUtilization_updatedAt_idx" ON "FundUtilization"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "FundUtilization_province_year_fundSource_key" ON "FundUtilization"("province", "year", "fundSource");

-- CreateIndex
CREATE INDEX "FundUtilizationComponent_fundUtilizationId_idx" ON "FundUtilizationComponent"("fundUtilizationId");

-- CreateIndex
CREATE INDEX "FundUtilizationComponent_fundUtilizationId_sortOrder_idx" ON "FundUtilizationComponent"("fundUtilizationId", "sortOrder");

-- CreateIndex
CREATE INDEX "FundUtilizationExpenditure_fundUtilizationId_idx" ON "FundUtilizationExpenditure"("fundUtilizationId");

-- CreateIndex
CREATE INDEX "FundUtilizationExpenditure_componentId_idx" ON "FundUtilizationExpenditure"("componentId");

-- CreateIndex
CREATE INDEX "FundUtilizationExpenditure_type_idx" ON "FundUtilizationExpenditure"("type");

-- CreateIndex
CREATE INDEX "FundUtilizationExpenditure_fundUtilizationId_type_sortOrder_idx" ON "FundUtilizationExpenditure"("fundUtilizationId", "type", "sortOrder");

-- CreateIndex
CREATE INDEX "FundUtilizationExpenditure_componentId_sortOrder_idx" ON "FundUtilizationExpenditure"("componentId", "sortOrder");

-- CreateIndex
CREATE INDEX "CestImplementationPlanRow_batchId_idx" ON "CestImplementationPlanRow"("batchId");

-- CreateIndex
CREATE INDEX "CestImplementationPlanRow_year_idx" ON "CestImplementationPlanRow"("year");

-- CreateIndex
CREATE INDEX "CestImplementationPlanRow_province_idx" ON "CestImplementationPlanRow"("province");

-- CreateIndex
CREATE INDEX "CestImplementationMonitoringRow_batchId_idx" ON "CestImplementationMonitoringRow"("batchId");

-- CreateIndex
CREATE INDEX "CestImplementationMonitoringRow_year_idx" ON "CestImplementationMonitoringRow"("year");

-- CreateIndex
CREATE INDEX "CestImplementationStatusRow_batchId_idx" ON "CestImplementationStatusRow"("batchId");

-- CreateIndex
CREATE INDEX "CestImplementationStatusRow_year_idx" ON "CestImplementationStatusRow"("year");

-- CreateIndex
CREATE INDEX "CestImplementationStatusRow_province_idx" ON "CestImplementationStatusRow"("province");

-- CreateIndex
CREATE INDEX "CestImplementationExpectedExpense_batchId_idx" ON "CestImplementationExpectedExpense"("batchId");

-- CreateIndex
CREATE INDEX "CestImplementationExpectedExpense_year_idx" ON "CestImplementationExpectedExpense"("year");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DonationRegistry" ADD CONSTRAINT "DonationRegistry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectRequirementChecklist" ADD CONSTRAINT "ProjectRequirementChecklist_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiquidationDocChecklist" ADD CONSTRAINT "LiquidationDocChecklist_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistDocument" ADD CONSTRAINT "ChecklistDocument_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "LiquidationDocChecklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationEscalation" ADD CONSTRAINT "NotificationEscalation_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "NotificationRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedReport" ADD CONSTRAINT "SavedReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginVerificationChallenge" ADD CONSTRAINT "LoginVerificationChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserActivity" ADD CONSTRAINT "UserActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionReport" ADD CONSTRAINT "InspectionReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionItem" ADD CONSTRAINT "InspectionItem_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "InspectionReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrCestEntry" ADD CONSTRAINT "QrCestEntry_quarterId_fkey" FOREIGN KEY ("quarterId") REFERENCES "ReportQuarter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrCestEntry" ADD CONSTRAINT "QrCestEntry_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "QrCestKpi"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrCestEntry" ADD CONSTRAINT "QrCestEntry_pstoId_fkey" FOREIGN KEY ("pstoId") REFERENCES "Psto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrFourPsEntry" ADD CONSTRAINT "QrFourPsEntry_quarterId_fkey" FOREIGN KEY ("quarterId") REFERENCES "ReportQuarter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrFourPsEngagement" ADD CONSTRAINT "QrFourPsEngagement_quarterId_fkey" FOREIGN KEY ("quarterId") REFERENCES "ReportQuarter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrEpahpEntry" ADD CONSTRAINT "QrEpahpEntry_quarterId_fkey" FOREIGN KEY ("quarterId") REFERENCES "ReportQuarter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrEpahpEntry" ADD CONSTRAINT "QrEpahpEntry_programId_fkey" FOREIGN KEY ("programId") REFERENCES "QrEpahpProgram"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrElcacLgeEntry" ADD CONSTRAINT "QrElcacLgeEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "QrElcacProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrElcacPrlecEntry" ADD CONSTRAINT "QrElcacPrlecEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "QrElcacProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestTrackingLog" ADD CONSTRAINT "CestTrackingLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestTrackingLog" ADD CONSTRAINT "CestTrackingLog_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CestDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationParticipant" ADD CONSTRAINT "ConversationParticipant_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationParticipant" ADD CONSTRAINT "ConversationParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageAttachment" ADD CONSTRAINT "MessageAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockedUser" ADD CONSTRAINT "BlockedUser_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockedUser" ADD CONSTRAINT "BlockedUser_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageReaction" ADD CONSTRAINT "MessageReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageReaction" ADD CONSTRAINT "MessageReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundUtilizationComponent" ADD CONSTRAINT "FundUtilizationComponent_fundUtilizationId_fkey" FOREIGN KEY ("fundUtilizationId") REFERENCES "FundUtilization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundUtilizationExpenditure" ADD CONSTRAINT "FundUtilizationExpenditure_fundUtilizationId_fkey" FOREIGN KEY ("fundUtilizationId") REFERENCES "FundUtilization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundUtilizationExpenditure" ADD CONSTRAINT "FundUtilizationExpenditure_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "FundUtilizationComponent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestImplementationPlanRow" ADD CONSTRAINT "CestImplementationPlanRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CestImplementationImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestImplementationMonitoringRow" ADD CONSTRAINT "CestImplementationMonitoringRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CestImplementationImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestImplementationStatusRow" ADD CONSTRAINT "CestImplementationStatusRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CestImplementationImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CestImplementationExpectedExpense" ADD CONSTRAINT "CestImplementationExpectedExpense_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CestImplementationImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
