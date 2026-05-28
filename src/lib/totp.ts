import crypto from "crypto";
import { authenticator } from "otplib";
import { logger } from "@/lib/logger";

export function generateTOTPSecret(): string {
  return authenticator.generateSecret();
}

export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(crypto.randomBytes(4).toString("hex").toUpperCase());
  }
  return codes;
}

export function verifyTOTP(secret: string, token: string): boolean {
  try {
    return authenticator.verify({
      token,
      secret,
    });
  } catch (error) {
    logger.error("TOTP verification error:", error);
    return false;
  }
}

export function generateTOTPURI(
  secret: string,
  email: string,
  issuer: string = "CEST Portal",
): string {
  return authenticator.keyuri(email, issuer, secret);
}
