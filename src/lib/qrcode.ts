import QRCode from "qrcode";
import { logger } from "@/lib/logger";

export async function generateQRCode(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text);
  } catch (error) {
    logger.error("QR Code generation error:", error);
    throw new Error("Failed to generate QR code");
  }
}

export async function generateQRCodeSVG(text: string): Promise<string> {
  try {
    return await QRCode.toString(text, { type: "svg" });
  } catch (error) {
    logger.error("QR Code SVG generation error:", error);
    throw new Error("Failed to generate QR code SVG");
  }
}
