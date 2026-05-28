import "server-only";

import crypto from "crypto";
import { sendOperationalAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity-logger";
import { logger } from "@/lib/logger";
import { getRateLimitStatus } from "@/lib/rate-limit";

type FailedLoginReason =
  | "UNKNOWN_OR_INACTIVE_ACCOUNT"
  | "ACCOUNT_DELETED"
  | "ROLE_BLOCKED"
  | "INVALID_PASSWORD"
  | "INVALID_EMAIL_CODE"
  | "INVALID_MFA";

interface FailedLoginAttempt {
  userId?: string | null;
  email?: string | null;
  role?: string | null;
  reason: FailedLoginReason;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const FAILED_LOGIN_ALERT_WINDOW_MS = 15 * 60 * 1000;
const FAILED_LOGIN_ALERT_THRESHOLD = 8;

function hashIdentifier(value: string) {
  return crypto
    .createHash("sha256")
    .update(value.trim().toLowerCase(), "utf8")
    .digest("hex");
}

function getFailedLoginIdentifiers(
  attempt: FailedLoginAttempt,
  emailHash?: string,
) {
  return [
    attempt.ipAddress ? `ip:${attempt.ipAddress}` : null,
    emailHash ? `email:${emailHash}` : null,
    attempt.userId ? `user:${attempt.userId}` : null,
  ].filter(Boolean) as string[];
}

function isPrivilegedRole(role?: string | null) {
  return role === "ADMIN";
}

function describeFailedLoginReason(reason: FailedLoginReason) {
  switch (reason) {
    case "UNKNOWN_OR_INACTIVE_ACCOUNT":
      return "unknown or inactive account";
    case "ACCOUNT_DELETED":
      return "deleted account";
    case "ROLE_BLOCKED":
      return "blocked role";
    case "INVALID_PASSWORD":
      return "invalid password";
    case "INVALID_EMAIL_CODE":
      return "invalid email verification code";
    case "INVALID_MFA":
      return "invalid authenticator code";
    default:
      return "unknown reason";
  }
}

function getFailedLoginAlertTitle(
  attempt: FailedLoginAttempt,
  thresholdExceeded: boolean,
  privilegedAttempt: boolean,
) {
  const reason = describeFailedLoginReason(attempt.reason);

  if (privilegedAttempt) {
    const roleLabel = attempt.role === "ADMIN" ? "Admin" : "Privileged";
    return `${roleLabel} sign-in failed: ${reason}`;
  }

  return thresholdExceeded
    ? `Repeated sign-in failures: ${reason}`
    : `Sign-in failure: ${reason}`;
}

export async function recordFailedLoginAttempt(attempt: FailedLoginAttempt) {
  const emailHash = attempt.email ? hashIdentifier(attempt.email) : undefined;
  const metadata = {
    reason: attempt.reason,
    emailHash,
    role: attempt.role ?? undefined,
  };

  if (attempt.userId) {
    await logActivity({
      userId: attempt.userId,
      action: "LOGIN_FAILED",
      resource: "auth",
      metadata,
      ipAddress: attempt.ipAddress,
      userAgent: attempt.userAgent,
    });
  }

  logger.warn("Failed sign-in attempt", {
    ...metadata,
    userId: attempt.userId ?? undefined,
    hasIpAddress: Boolean(attempt.ipAddress),
  });

  let thresholdExceeded = false;
  for (const identifier of getFailedLoginIdentifiers(attempt, emailHash)) {
    const result = await getRateLimitStatus(identifier, {
      limit: FAILED_LOGIN_ALERT_THRESHOLD,
      windowMs: FAILED_LOGIN_ALERT_WINDOW_MS,
      namespace: "auth:failed-login-alert",
    });

    if (!result.success) {
      thresholdExceeded = true;
    }
  }

  const privilegedAttempt = isPrivilegedRole(attempt.role);
  if (!thresholdExceeded && !privilegedAttempt) {
    return;
  }

  await sendOperationalAlert({
    title: getFailedLoginAlertTitle(
      attempt,
      thresholdExceeded,
      privilegedAttempt,
    ),
    message: privilegedAttempt
      ? "A privileged account sign-in attempt failed. Review auth logs, MFA activity, and recent session activity."
      : "Failed sign-in attempts crossed the configured detection threshold.",
    severity: "warning",
    dedupeKey: `failed-login:${attempt.userId ?? emailHash ?? attempt.ipAddress ?? "unknown"}`,
    metadata: {
      ...metadata,
      userId: attempt.userId ?? undefined,
      thresholdExceeded,
      privilegedAttempt,
      ipPresent: Boolean(attempt.ipAddress),
    },
  });
}
