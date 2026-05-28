import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

export const dynamic = "force-dynamic";

function getClientIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

const migrations: Array<{ name: string; sql: Prisma.Sql }> = [
  {
    name: "mobile",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mobile" TEXT`,
  },
  {
    name: "avatar",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatar" TEXT`,
  },
  {
    name: "department",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "department" TEXT`,
  },
  {
    name: "position",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "position" TEXT`,
  },
  {
    name: "location",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "location" TEXT`,
  },
  {
    name: "bio",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bio" TEXT`,
  },
  {
    name: "linkedIn",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "linkedIn" TEXT`,
  },
  {
    name: "preferences",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "preferences" TEXT DEFAULT '{}'`,
  },
  {
    name: "twoFactorEnabled",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "twoFactorEnabled" INTEGER NOT NULL DEFAULT 0`,
  },
  {
    name: "twoFactorSecret",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "twoFactorSecret" TEXT`,
  },
  {
    name: "loginCount",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "loginCount" INTEGER NOT NULL DEFAULT 0`,
  },
  {
    name: "lastLogin",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLogin" TIMESTAMP`,
  },
  {
    name: "emailVerified",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerified" INTEGER NOT NULL DEFAULT 0`,
  },
  {
    name: "theme",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "theme" TEXT NOT NULL DEFAULT 'system'`,
  },
  {
    name: "language",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "language" TEXT NOT NULL DEFAULT 'en'`,
  },
  {
    name: "notifications",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notifications" TEXT DEFAULT '{}'`,
  },
  {
    name: "deleted",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deleted" INTEGER NOT NULL DEFAULT 0`,
  },
  {
    name: "deletedAt",
    sql: Prisma.sql`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP`,
  },
  {
    name: "user_session_reauthenticated_at",
    sql: Prisma.sql`ALTER TABLE "UserSession" ADD COLUMN IF NOT EXISTS "reauthenticatedAt" TIMESTAMP`,
  },
  {
    name: "user_session_reauthenticated_at_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "UserSession_userId_reauthenticatedAt_idx" ON "UserSession"("userId", "reauthenticatedAt")`,
  },
  {
    name: "login_verification_challenge_table",
    sql: Prisma.sql`CREATE TABLE IF NOT EXISTS "LoginVerificationChallenge" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "challengeTokenHash" TEXT NOT NULL UNIQUE,
      "codeHash" TEXT NOT NULL,
      "expiresAt" TIMESTAMP NOT NULL,
      "resendAvailableAt" TIMESTAMP NOT NULL,
      "verifiedAt" TIMESTAMP,
      "consumedAt" TIMESTAMP,
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    name: "login_verification_challenge_user_expires_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "LoginVerificationChallenge_userId_expiresAt_idx" ON "LoginVerificationChallenge"("userId", "expiresAt")`,
  },
  {
    name: "login_verification_challenge_expires_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "LoginVerificationChallenge_expiresAt_idx" ON "LoginVerificationChallenge"("expiresAt")`,
  },
  {
    name: "public_logbook_update_token_table",
    sql: Prisma.sql`CREATE TABLE IF NOT EXISTS "PublicLogbookUpdateToken" (
      "id" TEXT PRIMARY KEY,
      "documentNo" TEXT NOT NULL,
      "tokenHash" TEXT NOT NULL UNIQUE,
      "expiresAt" TIMESTAMP NOT NULL,
      "revokedAt" TIMESTAMP,
      "lastUsedAt" TIMESTAMP,
      "createdById" TEXT,
      "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    name: "public_logbook_update_token_document_expires_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "PublicLogbookUpdateToken_documentNo_expiresAt_idx" ON "PublicLogbookUpdateToken"("documentNo", "expiresAt")`,
  },
  {
    name: "public_logbook_update_token_document_revoked_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "PublicLogbookUpdateToken_documentNo_revokedAt_idx" ON "PublicLogbookUpdateToken"("documentNo", "revokedAt")`,
  },
  {
    name: "public_logbook_update_token_expires_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "PublicLogbookUpdateToken_expiresAt_idx" ON "PublicLogbookUpdateToken"("expiresAt")`,
  },
  {
    name: "announcement_table",
    sql: Prisma.sql`CREATE TABLE IF NOT EXISTS "Announcement" (
      "id" TEXT PRIMARY KEY,
      "title" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "attachmentName" TEXT,
      "attachmentUrl" TEXT,
      "channels" TEXT NOT NULL DEFAULT '[]',
      "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
      "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
      "createdByName" TEXT NOT NULL,
      "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  },
  {
    name: "announcement_title",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "title" TEXT`,
  },
  {
    name: "announcement_content",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "content" TEXT`,
  },
  {
    name: "announcement_attachment_name",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "attachmentName" TEXT`,
  },
  {
    name: "announcement_attachment_url",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "attachmentUrl" TEXT`,
  },
  {
    name: "announcement_channels",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "channels" TEXT NOT NULL DEFAULT '[]'`,
  },
  {
    name: "announcement_status",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PUBLISHED'`,
  },
  {
    name: "announcement_created_by_id",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "createdById" TEXT`,
  },
  {
    name: "announcement_created_by_name",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "createdByName" TEXT`,
  },
  {
    name: "announcement_created_at",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`,
  },
  {
    name: "announcement_updated_at",
    sql: Prisma.sql`ALTER TABLE "Announcement" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`,
  },
  {
    name: "announcement_status_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Announcement_status_createdAt_idx" ON "Announcement"("status", "createdAt" DESC)`,
  },
  {
    name: "announcement_created_by_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Announcement_createdById_idx" ON "Announcement"("createdById")`,
  },
  {
    name: "pg_trgm_extension",
    sql: Prisma.sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`,
  },
  {
    name: "project_active_status_project_end_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_status_projectEnd_idx" ON "Project"("status", "projectEnd") WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_status_semestral_deadline_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_status_semestralDeadline_idx" ON "Project"("status", "semestralDeadline") WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_liquidation_due_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_liquidationStatus_liquidationDueDate_idx" ON "Project"("liquidationStatus", "liquidationDueDate") WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_title_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_title_trgm_idx" ON "Project" USING gin ("title" gin_trgm_ops) WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_project_leader_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_projectLeader_trgm_idx" ON "Project" USING gin ("projectLeader" gin_trgm_ops) WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_implementing_agency_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_implementingAgency_trgm_idx" ON "Project" USING gin ("implementingAgency" gin_trgm_ops) WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_cest_code_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_cestCode_trgm_idx" ON "Project" USING gin ("cestCode" gin_trgm_ops) WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "project_active_fund_source_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "Project_active_fundSource_trgm_idx" ON "Project" USING gin ("fundSource" gin_trgm_ops) WHERE deleted = false AND "isDraft" = false`,
  },
  {
    name: "fund_utilization_province_year_updated_at_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "FundUtilization_province_year_updatedAt_idx" ON "FundUtilization"("province", "year" DESC, "updatedAt" DESC)`,
  },
  {
    name: "fund_utilization_project_title_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "FundUtilization_projectTitle_trgm_idx" ON "FundUtilization" USING gin ("projectTitle" gin_trgm_ops) WHERE "projectTitle" IS NOT NULL`,
  },
  {
    name: "fund_utilization_implementing_office_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "FundUtilization_implementingOffice_trgm_idx" ON "FundUtilization" USING gin ("implementingOffice" gin_trgm_ops) WHERE "implementingOffice" IS NOT NULL`,
  },
  {
    name: "fund_utilization_fund_source_trgm_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "FundUtilization_fundSource_trgm_idx" ON "FundUtilization" USING gin ("fundSource" gin_trgm_ops)`,
  },
  {
    name: "notification_log_trigger_type_sent_at_idx",
    sql: Prisma.sql`CREATE INDEX IF NOT EXISTS "NotificationLog_triggerType_sentAt_idx" ON "NotificationLog"("triggerType", "sentAt" DESC)`,
  },
  {
    name: "timeline_expiry_lead_days_fix",
    sql: Prisma.sql`UPDATE "NotificationRule"
          SET "leadDays" = '[120]', "updatedAt" = CURRENT_TIMESTAMP
          WHERE "triggerType" = 'TIMELINE_EXPIRY'
            AND "leadDays" <> '[120]'`,
  },
];

