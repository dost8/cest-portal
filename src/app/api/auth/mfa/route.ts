/**
 * Multi-Factor Authentication (MFA) API
 *
 * POST: Initiates MFA setup.
 * - Requires password confirmation
 * - Generates and stores an encrypted TOTP secret
 * - Returns QR code URL for authenticator apps
 *
 * PUT: Verifies and enables MFA.
 * - Validates the provided OTP against the generated secret
 * - Updates user profile to enable MFA
 *
 * DELETE: Disables MFA.
 * - Requires password confirmation for security
 * - Clears MFA secret from user profile
 */
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { getRateLimitStatus, type RateLimitResult } from "@/lib/rate-limit";
import {
  decryptSecretValue,
  encryptSecretValue,
  isEncryptedSecretValue,
} from "@/lib/secret-encryption";
import { generateTOTPSecret, verifyTOTP } from "@/lib/totp";
import { generateQRCode } from "@/lib/qrcode";
import { logger } from "@/lib/logger";

const MFA_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function rateLimitResponse(result: RateLimitResult) {
  return NextResponse.json(
    { error: "Too many MFA attempts. Please try again later." },
    {
      status: 429,
      headers: {
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "X-RateLimit-Reset": String(result.reset),
      },
    },
  );
}

async function enforceMfaRateLimit(
  request: NextRequest,
  userId: string,
  action: "setup" | "verify" | "disable",
  limit = 5,
) {
  const { ipAddress } = extractRequestInfo(request);
  const result = await getRateLimitStatus(
    `user:${userId}:ip:${ipAddress ?? "unknown"}`,
    {
      limit,
      windowMs: MFA_RATE_LIMIT_WINDOW_MS,
      namespace: `auth:mfa-${action}`,
    },
  );

  return result.success ? null : rateLimitResponse(result);
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const rateLimit = await enforceMfaRateLimit(request, userId, "setup");
    if (rateLimit) return rateLimit;

    const { password } = await request.json().catch(() => ({}));
    const currentPassword = typeof password === "string" ? password : "";
    if (!currentPassword) {
      return NextResponse.json(
        { error: "Password is required to set up MFA" },
        { status: 400 },
      );
    }

    // Block duplicate MFA setup.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { password: true, twoFactorEnabled: true, twoFactorSecret: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (user?.twoFactorEnabled) {
      return NextResponse.json(
        { error: "MFA is already enabled" },
        { status: 400 },
      );
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!isPasswordValid) {
      return NextResponse.json({ error: "Invalid password" }, { status: 403 });
    }

    // Generate new TOTP secret
    const secret = generateTOTPSecret();

    // Generate QR code for the secret
    const qrCodeUrl = `otpauth://totp/CEST%20Portal:${encodeURIComponent(session.user.email)}?secret=${secret}&issuer=CEST%20Portal`;
    const qrCode = await generateQRCode(qrCodeUrl);

    // Store the secret temporarily (not enabled yet)
    await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: encryptSecretValue(secret),
      },
    });

    return NextResponse.json({
      secret,
      qrCode,
    });
  } catch (error) {
    logger.error("MFA setup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { code } = await request.json().catch(() => ({}));
    const verificationCode = typeof code === "string" ? code.trim() : "";
    const userId = session.user.id;
    const rateLimit = await enforceMfaRateLimit(request, userId, "verify", 6);
    if (rateLimit) return rateLimit;

    if (!/^\d{6}$/.test(verificationCode)) {
      return NextResponse.json(
        { error: "Verification code must be 6 digits" },
        { status: 400 },
      );
    }

    // Get user's TOTP secret
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorSecret: true, twoFactorEnabled: true },
    });

    if (!user?.twoFactorSecret) {
      return NextResponse.json({ error: "MFA not set up" }, { status: 400 });
    }

    // Verify the TOTP code
    const secret = decryptSecretValue(user.twoFactorSecret);
    const isValid = verifyTOTP(secret, verificationCode);

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid verification code" },
        { status: 400 },
      );
    }

    // Enable MFA for the user
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: isEncryptedSecretValue(user.twoFactorSecret)
          ? user.twoFactorSecret
          : encryptSecretValue(secret),
      },
      select: { twoFactorEnabled: true },
    });

    const { ipAddress, userAgent } = extractRequestInfo(request);
    await logActivity({
      userId,
      action: "MFA_ENABLED",
      resource: "USER_SECURITY",
      metadata: { method: "TOTP" },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      twoFactorEnabled: updatedUser.twoFactorEnabled,
    });
  } catch (error) {
    logger.error("MFA verification error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { password, code } = await request.json().catch(() => ({}));
    const currentPassword = typeof password === "string" ? password : "";
    const verificationCode = typeof code === "string" ? code.trim() : "";
    const userId = session.user.id;
    const rateLimit = await enforceMfaRateLimit(request, userId, "disable");
    if (rateLimit) return rateLimit;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { password: true, twoFactorSecret: true, twoFactorEnabled: true },
    });

    if (!user?.twoFactorEnabled) {
      return NextResponse.json(
        { error: "MFA is not enabled" },
        { status: 400 },
      );
    }

    if (!currentPassword) {
      return NextResponse.json(
        { error: "Password is required to disable MFA" },
        { status: 400 },
      );
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!isPasswordValid) {
      return NextResponse.json({ error: "Invalid password" }, { status: 403 });
    }

    if (user.twoFactorSecret && verificationCode) {
      if (!/^\d{6}$/.test(verificationCode)) {
        return NextResponse.json(
          { error: "MFA code must be 6 digits" },
          { status: 400 },
        );
      }

      const isValidCode = verifyTOTP(
        decryptSecretValue(user.twoFactorSecret),
        verificationCode,
      );
      if (!isValidCode) {
        return NextResponse.json(
          { error: "Invalid MFA code" },
          { status: 400 },
        );
      }
    } else if (user.twoFactorSecret && !verificationCode) {
      return NextResponse.json(
        { error: "MFA code is required" },
        { status: 400 },
      );
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
      },
      select: { twoFactorEnabled: true },
    });

    const { ipAddress, userAgent } = extractRequestInfo(request);
    await logActivity({
      userId,
      action: "MFA_DISABLED",
      resource: "USER_SECURITY",
      metadata: { reason: "User initiated MFA disable" },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      twoFactorEnabled: updatedUser.twoFactorEnabled,
    });
  } catch (error) {
    logger.error("MFA disable error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
