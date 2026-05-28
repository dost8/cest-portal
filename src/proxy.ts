import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import { getCorsHeaders, isOriginAllowed } from "@/lib/cors";
import { getRateLimitStatus, type RateLimitResult } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import {
  Permissions,
  ROLE_PERMISSIONS,
  Role,
  ROUTE_PERMISSIONS,
} from "@/config/permissions";

const { auth } = NextAuth(authConfig);

const publicRoutes = new Set([
  "/login",
  "/forgot-password",
  "/maintenance",
  "/tracker/scan",
  "/track",
  "/scan",
]);
const publicRoutePrefixes = ["/track/"];
const JSON_BODY_LIMIT_BYTES = 1 * 1024 * 1024;
const SMALL_JSON_BODY_LIMIT_BYTES = 256 * 1024;
const AUTH_BODY_LIMIT_BYTES = 32 * 1024;
const IMPORT_BODY_LIMIT_BYTES = 8 * 1024 * 1024;
const UPLOAD_BODY_LIMIT_BYTES = 16 * 1024 * 1024;
const ENABLE_CSP_REPORT_ONLY =
  process.env.CSP_REPORT_ONLY === "true" ||
  process.env.ENABLE_CSP_REPORT_ONLY === "true";
const MAX_REQUEST_PATH_LENGTH = 2048;
const SUSPICIOUS_USER_AGENT_PATTERN =
  /\b(?:acunetix|arachni|burp|dirb|dirbuster|ffuf|feroxbuster|gobuster|httprobe|jaeles|masscan|nikto|nmap|nuclei|openvas|sqlmap|whatweb|wpscan|zgrab|zmeu)\b/i;
const SUSPICIOUS_PATH_PATTERNS = [
  /(^|\/)\.(?:env|git|hg|svn|bzr)(?:\/|$)/,
  /(^|\/)(?:wp-admin|wp-content|wp-includes)(?:\/|$)/,
  /(^|\/)(?:wp-login\.php|xmlrpc\.php)$/,
  /(^|\/)(?:adminer|myadmin|mysql|phpmyadmin|pma)(?:\/|$)/,
  /(^|\/)(?:composer\.(?:json|lock)|config\.(?:inc|json|php|ya?ml)|database\.(?:sql|sqlite3?))(?:\/|$)/,
  /(^|\/)(?:vendor\/phpunit|phpunit)(?:\/|$)/,
  /\.(?:7z|asp|aspx|bak|backup|bash|cgi|env|gz|ini|jsp|jspx|log|old|orig|phar|php[0-9]?|phtml|pl|rar|save|sh|sql|swp|tar|tgz|zip)$/i,
];
const nonceCspExcludedRoutes = new Set(["/_not-found", "/icon.png"]);
const JITSI_DOMAIN = (
  process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.jit.si"
)
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "");
const JITSI_ORIGIN = `https://${JITSI_DOMAIN}`;

function isPublicRoute(pathname: string) {
  return (
    publicRoutes.has(pathname) ||
    publicRoutePrefixes.some((route) => pathname.startsWith(route))
  );
}

function isRuntimeControlPage(pathname: string) {
  return pathname === "/login" || pathname === "/maintenance";
}

function isExportApiPath(pathname: string) {
  return (
    pathname.startsWith("/api/export") ||
    pathname === "/api/profile/export" ||
    pathname === "/api/projects/export" ||
    pathname.endsWith("/export") ||
    pathname.includes("/export/")
  );
}

function isCronProtectedApiPath(pathname: string) {
  return (
    pathname === "/api/notifications/check-due" ||
    pathname === "/api/notifications/run" ||
    pathname === "/api/notifications/quarterly-report/check" ||
    pathname.startsWith("/api/cron/")
  );
}

function shouldEnforceNonceCsp(pathname: string) {
  return !pathname.startsWith("/api") && !nonceCspExcludedRoutes.has(pathname);
}

function createCspNonce() {
  return crypto.randomUUID().replace(/-/g, "");
}

