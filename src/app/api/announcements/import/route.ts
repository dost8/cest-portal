import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { invalidateAnnouncementCache } from "@/lib/db-cache";
import { sanitizeHtml, sanitizeString } from "@/lib/sanitize";
import {
  parseImportStringList,
  readSpreadsheetRows,
  getImportValue,
} from "@/lib/spreadsheet-import";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";

function revalidateAnnouncementViews() {
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
}

function sanitizeStatus(raw: string): "DRAFT" | "PUBLISHED" | "ARCHIVED" {
  const value = raw.toUpperCase();
  if (value === "DRAFT" || value === "ARCHIVED") return value;
  return "PUBLISHED";
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id)
    return noStoreImportJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreImportJson({ message: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing announcements.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "announcement import file",
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;

  const rows = await readSpreadsheetRows(file);
  const rowLimitError = enforceSpreadsheetImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      const title = sanitizeString(getImportValue(row, ["title"]), 160).trim();
      const content = sanitizeHtml(getImportValue(row, ["content"]));
      if (!title || !content) throw new Error("Title and content are required");

      const channels = parseImportStringList(row, ["channels"]).map((item) =>
        item.toUpperCase(),
      );
      const filteredChannels = Array.from(
        new Set(channels.filter((item) => ["IN_APP", "EMAIL"].includes(item))),
      );

      await prisma.announcement.create({
        data: {
          title,
          content,
          channels: JSON.stringify(
            filteredChannels.length > 0 ? filteredChannels : ["IN_APP"],
          ),
          status: sanitizeStatus(
            getImportValue(row, ["status"]) || "PUBLISHED",
          ),
          createdById: session.user.id,
          createdByName: session.user.name || session.user.email || "System",
        },
      });

      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateAnnouncementCache();
  revalidateAnnouncementViews();
  await logSpreadsheetImport(req, session as any, "announcements", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
