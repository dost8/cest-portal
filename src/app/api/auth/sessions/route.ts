import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateToken, hashToken } from "@/lib/tokens";
import { getUserIP, getUserAgent } from "@/lib/device-info";
import {
  ApiRouteError,
  handleRouteError,
  parseJsonBody,
} from "@/lib/api-route";

const createSessionSchema = z.object({
  rememberMe: z.boolean().optional().default(false),
});

const deleteSessionSchema = z.object({
  sessionId: z.string().min(1).optional(),
  allSessions: z.boolean().optional().default(false),
});

const MAX_SESSION_LIST_ROWS = 25;

export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const body = await parseJsonBody(request, createSessionSchema);
    const userId = session.user.id;
    const ipAddress = getUserIP(request);
    const userAgent = getUserAgent(request);

    const sessionToken = generateToken();
    const hashedToken = hashToken(sessionToken);
    const expiresAt = body.rememberMe
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);

    if (!body.rememberMe) {
      await prisma.userSession.updateMany({
        where: {
          userId,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    }

    const userSession = await prisma.userSession.create({
      data: {
        userId,
        token: hashedToken,
        ipAddress,
        userAgent,
        expiresAt,
        isActive: true,
      },
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        loginCount: { increment: 1 },
        lastLogin: new Date(),
      },
    });

    await prisma.userActivity.create({
      data: {
        userId,
        action: "LOGIN",
        resource: "SESSION",
        resourceId: userSession.id,
        metadata: JSON.stringify({
          ipAddress,
          userAgent,
          rememberMe: body.rememberMe,
        }),
        ipAddress,
        userAgent,
      },
    });

    const response = NextResponse.json({
      success: true,
      sessionId: userSession.id,
      expiresAt: expiresAt.toISOString(),
    });

    response.cookies.set("session-token", sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      expires: expiresAt,
      path: "/",
    });

    return response;
  } catch (error) {
    return handleRouteError(request, error, "session-create");
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const userSessions = await prisma.userSession.findMany({
      where: {
        userId: session.user.id,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastSeen: "desc" },
      take: MAX_SESSION_LIST_ROWS,
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        isActive: true,
        createdAt: true,
        expiresAt: true,
        lastSeen: true,
      },
    });

    return NextResponse.json({ sessions: userSessions });
  } catch (error) {
    return handleRouteError(request, error, "session-fetch");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      throw new ApiRouteError("Unauthorized", { status: 401 });
    }

    const body = await parseJsonBody(request, deleteSessionSchema);
    const userId = session.user.id;

    if (!body.allSessions && !body.sessionId) {
      throw new ApiRouteError("Either sessionId or allSessions is required", {
        status: 400,
      });
    }

    if (body.allSessions) {
      await prisma.userSession.updateMany({
        where: {
          userId,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });

      await prisma.userActivity.create({
        data: {
          userId,
          action: "LOGOUT_ALL",
          resource: "SESSION",
          metadata: JSON.stringify({
            reason: "User initiated logout from all sessions",
          }),
        },
      });

      return NextResponse.json({ success: true });
    }

    const updateResult = await prisma.userSession.updateMany({
      where: {
        id: body.sessionId,
        userId,
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    if (updateResult.count === 0) {
      throw new ApiRouteError("Session not found", { status: 404 });
    }

    await prisma.userActivity.create({
      data: {
        userId,
        action: "LOGOUT",
        resource: "SESSION",
        resourceId: body.sessionId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleRouteError(request, error, "session-delete");
  }
}
