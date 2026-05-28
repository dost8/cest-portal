import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserIP } from "@/lib/device-info";

interface RateLimitConfig {
  windowMs: number;
  maxAttempts: number;
  lockoutDurationMs: number;
}

const defaultConfig: RateLimitConfig = {
  windowMs: 15 * 60 * 1000,
  maxAttempts: 5,
  lockoutDurationMs: 15 * 60 * 1000,
};

export class RateLimiter {
  private config: RateLimitConfig;

  constructor(config: Partial<RateLimitConfig> = {}) {
    this.config = { ...defaultConfig, ...config };
  }

  async checkRateLimit(
    identifier: string,
    type: "login" | "password_reset" | "mfa" = "login",
  ): Promise<{
    allowed: boolean;
    remainingAttempts: number;
    resetTime?: Date;
    lockoutTime?: number;
  }> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - this.config.windowMs);

    await prisma.userActivity.deleteMany({
      where: {
        action: `${type.toUpperCase()}_ATTEMPT`,
        createdAt: {
          lt: windowStart,
        },
      },
    });

    // Metadata is stored as JSON text, so match the serialized identifier.
    const recentAttempts = await prisma.userActivity.count({
      where: {
        action: `${type.toUpperCase()}_ATTEMPT`,
        createdAt: {
          gte: windowStart,
        },
        metadata: {
          contains: `"identifier":"${identifier}"`,
        },
      },
    });

    const remainingAttempts = Math.max(
      0,
      this.config.maxAttempts - recentAttempts,
    );

    if (recentAttempts >= this.config.maxAttempts) {
      const lastAttempt = await prisma.userActivity.findFirst({
        where: {
          action: `${type.toUpperCase()}_ATTEMPT`,
          createdAt: {
            gte: windowStart,
          },
          metadata: {
            contains: `"identifier":"${identifier}"`,
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      if (lastAttempt) {
        const lockoutEnd = new Date(
          lastAttempt.createdAt.getTime() + this.config.lockoutDurationMs,
        );
        if (lockoutEnd > now) {
          return {
            allowed: false,
            remainingAttempts: 0,
            resetTime: lockoutEnd,
            lockoutTime: Math.ceil(
              (lockoutEnd.getTime() - now.getTime()) / 1000 / 60,
            ),
          };
        }
      }
    }

    return {
      allowed: remainingAttempts > 0,
      remainingAttempts,
    };
  }

  async recordAttempt(
    identifier: string,
    type: "login" | "password_reset" | "mfa" = "login",
    metadata?: Record<string, any>,
  ): Promise<void> {
    await prisma.userActivity.create({
      data: {
        userId: "anonymous",
        action: `${type.toUpperCase()}_ATTEMPT`,
        resource: "AUTHENTICATION",
        metadata: JSON.stringify({
          identifier,
          ...metadata,
        }),
      },
    });
  }

  async recordSuccess(
    userId: string,
    type: "login" | "password_reset" | "mfa" = "login",
    metadata?: Record<string, any>,
  ): Promise<void> {
    await prisma.userActivity.deleteMany({
      where: {
        action: `${type.toUpperCase()}_ATTEMPT`,
        metadata: {
          contains: `"identifier":"${userId}"`,
        },
      },
    });

    await prisma.userActivity.create({
      data: {
        userId,
        action: `${type.toUpperCase()}_SUCCESS`,
        resource: "AUTHENTICATION",
        metadata: JSON.stringify(metadata),
      },
    });
  }
}

export const loginRateLimiter = new RateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 5,
  lockoutDurationMs: 15 * 60 * 1000,
});

export const passwordResetRateLimiter = new RateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 3,
  lockoutDurationMs: 60 * 60 * 1000,
});

export const mfaRateLimiter = new RateLimiter({
  windowMs: 5 * 60 * 1000,
  maxAttempts: 10,
  lockoutDurationMs: 5 * 60 * 1000,
});

export function withRateLimit(
  rateLimiter: RateLimiter,
  type: "login" | "password_reset" | "mfa" = "login",
) {
  return async (request: NextRequest, next: () => Promise<NextResponse>) => {
    const identifier = getUserIP(request);

    const rateLimitResult = await rateLimiter.checkRateLimit(identifier, type);

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many attempts. Please try again later.",
          resetTime: rateLimitResult.resetTime,
          lockoutTime: rateLimitResult.lockoutTime,
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining":
              rateLimitResult.remainingAttempts.toString(),
            "X-RateLimit-Reset": rateLimitResult.resetTime?.toISOString() || "",
          },
        },
      );
    }

    const response = await next();

    response.headers.set(
      "X-RateLimit-Remaining",
      rateLimitResult.remainingAttempts.toString(),
    );

    return response;
  };
}
