import { NextRequest, NextResponse } from "next/server";
import { healthCheck, getConnectionStats } from "@/lib/db-optimizer";
import { dbCache } from "@/lib/db-cache";
import { sendOperationalAlert } from "@/lib/alerts";
import { handleRouteError } from "@/lib/api-route";
import { getBearerToken, timingSafeStringEqual } from "@/lib/cron-security";

function canViewDetailedHealth(request: NextRequest) {
  const configuredSecret = process.env.HEALTH_CHECK_SECRET;
  const providedSecret = getBearerToken(request.headers);

  return Boolean(
    configuredSecret && timingSafeStringEqual(providedSecret, configuredSecret),
  );
}

export async function GET(request: NextRequest) {
  try {
    const [health, connections, cacheStats] = await Promise.all([
      healthCheck(),
      getConnectionStats(),
      Promise.resolve(dbCache.getStats()),
    ]);

    if (!health.healthy) {
      await sendOperationalAlert({
        title: "Database health check failed",
        message: "The health endpoint reported an unhealthy database state.",
        severity: "critical",
        dedupeKey: `health-db:${health.error ?? "unknown"}`,
        metadata: {
          latency: health.latency,
          activeConnections: connections.activeConnections,
        },
        error: health.error,
      });
    }

    const responseBody: Record<string, unknown> = {
      status: health.healthy ? "healthy" : "unhealthy",
      timestamp: new Date().toISOString(),
    };

    if (canViewDetailedHealth(request)) {
      responseBody.database = {
        healthy: health.healthy,
        latency: health.latency,
        error: health.error,
      };
      responseBody.connections = {
        active: connections.activeConnections,
      };
      responseBody.cache = {
        size: cacheStats.size,
        enabled: true,
      };
    }

    return NextResponse.json(responseBody, {
      status: health.healthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleRouteError(request, error, "database-health-check");
  }
}
