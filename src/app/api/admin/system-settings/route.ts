import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import {
  SYSTEM_SETTING_GROUPS,
  SYSTEM_SETTINGS_PAGE_GROUPS,
  type SystemSettingGroup,
  clearSystemSettingOverrides,
  getPublicSystemSettings,
  upsertSystemSettings,
} from "@/lib/system-settings";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

export const runtime = "nodejs";

async function requireSettingsAccess(
  req: NextRequest,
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

  if (options.recent && !(await hasRecentActiveAppSession(req, session))) {
    return {
      error: NextResponse.json(
        { message: "Please sign in again before changing platform settings." },
        { status: 401 },
      ),
    };
  }

  return { session };
}

function getResponseGroups(req: NextRequest): SystemSettingGroup[] {
  const url = new URL(req.url);
  const surface = url.searchParams.get("surface");
  const groupId = url.searchParams.get("group");

  if (surface === "platform") return SYSTEM_SETTINGS_PAGE_GROUPS;
  if (groupId)
    return SYSTEM_SETTING_GROUPS.filter((group) => group.id === groupId);

  return SYSTEM_SETTING_GROUPS;
}

async function buildSettingsResponse(req: NextRequest) {
  const groups = getResponseGroups(req);
  const keys = groups.flatMap((group) =>
    group.settings.map((setting) => setting.key),
  );
  const settings = await getPublicSystemSettings(keys);

  return NextResponse.json({
    groups: groups.map((group) => ({
      id: group.id,
      title: group.title,
      description: group.description,
      keys: group.settings.map((setting) => setting.key),
    })),
    settings,
  });
}

export async function GET(req: NextRequest) {
  const access = await requireSettingsAccess(req);
  if (access.error) return access.error;

  return buildSettingsResponse(req);
}

export async function PUT(req: NextRequest) {
  const access = await requireSettingsAccess(req, { recent: true });
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const values = body?.values;

  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return NextResponse.json(
      { message: "Invalid settings payload" },
      { status: 400 },
    );
  }

  await upsertSystemSettings(values, access.session.user.email);

  return buildSettingsResponse(req);
}

export async function DELETE(req: NextRequest) {
  const access = await requireSettingsAccess(req, { recent: true });
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const keys = body?.keys;

  if (!Array.isArray(keys)) {
    return NextResponse.json(
      { message: "Invalid clear payload" },
      { status: 400 },
    );
  }

  await clearSystemSettingOverrides(
    keys.filter((key) => typeof key === "string"),
  );

  return buildSettingsResponse(req);
}
