import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  ApiRouteError,
  handleRouteError,
  parseJsonBody,
} from "@/lib/api-route";
import {
  sanitizeNullableText,
  serializeSanitizedValue,
} from "@/lib/input-sanitize";

const savedViewSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.union([z.string().max(240), z.null()]).optional(),
  filters: z.unknown(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const views = await prisma.savedView.findMany({
      where: { userId: session.user.id },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({ views });
  } catch (error) {
    return handleRouteError(request, error, "saved-view-fetch");
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const body = await parseJsonBody(request, savedViewSchema);
    const name = sanitizeNullableText(body.name, 80);

    if (!name) {
      throw new ApiRouteError("View name is required", { status: 400 });
    }

    const existingView = await prisma.savedView.findFirst({
      where: {
        userId: session.user.id,
        name,
      },
      select: { id: true },
    });

    if (existingView) {
      throw new ApiRouteError("A view with this name already exists", {
        status: 409,
      });
    }

    const view = await prisma.savedView.create({
      data: {
        userId: session.user.id,
        name,
        description: sanitizeNullableText(body.description, 240),
        filters: serializeSanitizedValue(body.filters),
      },
    });

    return NextResponse.json({ view });
  } catch (error) {
    return handleRouteError(request, error, "saved-view-create");
  }
}
