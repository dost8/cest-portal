import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import { provinceLabels, roleLabels } from "@/lib/types";
import { getUserExportData } from "@/lib/user-data";

const USER_EXPORT_FILE_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.USER_MANAGE,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "xlsx";
  const search = searchParams.get("search") || undefined;
  const role = searchParams.get("role") || undefined;
  const status = searchParams.get("status") || undefined;
  const province = searchParams.get("province") || undefined;
  const sortField = searchParams.get("sortField") || undefined;
  const sortOrder = searchParams.get("sortOrder") === "desc" ? "desc" : "asc";
  const exportKey = JSON.stringify({
    format,
    search,
    role,
    status,
    province,
    sortField,
    sortOrder,
  });

  const users = await getUserExportData({
    search,
    role,
    status,
    province,
    sortField,
    sortOrder,
  });

  const rows = users.map((user) => ({
    name: user.name,
    email: user.email,
    scopeRole: roleLabels[user.role] || user.role,
    accessProfile:
      roleLabels[user.roleProfileName] || user.roleProfileName || user.role,
    province: user.province
      ? provinceLabels[user.province] || user.province
      : "",
    mobile: user.mobile || "",
    status: user.active ? "Active" : "Inactive",
    lastLogin: user.lastLogin ? new Date(user.lastLogin).toISOString() : "",
    createdAt: new Date(user.createdAt).toISOString(),
  }));

  if (format === "csv") {
    const headers = [
      "Name",
      "Email",
      "Scope Role",
      "Access Profile",
      "Province",
      "Mobile",
      "Status",
      "Last Login",
      "Created At",
    ];
    const csv = await dbCache.get(
      `users:export:file:csv:${exportKey}`,
      async () =>
        [
          headers.join(","),
          ...rows.map((row) =>
            [
              row.name,
              row.email,
              row.scopeRole,
              row.accessProfile,
              row.province,
              row.mobile,
              row.status,
              row.lastLogin,
              row.createdAt,
            ]
              .map((value) => csvCell(value))
              .join(","),
          ),
        ].join("\n"),
      USER_EXPORT_FILE_TTL,
    );

    await logDataExport(req, session.user as any, "users-csv", {
      rowCount: rows.length,
      role: role ?? null,
      status: status ?? null,
      province: province ?? null,
    });

    return new NextResponse(csv, {
      headers: exportHeaders(
        "text/csv",
        `users-${new Date().toISOString().split("T")[0]}.csv`,
      ),
    });
  }

  const buffer = await dbCache.get(
    `users:export:file:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("Users");
      sheet.columns = [
        { header: "Name", key: "name", width: 28 },
        { header: "Email", key: "email", width: 32 },
        { header: "Scope Role", key: "scopeRole", width: 22 },
        { header: "Access Profile", key: "accessProfile", width: 22 },
        { header: "Province", key: "province", width: 20 },
        { header: "Mobile", key: "mobile", width: 18 },
        { header: "Status", key: "status", width: 14 },
        { header: "Last Login", key: "lastLogin", width: 24 },
        { header: "Created At", key: "createdAt", width: 24 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };

      sheet.addRows(rows);

      sheet.views = [{ state: "frozen", ySplit: 1 }];

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    USER_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "users-xlsx", {
    rowCount: rows.length,
    role: role ?? null,
    status: status ?? null,
    province: province ?? null,
  });
  return new NextResponse(buffer as BodyInit, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `users-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
