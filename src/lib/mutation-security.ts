import { NextRequest, NextResponse } from "next/server";
import type { Session } from "next-auth";
import { extractRequestInfo, logActivity } from "@/lib/activity-logger";
import { hasRecentActiveAppSession } from "@/lib/session-auth";

type MutationSession = Session & {
  user: Session["user"] & {
    id: string;
    email?: string | null;
    role?: string | null;
    rememberMe?: boolean;
    trackedSessionId?: string | null;
  };
};

function normalizeHeaders(headers?: HeadersInit) {
  const normalized: Record<string, string> = {};
  if (!headers) return normalized;

  new Headers(headers).forEach((value, key) => {
    normalized[key] = value;
  });

  return normalized;
}

export function noStoreMutationJson(payload: unknown, init?: ResponseInit) {
  return NextResponse.json(payload, {
    ...init,
    headers: {
      ...normalizeHeaders(init?.headers),
      "Cache-Control": "no-store",
    },
  });
}

export async function requireRecentMutationSession(
  req: NextRequest,
  session: MutationSession,
  message = "Please re-authenticate before making this change.",
) {
  if (await hasRecentActiveAppSession(req, session)) return null;

  return noStoreMutationJson(
    { error: message, message, requiresReauthentication: true },
    { status: 403 },
  );
}

export async function logSensitiveMutation(
  req: NextRequest,
  session: MutationSession,
  action: string,
  resource: string,
  resourceId?: string | null,
  metadata: Record<string, unknown> = {},
) {
  const { ipAddress, userAgent } = extractRequestInfo(req);
  await logActivity({
    userId: session.user.id,
    action,
    resource,
    resourceId: resourceId ?? undefined,
    metadata: {
      role: session.user.role ?? null,
      email: session.user.email ?? null,
      ...metadata,
    },
    ipAddress,
    userAgent,
  });
}
