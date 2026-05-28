import { logger } from "@/lib/logger";
import { processProjectNotifications } from "@/lib/project-notification-runner";
import { noStoreMutationJson } from "@/lib/mutation-security";
import { validateCronBearerSecret } from "@/lib/cron-security";

export async function GET(req: Request) {
  if (!(await validateCronBearerSecret(req))) {
    return new Response("Unauthorized", {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const result = await processProjectNotifications();

    return noStoreMutationJson({
      message: "Notifications processed",
      processed: result.processedProjects,
      created: result.createdNotifications,
      sent: result.sent,
      failed: result.failed,
    });
  } catch (error) {
    logger.error("Cron notification job failed:", error);
    return noStoreMutationJson(
      { message: "Internal Server Error" },
      { status: 500 },
    );
  }
}
