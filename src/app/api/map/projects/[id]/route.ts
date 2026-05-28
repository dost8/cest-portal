import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { getMapProjectDetail } from "@/lib/map-data";
import { sanitizeId } from "@/lib/sanitize";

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

export async function GET(
  _req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) {
    return mapJson({ error: "Unauthorized" }, 401);
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW)) {
    return mapJson({ error: "Forbidden" }, 403);
  }

  const { id: rawId } = await props.params;
  const id = sanitizeId(rawId);
  if (!id) {
    return mapJson({ error: "Invalid project id" }, 400);
  }

  const project = await getMapProjectDetail(
    {
      id: session.user.id,
      role: session.user.role as string,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    id,
  );

  if (!project) {
    return mapJson({ error: "Project not found" }, 404);
  }

  return mapJson({ project });
}
