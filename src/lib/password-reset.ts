import bcrypt from "bcryptjs";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail, emailService } from "@/lib/email";
import { generatePasswordResetEmail } from "@/lib/email-templates";
import { getAppBaseUrlAsync } from "@/lib/app-url-runtime";
import { calculatePasswordStrength } from "@/lib/password-strength";
import { generateToken, hashScopedToken } from "@/lib/tokens";
import { sanitizeEmail } from "@/lib/sanitize";
import { getRateLimitStatus } from "@/lib/rate-limit";
import { ApiRouteError } from "@/lib/api-route";
import { logger } from "@/lib/logger";

export const PASSWORD_RESET_TTL_MINUTES = 15;
const PASSWORD_RESET_WINDOW_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
const PASSWORD_RESET_TOKEN_SCOPE = "password-reset";

interface PasswordResetRequestOptions {
  email: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  deferDelivery?: boolean;
}

interface PasswordResetCompletionOptions {
  token: string;
  newPassword: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const GENERIC_RESET_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

function logPasswordResetActivity(
  userId: string,
  action: "PASSWORD_RESET_REQUESTED" | "PASSWORD_RESET_COMPLETED",
  email?: string,
  ipAddress?: string | null,
  userAgent?: string | null,
) {
  return prisma.userActivity
    .create({
      data: {
        userId,
        action,
        resource: "USER_SECURITY",
        metadata: JSON.stringify({
          ...(email ? { email } : {}),
          ipAddress,
          userAgent,
        }),
        ipAddress,
        userAgent,
      },
    })
    .catch(() => undefined);
}

async function ensureResetEmailAvailable() {
  if (!(await emailService.isSMTPConfigured())) {
    throw new ApiRouteError(
      "Password reset email is temporarily unavailable. Please contact an administrator.",
      { status: 503 },
    );
  }
}

export async function requestPasswordReset(
  options: PasswordResetRequestOptions,
) {
  const email = sanitizeEmail(options.email);
  if (!email) {
    throw new ApiRouteError("A valid email is required", { status: 400 });
  }

  const ipKey = options.ipAddress?.trim() || "unknown";
  const [ipRateLimit, user] = await Promise.all([
    getRateLimitStatus(ipKey, {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "password-reset:request:ip",
    }),
    prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        deleted: true,
      },
    }),
  ]);

  if (!ipRateLimit.success) {
    throw new ApiRouteError(
      "Too many reset attempts. Please try again later.",
      {
        status: 429,
      },
    );
  }

  if (!user || !user.active || user.deleted) {
    return { success: true as const, message: GENERIC_RESET_MESSAGE };
  }

  const [userRateLimit, smtpConfigured] = await Promise.all([
    getRateLimitStatus(user.id, {
      limit: 2,
      windowMs: PASSWORD_RESET_WINDOW_MS,
      namespace: "password-reset:request:user",
    }),
    emailService.isSMTPConfigured(),
  ]);

  if (!userRateLimit.success) {
    return {
      success: true as const,
      message:
        "A password reset link was already sent recently. Please check your email or try again in a few minutes.",
    };
  }

  if (!smtpConfigured) {
    await ensureResetEmailAvailable();
  }

  const resetToken = generateToken();
  const hashedToken = hashScopedToken(PASSWORD_RESET_TOKEN_SCOPE, resetToken);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_WINDOW_MS);

  await prisma.passwordReset.deleteMany({
    where: { userId: user.id },
  });

  const passwordReset = await prisma.passwordReset.create({
    data: {
      userId: user.id,
      token: hashedToken,
      expiresAt,
    },
  });

  const deliverResetEmail = async () => {
    const resetLink = `${await getAppBaseUrlAsync()}/forgot-password?token=${resetToken}`;
    const { subject, html, text } = generatePasswordResetEmail(
      user.name || "Portal User",
      resetLink,
      PASSWORD_RESET_TTL_MINUTES,
    );

    const emailResult = await sendEmail({
      to: user.email,
      subject,
      html,
      text,
    });

    if (!emailResult.success) {
      logger.error("Failed to deliver password reset email", {
        userId: user.id,
        email: user.email,
        resetId: passwordReset.id,
        error: emailResult.error || emailResult.message,
      });
      return;
    }

    await logPasswordResetActivity(
      user.id,
      "PASSWORD_RESET_REQUESTED",
      email,
      options.ipAddress,
      options.userAgent,
    );
  };

  if (options.deferDelivery) {
    after(deliverResetEmail);
  } else {
    const resetLink = `${await getAppBaseUrlAsync()}/forgot-password?token=${resetToken}`;
    const { subject, html, text } = generatePasswordResetEmail(
      user.name || "Portal User",
      resetLink,
      PASSWORD_RESET_TTL_MINUTES,
    );

    const emailResult = await sendEmail({
      to: user.email,
      subject,
      html,
      text,
    });

    if (!emailResult.success) {
      await prisma.passwordReset.delete({
        where: { id: passwordReset.id },
      });

      logger.error("Failed to deliver password reset email", {
        userId: user.id,
        email: user.email,
        error: emailResult.error || emailResult.message,
      });

      throw new ApiRouteError(
        "Unable to send the reset email right now. Please try again later.",
        { status: 503 },
      );
    }

    void logPasswordResetActivity(
      user.id,
      "PASSWORD_RESET_REQUESTED",
      email,
      options.ipAddress,
      options.userAgent,
    );
  }

  return { success: true as const, message: GENERIC_RESET_MESSAGE };
}

export async function completePasswordReset(
  options: PasswordResetCompletionOptions,
) {
  const rawToken = options.token?.trim();
  if (!rawToken || !options.newPassword) {
    throw new ApiRouteError("Token and new password are required", {
      status: 400,
    });
  }

  const strength = calculatePasswordStrength(options.newPassword);
  if (strength.score < 3) {
    throw new ApiRouteError(
      "Password is too weak. Please choose a stronger password.",
      {
        status: 400,
        details: { feedback: strength.feedback },
      },
    );
  }

  const passwordReset = await prisma.passwordReset.findFirst({
    where: {
      token: hashScopedToken(PASSWORD_RESET_TOKEN_SCOPE, rawToken),
      used: false,
      expiresAt: {
        gt: new Date(),
      },
    },
    include: {
      user: {
        select: {
          id: true,
          active: true,
          deleted: true,
        },
      },
    },
  });

  if (
    !passwordReset ||
    !passwordReset.user.active ||
    passwordReset.user.deleted
  ) {
    throw new ApiRouteError("Invalid or expired reset token", {
      status: 400,
    });
  }

  const hashedPassword = await bcrypt.hash(options.newPassword, 12);

  await prisma.$transaction(async (tx) => {
    await tx.passwordReset.update({
      where: { id: passwordReset.id },
      data: { used: true },
    });

    await tx.passwordReset.updateMany({
      where: {
        userId: passwordReset.userId,
        id: { not: passwordReset.id },
      },
      data: { used: true },
    });

    await tx.user.update({
      where: { id: passwordReset.userId },
      data: { password: hashedPassword },
    });

    await tx.userSession.updateMany({
      where: {
        userId: passwordReset.userId,
        isActive: true,
      },
      data: { isActive: false },
    });
  });

  void logPasswordResetActivity(
    passwordReset.userId,
    "PASSWORD_RESET_COMPLETED",
    undefined,
    options.ipAddress,
    options.userAgent,
  );

  return {
    success: true as const,
    message: "Password has been reset successfully",
  };
}
