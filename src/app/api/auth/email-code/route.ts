import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError, parseJsonBody } from "@/lib/api-route";
import { getUserAgent, getUserIP } from "@/lib/device-info";
import {
  requestLoginEmailChallenge,
  resendLoginEmailChallenge,
} from "@/lib/login-email-verification";

const requestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const resendSchema = z.object({
  challengeToken: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonBody(request, requestSchema);
    const result = await requestLoginEmailChallenge({
      email: body.email,
      password: body.password,
      ipAddress: getUserIP(request),
      userAgent: getUserAgent(request),
      deferDelivery: true,
    });

    return NextResponse.json({
      success: true,
      ...result,
      message: "A verification code has been sent to your email.",
    });
  } catch (error) {
    return handleRouteError(request, error, "request login email code");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await parseJsonBody(request, resendSchema);
    const result = await resendLoginEmailChallenge({
      challengeToken: body.challengeToken,
      ipAddress: getUserIP(request),
      userAgent: getUserAgent(request),
      deferDelivery: true,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(request, error, "resend login email code");
  }
}
