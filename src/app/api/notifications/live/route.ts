import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { logger } from "@/lib/logger";

// Track active SSE connections to prevent abuse
let activeConnections = 0;
const MAX_CONNECTIONS = 50;
const POLL_INTERVAL_MS = 15 * 1000;
const HEARTBEAT_INTERVAL_MS = 30 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return new Response("Unauthorized", { status: 401 });

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    return new Response("Forbidden", { status: 403 });
  }

  // Enforce connection limit
  if (activeConnections >= MAX_CONNECTIONS) {
    return new Response("Too many connections", { status: 429 });
  }

  activeConnections++;

  // Track the last seen notification timestamp to avoid duplicates
  let lastSeenAt = new Date();
  const projectVisibilityFilter = getProjectVisibilityFilter({
    id: session.user.id,
    role: session.user.role as any,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
  } as any);

  const encoder = new TextEncoder();
  let cleanupStream: ((closeController?: boolean) => void) | null = null;
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let pollTimeout: ReturnType<typeof setTimeout> | null = null;
      let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

      const cleanup = (closeController = true) => {
        if (closed) return;
        closed = true;
        cleanupStream = null;

        if (pollTimeout) {
          clearTimeout(pollTimeout);
          pollTimeout = null;
        }

        if (heartbeatInterval) {
          clearInterval(heartbeatInterval);
          heartbeatInterval = null;
        }

        req.signal.removeEventListener("abort", onAbort);
        activeConnections = Math.max(0, activeConnections - 1);

        if (closeController) {
          try {
            controller.close();
          } catch {
            // The stream may already be closed by the client disconnect.
          }
        }
      };
      cleanupStream = cleanup;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;

        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup(false);
        }
      };

      const poll = async () => {
        if (closed) return;

        try {
          const newNotifications = await prisma.notificationLog.findMany({
            where: {
              NOT: { status: "deleted" },
              ...(Object.keys(projectVisibilityFilter).length > 0
                ? { project: projectVisibilityFilter }
                : {}),
              sentAt: {
                gt: lastSeenAt,
              },
            },
            select: {
              id: true,
              projectId: true,
              triggerType: true,
              channel: true,
              recipient: true,
              sentAt: true,
              status: true,
              errorMsg: true,
              retriedAt: true,
              retryCount: true,
              project: {
                select: { cestCode: true, title: true, province: true },
              },
            },
            orderBy: { sentAt: "desc" },
            take: 10,
          });

          if (closed) return;

          if (newNotifications.length > 0) {
            lastSeenAt = newNotifications[0].sentAt;
            safeEnqueue(
              `data: ${JSON.stringify({ type: "notifications", data: newNotifications })}\n\n`,
            );
          }
        } catch (error) {
          if (!closed) {
            logger.error("Error polling for notifications:", error);
          }
        } finally {
          if (!closed) {
            pollTimeout = setTimeout(() => {
              void poll();
            }, POLL_INTERVAL_MS);
          }
        }
      };

      const onAbort = () => cleanup();

      // Send initial connection message as a SSE comment (:) so it never
      // fires the client's onmessage handler and can't produce ghost rows.
      safeEnqueue(": connected\n\n");

      pollTimeout = setTimeout(() => {
        void poll();
      }, POLL_INTERVAL_MS);

      heartbeatInterval = setInterval(() => {
        safeEnqueue(": heartbeat\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      req.signal.addEventListener("abort", onAbort, { once: true });

      if (req.signal.aborted) {
        cleanup();
      }
    },
    cancel() {
      cleanupStream?.(false);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
