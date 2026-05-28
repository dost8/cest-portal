import { NextRequest, NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { sendOperationalAlert } from "@/lib/alerts";
import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import { getRequestId, logger, serializeError } from "@/lib/logger";

interface ApiRouteErrorOptions {
  status?: number;
  details?: unknown;
  exposeDetails?: boolean;
  alert?: boolean;
}

export class ApiRouteError extends Error {
  status: number;
  details?: unknown;
  exposeDetails: boolean;
  alert: boolean;

  constructor(message: string, options: ApiRouteErrorOptions = {}) {
    super(message);
    this.name = "ApiRouteError";
    this.status = options.status ?? 400;
    this.details = options.details;
    this.exposeDetails = options.exposeDetails ?? this.status < 500;
    this.alert = options.alert ?? this.status >= 500;
  }
}

export async function parseJsonBody<T>(
  request: NextRequest,
  schema: ZodType<T>,
) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    throw new ApiRouteError("Invalid JSON body", { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiRouteError("Validation failed", {
      status: 400,
      details: parsed.error.flatten(),
    });
  }

  return parsed.data;
}

export function parseSearchParams<T>(
  searchParams: URLSearchParams,
  schema: ZodType<T>,
) {
  const plainObject = Object.fromEntries(searchParams.entries());
  const parsed = schema.safeParse(plainObject);

  if (!parsed.success) {
    throw new ApiRouteError("Validation failed", {
      status: 400,
      details: parsed.error.flatten(),
    });
  }

  return parsed.data;
}

export async function handleRouteError(
  request: NextRequest,
  error: unknown,
  operation: string,
) {
  const requestId = getRequestId(request.headers);

  if (error instanceof ApiRouteError) {
    if (error.status !== 401 && error.status !== 403) {
      logger.warn(`${operation} failed`, {
        requestId,
        status: error.status,
        details: error.details,
      });
    }

    if (error.alert) {
      await sendOperationalAlert({
        title: operation,
        message: error.message,
        severity: error.status >= 500 ? "error" : "warning",
        dedupeKey: `${operation}:${error.status}:${JSON.stringify(error.details ?? error.message)}`,
        metadata: {
          method: request.method,
          path: request.nextUrl.pathname,
          requestId,
          status: error.status,
        },
        error: error.details,
      });
    }

    const payload: Record<string, unknown> = {
      error: error.message,
      requestId,
    };

    if (error.exposeDetails && error.details) {
      payload.details = error.details;
    }

    return NextResponse.json(payload, { status: error.status });
  }

  if (error instanceof ZodError) {
    logger.warn(`${operation} failed validation`, {
      requestId,
      details: error.flatten(),
    });

    return NextResponse.json(
      {
        error: "Validation failed",
        details: error.flatten(),
        requestId,
      },
      { status: 400 },
    );
  }

  if (isDatabaseConnectionError(error)) {
    logger.warn(`${operation} temporarily unavailable`, {
      requestId,
      error: getDatabaseErrorLogContext(error),
    });

    return NextResponse.json(
      {
        error: "Database temporarily unavailable. Please try again.",
        requestId,
      },
      { status: 503 },
    );
  }

  logger.error(`${operation} crashed`, {
    requestId,
    error: serializeError(error),
  });

  await sendOperationalAlert({
    title: operation,
    message: "A route handler failed with an unexpected error.",
    severity: "error",
    dedupeKey: `${operation}:${JSON.stringify(serializeError(error))}`,
    metadata: {
      method: request.method,
      path: request.nextUrl.pathname,
      requestId,
    },
    error,
  });

  return NextResponse.json(
    {
      error: "Something went wrong. Please try again.",
      requestId,
    },
    { status: 500 },
  );
}
