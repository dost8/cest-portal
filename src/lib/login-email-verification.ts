import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail, emailService } from "@/lib/email";
import { generateLoginVerificationCodeEmail } from "@/lib/email-templates";
import { recordFailedLoginAttempt } from "@/lib/auth-security";
import { sanitizeEmail } from "@/lib/sanitize";
import { getRateLimitStatus } from "@/lib/rate-limit";
import { generateSecureToken, hashToken, verifyToken } from "@/lib/tokens";
import { ApiRouteError } from "@/lib/api-route";
import { logger } from "@/lib/logger";
import { Permissions } from "@/config/permissions";
import {
  getAuthRuntimeSettings,
  isLoginPinEnabled,
} from "@/lib/system-settings";

export const LOGIN_EMAIL_CODE_TTL_MINUTES = 10;
export const LOGIN_EMAIL_CODE_TTL_MS = LOGIN_EMAIL_CODE_TTL_MINUTES * 60 * 1000;
export const LOGIN_EMAIL_CODE_RESEND_SECONDS = 90;
export const LOGIN_EMAIL_CODE_RESEND_MS =
  LOGIN_EMAIL_CODE_RESEND_SECONDS * 1000;
export const LOGIN_EMAIL_CODE_MAX_ATTEMPTS = 5;
const DEFAULT_EMAIL_SIGNATURE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "public",
  "email_signature.png",
);
const EMAIL_SIGNATURE_CID = "cest_email_signature";
const HAS_EMAIL_SIGNATURE_IMAGE = existsSync(DEFAULT_EMAIL_SIGNATURE_PATH);

interface RequestLoginEmailChallengeOptions {
  email: string;
  password: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  deferDelivery?: boolean;
}

interface ResendLoginEmailChallengeOptions {
  challengeToken: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  deferDelivery?: boolean;
}

interface ConsumeLoginEmailCodeOptions {
  userId: string;
  challengeToken: string;
  emailCode?: string | null;
  requireFreshCode?: boolean;
}

type LoginChallengeRecord = {
  id: string;
  userId: string;
  challengeTokenHash: string;
  codeHash: string;
  expiresAt: Date;
  resendAvailableAt: Date;
  verifiedAt: Date | null;
  consumedAt: Date | null;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
};

type LoginChallengeUser = {
  id: string;
  email: string;
  name: string | null;
  active: boolean;
  deleted: boolean;
};

type LoginChallengeWithUser = LoginChallengeRecord & {
  user: LoginChallengeUser;
};

type LoginChallengeDelegate = {
  findUnique: (
    args: Record<string, unknown>,
  ) => Promise<LoginChallengeRecord | LoginChallengeWithUser | null>;
  create: (args: Record<string, unknown>) => Promise<LoginChallengeRecord>;
  update: (args: Record<string, unknown>) => Promise<LoginChallengeRecord>;
  updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  delete: (args: Record<string, unknown>) => Promise<LoginChallengeRecord>;
  deleteMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
};

function getLoginChallengeDelegate(): LoginChallengeDelegate | undefined {
  return (
    prisma as typeof prisma & {
      loginVerificationChallenge?: LoginChallengeDelegate;
    }
  ).loginVerificationChallenge;
}

function normalizeChallengeRecord(
  record: Record<string, unknown>,
): LoginChallengeRecord {
  return {
    id: String(record.id),
    userId: String(record.userId),
    challengeTokenHash: String(record.challengeTokenHash),
    codeHash: String(record.codeHash),
    expiresAt: new Date(record.expiresAt as string | Date),
    resendAvailableAt: new Date(record.resendAvailableAt as string | Date),
    verifiedAt: record.verifiedAt
      ? new Date(record.verifiedAt as string | Date)
      : null,
    consumedAt: record.consumedAt
      ? new Date(record.consumedAt as string | Date)
      : null,
    attempts: Number(record.attempts),
    createdAt: new Date(record.createdAt as string | Date),
    updatedAt: new Date(record.updatedAt as string | Date),
  };
}

