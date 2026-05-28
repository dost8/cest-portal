import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import QRCode from "qrcode";
import { logger } from "@/lib/logger";
import { auth } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getSystemSettingValues } from "@/lib/system-settings";
import { createPublicLogbookUpdateToken } from "@/lib/public-logbook-token";
import { getLogbookScopeFilter } from "@/lib/logbook-data";

export const dynamic = "force-dynamic";

const DEFAULT_BULK_QR_LIMIT = 250;
const MAX_BULK_QR_LIMIT = 1000;

function parseBulkLimit(req: NextRequest) {
  const raw = Number(
    req.nextUrl.searchParams.get("limit") || DEFAULT_BULK_QR_LIMIT,
  );
  if (!Number.isFinite(raw)) return DEFAULT_BULK_QR_LIMIT;
  return Math.min(MAX_BULK_QR_LIMIT, Math.max(1, Math.trunc(raw)));
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const canGenerateQr = hasAnyPermission(session?.user as any, [
      Permissions.TRACKER_MANAGE,
      Permissions.LOGBOOK_MANAGE,
    ]);

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (!canGenerateQr) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const docNo = req.nextUrl.searchParams.get("doc");
    const bulk = req.nextUrl.searchParams.get("bulk") === "true";
    const bulkLimit = parseBulkLimit(req);
    let wasBulkTruncated = false;
    const logbookScopeFilter = getLogbookScopeFilter(session.user as any);

    const appUrls = await getSystemSettingValues([
      "NEXT_PUBLIC_BASE_URL",
      "NEXTAUTH_URL",
    ]);
    const baseUrl =
      appUrls.NEXT_PUBLIC_BASE_URL ||
      appUrls.NEXTAUTH_URL ||
      `${req.nextUrl.protocol}//${req.nextUrl.host}`;

    let documents: { documentNo: string; title: string }[] = [];

    if (bulk) {
      const allDocs = logbookScopeFilter
        ? []
        : await prisma.cestDocument.findMany({
            select: { documentNo: true, title: true },
            take: bulkLimit + 1,
            orderBy: { documentNo: "asc" },
          });
      const logbookEntries = await prisma.logbook.findMany({
        where: logbookScopeFilter ?? undefined,
        select: { code: true, documentTitle: true },
        take: bulkLimit + 1,
        orderBy: { code: "asc" },
      });
      const byCode = new Map<string, { documentNo: string; title: string }>();
      for (const doc of allDocs) {
        byCode.set(doc.documentNo, doc);
      }
      for (const entry of logbookEntries) {
        if (entry.code?.trim()) {
          byCode.set(entry.code, {
            documentNo: entry.code,
            title: entry.documentTitle,
          });
        }
      }
      documents = Array.from(byCode.values()).sort((a, b) =>
        a.documentNo.localeCompare(b.documentNo),
      );
      wasBulkTruncated =
        documents.length > bulkLimit ||
        allDocs.length > bulkLimit ||
        logbookEntries.length > bulkLimit;
      documents = documents.slice(0, bulkLimit);
    } else if (docNo) {
      const doc = logbookScopeFilter
        ? null
        : await prisma.cestDocument.findUnique({
            where: { documentNo: docNo },
            select: { documentNo: true, title: true },
          });
      if (doc) {
        documents = [doc];
      } else {
        const logbookEntry = await prisma.logbook.findFirst({
          where: { code: docNo, ...(logbookScopeFilter ?? {}) },
          select: { code: true, documentTitle: true },
          orderBy: { createdAt: "desc" },
        });
        if (!logbookEntry) {
          return NextResponse.json(
            { message: "Document not found" },
            { status: 404 },
          );
        }
        documents = [
          {
            documentNo: logbookEntry.code,
            title: logbookEntry.documentTitle,
          },
        ];
      }
    } else {
      return NextResponse.json(
        { message: "Document number or bulk=true is required" },
        { status: 400 },
      );
    }

    // Generate QR codes for all documents. The public tracking page is the
    // canonical link; scan=1 opens the logbook update action after scanning.
    const qrCodes: Record<string, string> = {};
    for (const doc of documents) {
      const updateToken = await createPublicLogbookUpdateToken(doc.documentNo, {
        createdById: session.user.id,
      });
      const url = `${baseUrl}/track/${encodeURIComponent(doc.documentNo)}?scan=1&t=${encodeURIComponent(updateToken)}`;
      qrCodes[doc.documentNo] = await QRCode.toDataURL(url, {
        width: 200,
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      });
    }

    // Group cards into pages (2 cards per page for business card layout)
    const pages = [];
    for (let i = 0; i < documents.length; i += 2) {
      const pageCards = documents
        .slice(i, i + 2)
        .map((doc) => {
          const safeDocumentNo = escapeHtml(doc.documentNo);
          const qrCode = qrCodes[doc.documentNo];

          return `
          <div class="card">
            <div class="card-inner">
              <div class="header">
                <div class="header-left">
                  <div class="logo-placeholder"></div>
                  <div class="header-text">
                    <div class="header-title">DEPARTMENT OF SCIENCE AND TECHNOLOGY</div>
                    <div class="header-subtitle">REGION VIII</div>
                  </div>
                </div>
              </div>
              <div class="body">
                <div class="body-content">
                  <div class="greeting">Dear Ma'am/Sir,</div>
                  <div class="message">
                    Kindly scan the attached QR Code
                    to confirm the latest E-Logbook action for this entry.
                    It only takes a moment, a quick scan
                    keeps the office history updated.
                  </div>
                  <div class="closing">
                    We appreciate your cooperation!
                  </div>
                  <div class="sign-off">
                    <div>Best Regards,</div>
                    <div class="sign-name">CEST RPMO</div>
                  </div>
                </div>
                <div class="qr-section">
                  <img src="${qrCode}" class="qr-code" />
                  <div class="scan-button">Scan Me Please</div>
                </div>
              </div>
              <div class="doc-no">${safeDocumentNo}</div>
            </div>
          </div>
        `;
        })
        .join("");
      pages.push(`<div class="page">${pageCards}</div>`);
    }
    const bulkNotice = wasBulkTruncated
      ? `<div class="bulk-notice">Showing first ${documents.length} QR templates. Add a higher limit up to ${MAX_BULK_QR_LIMIT} or print in smaller batches.</div>`
      : "";

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>QR Template${bulk ? "s" : ""}</title>
  <style>
    @page {
      size: A4;
      margin: 10mm;
    }
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: white;
      font-size: 10px;
    }
    .bulk-notice {
      border: 1px solid #000;
      margin-bottom: 4mm;
      padding: 2mm;
      font-size: 8pt;
      color: #000;
    }
    .page {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8mm;
      width: 190mm;
      height: 277mm;
      page-break-after: always;
      padding: 0;
    }
    .page:last-child {
      page-break-after: auto;
    }
    .card {
      width: 100%;
      height: 85mm;
      border: 4px solid #0098DB;
      border-radius: 6px;
      overflow: hidden;
      break-inside: avoid;
      background: white;
    }
    .card-inner {
      padding: 6mm;
      height: 100%;
      display: flex;
      flex-direction: column;
      position: relative;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 3mm;
      padding-bottom: 2mm;
      border-bottom: 1px solid #e5e7eb;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 3mm;
    }
    .logo-placeholder {
      width: 12mm;
      height: 12mm;
      background: #0098DB;
      border-radius: 2mm;
    }
    .header-text {
      line-height: 1.1;
    }
    .header-title {
      font-size: 7pt;
      font-weight: 700;
      color: #003366;
      letter-spacing: 0.2px;
    }
    .header-subtitle {
      font-size: 6pt;
      font-weight: 600;
      color: #003366;
    }
    .body {
      flex: 1;
      display: flex;
      gap: 3mm;
    }
    .body-content {
      flex: 1;
    }
    .greeting {
      font-size: 7pt;
      font-weight: 700;
      color: #003366;
      margin-bottom: 1mm;
    }
    .message {
      font-size: 5pt;
      color: #4b5563;
      line-height: 1.3;
      margin-bottom: 1mm;
    }
    .closing {
      font-size: 5pt;
      color: #4b5563;
      margin-bottom: 2mm;
    }
    .sign-off {
      font-size: 5pt;
      color: #374151;
    }
    .sign-name {
      font-weight: 700;
      margin-top: 0.5mm;
    }
    .qr-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2mm;
      flex-shrink: 0;
    }
    .qr-code {
      width: 25mm;
      height: 25mm;
    }
    .scan-button {
      background: #0098DB;
      color: white;
      font-size: 5pt;
      font-weight: 600;
      padding: 1mm 3mm;
      border-radius: 8px;
      text-align: center;
      white-space: nowrap;
    }
    .doc-no {
      position: absolute;
      bottom: 1mm;
      right: 2mm;
      font-size: 4pt;
      color: #9ca3af;
      font-family: monospace;
    }
    @media print {
      body { margin: 0; }
      .page { margin: 0; }
    }
  </style>
</head>
<body>
  ${bulkNotice}
  ${pages.join("")}
</body>
</html>
  `;

    const filename = bulk
      ? "CEST-QR-Templates-All.html"
      : `QR-Template-${docNo}.html`;

    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: any) {
    logger.error("QR Template generation error:", error);
    return NextResponse.json(
      {
        message: "Failed to generate QR template",
        error: error.message,
        details:
          process.env.NODE_ENV === "development" ? error.stack : undefined,
      },
      { status: 500 },
    );
  }
}
