import { NextRequest, NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import {
  buildEmailTemplatePreview,
  prepareEmailPreviewHtml,
  type EmailTemplateSettingValues,
} from "@/lib/email-template-config";
import {
  emailTemplateLabels,
  type EmailTemplateType,
} from "@/lib/email-templates";
import { hasPermission } from "@/lib/rbac";

export const runtime = "nodejs";

async function requireSettingsAccess() {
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

  return { session };
}

function isEmailTemplateType(value: unknown): value is EmailTemplateType {
  return typeof value === "string" && value in emailTemplateLabels;
}

export async function POST(req: NextRequest) {
  const access = await requireSettingsAccess();
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const templateType = body?.templateType;
  const values = body?.values;
  const customMessage =
    typeof body?.customMessage === "string" ? body.customMessage : undefined;

  if (!isEmailTemplateType(templateType)) {
    return NextResponse.json(
      { message: "Invalid template type" },
      { status: 400 },
    );
  }

  const preview = buildEmailTemplatePreview(
    templateType,
    values && typeof values === "object" && !Array.isArray(values)
      ? (values as EmailTemplateSettingValues)
      : {},
    customMessage,
  );

  return NextResponse.json(
    {
      subject: preview.subject,
      text: preview.text,
      html: prepareEmailPreviewHtml(preview.html),
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