function normalizeChallengeWithUser(
  record: Record<string, unknown>,
): LoginChallengeWithUser {
  return {
    ...normalizeChallengeRecord(record),
    user: {
      id: String(record.user_id),
      email: String(record.user_email),
      name: record.user_name ? String(record.user_name) : null,
      active: Boolean(record.user_active),
      deleted: Boolean(record.user_deleted),
    },
  };
}

async function findChallengeByTokenHash(
  challengeTokenHash: string,
): Promise<LoginChallengeRecord | null> {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    const challenge = await delegate.findUnique({
      where: { challengeTokenHash },
    });
    return challenge
      ? normalizeChallengeRecord(challenge as Record<string, unknown>)
      : null;
  }

  const rows = await prisma.$queryRaw<LoginChallengeRecord[]>(Prisma.sql`
    SELECT
      "id",
      "userId",
      "challengeTokenHash",
      "codeHash",
      "expiresAt",
      "resendAvailableAt",
      "verifiedAt",
      "consumedAt",
      "attempts",
      "createdAt",
      "updatedAt"
    FROM "LoginVerificationChallenge"
    WHERE "challengeTokenHash" = ${challengeTokenHash}
    LIMIT 1
  `);

  return rows[0]
    ? normalizeChallengeRecord(rows[0] as Record<string, unknown>)
    : null;
}

async function findChallengeByTokenHashWithUser(
  challengeTokenHash: string,
): Promise<LoginChallengeWithUser | null> {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    const challenge = await delegate.findUnique({
      where: { challengeTokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            active: true,
            deleted: true,
          },
        },
      },
    });
    return challenge ? (challenge as LoginChallengeWithUser) : null;
  }

  const rows = await prisma.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
    SELECT
      c."id",
      c."userId",
      c."challengeTokenHash",
      c."codeHash",
      c."expiresAt",
      c."resendAvailableAt",
      c."verifiedAt",
      c."consumedAt",
      c."attempts",
      c."createdAt",
      c."updatedAt",
      u."id" AS "user_id",
      u."email" AS "user_email",
      u."name" AS "user_name",
      u."active" AS "user_active",
      u."deleted" AS "user_deleted"
    FROM "LoginVerificationChallenge" c
    INNER JOIN "User" u ON u."id" = c."userId"
    WHERE c."challengeTokenHash" = ${challengeTokenHash}
    LIMIT 1
  `);

  return rows[0] ? normalizeChallengeWithUser(rows[0]) : null;
}

async function deleteChallengesByUserId(userId: string) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    await delegate.deleteMany({
      where: { userId },
    });
    return;
  }

  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM "LoginVerificationChallenge"
    WHERE "userId" = ${userId}
  `);
}

async function deleteChallengeById(id: string) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    await delegate.delete({
      where: { id },
    });
    return;
  }

  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM "LoginVerificationChallenge"
    WHERE "id" = ${id}
  `);
}

async function deleteChallengeByIdIfPresent(id: string) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    await delegate.deleteMany({
      where: { id },
    });
    return;
  }

  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM "LoginVerificationChallenge"
    WHERE "id" = ${id}
  `);
}

async function createChallenge(data: {
  userId: string;
  challengeTokenHash: string;
  codeHash: string;
  expiresAt: Date;
  resendAvailableAt: Date;
}) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    const challenge = await delegate.create({ data });
    return normalizeChallengeRecord(challenge as Record<string, unknown>);
  }

  const id = generateSecureToken(16);

  const rows = await prisma.$queryRaw<LoginChallengeRecord[]>(Prisma.sql`
    INSERT INTO "LoginVerificationChallenge" (
      "id",
      "userId",
      "challengeTokenHash",
      "codeHash",
      "expiresAt",
      "resendAvailableAt",
      "attempts",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${id},
      ${data.userId},
      ${data.challengeTokenHash},
      ${data.codeHash},
      ${data.expiresAt},
      ${data.resendAvailableAt},
      0,
      NOW(),
      NOW()
    )
    RETURNING
      "id",
      "userId",
      "challengeTokenHash",
      "codeHash",
      "expiresAt",
      "resendAvailableAt",
      "verifiedAt",
      "consumedAt",
      "attempts",
      "createdAt",
      "updatedAt"
  `);

  return normalizeChallengeRecord(rows[0] as Record<string, unknown>);
}