function buildNonceContentSecurityPolicy(
  nonce: string,
  options: { reportOnly?: boolean } = {},
) {
  const isDevelopment = process.env.NODE_ENV !== "production";

  if (isDevelopment) {
    return [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "form-action 'self'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "style-src-elem 'self' 'unsafe-inline'",
      "style-src-attr 'unsafe-inline'",
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${JITSI_ORIGIN} https://va.vercel-scripts.com`,
      `script-src-elem 'self' 'unsafe-inline' ${JITSI_ORIGIN} https://va.vercel-scripts.com`,
      "connect-src 'self' https: wss:",
      "media-src 'self' blob: data: https:",
      `frame-src 'self' ${JITSI_ORIGIN}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
    ].join("; ");
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "style-src-elem 'self' 'unsafe-inline'",
    "style-src-attr 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' ${JITSI_ORIGIN} https://va.vercel-scripts.com`,
    `script-src-elem 'self' 'nonce-${nonce}' ${JITSI_ORIGIN} https://va.vercel-scripts.com`,
    "connect-src 'self' https: wss:",
    "media-src 'self' blob: data: https:",
    `frame-src 'self' ${JITSI_ORIGIN}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];

  if (!options.reportOnly) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

function createNextResponseWithSecurityHeaders(req: any) {
  if (!shouldEnforceNonceCsp(req.nextUrl.pathname)) {
    return { response: NextResponse.next() };
  }

  const nonce = createCspNonce();
  const enforcedCsp = buildNonceContentSecurityPolicy(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", enforcedCsp);

  return {
    response: NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    }),
    enforcedCsp,
    cspNonce: nonce,
  };
}

function getClientIp(headers: Headers) {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

function normalizePathForSecurityChecks(pathname: string) {
  try {
    return decodeURIComponent(pathname).toLowerCase();
  } catch {
    return pathname.toLowerCase();
  }
}

function getSuspiciousRequestReason(
  pathname: string,
  requestUrl: string,
  userAgent: string | null,
) {
  const normalizedPath = normalizePathForSecurityChecks(pathname);
  const normalizedUrl = requestUrl.toLowerCase();

  if (pathname.length > MAX_REQUEST_PATH_LENGTH) {
    return "path_too_long";
  }

  if (
    normalizedPath.includes("../") ||
    normalizedPath.includes("..\\") ||
    normalizedUrl.includes("%2e%2e") ||
    normalizedUrl.includes("%252e")
  ) {
    return "path_traversal";
  }

  if (
    SUSPICIOUS_PATH_PATTERNS.some((pattern) => pattern.test(normalizedPath))
  ) {
    return "scanner_path";
  }

  if (userAgent && SUSPICIOUS_USER_AGENT_PATTERN.test(userAgent)) {
    return "scanner_user_agent";
  }

  return null;
}

function hasPermissionForRoute(
  role: string,
  permissions: string[],
  pathname: string,
  permissionsFromRoleProfile = false,
): boolean {
  if (role === "ADMIN") return true;

  const userPermissions =
    permissionsFromRoleProfile || permissions.length > 0
      ? permissions
      : ROLE_PERMISSIONS[role as Role] || [];

  const effectivePath = pathname.startsWith("/api")
    ? pathname.replace("/api", "")
    : pathname;

  const protectedRoutes = Object.keys(ROUTE_PERMISSIONS).sort(
    (a, b) => b.length - a.length,
  );
  const matchingRoute = protectedRoutes.find(
    (route) => effectivePath === route || effectivePath.startsWith(`${route}/`),
  );

  if (!matchingRoute) {
    if (
      effectivePath === "/" ||
      effectivePath === "" ||
      effectivePath.startsWith("/profile")
    ) {
      return true;
    }
    return false;
  }

  return ROUTE_PERMISSIONS[matchingRoute].some((permission) =>
    userPermissions.includes(permission),
  );
}

function getEffectivePermissions(
  role: string,
  permissions: string[],
  permissionsFromRoleProfile = false,
) {
  return permissionsFromRoleProfile || permissions.length > 0
    ? permissions
    : ROLE_PERMISSIONS[role as Role] || [];
}

function requiresPrivilegedMfa(
  role: string,
  permissions: string[],
  permissionsFromRoleProfile = false,
) {
  if (role === "ADMIN") return true;

  const effectivePermissions = getEffectivePermissions(
    role,
    permissions,
    permissionsFromRoleProfile,
  );

  return (
    effectivePermissions.includes(Permissions.SETTINGS_MANAGE) ||
    effectivePermissions.includes(Permissions.USER_MANAGE)
  );
}

function isMfaEnrollmentAllowedPath(pathname: string) {
  if (pathname === "/profile" || pathname.startsWith("/profile/")) return true;
  if (pathname.startsWith("/api/auth")) return true;
  if (pathname === "/api/profile") return true;
  if (pathname.startsWith("/api/profile/heartbeat")) return true;
  if (pathname.startsWith("/api/profile/sessions")) return true;
  return false;
}

function applyResponseHeaders(
  response: NextResponse,
  origin: string | null,
  rateLimitResult?: RateLimitResult,
  options: {
    enforcedCsp?: string;
    cspNonce?: string;
    noStore?: boolean;
  } = {},
) {
  const corsHeaders = getCorsHeaders(origin);
  const cspNonce = options.cspNonce ?? createCspNonce();
  corsHeaders.forEach((value, key) => response.headers.set(key, value));

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-XSS-Protection", "0");
  response.headers.set("X-DNS-Prefetch-Control", "off");
  response.headers.set("X-Download-Options", "noopen");
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Origin-Agent-Cluster", "?1");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set(
    "Permissions-Policy",
    `camera=(self "${JITSI_ORIGIN}"), microphone=(self "${JITSI_ORIGIN}"), geolocation=(self)`,
  );
  if (options.enforcedCsp) {
    response.headers.set("Content-Security-Policy", options.enforcedCsp);
  }
  if (ENABLE_CSP_REPORT_ONLY) {
    response.headers.set(
      "Content-Security-Policy-Report-Only",
      buildNonceContentSecurityPolicy(cspNonce, {
        reportOnly: true,
      }),
    );
  } else {
    response.headers.delete("Content-Security-Policy-Report-Only");
  }

  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  if (rateLimitResult) {
    response.headers.set("X-RateLimit-Limit", String(rateLimitResult.limit));
    response.headers.set(
      "X-RateLimit-Remaining",
      String(rateLimitResult.remaining),
    );
    response.headers.set("X-RateLimit-Reset", String(rateLimitResult.reset));
  }

  if (options.noStore) {
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, max-age=0, must-revalidate",
    );
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
  }

  return response;
}

function getRateLimitPolicy(pathname: string, method: string) {
  if (
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/api/profile/heartbeat")
  ) {
    return null;
  }

  if (pathname === "/api/auth/callback/credentials" && method === "POST") {
    return {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "auth:login",
      message: "Too many sign-in attempts. Please try again later.",
    };
  }

  if (pathname === "/api/auth/reset-password" && method === "POST") {
    return {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "auth:reset-request",
      message: "Too many password reset requests. Please try again later.",
    };
  }

  if (pathname === "/api/auth/reset-password" && method === "PUT") {
    return {
      limit: 10,
      windowMs: 15 * 60 * 1000,
      namespace: "auth:reset-complete",
      message: "Too many password reset attempts. Please try again later.",
    };
  }

  if (pathname === "/api/auth/email-code") {
    return {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "auth:email-challenge",
      message: "Too many verification requests. Please try again later.",
    };
  }

  if (pathname === "/api/auth/reauthenticate" && method === "POST") {
    return {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      namespace: "auth:reauthenticate",
      message: "Too many re-authentication attempts. Please try again later.",
    };
  }

  if (pathname === "/api/setup/migrate") {
    return {
      limit: 2,
      windowMs: 60 * 60 * 1000,
      namespace: "setup-migrate",
      message: "Too many migration attempts. Try again later.",
    };
  }

  if (pathname.startsWith("/api/tracker/log")) {
    if (method === "GET" || method === "HEAD") {
      return {
        limit: 60,
        windowMs: 60 * 1000,
        namespace: "api:tracker-log:read",
        message: "Too many tracker lookups. Please try again shortly.",
      };
    }

    return {
      limit: 20,
      windowMs: 10 * 60 * 1000,
      namespace: "api:tracker-log:update",
      message: "Too many tracker updates. Please wait before trying again.",
    };
  }

  if (isExportApiPath(pathname)) {
    return {
      limit: 15,
      windowMs: 10 * 60 * 1000,
      namespace: "api:export",
      message: "Too many export requests. Please wait before exporting again.",
    };
  }

  if (pathname.endsWith("/import") || pathname.includes("/import/")) {
    return {
      limit: 10,
      windowMs: 10 * 60 * 1000,
      namespace: "api:import",
      message: "Too many import requests. Please wait before importing again.",
    };
  }

  if (pathname === "/api/chat/link-preview") {
    return {
      limit: 10,
      windowMs: 5 * 60 * 1000,
      namespace: "api:link-preview",
      message:
        "Too many link preview requests. Please slow down and try again.",
    };
  }

  if (
    pathname.startsWith("/api/chat") ||
    pathname.startsWith("/api/inspections/analyze-photo")
  ) {
    return {
      limit: 20,
      windowMs: 5 * 60 * 1000,
      namespace: "api:expensive",
      message:
        "Too many requests to this endpoint. Please slow down and try again.",
    };
  }

  if (pathname.startsWith("/api/geo/reverse")) {
    return {
      limit: 60,
      windowMs: 10 * 60 * 1000,
      namespace: "api:geo-reverse",
      message:
        "Too many reverse-geocoding requests. Please wait before trying again.",
    };
  }

  if (!pathname.startsWith("/api")) {
    if (method === "GET" || method === "HEAD") {
      return {
        limit: 240,
        windowMs: 60 * 1000,
        namespace: "page:read",
        message: "Too many page requests. Please try again shortly.",
      };
    }

    if (method === "OPTIONS") {
      return null;
    }

    return {
      limit: 60,
      windowMs: 60 * 1000,
      namespace: "page:write",
      message: "Too many requests. Please try again shortly.",
    };
  }

  if (method === "GET" || method === "HEAD") {
    return {
      limit: 180,
      windowMs: 60 * 1000,
      namespace: "api:read",
      message: "Too many requests. Please try again shortly.",
    };
  }

  return {
    limit: 60,
    windowMs: 60 * 1000,
    namespace: "api:write",
    message: "Too many write requests. Please try again shortly.",
  };
}

function isStateChangingMethod(method: string) {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

function isBlockedHttpMethod(method: string) {
  const normalizedMethod = method.toUpperCase();
  return normalizedMethod === "TRACE" || normalizedMethod === "TRACK";
}

function hasBearerAuthorization(headers: Headers) {
  return (
    headers.get("authorization")?.trim().toLowerCase().startsWith("bearer ") ===
    true
  );
}

function isTrustedNavigationHeader(value: string | null) {
  if (!value) return false;

  try {
    return isOriginAllowed(new URL(value).origin);
  } catch {
    return false;
  }
}

function getUntrustedMutationReason(headers: Headers) {
  if (hasBearerAuthorization(headers)) {
    return null;
  }

  const fetchSite = headers.get("sec-fetch-site")?.toLowerCase() ?? null;
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") {
    return `untrusted_fetch_site:${fetchSite}`;
  }

  const origin = headers.get("origin");
  if (origin) {
    return isOriginAllowed(origin) ? null : "untrusted_origin";
  }

  const referer = headers.get("referer");
  if (referer) {
    return isTrustedNavigationHeader(referer) ? null : "untrusted_referer";
  }

  if (headers.get("x-requested-with")?.toLowerCase() === "xmlhttprequest") {
    return null;
  }

  return fetchSite ? null : "missing_browser_origin_headers";
}

function getApiRequestBodyLimitBytes(
  pathname: string,
  method: string,
  contentType: string | null,
) {
  if (!pathname.startsWith("/api") || !isStateChangingMethod(method))
    return null;

  if (pathname.startsWith("/api/auth")) return AUTH_BODY_LIMIT_BYTES;
  if (pathname.endsWith("/import") || pathname.includes("/import/"))
    return IMPORT_BODY_LIMIT_BYTES;
  if (
    pathname.includes("/upload") ||
    pathname.includes("/avatar") ||
    pathname.includes("/attachments") ||
    pathname === "/api/inspections/analyze-photo" ||
    pathname === "/api/chat/upload"
  ) {
    return UPLOAD_BODY_LIMIT_BYTES;
  }

  if (contentType?.toLowerCase().includes("multipart/form-data")) {
    return UPLOAD_BODY_LIMIT_BYTES;
  }

  if (pathname === "/api/chat" || pathname === "/api/chat/summarize") {
    return SMALL_JSON_BODY_LIMIT_BYTES;
  }

  return JSON_BODY_LIMIT_BYTES;
}

function getContentLengthBytes(headers: Headers) {
  const value = headers.get("content-length");
  if (!value) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

const authenticatedProxy = auth(async (req) => {
  const { pathname } = req.nextUrl;
  const origin = req.headers.get("origin");
  const ip = getClientIp(req.headers);
  const suspiciousRequestReason = getSuspiciousRequestReason(
    pathname,
    req.url,
    req.headers.get("user-agent"),
  );
  const noStoreRuntimePage = isRuntimeControlPage(pathname);
  const noStoreSensitiveApi =
    isExportApiPath(pathname) || pathname.startsWith("/api/tracker/log");

  if (suspiciousRequestReason) {
    logger.warn("Blocked suspicious request", {
      pathname,
      reason: suspiciousRequestReason,
      ip,
    });

    const status = suspiciousRequestReason === "path_too_long" ? 414 : 404;
    const response = pathname.startsWith("/api")
      ? NextResponse.json({ error: "Not found" }, { status })
      : new NextResponse(null, { status });

    return applyResponseHeaders(response, origin, undefined, { noStore: true });
  }

  if (pathname.startsWith("/api")) {
    const untrustedMutationReason = isStateChangingMethod(req.method)
      ? getUntrustedMutationReason(req.headers)
      : null;
    if (untrustedMutationReason) {
      logger.warn("Blocked cross-site state-changing API request", {
        pathname,
        method: req.method,
        origin,
        reason: untrustedMutationReason,
      });

      return applyResponseHeaders(
        NextResponse.json(
          { error: "Cross-site request blocked" },
          { status: 403 },
        ),
        origin,
      );
    }

    const requestBodyLimit = getApiRequestBodyLimitBytes(
      pathname,
      req.method,
      req.headers.get("content-type"),
    );
    const contentLength = getContentLengthBytes(req.headers);
    if (
      requestBodyLimit !== null &&
      contentLength !== null &&
      contentLength > requestBodyLimit
    ) {
      logger.warn("Blocked oversized API request", {
        pathname,
        method: req.method,
        contentLength,
        requestBodyLimit,
      });

      return applyResponseHeaders(
        NextResponse.json(
          { error: "Request body is too large" },
          { status: 413 },
        ),
        origin,
        undefined,
        { noStore: true },
      );
    }

    if (origin && !isOriginAllowed(origin)) {
      logger.warn("Blocked request from disallowed CORS origin", {
        origin,
        pathname,
      });

      return applyResponseHeaders(
        NextResponse.json({ error: "Origin not allowed" }, { status: 403 }),
        origin,
      );
    }

    if (req.method === "OPTIONS") {
      return applyResponseHeaders(
        new NextResponse(null, { status: 204 }),
        origin,
      );
    }
  }

  const rateLimitPolicy = getRateLimitPolicy(pathname, req.method);
  let rateLimitResult: RateLimitResult | undefined;

  if (rateLimitPolicy) {
    const actorId = req.auth?.user?.id
      ? `user:${req.auth.user.id}`
      : `ip:${ip}`;
    rateLimitResult = await getRateLimitStatus(actorId, rateLimitPolicy);

    if (!rateLimitResult.success) {
      return applyResponseHeaders(
        NextResponse.json({ error: rateLimitPolicy.message }, { status: 429 }),
        origin,
        rateLimitResult,
        { noStore: noStoreSensitiveApi },
      );
    }
  }

  if (isPublicRoute(pathname)) {
    const { response, enforcedCsp, cspNonce } =
      createNextResponseWithSecurityHeaders(req);
    return applyResponseHeaders(response, origin, rateLimitResult, {
      enforcedCsp,
      cspNonce,
      noStore: noStoreRuntimePage,
    });
  }

  if (pathname.startsWith("/api/auth")) {
    const { response, enforcedCsp, cspNonce } =
      createNextResponseWithSecurityHeaders(req);
    return applyResponseHeaders(response, origin, rateLimitResult, {
      enforcedCsp,
      cspNonce,
      noStore: noStoreSensitiveApi,
    });
  }

  if (pathname.startsWith("/api/tracker/log")) {
    const { response, enforcedCsp, cspNonce } =
      createNextResponseWithSecurityHeaders(req);
    return applyResponseHeaders(response, origin, rateLimitResult, {
      enforcedCsp,
      cspNonce,
      noStore: noStoreSensitiveApi,
    });
  }

  if (
    isCronProtectedApiPath(pathname) &&
    req.headers.get("authorization")?.trim().startsWith("Bearer ")
  ) {
    const { response, enforcedCsp, cspNonce } =
      createNextResponseWithSecurityHeaders(req);
    return applyResponseHeaders(response, origin, rateLimitResult, {
      enforcedCsp,
      cspNonce,
      noStore: true,
    });
  }

  if (
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/api/profile/heartbeat")
  ) {
    const { response, enforcedCsp, cspNonce } =
      createNextResponseWithSecurityHeaders(req);
    return applyResponseHeaders(response, origin, rateLimitResult, {
      enforcedCsp,
      cspNonce,
      noStore: noStoreSensitiveApi,
    });
  }

  if (!req.auth) {
    if (pathname.startsWith("/api")) {
      return applyResponseHeaders(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
        origin,
        rateLimitResult,
        { noStore: noStoreSensitiveApi },
      );
    }

    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return applyResponseHeaders(
      NextResponse.redirect(loginUrl),
      origin,
      rateLimitResult,
      {
        noStore: true,
      },
    );
  }

  const role = req.auth.user?.role as string;
  const permissions =
    (req.auth.user as { permissions?: string[] } | undefined)?.permissions ||
    [];
  const permissionsFromRoleProfile = Boolean(
    (req.auth.user as { permissionsFromRoleProfile?: boolean } | undefined)
      ?.permissionsFromRoleProfile,
  );
  const twoFactorEnabled = Boolean(
    (req.auth.user as { twoFactorEnabled?: boolean } | undefined)
      ?.twoFactorEnabled,
  );

  if (
    requiresPrivilegedMfa(role, permissions, permissionsFromRoleProfile) &&
    !twoFactorEnabled &&
    !isMfaEnrollmentAllowedPath(pathname)
  ) {
    if (pathname.startsWith("/api")) {
      return applyResponseHeaders(
        NextResponse.json(
          { error: "MFA is required for privileged accounts" },
          { status: 403 },
        ),
        origin,
        rateLimitResult,
        { noStore: noStoreSensitiveApi },
      );
    }

    const mfaUrl = new URL("/profile", req.url);
    mfaUrl.searchParams.set("tab", "security");
    mfaUrl.searchParams.set("mfaRequired", "1");
    return applyResponseHeaders(
      NextResponse.redirect(mfaUrl),
      origin,
      rateLimitResult,
      {
        noStore: true,
      },
    );
  }

  if (
    pathname.startsWith("/api/admin") &&
    !hasPermissionForRoute(
      role,
      permissions,
      "/admin",
      permissionsFromRoleProfile,
    )
  ) {
    return applyResponseHeaders(
      NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      origin,
      rateLimitResult,
      { noStore: noStoreSensitiveApi },
    );
  }

  if (
    pathname.startsWith("/api/users") &&
    !hasPermissionForRoute(
      role,
      permissions,
      "/users",
      permissionsFromRoleProfile,
    )
  ) {
    return applyResponseHeaders(
      NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      origin,
      rateLimitResult,
      { noStore: noStoreSensitiveApi },
    );
  }

  if (
    !hasPermissionForRoute(
      role,
      permissions,
      pathname,
      permissionsFromRoleProfile,
    )
  ) {
    if (pathname.startsWith("/api")) {
      return applyResponseHeaders(
        NextResponse.json({ error: "Forbidden" }, { status: 403 }),
        origin,
        rateLimitResult,
        { noStore: noStoreSensitiveApi },
      );
    }

    return applyResponseHeaders(
      NextResponse.rewrite(new URL("/403", req.url)),
      origin,
      rateLimitResult,
    );
  }

  if (noStoreSensitiveApi) {
    logger.info("Sensitive export requested", {
      userId: req.auth.user?.id,
      pathname,
      method: req.method,
      ip,
    });
  }

  const { response, enforcedCsp, cspNonce } =
    createNextResponseWithSecurityHeaders(req);
  return applyResponseHeaders(response, origin, rateLimitResult, {
    enforcedCsp,
    cspNonce,
    noStore: noStoreSensitiveApi,
  });
});

export default function proxy(req: any, event: any) {
  const { pathname } = req.nextUrl;
  const origin = req.headers.get("origin");
  const ip = getClientIp(req.headers);

  if (isBlockedHttpMethod(req.method)) {
    logger.warn("Blocked unsafe HTTP method", {
      pathname,
      method: req.method,
      ip,
    });

    return applyResponseHeaders(
      new NextResponse(null, { status: 405 }),
      origin,
      undefined,
      { noStore: true },
    );
  }

  const suspiciousRequestReason = getSuspiciousRequestReason(
    pathname,
    req.url,
    req.headers.get("user-agent"),
  );

  if (suspiciousRequestReason) {
    logger.warn("Blocked suspicious request", {
      pathname,
      reason: suspiciousRequestReason,
      ip,
    });

    const status = suspiciousRequestReason === "path_too_long" ? 414 : 404;
    const response = pathname.startsWith("/api")
      ? NextResponse.json({ error: "Not found" }, { status })
      : new NextResponse(null, { status });

    return applyResponseHeaders(response, origin, undefined, { noStore: true });
  }

  return (authenticatedProxy as any)(req, event);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:avif|css|csv|gif|geojson|ico|jpe?g|js|json|map|mp3|mp4|ogg|pdf|png|svg|txt|webmanifest|webm|woff2?|xml)$).*)",
  ],
};
