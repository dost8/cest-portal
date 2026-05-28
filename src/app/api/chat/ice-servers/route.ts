import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Metered.ca API Key and Endpoint provided by user
    const apiKey = process.env.METERED_API_KEY;
    const endpoint = "https://chatcest.metered.live/api/v1/turn/credentials";

    if (apiKey) {
      const response = await fetch(`${endpoint}?apiKey=${apiKey}`);
      if (!response.ok) {
        throw new Error(`Metered API error: ${response.statusText}`);
      }
      const iceServers = await response.json();
      return NextResponse.json(iceServers, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    // Fallback to Google's public STUN servers if no API key is provided
    // Note: STUN only works for some networks. TURN is required for most real-world scenarios.
    return NextResponse.json(
      [
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
      ],
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    logger.error("Error fetching ICE servers:", error);
    return NextResponse.json(
      { error: "Failed to fetch ICE servers" },
      { status: 500 },
    );
  }
}
