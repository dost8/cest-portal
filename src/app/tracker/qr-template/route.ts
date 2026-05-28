import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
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

    // Read logo as base64
    let logoBase64 = "";
    try {
      const logoPath = path.join(process.cwd(), "public", "logo_cover.png");
      const logoBuffer = fs.readFileSync(logoPath);
      logoBase64 = `data:image/png;base64,${logoBuffer.toString("base64")}`;
    } catch {
      // Use fallback if logo not found
      logoBase64 = "";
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

    // Generate the HTML template with cards
    const cardsHtml = documents
      .map((doc) => {
        const safeDocumentNo = escapeHtml(doc.documentNo);
        const qrCode = qrCodes[doc.documentNo];

        return `
    <div class="card">
      <div class="card-inner">
        <div class="content-left">
          <div class="header">
            ${logoBase64 ? `<img src="${logoBase64}" class="logo" />` : '<div class="logo-placeholder"></div>'}
            <div class="header-text">
              <div class="header-title">DEPARTMENT OF SCIENCE AND TECHNOLOGY</div>
              <div class="header-subtitle">REGION VIII</div>
            </div>
          </div>

          <div class="body-content">
            <div class="greeting">Dear Ma'am/Sir,</div>
            <div class="message">
              Kindly scan the attached QR Code to confirm the latest E-Logbook action for this entry.
              It only takes a moment and keeps the office history updated.
            </div>
            <div class="closing">
              We appreciate your cooperation!
            </div>
            <div class="sign-off">
              <div>Best Regards,</div>
              <div class="sign-name">CEST RPMO</div>
            </div>
          </div>
        </div>

        <div class="content-right">
          <div class="qr-wrapper">
            <img src="${qrCode}" class="qr-code" />
          </div>
          <div class="scan-button">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>
            Scan Me Please
          </div>
        </div>
      </div>
      <div class="doc-no">${safeDocumentNo}</div>
    </div>
  `;
      })
      .join("");
    const bulkNotice = wasBulkTruncated
      ? `<div class="bulk-notice">Showing first ${documents.length} QR templates. Add a higher limit up to ${MAX_BULK_QR_LIMIT} or print in smaller batches.</div>`
      : "";
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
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
    html {
      overflow: hidden;
    }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: white;
      font-size: 11px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 20px;
      overflow: hidden;
    }
    .page {
      width: 100%;
      max-width: 640px;
      page-break-after: always;
      padding: 0;
      margin-bottom: 0;
    }
    .page:last-child {
      page-break-after: auto;
    }
    .print-only {
      display: none;
    }
    .bulk-notice {
      width: 100%;
      max-width: 640px;
      border: 1px solid #000;
      margin-bottom: 10px;
      padding: 6px 8px;
      font-size: 10px;
      color: #000;
    }
    .card {
      width: 100%;
      aspect-ratio: 17 / 10;
      border: 15px solid #0098DB;
      background: white;
      overflow: hidden;
      position: relative;
    }
    .card-inner {
      padding: 18px;
      display: flex;
      gap: 20px;
      align-items: flex-start;
      height: 100%;
    }
    .content-left {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .content-right {
      width: 150px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
    }

    /* Header Styles */
    .header {
      display: flex;
      align-items: center;
      gap: 15px;
    }
    .logo {
      width: 55px;
      height: 55px;
      object-fit: contain;
    }
    .logo-placeholder {
      width: 55px;
      height: 55px;
      background: #0098DB;
      border-radius: 4px;
    }
    .header-text {
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .header-title {
      font-size: 13px;
      font-weight: 700;
      color: #003366;
      line-height: 1.2;
    }
    .header-subtitle {
      font-size: 12px;
      font-weight: 700;
      color: #003366;
      margin-top: 2px;
    }

    /* Body Styles */
    .body-content {
      display: flex;
      flex-direction: column;
      gap: 12px;
      color: #374151;
    }
    .greeting {
      font-size: 14px;
      font-weight: 700;
      color: #003366;
    }
    .message {
      font-size: 12px;
      line-height: 1.5;
      color: #003366;
    }
    .closing {
      font-size: 12px;
      color: #003366;
      margin-top: 5px;
    }
    .sign-off {
      font-size: 12px;
      color: #003366;
      margin-top: 10px;
    }
    .sign-name {
      font-weight: 700;
      margin-top: 4px;
    }

    /* QR Section Styles */
    .qr-wrapper {
      border: 2px solid #0098DB;
      border-radius: 12px;
      padding: 8px;
      background: white;
      width: 100%;
      aspect-ratio: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qr-code {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .scan-button {
      background: #0098DB;
      color: white;
      font-size: 12px;
      font-weight: 600;
      padding: 8px 16px;
      border-radius: 6px;
      width: 100%;
      text-align: center;
      display: flex;
      align-items: center;
      justify-content: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .doc-no {
      position: absolute;
      bottom: 5px;
      right: 5px;
      font-size: 8px;
      color: #9ca3af;
      font-family: monospace;
    }

    @media print {
      body {
        margin: 0;
        padding: 0;
        background: white;
      }
      .print-only {
        display: block;
      }
      .page {
        width: 4.75in;
        max-width: none;
        margin: 0 auto;
        padding: 0;
        page-break-after: auto;
      }
      .card {
        aspect-ratio: auto;
        height: 2.5in;
        margin-bottom: 0.2in;
        border: 4mm solid #0098DB !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
        break-inside: avoid;
      }
      .card-inner {
        height: 100%;
        padding: 0.18in;
        gap: 0.2in;
      }
      .content-left {
        gap: 0.14in;
      }
      .content-right {
        width: 1.2in;
        gap: 0.08in;
      }
      .logo,
      .logo-placeholder {
        width: 0.38in;
        height: 0.38in;
      }
      .header {
        gap: 0.12in;
      }
      .header-title {
        font-size: 8px;
      }
      .header-subtitle,
      .message,
      .closing,
      .sign-off {
        font-size: 7px;
      }
      .greeting {
        font-size: 8px;
      }
      .qr-wrapper {
        padding: 0.05in;
        border-radius: 0.08in;
      }
      .scan-button {
        background: #0098DB !important;
        color: white !important;
        font-size: 7px;
        padding: 0.05in 0.08in;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  ${bulkNotice}
  ${groupIntoPages(cardsHtml)}
</body>
</html>
  `;

    // Return HTML directly — PNG download is client-side, Print uses iframe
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

function groupIntoPages(cardsHtml: string): string {
  return `<div class="page">${cardsHtml}</div>`;
}
