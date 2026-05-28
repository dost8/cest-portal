import { NextRequest, NextResponse } from "next/server";
import { Permissions, type Permission } from "@/config/permissions";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { hasPermission } from "@/lib/rbac";
import { buildAttachmentContentDisposition } from "@/lib/storage-refs";
import type { User } from "@/lib/types";

type ExportUser = Pick<
  User,
  | "id"
  | "role"
  | "province"
  | "email"
  | "permissions"
  | "permissionsFromRoleProfile"
> & {
  name?: string | null;
};

export const DetailedProjectExportPermissions: Permission[] = [
  Permissions.REPORT_VIEW,
  Permissions.PROJECT_FUNDING_VIEW,
  Permissions.PROJECT_BENEFICIARIES_VIEW,
  Permissions.PROJECT_LIQUIDATION_VIEW,
  Permissions.PROJECT_TECHNOLOGY_VIEW,
  Permissions.PROJECT_ECONOMIC_VIEW,
  Permissions.PROJECT_DONATION_VIEW,
];

export function hasExportPermissions(
  user: ExportUser,
  permissions: Permission[],
) {
  return permissions.every((permission) =>
    hasPermission(user as any, permission),
  );
}

export function requireExportPermissions(
  user: ExportUser,
  permissions: Permission[],
) {
  if (hasExportPermissions(user, permissions)) return null;
  return NextResponse.json({ message: "Forbidden" }, { status: 403 });
}

export function exportHeaders(contentType: string, filename: string) {
  return {
    "Content-Type": contentType,
    "Content-Disposition": buildAttachmentContentDisposition(filename),
    "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
    "X-Content-Type-Options": "nosniff",
  };
}

export function sanitizeSpreadsheetCell(value: unknown) {
  const text = String(value ?? "");
  return /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)
    ? `'${text}`
    : text;
}

export function csvCell(value: unknown) {
  return `"${sanitizeSpreadsheetCell(value).replace(/"/g, '""')}"`;
}

export async function logDataExport(
  req: NextRequest,
  user: ExportUser,
  exportType: string,
  metadata: Record<string, unknown> = {},
) {
  const { ipAddress, userAgent } = extractRequestInfo(req);
  await logActivity({
    userId: user.id,
    action: "DATA_EXPORT",
    resource: "export",
    resourceId: exportType,
    metadata: {
      exportType,
      role: user.role,
      province: user.province ?? null,
      ...metadata,
    },
    ipAddress,
    userAgent,
  });
}
