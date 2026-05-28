import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity, extractRequestInfo } from "@/lib/activity-logger";
import { resolveActiveAppSession } from "@/lib/session-auth";
import {
  ApiRouteError,
  handleRouteError,
  parseJsonBody,
} from "@/lib/api-route";
import { withAvatarUrl } from "@/lib/avatar-url";
import { calculatePasswordStrength } from "@/lib/password-strength";
import {
  sanitizeEmail,
  sanitizeString,
  validatePhoneNumber,
} from "@/lib/sanitize";

const profileUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email("Invalid email address").optional(),
  mobile: z.string().max(32).optional().nullable(),
  department: z.string().max(120).optional().nullable(),
  position: z.string().max(120).optional().nullable(),
  location: z.string().max(160).optional().nullable(),
  bio: z.string().max(500).optional().nullable(),
  linkedIn: z.union([z.string().url(), z.literal(""), z.null()]).optional(),
  theme: z.enum(["system", "light", "dark"]).optional(),
  language: z.string().max(20).optional(),
  preferences: z.string().max(5000).optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

async function requireActiveSession(request: NextRequest) {
  const session = await auth();
  if (!session) {
    throw new ApiRouteError("Unauthorized", { status: 401 });
  }

  const activeSession = await resolveActiveAppSession(request, session);
  if (!activeSession) {
    throw new ApiRouteError("Session revoked or expired", { status: 401 });
  }

  return session;
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireActiveSession(req);

    const user = await prisma.user.findUnique({
      where: { id: session.user.id, deleted: false },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        province: true,
        mobile: true,
        avatar: true,
        department: true,
        position: true,
        location: true,
        bio: true,
        linkedIn: true,
        theme: true,
        language: true,
        notifications: true,
        twoFactorEnabled: true,
        loginCount: true,
        lastLogin: true,
        emailVerified: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new ApiRouteError("User not found", { status: 404 });
    }

    return NextResponse.json(withAvatarUrl(user));
  } catch (error) {
    return handleRouteError(req, error, "profile-fetch");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireActiveSession(req);
    const body = await parseJsonBody(req, profileUpdateSchema);

    const updateData: Record<string, unknown> = {};

    if (body.name !== undefined) {
      updateData.name = sanitizeString(body.name, 100).trim();
    }

    if (body.email !== undefined) {
      const normalizedEmail = sanitizeEmail(body.email);
      if (!normalizedEmail) {
        throw new ApiRouteError("A valid email is required", { status: 400 });
      }

      const existingUser = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          deleted: false,
          NOT: { id: session.user.id },
        },
        select: { id: true },
      });

      if (existingUser) {
        throw new ApiRouteError("Email is already in use", { status: 409 });
      }

      updateData.email = normalizedEmail;
      updateData.emailVerified = false;
    }

    if (body.mobile !== undefined) {
      const normalizedMobile = body.mobile
        ? sanitizeString(body.mobile, 32).trim()
        : null;
      if (
        normalizedMobile &&
        !validatePhoneNumber(normalizedMobile.replace(/-/g, ""))
      ) {
        throw new ApiRouteError(
          "Mobile number must be a valid Philippine mobile number",
          {
            status: 400,
          },
        );
      }
      updateData.mobile = normalizedMobile;
    }

    if (body.department !== undefined) {
      updateData.department = body.department
        ? sanitizeString(body.department, 120).trim()
        : null;
    }

    if (body.position !== undefined) {
      updateData.position = body.position
        ? sanitizeString(body.position, 120).trim()
        : null;
    }

    if (body.location !== undefined) {
      updateData.location = body.location
        ? sanitizeString(body.location, 160).trim()
        : null;
    }

    if (body.bio !== undefined) {
      updateData.bio = body.bio ? sanitizeString(body.bio, 500).trim() : null;
    }

    if (body.linkedIn !== undefined) {
      updateData.linkedIn = body.linkedIn ? body.linkedIn.trim() : null;
    }

    if (body.theme !== undefined) updateData.theme = body.theme;
    if (body.language !== undefined)
      updateData.language = sanitizeString(body.language, 20).trim();

    if (body.preferences !== undefined) {
      try {
        JSON.parse(body.preferences);
      } catch {
        throw new ApiRouteError("Preferences must be valid JSON", {
          status: 400,
        });
      }

      updateData.notifications = body.preferences;
    }

    if (body.newPassword) {
      if (!body.currentPassword) {
        throw new ApiRouteError(
          "Current password is required to set a new password",
          {
            status: 400,
          },
        );
      }

      const strength = calculatePasswordStrength(body.newPassword);
      if (strength.score < 3) {
        throw new ApiRouteError(
          "Password is too weak. Please choose a stronger password.",
          {
            status: 400,
            details: { feedback: strength.feedback },
          },
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
      });
      if (!user) {
        throw new ApiRouteError("User not found", { status: 404 });
      }

      const isValid = await bcrypt.compare(body.currentPassword, user.password);
      if (!isValid) {
        throw new ApiRouteError("Current password is incorrect", {
          status: 400,
        });
      }

      updateData.password = await bcrypt.hash(body.newPassword, 12);
    }

    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData as never,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        province: true,
        mobile: true,
        avatar: true,
        department: true,
        position: true,
        location: true,
        bio: true,
        linkedIn: true,
        theme: true,
        language: true,
        notifications: true,
        twoFactorEnabled: true,
        loginCount: true,
        lastLogin: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const { ipAddress, userAgent } = extractRequestInfo(req);
    const changedFields = Object.keys(updateData).filter(
      (key) => key !== "password",
    );
    await logActivity({
      userId: session.user.id,
      action: updateData.password ? "Changed password" : "Updated profile",
      resource: "profile",
      metadata: { fields: changedFields },
      ipAddress,
      userAgent,
    });

    return NextResponse.json(withAvatarUrl(user));
  } catch (error) {
    return handleRouteError(req, error, "profile-update");
  }
}