async function updateChallengeById(
  id: string,
  data: Partial<
    Pick<
      LoginChallengeRecord,
      | "codeHash"
      | "expiresAt"
      | "resendAvailableAt"
      | "verifiedAt"
      | "consumedAt"
      | "attempts"
    >
  >,
) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    const challenge = await delegate.update({
      where: { id },
      data,
    });
    return normalizeChallengeRecord(challenge as Record<string, unknown>);
  }

  const assignments = [
    typeof data.codeHash !== "undefined"
      ? Prisma.sql`"codeHash" = ${data.codeHash}`
      : null,
    typeof data.expiresAt !== "undefined"
      ? Prisma.sql`"expiresAt" = ${data.expiresAt}`
      : null,
    typeof data.resendAvailableAt !== "undefined"
      ? Prisma.sql`"resendAvailableAt" = ${data.resendAvailableAt}`
      : null,
    typeof data.verifiedAt !== "undefined"
      ? Prisma.sql`"verifiedAt" = ${data.verifiedAt}`
      : null,
    typeof data.consumedAt !== "undefined"
      ? Prisma.sql`"consumedAt" = ${data.consumedAt}`
      : null,
    typeof data.attempts !== "undefined"
      ? Prisma.sql`"attempts" = ${data.attempts}`
      : null,
    Prisma.sql`"updatedAt" = NOW()`,
  ].filter(Boolean) as Prisma.Sql[];

  const rows = await prisma.$queryRaw<LoginChallengeRecord[]>(Prisma.sql`
    UPDATE "LoginVerificationChallenge"
    SET ${Prisma.join(assignments, ", ")}
    WHERE "id" = ${id}
    RETURNING
      "id",
      "userId",
      "challengeTokenHash",
      "codeHash",
      "expiresAt",
      "resendAvailableAt",
      "verifiedAt",
      "consumedAt",
      "attempts",
      "createdAt",
      "updatedAt"
  `);

  return normalizeChallengeRecord(rows[0] as Record<string, unknown>);
}

