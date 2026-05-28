import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { getMapProjectsData } from "@/lib/map-data";

function mapJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

export async function GET() {
  const session = await auth();
  if (!session) {
    return mapJson({ error: "Unauthorized" }, 401);
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW)) {
    return mapJson({ error: "Forbidden" }, 403);
  }

  const projects = await getMapProjectsData({
    id: session.user.id,
    role: session.user.role as string,
    province: session.user.province ?? undefined,
    email: session.user.email ?? undefined,
  });

  return mapJson({ projects });
}
