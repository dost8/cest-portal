import { getAppBaseUrl } from "@/lib/app-url";

const DEFAULT_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "X-Requested-With",
  "X-Request-Id",
];

const DEFAULT_ALLOWED_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
];

function normalizeOrigin(origin: string) {
  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins() {
  const configuredOrigins =
    process.env.CORS_ALLOWED_ORIGINS?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
      .map((origin) => normalizeOrigin(origin))
      .filter((origin): origin is string => Boolean(origin)) ?? [];

  const appOrigin = normalizeOrigin(getAppBaseUrl());
  const devOrigins =
    process.env.NODE_ENV === "development"
      ? ["http://localhost:3000", "http://127.0.0.1:3000"]
      : [];

  return Array.from(
    new Set([appOrigin, ...configuredOrigins, ...devOrigins].filter(Boolean)),
  );
}

export function isOriginAllowed(origin: string | null) {
  if (!origin) {
    return true;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) {
    return false;
  }

  return getAllowedOrigins().includes(normalizedOrigin);
}

export function getCorsHeaders(origin: string | null) {
  const headers = new Headers();
  headers.set("Vary", "Origin");

  if (!origin || !isOriginAllowed(origin)) {
    return headers;
  }

  headers.set("Access-Control-Allow-Origin", normalizeOrigin(origin) as string);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set(
    "Access-Control-Allow-Methods",
    DEFAULT_ALLOWED_METHODS.join(", "),
  );
  headers.set(
    "Access-Control-Allow-Headers",
    DEFAULT_ALLOWED_HEADERS.join(", "),
  );
  headers.set("Access-Control-Max-Age", "600");

  return headers;
}
