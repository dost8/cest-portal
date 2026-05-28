import NextAuth, { CredentialsSignin } from "next-auth";
import "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { verifyTOTP } from "@/lib/totp";
import { authConfig } from "@/lib/auth.config";
import { extractHeadersInfo, trackSession } from "@/lib/activity-logger";
import { recordFailedLoginAttempt } from "@/lib/auth-security";
import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import { logger } from "@/lib/logger";
import { Permissions } from "@/config/permissions";
import {
  decryptSecretValue,
  encryptSecretValue,
  isEncryptedSecretValue,
} from "@/lib/secret-encryption";
import { getAuthRuntimeSettings } from "@/lib/system-settings";
import {
  consumeLoginEmailCode,
  finalizeLoginEmailChallenge,
} from "@/lib/login-email-verification";

// Type extensions for session and JWT
declare module "next-auth" {
  interface User {
    role: string;
    province: string | null;
    avatar?: string | null;
    permissions?: string[];
    permissionsFromRoleProfile?: boolean;
    rememberMe?: boolean;
    trackedSessionId?: string | null;
    twoFactorEnabled?: boolean;
  }
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
      province: string | null;
      avatar?: string | null;
      permissions: string[];
      permissionsFromRoleProfile?: boolean;
      rememberMe?: boolean;
      trackedSessionId?: string | null;
      twoFactorEnabled?: boolean;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    province?: string | null;
    avatar?: string | null;
    permissions?: string[];
    permissionsFromRoleProfile?: boolean;
    rememberMe?: boolean;
    trackedSessionId?: string | null;
    twoFactorEnabled?: boolean;
    sessionExpiresAt?: number;
    sessionInvalid?: "ACCOUNT_INACTIVE" | "ACCOUNT_DELETED" | "SESSION_REVOKED";
    userRefreshedAt?: number;
  }
}

const SESSION_USER_REFRESH_INTERVAL_MS = 60 * 1000;

const AUTH_FLOW_ERROR_CODES = new Set([
  "EMAIL_CODE_REQUIRED",
  "EMAIL_CODE_INVALID",
  "EMAIL_CODE_EXPIRED",
  "MFA_REQUIRED",
  "MFA_INVALID",
  "MAINTENANCE_MODE",
]);

class AuthFlowCredentialsError extends CredentialsSignin {
  code: string;

  constructor(code: string) {
    super();
    this.code = code;
  }
}

function throwAuthFlowError(code: string): never {
  throw new AuthFlowCredentialsError(code);
}

function getAuthFlowErrorCode(error: unknown) {
  if (!(error instanceof Error)) {
    return null;
  }

  return AUTH_FLOW_ERROR_CODES.has(error.message) ? error.message : null;
}

function clearInvalidSessionToken(
  token: import("next-auth/jwt").JWT,
  reason: import("next-auth/jwt").JWT["sessionInvalid"] = "ACCOUNT_INACTIVE",
) {
  token.sessionInvalid = reason;
  delete token.id;
  delete token.role;
  delete token.province;
  delete token.avatar;
  delete token.permissions;
  delete token.permissionsFromRoleProfile;
  delete token.trackedSessionId;
  delete token.twoFactorEnabled;
}

