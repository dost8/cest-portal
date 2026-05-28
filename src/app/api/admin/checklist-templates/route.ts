import { NextRequest, NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { normalizeProjectRequirementSections } from "@/config/checklist-templates";
import {
  getProjectRequirementSections,
  resetProjectRequirementSections,
  saveProjectRequirementSections,
} from "@/lib/checklist-template-data";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

export const runtime = "nodejs";

async function requireSettingsAccess(
  req?: NextRequest,
  options: { recent?: boolean } = {},
) {
  const session = await auth();
  if (!session) {
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  }

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return {
      error: NextResponse.json({ message: "Forbidden" }, { status: 403 }),
    };
  }

  if (
    options.recent &&
    req &&
    !(await hasRecentActiveAppSession(req, session))
  ) {
    return {
      error: NextResponse.json(
        {
          message: "Please sign in again before changing checklist templates.",
        },
        { status: 401 },
      ),
    };
  }

  return { session };
}

export async function GET() {
  const access = await requireSettingsAccess();
  if (access.error) return access.error;

  const projectRequirementSections = await getProjectRequirementSections();
  return NextResponse.json({ projectRequirementSections });
}

export async function PUT(req: NextRequest) {
  const access = await requireSettingsAccess(req, { recent: true });
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const sections = normalizeProjectRequirementSections(
    body?.projectRequirementSections,
  );
  const projectRequirementSections = await saveProjectRequirementSections(
    sections,
    access.session.user.email,
  );

  return NextResponse.json({ projectRequirementSections });
}

export async function DELETE(req: NextRequest) {
  const access = await requireSettingsAccess(req, { recent: true });
  if (access.error) return access.error;

  const projectRequirementSections = await resetProjectRequirementSections();
  return NextResponse.json({ projectRequirementSections });
}
