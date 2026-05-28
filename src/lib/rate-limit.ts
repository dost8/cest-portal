import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { logger } from "@/lib/logger";
import { getSystemSettingValues } from "@/lib/system-settings";

let redisCache: { key: string; redis: Redis | null } | null = null;

// Cache for Upstash limiters to avoid recreating them
const limiters = new Map<string, Ratelimit>();
const ratelimitEphemeralCache = new Map<string, number>();

// In-memory fallback
const ipCache = new Map<string, number[]>();
const MAX_CACHE_SIZE = 10000; // Prevent memory leak
const DEFAULT_REDIS_RATE_LIMIT_NAMESPACES = new Set([
  "auth:login",
  "auth:email-challenge",
  "auth:failed-login-alert",
  "auth:mfa-disable",
  "auth:mfa-setup",
  "auth:mfa-verify",
  "auth:reauthenticate",
  "auth:reset-request",
  "auth:reset-complete",
  "api:import",
  "api:read",
  "api:write",
  "api:link-preview",
  "chat:ai",
  "email-test",
  "email-test-status",
  "inspection-photo-analysis",
  "login-email:request:ip",
  "login-email:request:user",
  "login-email:resend:ip",
  "password-reset:request:ip",
  "password-reset:request:user",
  "page:read",
  "page:write",
  "setup-migrate",
]);

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

interface RateLimitOptions {
  limit?: number;
  windowMs?: number;
  namespace?: string;
}

function normalizeOptions(options: RateLimitOptions = {}) {
  return {
    limit: options.limit ?? 10,
    windowMs: options.windowMs ?? 60000,
    namespace: options.namespace ?? "global",
  };
}

function parseBooleanSetting(value: string | undefined, fallback = false) {
  if (!value) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parseRedisNamespaceSetting(value: string | undefined) {
  if (!value) return DEFAULT_REDIS_RATE_LIMIT_NAMESPACES;

  const normalized = value.trim().toLowerCase();
  if (normalized === "all" || normalized === "*") return "all" as const;
  if (["none", "false", "off", "0"].includes(normalized))
    return new Set<string>();

  return new Set(
    value
      .split(/[,\n;]/)
      .map((entry) => entry.trim())
      .filter(Boolean),
  );
}

async function getRateLimitRuntimeSettings() {
  const settings = await getSystemSettingValues([
    "UPSTASH_RATE_LIMIT_REDIS_NAMESPACES",
    "UPSTASH_RATE_LIMIT_ANALYTICS",
  ]);

  return {
    redisNamespaces: parseRedisNamespaceSetting(
      settings.UPSTASH_RATE_LIMIT_REDIS_NAMESPACES,
    ),
    analytics: parseBooleanSetting(
      settings.UPSTASH_RATE_LIMIT_ANALYTICS,
      false,
    ),
  };
}

function shouldUseRedisForNamespace(
  namespace: string,
  redisNamespaces: Set<string> | "all",
) {
  return redisNamespaces === "all" || redisNamespaces.has(namespace);
}

async function getRedisClient(): Promise<Redis | null> {
  let redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? "";
  let redisToken = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

  if (!redisUrl || !redisToken) {
    const settings = await getSystemSettingValues([
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
    ]);
    redisUrl = settings.UPSTASH_REDIS_REST_URL;
    redisToken = settings.UPSTASH_REDIS_REST_TOKEN;
  }

  const isRedisConfigured =
    /^https?:\/\//.test(redisUrl) &&
    !!redisToken &&
    !redisUrl.includes("example.upstash.io") &&
    !redisToken.startsWith("your-");
  const cacheKey = isRedisConfigured
    ? `${redisUrl}:${redisToken.slice(-8)}`
    : "unset";

  if (redisCache?.key === cacheKey) {
    return redisCache.redis;
  }

  limiters.clear();
  redisCache = {
    key: cacheKey,
    redis: isRedisConfigured
      ? new Redis({
          url: redisUrl,
          token: redisToken,
        })
      : null,
  };

  return redisCache.redis;
}

export async function getRateLimitStatus(
  identifier: string,
  options: RateLimitOptions = {},
): Promise<RateLimitResult> {
  const { limit, windowMs, namespace } = normalizeOptions(options);
  const scopedIdentifier = `${namespace}:${identifier}`;
  const runtimeSettings = await getRateLimitRuntimeSettings();
  const redis = shouldUseRedisForNamespace(
    namespace,
    runtimeSettings.redisNamespaces,
  )
    ? await getRedisClient()
    : null;

  if (redis) {
    const key = `${namespace}:${limit}-${windowMs}:${runtimeSettings.analytics ? "analytics" : "standard"}`;
    if (!limiters.has(key)) {
      // Upstash expects windows like "10 s".
      const seconds = Math.ceil(windowMs / 1000);
      limiters.set(
        key,
        new Ratelimit({
          redis: redis,
          limiter: Ratelimit.slidingWindow(limit, `${seconds} s` as any),
          analytics: runtimeSettings.analytics,
          ephemeralCache: ratelimitEphemeralCache,
          prefix: `@upstash/ratelimit/${namespace}/${limit}-${seconds}s`,
        }),
      );
    }
    const limiter = limiters.get(key)!;

    try {
      const result = await limiter.limit(scopedIdentifier);
      return {
        success: result.success,
        limit: result.limit ?? limit,
        remaining: result.remaining ?? 0,
        reset: result.reset ?? Date.now() + windowMs,
      };
    } catch (error) {
      logger.error("Rate limit error", { namespace, error });
      return checkInMemory(scopedIdentifier, limit, windowMs);
    }
  } else {
    return checkInMemory(scopedIdentifier, limit, windowMs);
  }
}

export async function checkRateLimit(
  identifier: string,
  limit: number = 10,
  windowMs: number = 60000,
  namespace: string = "global",
): Promise<boolean> {
  const result = await getRateLimitStatus(identifier, {
    limit,
    windowMs,
    namespace,
  });
  return result.success;
}

function checkInMemory(
  identifier: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  // Prune before the memory cache grows too far.
  if (ipCache.size > MAX_CACHE_SIZE) {
    const now = Date.now();
    // Delete expired entries
    for (const [key, timestamps] of ipCache.entries()) {
      const valid = timestamps.filter((ts) => ts > now - windowMs);
      if (valid.length === 0) {
        ipCache.delete(key);
      } else {
        ipCache.set(key, valid);
      }
    }
    // If still too big, clear half of it (simple heuristic)
    if (ipCache.size > MAX_CACHE_SIZE) {
      ipCache.clear();
    }
  }

  const now = Date.now();
  const windowStart = now - windowMs;

  const timestamps = ipCache.get(identifier) || [];
  const validTimestamps = timestamps.filter((ts) => ts > windowStart);
  const reset =
    validTimestamps.length > 0 ? validTimestamps[0] + windowMs : now + windowMs;

  if (validTimestamps.length >= limit) {
    return {
      success: false,
      limit,
      remaining: 0,
      reset,
    };
  }

  validTimestamps.push(now);
  ipCache.set(identifier, validTimestamps);
  return {
    success: true,
    limit,
    remaining: Math.max(0, limit - validTimestamps.length),
    reset,
  };
}

// Deprecated: kept for reference or legacy code that hasn't migrated yet
// Note: This is synchronous and only uses in-memory storage.
export function rateLimitSync(
  ip: string,
  limit: number = 10,
  windowMs: number = 60000,
): boolean {
  return checkInMemory(ip, limit, windowMs).success;
}
