import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import { dbCache } from "@/lib/db-cache";
import { csvCell, exportHeaders, logDataExport } from "@/lib/export-security";
import { getLogbookExportData, VALID_LOGBOOK_TYPES } from "@/lib/logbook-data";

const LOGBOOK_EXPORT_FILE_TTL = 5 * 60 * 1000;
const MAX_LOGBOOK_EXPORT_ROWS = 10000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.LOGBOOK_VIEW)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "internal";
  const format = searchParams.get("format") || "xlsx";
  const search = searchParams.get("search") || undefined;
  const status = searchParams.get("status") || undefined;
  const startDate = searchParams.get("startDate") || undefined;
  const endDate = searchParams.get("endDate") || undefined;
  const exportKey = JSON.stringify({
    type,
    format,
    search,
    status,
    startDate,
    endDate,
  });

  if (
    !VALID_LOGBOOK_TYPES.includes(type as (typeof VALID_LOGBOOK_TYPES)[number])
  ) {
    return NextResponse.json({ message: "Invalid type" }, { status: 400 });
  }

  const normalizedEntries = await getLogbookExportData({
    type: type as (typeof VALID_LOGBOOK_TYPES)[number],
    search,
    status,
    startDate,
    endDate,
    maxRows: MAX_LOGBOOK_EXPORT_ROWS,
    viewer: session.user as any,
  });

  if (normalizedEntries.length > MAX_LOGBOOK_EXPORT_ROWS) {
    return NextResponse.json(
      {
        message: `Export is too large. Please narrow the date range or filters to ${MAX_LOGBOOK_EXPORT_ROWS.toLocaleString()} rows or fewer.`,
      },
      { status: 413 },
    );
  }

  const headers = [
    "Code",
    "Date",
    "Time",
    "Document Title",
    "Document Type",
    "Amount",
    "Source",
    "Released By",
    "Received By",
    "Released To",
    "CHECK-ADA",
    "Date Released (CHECK-ADA)",
    "Proof Link",
    "Comment",
    "Status",
    "Remarks",
    "Attachments",
  ];

  const rows = normalizedEntries.map((item) => [
    item.code,
    item.date,
    item.time ?? "",
    item.documentTitle ?? "",
    item.documentType ?? "",
    item.amount ?? "",
    item.source ?? "",
    item.releasedBy ?? "",
    item.receivedBy ?? "",
    item.releasedTo ?? "",
    item.checkAda ?? "",
    item.dateReleasedCheck ?? "",
    item.proofLink ?? "",
    item.comment ?? "",
    item.status ?? "",
    item.remarks ?? "",
    item.attachmentLinks.join("\n"),
  ]);

  if (format === "csv") {
    const csvContent = await dbCache.get(
      `logbook:export:file:csv:${exportKey}`,
      async () =>
        [headers, ...rows]
          .map((row) => row.map((cell) => csvCell(cell)).join(","))
          .join("\n"),
      LOGBOOK_EXPORT_FILE_TTL,
    );
    await logDataExport(req, session.user as any, "logbook-csv", {
      type,
      rowCount: normalizedEntries.length,
      status: status ?? null,
      startDate: startDate ?? null,
      endDate: endDate ?? null,
    });

    return new NextResponse(csvContent, {
      headers: exportHeaders(
        "text/csv",
        `logbook-${type}-${new Date().toISOString().split("T")[0]}.csv`,
      ),
    });
  }

  const buffer = await dbCache.get(
    `logbook:export:file:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(sanitizeSheetName(`Logbook ${type}`));
      sheet.columns = headers.map((header) => ({
        header,
        key: header,
        width:
          header === "Document Title" ||
          header === "Attachments" ||
          header === "Remarks"
            ? 36
            : 18,
      }));

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };
      if (headers.includes("Amount")) {
        formatMoneyColumns(sheet, ["Amount"]);
      }

      sheet.addRows(
        rows.map((row) =>
          Object.fromEntries(
            headers.map((header, index) => [header, row[index]]),
          ),
        ),
      );

      sheet.views = [{ state: "frozen", ySplit: 1 }];
      sheet.autoFilter = {
        from: "A1",
        to: `${String.fromCharCode(64 + headers.length)}${Math.max(normalizedEntries.length + 1, 2)}`,
      };

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    LOGBOOK_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "logbook-xlsx", {
    type,
    rowCount: normalizedEntries.length,
    status: status ?? null,
    startDate: startDate ?? null,
    endDate: endDate ?? null,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `logbook-${type}-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
