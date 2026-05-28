import type { NextAuthConfig } from "next-auth";
import { getAvatarUrl } from "@/lib/avatar-url";
import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import { logger } from "@/lib/logger";
import { getSafeAuthRedirectUrl } from "@/lib/redirect-security";

const REMEMBERED_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const STANDARD_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

function getSessionMaxAgeSeconds(rememberMe: boolean) {
  return rememberMe
    ? REMEMBERED_SESSION_MAX_AGE_SECONDS
    : STANDARD_SESSION_MAX_AGE_SECONDS;
}

function getSessionExpiresAt(rememberMe: boolean) {
  return Date.now() + getSessionMaxAgeSeconds(rememberMe) * 1000;
}

function isSessionExpired(token: { sessionExpiresAt?: unknown }) {
  const expiresAt = Number(token.sessionExpiresAt);
  return Number.isFinite(expiresAt) && expiresAt <= Date.now();
}

export const authConfig = {
  providers: [],
  session: {
    strategy: "jwt",
    maxAge: REMEMBERED_SESSION_MAX_AGE_SECONDS,
  },
  jwt: {
    maxAge: REMEMBERED_SESSION_MAX_AGE_SECONDS,
  },
  pages: {
    signIn: "/login",
  },
  trustHost: true,
  logger: {
    error(error) {
      const authError = error as Error & {
        type?: string;
        cause?: { err?: unknown };
      };
      const cause = authError.cause?.err;

      if (authError.type === "CredentialsSignin") {
        return;
      }

      if (
        authError.type === "JWTSessionError" &&
        isDatabaseConnectionError(cause ?? authError)
      ) {
        logger.warn(
          "Auth session refresh skipped because the database is temporarily unavailable",
          getDatabaseErrorLogContext(cause ?? authError),
        );
        return;
      }

      logger.error(`Auth.js ${authError.type ?? authError.name ?? "error"}`, {
        message: authError.message,
      });
    },
    warn(code) {
      logger.warn(`Auth.js warning: ${code}`);
    },
    debug(message, metadata) {
      logger.debug(`Auth.js ${message}`, metadata);
    },
  },
  callbacks: {
    async redirect({ url, baseUrl }) {
      return getSafeAuthRedirectUrl(url, baseUrl, "/dashboard");
    },
    async jwt({ token, user, trigger, session }) {
      if (!user && isSessionExpired(token)) {
        return null;
      }

      if (user) {
        const rememberMe = Boolean((user as any).rememberMe);
        token.id = (user as any).id!;
        token.name = (user as any).name ?? token.name;
        token.email = (user as any).email ?? token.email;
        token.role = (user as any).role;
        token.province = (user as any).province;
        token.avatar = (user as any).avatar ?? null;
        token.permissions = (user as any).permissions ?? [];
        token.permissionsFromRoleProfile = Boolean(
          (user as any).permissionsFromRoleProfile,
        );
        token.rememberMe = rememberMe;
        token.trackedSessionId = (user as any).trackedSessionId ?? null;
        token.twoFactorEnabled = Boolean((user as any).twoFactorEnabled);
        token.sessionExpiresAt = getSessionExpiresAt(rememberMe);
        token.userRefreshedAt = Date.now();
      }
      if (trigger === "update" && session) {
        if ((session as any).name !== undefined)
          token.name = (session as any).name;
        if ((session as any).email !== undefined)
          token.email = (session as any).email;
        if ((session as any).avatar !== undefined)
          token.avatar = (session as any).avatar;
        if ((session as any).trackedSessionId !== undefined)
          token.trackedSessionId = (session as any).trackedSessionId;
        if ((session as any).twoFactorEnabled !== undefined)
          token.twoFactorEnabled = Boolean((session as any).twoFactorEnabled);
      }
      return token;
    },
    async session({ session, token }) {
      // Exposes user data to client-side session
      if (token) {
        session.user.id = token.id as string;
        session.user.name = (token.name as string) || session.user.name;
        session.user.email = (token.email as string) || session.user.email;
        session.user.role = token.role as string;
        session.user.province = token.province as string | null;
        session.user.avatar = getAvatarUrl(
          session.user.id,
          token.avatar as string | null | undefined,
        );
        session.user.permissions = (token.permissions as string[]) ?? [];
        session.user.permissionsFromRoleProfile = Boolean(
          token.permissionsFromRoleProfile,
        );
        session.user.rememberMe = Boolean(token.rememberMe);
        session.user.trackedSessionId = token.trackedSessionId as
          | string
          | null
          | undefined;
        session.user.twoFactorEnabled = Boolean(token.twoFactorEnabled);
        if (typeof token.sessionExpiresAt === "number") {
          (session as any).expires = new Date(
            token.sessionExpiresAt,
          ).toISOString();
        }
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
