/**
 * Login Activity Tracking API
 *
 * POST: Called by the client after successful sign-in.
 * - Creates a user session record
 * - Logs the login activity in the database
 * - Captures IP address and user agent
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  logActivity,
  trackSession,
  extractRequestInfo,
} from "@/lib/activity-logger";

/**
 * POST /api/auth/track-login
 * Called by the client immediately after a successful sign-in.
 * Creates a UserSession record and logs a "Logged in" activity.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { ipAddress, userAgent } = extractRequestInfo(req);

  // Run tracking in parallel
  const [sessionId] = await Promise.all([
    trackSession({
      userId: session.user.id,
      ipAddress,
      userAgent,
      rememberMe: Boolean(session.user.rememberMe),
      createIfMissing: true,
    }),
    logActivity({
      userId: session.user.id,
      action: "Logged in",
      resource: "auth",
      metadata: { method: "credentials" },
      ipAddress,
      userAgent,
    }),
  ]);

  return NextResponse.json({ tracked: true, sessionId });
}