async function markChallengeConsumed(
  userId: string,
  challengeTokenHash: string,
) {
  const delegate = getLoginChallengeDelegate();
  if (delegate) {
    await delegate.updateMany({
      where: {
        userId,
        challengeTokenHash,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });
    return;
  }

  await prisma.$executeRaw(Prisma.sql`
    UPDATE "LoginVerificationChallenge"
    SET
      "consumedAt" = NOW(),
      "updatedAt" = NOW()
    WHERE
      "userId" = ${userId}
      AND "challengeTokenHash" = ${challengeTokenHash}
      AND "consumedAt" IS NULL
  `);
}

function generateSixDigitCode() {
  return String(randomInt(0, 1000000)).padStart(6, "0");
}

function maskEmailAddress(email: string) {
  const [localPart = "", domainPart = ""] = email.split("@");
  if (!localPart || !domainPart) {
    return email;
  }

  const maskedLocal =
    localPart.length <= 2
      ? `${localPart[0] ?? ""}*`
      : `${localPart.slice(0, 2)}${"*".repeat(Math.max(1, localPart.length - 2))}`;

  const [domainName = "", ...domainSuffixParts] = domainPart.split(".");
  const maskedDomainName =
    domainName.length <= 2
      ? `${domainName[0] ?? ""}*`
      : `${domainName[0]}${"*".repeat(Math.max(1, domainName.length - 2))}${domainName.slice(-1)}`;

  const suffix =
    domainSuffixParts.length > 0 ? `.${domainSuffixParts.join(".")}` : "";
  return `${maskedLocal}@${maskedDomainName}${suffix}`;
}

async function ensureEmailChallengeAvailable(
  options: {
    loginPinEnabled?: boolean;
    smtpConfigured?: boolean;
  } = {},
) {
  const [loginPinEnabled, smtpConfigured] = await Promise.all([
    options.loginPinEnabled ?? isLoginPinEnabled(),
    options.smtpConfigured ?? emailService.isSMTPConfigured(),
  ]);

  if (!loginPinEnabled) {
    throw new ApiRouteError("Login PIN verification is currently disabled.", {
      status: 409,
    });
  }

  if (!smtpConfigured) {
    throw new ApiRouteError(
      "Email verification is temporarily unavailable. Please contact an administrator.",
      { status: 503 },
    );
  }
}

async function sendLoginVerificationCodeEmail(
  user: { email: string; name: string | null },
  code: string,
) {
  const { subject, html, text } = generateLoginVerificationCodeEmail(
    user.name || "Portal User",
    code,
    LOGIN_EMAIL_CODE_TTL_MINUTES,
    HAS_EMAIL_SIGNATURE_IMAGE,
  );

  const attachments = HAS_EMAIL_SIGNATURE_IMAGE
    ? [
        {
          filename: "cest-email-signature.png",
          path: DEFAULT_EMAIL_SIGNATURE_PATH,
          contentType: "image/png",
          cid: EMAIL_SIGNATURE_CID,
        },
      ]
    : [];

  const result = await sendEmail({
    to: user.email,
    subject,
    html,
    text,
    attachments,
  });

  if (!result.success) {
    throw new ApiRouteError(
      "Unable to send the verification email right now. Please try again later.",
      {
        status: 503,
        details: result.error || result.message,
      },
    );
  }
}

function logLoginEmailActivity(
  userId: string,
  action: "LOGIN_EMAIL_CODE_SENT" | "LOGIN_EMAIL_CODE_RESENT",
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
          ipAddress,
          userAgent,
        }),
        ipAddress,
        userAgent,
      },
    })
    .catch(() => undefined);
}

async function findActiveChallenge(challengeToken: string) {
  const token = challengeToken.trim();
  if (!token) {
    throw new ApiRouteError(
      "Verification session is missing. Please sign in again.",
      {
        status: 400,
      },
    );
  }

  return findChallengeByTokenHashWithUser(hashToken(token));
}