export async function GET() {
  return noStoreMutationJson(
    { message: "Runtime migrations must be executed with POST." },
    { status: 405, headers: { Allow: "POST" } },
  );
}

export async function POST(req: NextRequest) {
  const session = await auth();

  if (!session?.user?.id) {
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const rateLimitKey = `${session.user.id}:${getClientIp(req)}`;
  const isAllowed = await checkRateLimit(
    rateLimitKey,
    2,
    60 * 60 * 1000,
    "setup-migrate",
  );
  if (!isAllowed) {
    return noStoreMutationJson(
      { message: "Too many migration attempts. Try again later." },
      { status: 429 },
    );
  }

  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before running runtime migrations.",
  );
  if (recentSessionError) {
    return recentSessionError;
  }

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_RUNTIME_MIGRATIONS !== "true"
  ) {
    logger.warn("Blocked runtime migration attempt in production", {
      userId: session.user.id,
    });

    return noStoreMutationJson(
      { message: "Runtime migrations are disabled in production." },
      { status: 403 },
    );
  }

  const results: { column: string; status: string }[] = [];

  for (const m of migrations) {
    try {
      await prisma.$executeRaw(m.sql);
      results.push({ column: m.name, status: "applied" });
    } catch (e: any) {
      logger.error("Runtime migration step failed", {
        migration: m.name,
        userId: session.user.id,
        error: e instanceof Error ? e.message : String(e),
      });
      results.push({ column: m.name, status: "error" });
    }
  }

  const errorCount = results.filter(
    (result) => result.status === "error",
  ).length;

  await logSensitiveMutation(
    req,
    session as any,
    "RUNTIME_MIGRATIONS_RUN",
    "runtime-migration",
    null,
    {
      appliedCount: results.length - errorCount,
      errorCount,
    },
  );

  return noStoreMutationJson({ success: errorCount === 0, results });
}
