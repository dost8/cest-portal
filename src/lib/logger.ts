type LogLevel = "debug" | "info" | "warn" | "error";

type LogContext = unknown;

const MAX_LOG_STRING_LENGTH = 2000;
const MAX_LOG_DEPTH = 5;
const MAX_LOG_ARRAY_ITEMS = 50;
const MAX_LOG_OBJECT_KEYS = 50;
const REDACTED_VALUE = "[REDACTED]";
const TRUNCATED_VALUE = "[TRUNCATED]";
const MAX_DEPTH_VALUE = "[MAX_DEPTH]";

const SENSITIVE_LOG_KEY_PATTERN =
  /(?:password|passwd|pwd|token|secret|authorization|cookie|set-cookie|api[-_]?key|session|mfa|totp|otp|pin|credential|private)/i;
const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

function sanitizeLogString(value: string): string {
  const sanitized = value
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "?");

  if (sanitized.length <= MAX_LOG_STRING_LENGTH) {
    return sanitized;
  }

  return `${sanitized.slice(0, MAX_LOG_STRING_LENGTH)}...${TRUNCATED_VALUE}`;
}

function serializeValue(value: unknown, key?: string, depth = 0): unknown {
  if (key && SENSITIVE_LOG_KEY_PATTERN.test(key)) {
    return REDACTED_VALUE;
  }

  if (typeof value === "string") {
    return sanitizeLogString(value);
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (depth >= MAX_LOG_DEPTH) {
    return MAX_DEPTH_VALUE;
  }

  if (value instanceof Error) {
    return {
      name: sanitizeLogString(value.name),
      message: sanitizeLogString(value.message),
      stack: value.stack ? sanitizeLogString(value.stack) : undefined,
    };
  }

  if (Array.isArray(value)) {
    const items = value
      .slice(0, MAX_LOG_ARRAY_ITEMS)
      .map((item) => serializeValue(item, undefined, depth + 1));

    if (value.length > MAX_LOG_ARRAY_ITEMS) {
      items.push(TRUNCATED_VALUE);
    }

    return items;
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value).slice(0, MAX_LOG_OBJECT_KEYS);
    const serialized: Record<string, unknown> = Object.fromEntries(
      entries.map(([itemKey, item]) => [
        sanitizeLogString(itemKey),
        serializeValue(item, itemKey, depth + 1),
      ]),
    );

    if (Object.keys(value).length > MAX_LOG_OBJECT_KEYS) {
      serialized.__truncatedKeys = TRUNCATED_VALUE;
    }

    return serialized;
  }

  return value;
}

function resolveLogPayload(message: unknown, context?: LogContext) {
  if (typeof message === "string") {
    return {
      message,
      context,
    };
  }

  return {
    message: "Log entry",
    context: context ?? message,
  };
}

function emit(level: LogLevel, message: unknown, context?: LogContext) {
  const payloadSource = resolveLogPayload(message, context);
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    app: "cest-portal",
    message: sanitizeLogString(payloadSource.message),
    ...(payloadSource.context !== undefined
      ? { context: serializeValue(payloadSource.context) }
      : {}),
  };

  if (process.env.NODE_ENV === "production") {
    const line = JSON.stringify(payload);
    if (level === "error") {
      console.error(line);
      return;
    }
    if (level === "warn") {
      console.warn(line);
      return;
    }
    console.log(line);
    return;
  }

  const method =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : console.log;

  if (context) {
    method(
      `[${level}] ${sanitizeLogString(payloadSource.message)}`,
      serializeValue(payloadSource.context),
    );
    return;
  }

  method(`[${level}] ${sanitizeLogString(payloadSource.message)}`);
}

export function getRequestId(headers?: Headers): string {
  const requestId = headers?.get("x-request-id")?.trim();
  return requestId && SAFE_REQUEST_ID_PATTERN.test(requestId)
    ? requestId
    : crypto.randomUUID();
}

export function serializeError(error: unknown) {
  return serializeValue(error);
}

export const logger = {
  debug(message: unknown, context?: LogContext) {
    emit("debug", message, context);
  },
  info(message: unknown, context?: LogContext) {
    emit("info", message, context);
  },
  warn(message: unknown, context?: LogContext) {
    emit("warn", message, context);
  },
  error(message: unknown, context?: LogContext) {
    emit("error", message, context);
  },
};