export async function requestLoginEmailChallenge(
  options: RequestLoginEmailChallengeOptions,
) {
  const email = sanitizeEmail(options.email);
  if (!email || !options.password) {
    throw new ApiRouteError("Email and password are required.", {
      status: 400,
    });
  }

  const ipKey = options.ipAddress?.trim() || "unknown";
  const ipRateLimit = await getRateLimitStatus(ipKey, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
    namespace: "login-email:request:ip",
  });

  if (!ipRateLimit.success) {
    throw new ApiRouteError(
      "Too many verification requests. Please try again later.",
      {
        status: 429,
      },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      password: true,
      role: true,
      active: true,
      deleted: true,
      userRole: {
        select: {
          permissions: {
            select: {
              permission: {
                select: {
                  action: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.active || user.deleted) {
    await recordFailedLoginAttempt({
      userId: user?.id,
      email,
      role: user?.role,
      reason: user?.deleted ? "ACCOUNT_DELETED" : "UNKNOWN_OR_INACTIVE_ACCOUNT",
      ipAddress: options.ipAddress,
      userAgent: options.userAgent,
    });
    throw new ApiRouteError("Invalid email or password.", { status: 401 });
  }

  const isValidPassword = await bcrypt.compare(options.password, user.password);
  if (!isValidPassword) {
    await recordFailedLoginAttempt({
      userId: user.id,
      email: user.email,
      role: user.role,
      reason: "INVALID_PASSWORD",
      ipAddress: options.ipAddress,
      userAgent: options.userAgent,
    });
    throw new ApiRouteError("Invalid email or password.", { status: 401 });
  }

  const permissions =
    user.userRole?.permissions.map((p) => p.permission.action) ?? [];
  const canBypassMaintenance =
    user.role === "ADMIN" || permissions.includes(Permissions.SETTINGS_MANAGE);

  const [runtimeSettings, userRateLimit, smtpConfigured] = await Promise.all([
    getAuthRuntimeSettings(),
    getRateLimitStatus(user.id, {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "login-email:request:user",
    }),
    emailService.isSMTPConfigured(),
  ]);

  if (runtimeSettings.maintenanceModeEnabled && !canBypassMaintenance) {
    throw new ApiRouteError(
      "The portal is currently in maintenance mode. Please try again later.",
      {
        status: 503,
      },
    );
  }

  if (!userRateLimit.success) {
    throw new ApiRouteError(
      "Too many verification requests. Please wait before trying again.",
      {
        status: 429,
      },
    );
  }

  await ensureEmailChallengeAvailable({
    loginPinEnabled: runtimeSettings.loginPinEnabled,
    smtpConfigured,
  });

  const now = Date.now();
  const challengeToken = generateSecureToken(32);
  const challengeTokenHash = hashToken(challengeToken);
  const verificationCode = generateSixDigitCode();
  const codeHash = hashToken(verificationCode);
  const expiresAt = new Date(now + LOGIN_EMAIL_CODE_TTL_MS);
  const resendAvailableAt = new Date(now + LOGIN_EMAIL_CODE_RESEND_MS);

  await deleteChallengesByUserId(user.id);

  const challenge = await createChallenge({
    userId: user.id,
    challengeTokenHash,
    codeHash,
    expiresAt,
    resendAvailableAt,
  });

  if (options.deferDelivery) {
    after(async () => {
      try {
        await sendLoginVerificationCodeEmail(user, verificationCode);
        await logLoginEmailActivity(
          user.id,
          "LOGIN_EMAIL_CODE_SENT",
          options.ipAddress,
          options.userAgent,
        );
      } catch (error) {
        logger.error("Failed to deliver login verification email", {
          userId: user.id,
          email: user.email,
          challengeId: challenge.id,
          error,
        });
      }
    });
  } else {
    try {
      await sendLoginVerificationCodeEmail(user, verificationCode);
    } catch (error) {
      await deleteChallengeById(challenge.id).catch(() => undefined);
      throw error;
    }

    void logLoginEmailActivity(
      user.id,
      "LOGIN_EMAIL_CODE_SENT",
      options.ipAddress,
      options.userAgent,
    );
  }

  return {
    challengeToken,
    maskedEmail: maskEmailAddress(user.email),
    expiresInSeconds: Math.floor(LOGIN_EMAIL_CODE_TTL_MS / 1000),
    resendAvailableInSeconds: LOGIN_EMAIL_CODE_RESEND_SECONDS,
  };
}

export async function resendLoginEmailChallenge(
  options: ResendLoginEmailChallengeOptions,
) {
  const ipKey = options.ipAddress?.trim() || "unknown";
  const ipRateLimit = await getRateLimitStatus(ipKey, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
    namespace: "login-email:resend:ip",
  });

  if (!ipRateLimit.success) {
    throw new ApiRouteError(
      "Too many resend attempts. Please try again later.",
      {
        status: 429,
      },
    );
  }

  const challenge = await findActiveChallenge(options.challengeToken);
  if (
    !challenge ||
    !challenge.user.active ||
    challenge.user.deleted ||
    challenge.consumedAt
  ) {
    throw new ApiRouteError(
      "Verification session expired. Please sign in again.",
      {
        status: 400,
      },
    );
  }

  const now = Date.now();
  if (challenge.expiresAt.getTime() <= now) {
    await deleteChallengeByIdIfPresent(challenge.id);

    throw new ApiRouteError(
      "Verification session expired. Please sign in again.",
      {
        status: 400,
      },
    );
  }

  if (challenge.resendAvailableAt.getTime() > now) {
    return {
      maskedEmail: maskEmailAddress(challenge.user.email),
      expiresInSeconds: Math.max(
        0,
        Math.ceil((challenge.expiresAt.getTime() - now) / 1000),
      ),
      resendAvailableInSeconds: Math.max(
        0,
        Math.ceil((challenge.resendAvailableAt.getTime() - now) / 1000),
      ),
      message: "A verification code was already sent recently.",
    };
  }

  await ensureEmailChallengeAvailable();

  const verificationCode = generateSixDigitCode();
  const updatedChallenge = await updateChallengeById(challenge.id, {
    codeHash: hashToken(verificationCode),
    expiresAt: new Date(now + LOGIN_EMAIL_CODE_TTL_MS),
    resendAvailableAt: new Date(now + LOGIN_EMAIL_CODE_RESEND_MS),
    verifiedAt: null,
    consumedAt: null,
    attempts: 0,
  });

  if (options.deferDelivery) {
    after(async () => {
      try {
        await sendLoginVerificationCodeEmail(challenge.user, verificationCode);
        await logLoginEmailActivity(
          challenge.user.id,
          "LOGIN_EMAIL_CODE_RESENT",
          options.ipAddress,
          options.userAgent,
        );
      } catch (error) {
        logger.error("Failed to resend login verification email", {
          userId: challenge.user.id,
          email: challenge.user.email,
          challengeId: challenge.id,
          error,
        });
      }
    });
  } else {
    await sendLoginVerificationCodeEmail(challenge.user, verificationCode);

    void logLoginEmailActivity(
      challenge.user.id,
      "LOGIN_EMAIL_CODE_RESENT",
      options.ipAddress,
      options.userAgent,
    );
  }

  return {
    maskedEmail: maskEmailAddress(challenge.user.email),
    expiresInSeconds: Math.max(
      0,
      Math.ceil((updatedChallenge.expiresAt.getTime() - now) / 1000),
    ),
    resendAvailableInSeconds: LOGIN_EMAIL_CODE_RESEND_SECONDS,
    message: "A new verification code has been sent to your email.",
  };
}

export async function consumeLoginEmailCode(
  options: ConsumeLoginEmailCodeOptions,
) {
  const challengeToken = options.challengeToken?.trim();
  if (!challengeToken) {
    throw new Error("EMAIL_CODE_REQUIRED");
  }

  const challenge = await findChallengeByTokenHash(hashToken(challengeToken));

  if (
    !challenge ||
    challenge.userId !== options.userId ||
    challenge.consumedAt
  ) {
    throw new Error("EMAIL_CODE_EXPIRED");
  }

  if (challenge.expiresAt.getTime() <= Date.now()) {
    await deleteChallengeByIdIfPresent(challenge.id).catch(() => undefined);
    throw new Error("EMAIL_CODE_EXPIRED");
  }

  if (challenge.verifiedAt && !options.requireFreshCode) {
    return {
      challengeId: challenge.id,
      alreadyVerified: true,
    };
  }

  const emailCode = options.emailCode?.trim();
  if (!emailCode) {
    throw new Error("EMAIL_CODE_REQUIRED");
  }

  if (!verifyToken(emailCode, challenge.codeHash)) {
    const nextAttempts = challenge.attempts + 1;
    const shouldExpire = nextAttempts >= LOGIN_EMAIL_CODE_MAX_ATTEMPTS;

    await updateChallengeById(challenge.id, {
      attempts: nextAttempts,
      ...(shouldExpire ? { expiresAt: new Date() } : {}),
    }).catch(() => undefined);

    throw new Error(shouldExpire ? "EMAIL_CODE_EXPIRED" : "EMAIL_CODE_INVALID");
  }

  const verifiedChallenge = await updateChallengeById(challenge.id, {
    verifiedAt: new Date(),
    attempts: 0,
  });

  return {
    challengeId: verifiedChallenge.id,
    alreadyVerified: false,
  };
}

export async function finalizeLoginEmailChallenge(
  userId: string,
  challengeToken: string,
) {
  const token = challengeToken?.trim();
  if (!token) {
    return;
  }

  try {
    await markChallengeConsumed(userId, hashToken(token));
  } catch (error) {
    logger.warn("Failed to finalize login email challenge", {
      userId,
      error,
    });
  }
}
