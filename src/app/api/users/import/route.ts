import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userFormSchema } from "@/lib/types";
import bcrypt from "bcryptjs";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  isSystemScopeRole,
  resolveUserRoleAssignment,
} from "@/lib/role-assignment";
import { invalidateUserCache } from "@/lib/db-cache";
import { logger } from "@/lib/logger";
import {
  parseImportRequiredString,
  parseImportString,
  readSpreadsheetRows,
} from "@/lib/spreadsheet-import";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
} from "@/lib/spreadsheet-import-security";
import {
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeUserProfileInput } from "@/lib/user-management-security";

const MAX_USER_IMPORT_ROWS = 500;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session)
      return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
    if (!hasPermission(session.user as any, Permissions.USER_MANAGE)) {
      return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
    }
    const staleSessionResponse = await requireRecentMutationSession(
      req,
      session as any,
      "Please sign in again before managing users.",
    );
    if (staleSessionResponse) return staleSessionResponse;

    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return noStoreMutationJson(
        { message: "No file provided" },
        { status: 400 },
      );
    }

    await validateUploadFile(file, {
      allowedExtensions: ["csv", "xlsx"],
      maxBytes: 10 * 1024 * 1024,
      label: "user import file",
    });

    const records = await readSpreadsheetRows(file);
    const rowLimitError = enforceSpreadsheetImportRowLimit(
      records,
      MAX_USER_IMPORT_ROWS,
    );
    if (rowLimitError) return rowLimitError;

    const results = {
      imported: 0,
      errors: [] as string[],
    };

    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      try {
        const rawRoleValue = parseImportRequiredString(record, [
          "role",
          "Role",
        ]);
        const scopeRole =
          parseImportString(record, ["scopeRole", "scope role", "ScopeRole"]) ||
          (isSystemScopeRole(rawRoleValue) ? rawRoleValue : "DATA_MANAGER");
        const accessProfileName =
          parseImportString(record, [
            "accessRole",
            "access role",
            "AccessRole",
            "roleProfile",
            "role profile",
            "RoleProfile",
          ]) || (!isSystemScopeRole(rawRoleValue) ? rawRoleValue : null);

        const userData = sanitizeUserProfileInput({
          name: parseImportRequiredString(record, ["name", "Name"]),
          email: parseImportRequiredString(record, ["email", "Email"]),
          password: parseImportRequiredString(record, ["password", "Password"]),
          role: scopeRole,
          roleId: undefined,
          province: parseImportString(record, ["province", "Province"]) || null,
          mobile: parseImportString(record, ["mobile", "Mobile"]) || null,
        });

        const parsed = userFormSchema.safeParse(userData);
        if (!parsed.success) {
          results.errors.push(
            `Row ${index + 1}: ${parsed.error.issues.map((e: any) => e.message).join(", ")}`,
          );
          continue;
        }

        const existing = await prisma.user.findUnique({
          where: { email: parsed.data.email },
        });

        if (existing) {
          results.errors.push(
            `Row ${index + 1}: User with email ${parsed.data.email} already exists`,
          );
          continue;
        }

        const hashedPassword = await bcrypt.hash(parsed.data.password, 12);
        const roleAssignment = await resolveUserRoleAssignment(prisma, {
          scopeRole: parsed.data.role,
          profileRoleName: accessProfileName,
          fallbackScopeRole: parsed.data.role,
        });

        await prisma.user.create({
          data: {
            name: parsed.data.name,
            email: parsed.data.email,
            password: hashedPassword,
            role: roleAssignment.role,
            roleId: roleAssignment.roleId,
            province: parsed.data.province,
            mobile: parsed.data.mobile,
          },
        });

        results.imported++;
      } catch (error) {
        results.errors.push(
          `Row ${index + 1}: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      }
    }

    invalidateUserCache();
    await logSpreadsheetImport(req, session as any, "users", {
      imported: results.imported,
      failed: results.errors.length,
      filename: file.name,
      fileSize: file.size,
    });
    return noStoreMutationJson(results);
  } catch (error) {
    if (error instanceof FileValidationError) {
      return noStoreMutationJson(
        { message: error.message },
        { status: error.status },
      );
    }

    logger.error("Import users error:", error);
    return noStoreMutationJson(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
