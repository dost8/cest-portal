import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

// DELETE /api/tracker/log/[id] — Delete a specific tracking log entry (admin only)
export async function DELETE(
  _req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400 });
  }

  const log = await prisma.cestTrackingLog.findUnique({ where: { id } });
  if (!log) {
    return NextResponse.json(
      { message: "Log entry not found" },
      { status: 404 },
    );
  }

  await prisma.cestTrackingLog.delete({ where: { id } });

  return NextResponse.json({ message: "Log entry deleted" });
}