async function isTrackedSessionActive(token: import("next-auth/jwt").JWT) {
  if (!token.id || !token.trackedSessionId) return true;

  const trackedSession = await prisma.userSession.findFirst({
    where: {
      id: token.trackedSessionId,
      userId: token.id as string,
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });

  return Boolean(trackedSession);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        emailCode: { label: "Email Code", type: "text" },
        challengeToken: { label: "Challenge Token", type: "text" },
        mfaCode: { label: "MFA Code", type: "text" },
        rememberMe: { label: "Remember Me", type: "text" },
      },
      async authorize(credentials, _request) {
        if (!credentials?.email || !credentials.password) return null;
        const rememberMe = String(credentials.rememberMe) === "true";
        const challengeToken = (
          credentials.challengeToken as string | undefined
        )?.trim();
        const emailCode = (credentials.emailCode as string | undefined)?.trim();
        const requiresPasswordCheck = !challengeToken;
        const attemptedEmail = credentials.email as string;
        const { loginPinEnabled, maintenanceModeEnabled } =
          await getAuthRuntimeSettings();
        const requestInfo = extractHeadersInfo(_request.headers);

        // Fetches user with role, permissions, and security settings
        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string },
          select: {
            id: true,
            name: true,
            email: true,
            password: requiresPasswordCheck,
            role: true,
            province: true,
            avatar: true,
            active: true,
            deleted: true,
            twoFactorEnabled: true,
            twoFactorSecret: true,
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
            // Fallback for direct role assignment if userRole is missing
            // This happens for legacy users or during migration
          },
        });

        if (!user || !user.active || user.deleted) {
          await recordFailedLoginAttempt({
            userId: user?.id,
            email: attemptedEmail,
            role: user?.role,
            reason: user?.deleted
              ? "ACCOUNT_DELETED"
              : "UNKNOWN_OR_INACTIVE_ACCOUNT",
            ipAddress: requestInfo.ipAddress,
            userAgent: requestInfo.userAgent,
          });
          return null;
        }
        if (user.role === "PROJECT_LEADER") {
          logger.warn("Blocked Project Leader portal sign-in", {
            userId: user.id,
          });
          await recordFailedLoginAttempt({
            userId: user.id,
            email: user.email,
            role: user.role,
            reason: "ROLE_BLOCKED",
            ipAddress: requestInfo.ipAddress,
            userAgent: requestInfo.userAgent,
          });
          return null;
        }

        const permissions =
          user.userRole?.permissions.map((p) => p.permission.action) ?? [];
        const canBypassMaintenance =
          user.role === "ADMIN" ||
          permissions.includes(Permissions.SETTINGS_MANAGE);

        if (requiresPasswordCheck) {
          // Direct credential submissions still need a password check.
          const isValid = await bcrypt.compare(
            credentials.password as string,
            user.password as string,
          );

          if (!isValid) {
            await recordFailedLoginAttempt({
              userId: user.id,
              email: user.email,
              role: user.role,
              reason: "INVALID_PASSWORD",
              ipAddress: requestInfo.ipAddress,
              userAgent: requestInfo.userAgent,
            });
            return null;
          }
        }

        if (maintenanceModeEnabled && !canBypassMaintenance) {
          throwAuthFlowError("MAINTENANCE_MODE");
        }

        if (loginPinEnabled) {
          try {
            await consumeLoginEmailCode({
              userId: user.id,
              challengeToken: challengeToken ?? "",
              emailCode,
            });
          } catch (error) {
            await recordFailedLoginAttempt({
              userId: user.id,
              email: user.email,
              role: user.role,
              reason: "INVALID_EMAIL_CODE",
              ipAddress: requestInfo.ipAddress,
              userAgent: requestInfo.userAgent,
            });
            const code = getAuthFlowErrorCode(error);
            if (code) {
              throwAuthFlowError(code);
            }
            throw error;
          }
        }

        // Validates Time-based One-Time Password if enabled
        if (user.twoFactorEnabled && user.twoFactorSecret) {
          const mfaCode = (credentials.mfaCode as string | undefined)?.trim();
          if (!mfaCode) {
            throwAuthFlowError("MFA_REQUIRED");
          }
          const mfaSecret = decryptSecretValue(user.twoFactorSecret);
          const isValidMfa = verifyTOTP(mfaSecret, mfaCode);
          if (!isValidMfa) {
            await recordFailedLoginAttempt({
              userId: user.id,
              email: user.email,
              role: user.role,
              reason: "INVALID_MFA",
              ipAddress: requestInfo.ipAddress,
              userAgent: requestInfo.userAgent,
            });
            throwAuthFlowError("MFA_INVALID");
          }

          if (!isEncryptedSecretValue(user.twoFactorSecret)) {
            prisma.user
              .update({
                where: { id: user.id },
                data: { twoFactorSecret: encryptSecretValue(mfaSecret) },
              })
              .catch((error) => {
                logger.error("Failed to migrate plaintext MFA secret", {
                  userId: user.id,
                  error,
                });
              });
          }
        }

        if (loginPinEnabled && challengeToken) {
          await finalizeLoginEmailChallenge(user.id, challengeToken);
        }

        // Updates login timestamp and count asynchronously - fire and forget
        prisma.user
          .update({
            where: { id: user.id },
            data: { lastLogin: new Date(), loginCount: { increment: 1 } },
          })
          .catch(() => {});

        // Extract permissions
        // If user has a userRole (new system), use its permissions
        // If not, fallback to legacy role based static permissions
        let effectivePermissions = permissions;
        const permissionsFromRoleProfile = Boolean(user.userRole);

        if (!permissionsFromRoleProfile) {
          effectivePermissions = [];
        }

        const trackedSessionId = await trackSession({
          userId: user.id,
          ipAddress: requestInfo.ipAddress,
          userAgent: requestInfo.userAgent,
          rememberMe,
          createIfMissing: true,
          reauthenticated: true,
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          province: user.province,
          avatar: user.avatar ?? null,
          permissions: effectivePermissions,
          permissionsFromRoleProfile,
          rememberMe,
          trackedSessionId,
          twoFactorEnabled: user.twoFactorEnabled,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt(args) {
      const baseToken = await authConfig.callbacks?.jwt?.(args as any);
      if (baseToken === null) {
        return null;
      }

      const token = baseToken ?? args.token;

      if (args.user || !token.id) {
        return token;
      }

      if (token.id) {
        if (token.role === "PROJECT_LEADER") {
          clearInvalidSessionToken(token);
          return token;
        }

        try {
          if (!(await isTrackedSessionActive(token))) {
            clearInvalidSessionToken(token, "SESSION_REVOKED");
            return token;
          }
        } catch (error) {
          if (isDatabaseConnectionError(error)) {
            logger.warn(
              "Skipped tracked session validation because the database is temporarily unavailable",
              getDatabaseErrorLogContext(error),
            );
          } else {
            throw error;
          }
        }

        const lastUserRefresh = Number(token.userRefreshedAt ?? 0);
        if (
          Number.isFinite(lastUserRefresh) &&
          Date.now() - lastUserRefresh < SESSION_USER_REFRESH_INTERVAL_MS
        ) {
          return token;
        }

        let dbUser: {
          active: boolean;
          deleted: boolean;
          role: string;
          province: string | null;
          avatar: string | null;
          twoFactorEnabled: boolean;
          userRole: {
            permissions: { permission: { action: string } }[];
          } | null;
        } | null = null;

        try {
          dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: {
              active: true,
              deleted: true,
              role: true,
              province: true,
              avatar: true,
              twoFactorEnabled: true,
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
        } catch (error) {
          if (isDatabaseConnectionError(error)) {
            logger.warn(
              "Skipped auth token refresh because the database is temporarily unavailable",
              getDatabaseErrorLogContext(error),
            );
            token.userRefreshedAt = Date.now();
            return token;
          }

          throw error;
        }

        if (
          !dbUser ||
          !dbUser.active ||
          dbUser.deleted ||
          dbUser.role === "PROJECT_LEADER"
        ) {
          clearInvalidSessionToken(
            token,
            dbUser?.deleted ? "ACCOUNT_DELETED" : "ACCOUNT_INACTIVE",
          );
          return token;
        }

        token.role = dbUser.role;
        token.province = dbUser.province;
        token.avatar = dbUser.avatar ?? null;
        token.permissions =
          dbUser.userRole?.permissions.map((p) => p.permission.action) ?? [];
        token.permissionsFromRoleProfile = Boolean(dbUser.userRole);
        token.twoFactorEnabled = dbUser.twoFactorEnabled;
        token.userRefreshedAt = Date.now();
        delete token.sessionInvalid;
      }

      return token;
    },
    async session(args) {
      if ((args.token as any).sessionInvalid || !args.token.id) {
        return null as any;
      }

      return authConfig.callbacks?.session
        ? authConfig.callbacks.session(args as any)
        : args.session;
    },
  },
});
