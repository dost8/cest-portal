import { NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { processProjectNotifications } from "@/lib/project-notification-runner";
import { noStoreMutationJson } from "@/lib/mutation-security";
import { validateCronBearerSecret } from "@/lib/cron-security";

async function runNotificationJob(req: NextRequest) {
  if (!(await validateCronBearerSecret(req))) {
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = req.headers.get("x-forwarded-for") || "cron";
  const isAllowed = await checkRateLimit(ip, 10, 60000);
  if (!isAllowed) {
    return noStoreMutationJson({ error: "Too many requests" }, { status: 429 });
  }

  const result = await processProjectNotifications();

  return noStoreMutationJson({
    message: `Processed ${result.processedProjects} projects, created ${result.createdNotifications} notifications`,
    count: result.createdNotifications,
    sent: result.sent,
    failed: result.failed,
  });
}

export async function POST(req: NextRequest) {
  return runNotificationJob(req);
}

export async function GET(req: NextRequest) {
  return runNotificationJob(req);
}
