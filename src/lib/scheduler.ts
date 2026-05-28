import { getAppBaseUrlAsync } from "@/lib/app-url-runtime";
import { logger } from "@/lib/logger";
import { getSystemSettingValue } from "@/lib/system-settings";

export async function runDailyNotificationCheck() {
  try {
    logger.info("Running daily notification check...");
    const cronSecret = await getSystemSettingValue("CRON_SECRET");

    if (!cronSecret) {
      throw new Error("CRON_SECRET is required to run the notification check.");
    }

    const response = await fetch(
      `${await getAppBaseUrlAsync()}/api/notifications/check-due`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cronSecret}`,
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error("Failed to check notifications");
    }

    const result = await response.json();
    logger.info("Notification check completed:", result);

    return result;
  } catch (error) {
    logger.error("Scheduler error:", error);
    throw error;
  }
}

export async function runQuarterlyReportNotificationCheck() {
  try {
    logger.info("Running quarterly report notification check...");
    const cronSecret = await getSystemSettingValue("CRON_SECRET");

    if (!cronSecret) {
      throw new Error(
        "CRON_SECRET is required to run the quarterly report notification check.",
      );
    }

    const response = await fetch(
      `${await getAppBaseUrlAsync()}/api/notifications/quarterly-report/check`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cronSecret}`,
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error("Failed to check quarterly report notifications");
    }

    const result = await response.json();
    logger.info("Quarterly report notification check completed:", result);

    return result;
  } catch (error) {
    logger.error("Quarterly report scheduler error:", error);
    throw error;
  }
}

export async function runAllDailyChecks() {
  try {
    logger.info("Running all daily checks...");

    const [notificationResult, quarterlyReportResult] =
      await Promise.allSettled([
        runDailyNotificationCheck(),
        runQuarterlyReportNotificationCheck(),
      ]);

    return {
      notifications:
        notificationResult.status === "fulfilled"
          ? notificationResult.value
          : { error: notificationResult.reason },
      quarterlyReports:
        quarterlyReportResult.status === "fulfilled"
          ? quarterlyReportResult.value
          : { error: quarterlyReportResult.reason },
    };
  } catch (error) {
    logger.error("Daily checks error:", error);
    throw error;
  }
}

export const scheduleNotifications = () => {
  // Configure this from an external cron runner.
  logger.info("Notification scheduler configured");
};
