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

const updateSavedViewSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.union([z.string().max(240), z.null()]).optional(),
  filters: z.unknown().optional(),
  isDefault: z.boolean().optional(),
});

async function requireOwnedView(userId: string, viewId: string) {
  const view = await prisma.savedView.findFirst({
    where: {
      id: viewId,
      userId,
    },
  });

  if (!view) {
    throw new ApiRouteError("View not found or access denied", { status: 404 });
  }

  return view;
}

export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;

  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    await requireOwnedView(session.user.id, params.id);

    await prisma.savedView.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ message: "View deleted successfully" });
  } catch (error) {
    return handleRouteError(request, error, "saved-view-delete");
  }
}

export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;

  try {
    const session = await auth();
    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const existingView = await requireOwnedView(session.user.id, params.id);
    const body = await parseJsonBody(request, updateSavedViewSchema);

    const updateData: {
      name?: string;
      description?: string | null;
      filters?: string;
      isDefault?: boolean;
    } = {};

    if (body.name !== undefined) {
      const name = sanitizeNullableText(body.name, 80);
      if (!name) {
        throw new ApiRouteError("View name is required", { status: 400 });
      }

      if (name !== existingView.name) {
        const duplicateView = await prisma.savedView.findFirst({
          where: {
            userId: session.user.id,
            name,
            id: { not: params.id },
          },
          select: { id: true },
        });

        if (duplicateView) {
          throw new ApiRouteError("A view with this name already exists", {
            status: 409,
          });
        }
      }

      updateData.name = name;
    }

    if (body.description !== undefined) {
      updateData.description = sanitizeNullableText(body.description, 240);
    }

    if (body.filters !== undefined) {
      updateData.filters = serializeSanitizedValue(body.filters);
    }

    if (body.isDefault !== undefined) {
      updateData.isDefault = body.isDefault;
    }

    const updatedView = await prisma.savedView.update({
      where: { id: params.id },
      data: updateData,
    });

    return NextResponse.json({ view: updatedView });
  } catch (error) {
    return handleRouteError(request, error, "saved-view-update");
  }
}
