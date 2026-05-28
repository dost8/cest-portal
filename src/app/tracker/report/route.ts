import { NextRequest, NextResponse } from "next/server";
import { format } from "date-fns";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generatePDF } from "@/lib/pdf";
import { getLogAction, getLogUnitOffice } from "@/lib/tracker-helpers";
import { escapeHtml } from "@/lib/html";

const DEFAULT_TRACKER_REPORT_ROWS = 1000;
const MAX_TRACKER_REPORT_ROWS = 2000;

function parseReportLimit(req: NextRequest) {
  const raw = Number(
    req.nextUrl.searchParams.get("limit") || DEFAULT_TRACKER_REPORT_ROWS,
  );
  if (!Number.isFinite(raw)) return DEFAULT_TRACKER_REPORT_ROWS;
  return Math.min(MAX_TRACKER_REPORT_ROWS, Math.max(1, Math.trunc(raw)));
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const limit = parseReportLimit(req);
  const [documents, totalDocuments] = await Promise.all([
    prisma.cestDocument.findMany({
      take: limit,
      include: {
        trackingLogs: {
          take: 1,
          orderBy: [{ timestamp: "desc" }, { id: "desc" }],
          select: {
            id: true,
            classification: true,
            metadata: true,
            name: true,
            remarks: true,
            toStatus: true,
          },
        },
        _count: { select: { trackingLogs: true } },
      },
      orderBy: { documentNo: "asc" },
    }),
    prisma.cestDocument.count(),
  ]);

  const rows = documents
    .map((doc, idx) => {
      const lastLog = doc.trackingLogs[0];
      const lastAction = lastLog ? getLogAction(lastLog) : null;
      const lastOffice = lastLog ? getLogUnitOffice(lastLog) : null;

      const lastActionHtml = lastAction
        ? `<span class="badge ${lastAction === "Received" ? "badge-green" : "badge-orange"}">${escapeHtml(lastAction)}</span>`
        : '<span class="text-muted">No activity</span>';

      return `
      <tr>
        <td>${idx + 1}</td>
        <td class="mono">${escapeHtml(doc.documentNo)}</td>
        <td>${escapeHtml(doc.title)}</td>
        <td>${lastActionHtml}</td>
        <td>${escapeHtml(lastLog?.name || "-")}</td>
        <td>${escapeHtml(lastOffice || "-")}</td>
        <td>${doc._count.trackingLogs}</td>
        <td>${format(new Date(doc.createdAt), "MMM d, yyyy")}</td>
      </tr>
    `;
    })
    .join("");

  const truncatedNotice =
    totalDocuments > documents.length
      ? `<p>Showing first ${escapeHtml(documents.length)} of ${escapeHtml(totalDocuments)} documents. Use filters or a larger limit for a complete export.</p>`
      : "";

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      font-size: 10px;
      color: #000;
    }
    .report-header {
      text-align: center;
      margin-bottom: 20px;
      border-bottom: 1px solid #000;
      padding-bottom: 12px;
    }
    .report-header h1 {
      font-size: 16px;
      color: #000;
      margin: 0;
    }
    .report-header h2 {
      font-size: 12px;
      color: #000;
      margin: 4px 0 0;
      font-weight: 400;
    }
    .report-header p {
      font-size: 9px;
      color: #000;
      margin-top: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
    }
    th {
      background: #fff;
      color: #000;
      padding: 6px 8px;
      text-align: left;
      font-size: 8px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    td {
      padding: 5px 8px;
      border-bottom: 1px solid #000;
      font-size: 9px;
    }
    tr:nth-child(even) td {
      background: #fff;
    }
    .mono {
      font-family: 'Consolas', monospace;
      font-size: 8.5px;
    }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 8px;
      font-size: 8px;
      font-weight: 600;
    }
    .badge-green {
      background: #fff;
      color: #000;
    }
    .badge-orange {
      background: #fff;
      color: #000;
    }
    .text-muted {
      color: #000;
      font-style: italic;
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #000;
      text-align: center;
      font-size: 8px;
      color: #000;
    }
  </style>
</head>
<body>
  <div class="report-header">
    <h1>CEST File Tracker Report</h1>
    <h2>DEPARTMENT OF SCIENCE AND TECHNOLOGY - EASTERN VISAYAS</h2>
    <p>Generated on ${format(new Date(), "MMMM d, yyyy 'at' h:mm a")}</p>
    ${truncatedNotice}
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Document No.</th>
        <th>Title</th>
        <th>Status</th>
        <th>Last Person</th>
        <th>Last Location</th>
        <th>Actions</th>
        <th>Created</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  <div class="footer">
    CEST Portal v2.0 - DOST Eastern Visayas - Total Documents: ${totalDocuments}
  </div>
</body>
</html>
  `;

  const pdf = await generatePDF(html, true, true);

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="CEST-File-Tracker-Report.pdf"',
    },
  });
}
