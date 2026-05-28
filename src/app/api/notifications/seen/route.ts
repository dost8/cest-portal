import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  getUserNotificationBellSeenAt,
  setUserNotificationBellSeenAt,
} from "@/lib/notification-seen-state";

export async function GET() {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const seenAt = await getUserNotificationBellSeenAt(session.user.id);
  return NextResponse.json({ seenAt });
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_NOTIFICATIONS_VIEW)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const seenAt =
    typeof body.seenAt === "string" ? body.seenAt : new Date().toISOString();
  const parsedSeenAt = new Date(seenAt);

  if (Number.isNaN(parsedSeenAt.getTime())) {
    return NextResponse.json(
      { message: "Invalid seenAt value" },
      { status: 400 },
    );
  }

  const savedSeenAt = await setUserNotificationBellSeenAt(
    session.user.id,
    parsedSeenAt.toISOString(),
  );

  return NextResponse.json({ seenAt: savedSeenAt });
}
