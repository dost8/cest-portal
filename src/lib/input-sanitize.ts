import { sanitizeString } from "@/lib/sanitize";

export function sanitizeNullableText(
  value: string | null | undefined,
  maxLength = 255,
) {
  if (value == null) {
    return null;
  }

  const sanitized = sanitizeString(value, maxLength).trim();
  return sanitized || null;
}

export function sanitizeUnknownStrings(
  value: unknown,
  maxLength = 500,
): unknown {
  if (typeof value === "string") {
    return sanitizeString(value, maxLength).trim();
  }

  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeUnknownStrings(entry, maxLength));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        sanitizeUnknownStrings(entry, maxLength),
      ]),
    );
  }

  return value;
}

export function serializeSanitizedValue(value: unknown, maxLength = 500) {
  const sanitized = sanitizeUnknownStrings(value, maxLength);
  return typeof sanitized === "string" ? sanitized : JSON.stringify(sanitized);
}
