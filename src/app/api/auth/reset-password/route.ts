import { NextRequest } from "next/server";
import { z } from "zod";
import {
  completePasswordReset,
  requestPasswordReset,
} from "@/lib/password-reset";
import { sanitizeEmail } from "@/lib/sanitize";
import { getUserIP, getUserAgent } from "@/lib/device-info";
import { handleRouteError, parseJsonBody } from "@/lib/api-route";
import { noStoreMutationJson } from "@/lib/mutation-security";

const requestSchema = z.object({
  email: z
    .string()
    .min(1)
    .transform((value) => sanitizeEmail(value)),
});

const completionSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonBody(request, requestSchema);
    const result = await requestPasswordReset({
      email: body.email,
      ipAddress: getUserIP(request),
      userAgent: getUserAgent(request),
      deferDelivery: true,
    });

    return noStoreMutationJson(result);
  } catch (error) {
    return handleRouteError(request, error, "password-reset-request");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await parseJsonBody(request, completionSchema);
    const result = await completePasswordReset({
      token: body.token,
      newPassword: body.newPassword,
      ipAddress: getUserIP(request),
      userAgent: getUserAgent(request),
    });

    return noStoreMutationJson(result);
  } catch (error) {
    return handleRouteError(request, error, "password-reset-complete");
  }
}
