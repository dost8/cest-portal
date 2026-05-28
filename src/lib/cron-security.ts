import { timingSafeEqual } from "crypto";
import { getSystemSettingValue } from "@/lib/system-settings";

export function getBearerToken(headers: Headers) {
  const header = headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || "";
}

export function timingSafeStringEqual(left: string, right: string) {
  if (!left || !right) return false;

  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) return false;

  return timingSafeEqual(leftBuffer, rightBuffer);
}

export async function validateCronBearerSecret(request: Request) {
  const expectedSecret = await getSystemSettingValue("CRON_SECRET");
  const providedSecret = getBearerToken(request.headers);

  return timingSafeStringEqual(providedSecret, expectedSecret);
}
