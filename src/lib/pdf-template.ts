import fs from "fs";
import path from "path";
import {
  LETTERHEAD_DEPARTMENT,
  LETTERHEAD_REGION,
  LETTERHEAD_REPUBLIC,
} from "@/lib/letterhead";

// Cache base64 images so files are read once.
const imageCache: Record<string, string> = {};

function loadBase64(filename: string): string {
  if (imageCache[filename]) return imageCache[filename];
  const filePath = path.join(process.cwd(), "public", filename);
  const buffer = fs.readFileSync(filePath);
  const ext = path.extname(filename).slice(1).toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
  imageCache[filename] = `data:${mime};base64,${buffer.toString("base64")}`;
  return imageCache[filename];
}

// DOST Eastern Visayas letterhead header.
export function getHeaderTemplate(): string {
  const dostLogo = loadBase64("logo_cover.png");
  const bagongPilipinas = loadBase64("bagong_pilipinas.png");

  return `<div style="
    width: 100%;
    padding: 10px 96px 10px 96px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: 'Times New Roman', Times, serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  ">
    <div style="display: flex; align-items: center; gap: 13px;">
      <img src="${dostLogo}" style="height: 72px; width: auto;" />
      <div style="text-align: left;">
        <div style="font-size: 12px; color: #000; margin: 0; line-height: 1.3;">${LETTERHEAD_REPUBLIC}</div>
        <div style="font-size: 17px; font-weight: bold; color: #000; margin: 1px 0; letter-spacing: 0.3px; line-height: 1.3;">${LETTERHEAD_DEPARTMENT}</div>
        <div style="font-size: 13px; color: #000; margin: 0; line-height: 1.3;">${LETTERHEAD_REGION}</div>
      </div>
    </div>
    <img src="${bagongPilipinas}" style="height: 72px; width: auto;" />
  </div>`;
}

// Footer with address, contact, and ISO certification.
export function getFooterTemplate(): string {
  const certification = loadBase64("certification.jpg");

  return `<div style="
    width: 100%;
    padding: 8px 96px 8px 96px;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    font-family: Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  ">
    <table style="border: none; border-collapse: collapse; font-size: 10px; color: #000; line-height: 1.4;">
      <tr>
        <td style="border: none; padding: 0 4px 0 0; white-space: nowrap; font-weight: bold;">Postal Address</td>
        <td style="border: none; padding: 0 4px;">:</td>
        <td style="border: none; padding: 0;">Government Center, Candahug, Palo, Leyte 6501</td>
      </tr>
      <tr>
        <td style="border: none; padding: 0 4px 0 0; white-space: nowrap; font-weight: bold;">Email</td>
        <td style="border: none; padding: 0 4px;">:</td>
        <td style="border: none; padding: 0; font-style: italic;">records@region8.dost.gov.ph</td>
      </tr>
      <tr>
        <td style="border: none; padding: 0 4px 0 0; white-space: nowrap; font-weight: bold;">Website</td>
        <td style="border: none; padding: 0 4px;">:</td>
        <td style="border: none; padding: 0;">https://region8.dost.gov.ph/</td>
      </tr>
    </table>
    <table style="border: none; border-collapse: collapse; font-size: 10px; color: #000; line-height: 1.4; margin-left: 24px;">
      <tr>
        <td style="border: none; padding: 0 4px 0 0; white-space: nowrap; font-weight: bold;">Tel. Nos.</td>
        <td style="border: none; padding: 0 4px;">:</td>
        <td style="border: none; padding: 0;">(053) 832 8978</td>
      </tr>
      <tr>
        <td style="border: none; padding: 0;"></td>
        <td style="border: none; padding: 0;"></td>
        <td style="border: none; padding: 0;">(053) 888 4203</td>
      </tr>
      <tr>
        <td style="border: none; padding: 0;"></td>
        <td style="border: none; padding: 0;"></td>
        <td style="border: none; padding: 0;">(053) 832 8765</td>
      </tr>
    </table>
    <img src="${certification}" style="height: 60px; width: auto; margin-left: 20px;" />
  </div>`;
}
