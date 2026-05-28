import { NextResponse } from "next/server";

export function successResponse(data: any, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function errorResponse(message: string, status = 400, errors?: any) {
  return NextResponse.json(
    { success: false, error: message, details: errors },
    { status },
  );
}

export function unauthorizedResponse(message = "Unauthorized") {
  return errorResponse(message, 401);
}

export function forbiddenResponse(message = "Forbidden") {
  return errorResponse(message, 403);
}

export function notFoundResponse(message = "Resource not found") {
  return errorResponse(message, 404);
}

export function cachedJsonResponse(
  data: any,
  options?: { cache?: "short" | "medium" | "long" | "no-store" },
) {
  const response = NextResponse.json(data);

  if (options?.cache) {
    let cacheValue = "no-store";
    switch (options.cache) {
      case "short":
        cacheValue = "public, s-maxage=60, stale-while-revalidate=30";
        break;
      case "medium":
        cacheValue = "public, s-maxage=300, stale-while-revalidate=60";
        break;
      case "long":
        cacheValue = "public, s-maxage=3600, stale-while-revalidate=300";
        break;
      case "no-store":
      default:
        cacheValue = "no-store";
    }
    response.headers.set("Cache-Control", cacheValue);
  }

  return response;
}

export function mutationResponse(data: any, status = 200) {
  return successResponse(data, status);
}
