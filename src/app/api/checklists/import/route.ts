import { NextRequest } from "next/server";
import {
  normalizeProjectRequirementEntriesForSections,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import {
  invalidateDonationCache,
  invalidateDocChecklistCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { canAccessProvince } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import {
  getImportValue,
  parseImportBoolean,
  parseImportString,
  readSpreadsheetRows,
  type SpreadsheetRow,
} from "@/lib/spreadsheet-import";
import {
  enforceSpreadsheetImportRowLimit,
  logSpreadsheetImport,
  noStoreImportJson,
  requireRecentImportSession,
  validateSpreadsheetImportFile,
} from "@/lib/spreadsheet-import-security";

const liquidationFields = [
  "afr",
  "terminalReports",
  "par",
  "lep",
  "personnelList",
  "rci",
  "rd",
  "copyOfOr",
  "jev",
  "insuranceWarranty",
  "scheduleAP",
  "reportIncome",
  "certCompletion",
  "form14",
  "acctAfr",
  "acctLep",
] as const;

const donationFields = [
  "letterRequest",
  "endorsement",
  "equipmentList",
  "par",
  "tafr",
  "ptr",
  "itr",
] as const;

const normalizeHeader = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
const hasColumn = (row: SpreadsheetRow, aliases: string[]) =>
  aliases.some((alias) => normalizeHeader(alias) in row);

function safeEntries(
  value: string | null | undefined,
  sections: ProjectRequirementSection[],
) {
  if (!value) return {};
  try {
    return normalizeProjectRequirementEntriesForSections(
      JSON.parse(value),
      sections,
    );
  } catch {
    return {};
  }
}

function getDonationStatus(
  entry: Record<(typeof donationFields)[number], string>,
) {
  const submittedCount = donationFields.filter(
    (field) => entry[field] === "SUBMITTED",
  ).length;
  return submittedCount === donationFields.length ? "DONATED" : "FOR_DONATION";
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreImportJson({ error: "Unauthorized" }, { status: 401 });

  const user = session.user as any;
  const canManageChecklists = hasPermission(
    user,
    Permissions.CHECKLIST_DOC_MANAGE,
  );
  const canManageDonation = hasPermission(user, Permissions.DONATION_MANAGE);
  if (!canManageChecklists && !canManageDonation) {
    return noStoreImportJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentImportSession(
    req,
    session as any,
    "Please sign in again before importing checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const formData = await req.formData();
  const fileValidation = await validateSpreadsheetImportFile(
    formData.get("file"),
    {
      label: "checklist import file",
    },
  );
  if (fileValidation.error) return fileValidation.error;
  const file = fileValidation.file;

  const [rows, sections] = await Promise.all([
    readSpreadsheetRows(file),
    getProjectRequirementSections(),
  ]);
  const rowLimitError = enforceSpreadsheetImportRowLimit(rows);
  if (rowLimitError) return rowLimitError;

  const results = { imported: 0, skipped: 0, errors: [] as string[] };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];

    try {
      const projectId = parseImportString(row, ["projectId", "project id"]);
      const cestCode = parseImportString(row, ["cestCode", "cest code"]);
      if (!projectId && !cestCode)
        throw new Error("Project ID or CEST code is required");

      const project = await prisma.project.findFirst({
        where: {
          deleted: false,
          ...(projectId ? { id: projectId } : { cestCode: cestCode! }),
        },
        select: {
          id: true,
          province: true,
          projectRequirementChecklist: { select: { id: true, entries: true } },
          liquidationDocChecklist: { select: { id: true } },
          donationRegistry: { select: { id: true } },
        },
      });

      if (!project) throw new Error("Project not found");
      if (!canAccessProvince(user, project.province)) {
        throw new Error(`Cannot manage checklists for ${project.province}`);
      }

      let touched = false;

      const requirementValues = sections
        .flatMap((section) => section.items)
        .reduce<Record<string, boolean>>((acc, item) => {
          const aliases = [
            `requirement ${item.id}`,
            `req ${item.id}`,
            item.id,
            item.label,
          ];
          if (hasColumn(row, aliases)) {
            acc[item.id] = parseImportBoolean(row, aliases);
          }
          return acc;
        }, {});
      if (Object.keys(requirementValues).length > 0) {
        if (!canManageChecklists)
          throw new Error(
            "Missing permission to import requirements/liquidation checklists",
          );
        const existingEntries = safeEntries(
          project.projectRequirementChecklist?.entries,
          sections,
        );
        const entries = { ...existingEntries, ...requirementValues };
        const payload = {
          entries: JSON.stringify(
            normalizeProjectRequirementEntriesForSections(entries, sections),
          ),
          remarks:
            parseImportString(row, [
              "requirementsRemarks",
              "requirements remarks",
            ]) ??
            parseImportString(row, ["remarks"]) ??
            null,
        };

        if (project.projectRequirementChecklist?.id) {
          await prisma.projectRequirementChecklist.update({
            where: { id: project.projectRequirementChecklist.id },
            data: payload,
          });
        } else {
          await prisma.projectRequirementChecklist.create({
            data: { projectId: project.id, ...payload },
          });
        }
        touched = true;
      }

      const hasLiquidationColumns = liquidationFields.some((field) =>
        hasColumn(row, [`liquidation ${field}`, `liq ${field}`, field]),
      );
      if (hasLiquidationColumns) {
        if (!canManageChecklists)
          throw new Error(
            "Missing permission to import requirements/liquidation checklists",
          );
        const liquidationPayload = Object.fromEntries(
          liquidationFields.map((field) => [
            field,
            parseImportBoolean(row, [
              `liquidation ${field}`,
              `liq ${field}`,
              field,
            ]),
          ]),
        );
        const complete = Object.values(liquidationPayload).every(Boolean);
        const data = {
          ...liquidationPayload,
          status:
            parseImportString(row, [
              "liquidationStatus",
              "liquidation status",
              "status",
            ]) || (complete ? "COMPLETE" : "PENDING"),
          remarks:
            parseImportString(row, [
              "liquidationRemarks",
              "liquidation remarks",
            ]) ??
            parseImportString(row, ["remarks"]) ??
            null,
          forDonation: parseImportString(row, ["forDonation", "for donation"]),
        };

        if (project.liquidationDocChecklist?.id) {
          await prisma.liquidationDocChecklist.update({
            where: { id: project.liquidationDocChecklist.id },
            data,
          });
        } else {
          await prisma.liquidationDocChecklist.create({
            data: { projectId: project.id, ...data },
          });
        }
        touched = true;
      }

      const hasDonationColumns = donationFields.some((field) =>
        hasColumn(row, [`donation ${field}`, `don ${field}`, field]),
      );
      if (hasDonationColumns) {
        if (!canManageDonation)
          throw new Error("Missing permission to import donation checklists");
        const data = Object.fromEntries(
          donationFields.map((field) => {
            const aliases = [`donation ${field}`, `don ${field}`, field];
            const raw = getImportValue(row, aliases)
              .trim()
              .toUpperCase()
              .replace(/\s+/g, "_");
            const value =
              raw === "SUBMITTED" || parseImportBoolean(row, aliases)
                ? "SUBMITTED"
                : "NOT_SUBMITTED";
            return [field, value];
          }),
        ) as Record<(typeof donationFields)[number], string>;
        const payload = {
          province: project.province,
          ...data,
          remarks:
            parseImportString(row, ["donationRemarks", "donation remarks"]) ??
            parseImportString(row, ["remarks"]) ??
            null,
        };

        if (project.donationRegistry?.id) {
          await prisma.donationRegistry.update({
            where: { id: project.donationRegistry.id },
            data: payload,
          });
        } else {
          await prisma.donationRegistry.create({
            data: { projectId: project.id, ...payload },
          });
        }
        await prisma.project.update({
          where: { id: project.id },
          data: { donationStatus: getDonationStatus(data) },
        });
        touched = true;
      }

      if (!touched) throw new Error("No checklist columns found");
      results.imported += 1;
    } catch (error) {
      results.skipped += 1;
      results.errors.push(
        `Row ${index + 2}: ${error instanceof Error ? error.message : "Import failed"}`,
      );
    }
  }

  invalidateDocChecklistCache();
  invalidateDonationCache();
  invalidateProjectCache();
  await logSpreadsheetImport(req, session as any, "checklists", {
    imported: results.imported,
    skipped: results.skipped,
    filename: file.name,
    fileSize: file.size,
  });
  return noStoreImportJson(results);
}
