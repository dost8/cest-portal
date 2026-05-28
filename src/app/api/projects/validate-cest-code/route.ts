import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasAnyPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import { noStoreMutationJson } from "@/lib/mutation-security";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";

const CEST_CODE_PATTERN = /^CEST-\d{2}-\d{3,}$/i;

async function requireCodeCheckAccess() {
  const session = await auth();
  if (!session)
    return {
      error: noStoreMutationJson({ error: "Unauthorized" }, { status: 401 }),
    };
  if (
    !hasAnyPermission(session.user as any, [
      Permissions.PROJECT_VIEW,
      Permissions.PROJECT_CREATE,
      Permissions.PROJECT_EDIT,
    ])
  ) {
    return {
      error: noStoreMutationJson({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { session };
}

export async function POST(request: NextRequest) {
  try {
    const access = await requireCodeCheckAccess();
    if (access.error) return access.error;

    const { cestCode, excludeId } = await request.json();

    const normalizedCestCode = sanitizeString(
      String(cestCode || ""),
      40,
    ).toUpperCase();
    const normalizedExcludeId = sanitizeId(String(excludeId || ""));

    if (!normalizedCestCode) {
      return noStoreMutationJson(
        {
          error: "CEST code is required",
        },
        { status: 400 },
      );
    }

    // Ensure the CEST code is unique.
    const existingProject = await prisma.project.findFirst({
      where: {
        cestCode: normalizedCestCode,
        ...(normalizedExcludeId && { id: { not: normalizedExcludeId } }),
      },
      select: {
        id: true,
        cestCode: true,
      },
    });

    if (existingProject) {
      return noStoreMutationJson({
        valid: false,
        message: "CEST code already exists",
      });
    }

    // Validate CEST code format
    if (!CEST_CODE_PATTERN.test(normalizedCestCode)) {
      return noStoreMutationJson({
        valid: false,
        message: "CEST code must follow format: CST-XX-XXX (e.g., CEST-24-001)",
      });
    }

    return noStoreMutationJson({
      valid: true,
      message: "CEST code is available",
    });
  } catch (error) {
    logger.error("CEST code validation error:", error);
    return noStoreMutationJson({ error: "Validation failed" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const access = await requireCodeCheckAccess();
    if (access.error) return access.error;

    const { searchParams } = new URL(request.url);
    const cestCode = sanitizeString(
      String(searchParams.get("code") || ""),
      40,
    ).toUpperCase();
    const excludeId = sanitizeId(String(searchParams.get("excludeId") || ""));

    if (!cestCode) {
      return noStoreMutationJson(
        {
          error: "CEST code parameter is required",
        },
        { status: 400 },
      );
    }

    const existingProject = await prisma.project.findFirst({
      where: {
        cestCode,
        ...(excludeId && { id: { not: excludeId } }),
      },
      select: { id: true },
    });

    return noStoreMutationJson({
      exists: !!existingProject,
    });
  } catch (error) {
    logger.error("CEST code check error:", error);
    return noStoreMutationJson({ error: "Check failed" }, { status: 500 });
  }
}
