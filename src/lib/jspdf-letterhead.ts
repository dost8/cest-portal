import fs from "fs";
import path from "path";
import type { jsPDF } from "jspdf";
import {
  LETTERHEAD_DEPARTMENT,
  LETTERHEAD_REGION,
  LETTERHEAD_REPUBLIC,
} from "@/lib/letterhead";

const imageCache: Record<string, string> = {};

function loadDataUrl(filename: string) {
  if (imageCache[filename]) return imageCache[filename];
  const filePath = path.join(process.cwd(), "public", filename);
  const buffer = fs.readFileSync(filePath);
  const ext = path.extname(filename).slice(1).toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
  imageCache[filename] = `data:${mime};base64,${buffer.toString("base64")}`;
  return imageCache[filename];
}

export function drawJsPdfLetterhead(doc: jsPDF, top = 10) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoSize = 18;
  const logoY = top;
  const textY = top + 5;

  doc.addImage(
    loadDataUrl("logo_cover.png"),
    "PNG",
    14,
    logoY,
    logoSize,
    logoSize,
  );
  doc.addImage(
    loadDataUrl("bagong_pilipinas.png"),
    "PNG",
    pageWidth - 14 - logoSize,
    logoY,
    logoSize,
    logoSize,
  );

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(LETTERHEAD_REPUBLIC, pageWidth / 2, textY, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(LETTERHEAD_DEPARTMENT, pageWidth / 2, textY + 5, {
    align: "center",
  });
  doc.setFontSize(9);
  doc.text(LETTERHEAD_REGION, pageWidth / 2, textY + 10, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.line(14, top + 23, pageWidth - 14, top + 23);

  return top + 31;
}
