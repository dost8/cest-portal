import { prisma } from "@/lib/prisma";
import { invalidateProjectCache } from "@/lib/db-cache";
import { invalidateReportCaches } from "@/lib/cache";

const AUTO_STATUS_INTERVAL_MS = 5 * 60 * 1000;

let nextAutoStatusCheckAt = 0;
let autoStatusRun: Promise<void> | null = null;

export async function autoUpdateProjectStatuses() {
  const now = Date.now();

  if (nextAutoStatusCheckAt > now) {
    return;
  }

  if (autoStatusRun) {
    return autoStatusRun;
  }

  const run = (async () => {
    const currentTime = new Date();
    const overdueProject = await prisma.project.findFirst({
      where: {
        projectEnd: { lt: currentTime },
        status: "ONGOING",
        deleted: false,
        isDraft: false,
      },
      select: { id: true },
    });

    if (!overdueProject) {
      nextAutoStatusCheckAt = Date.now() + AUTO_STATUS_INTERVAL_MS;
      return;
    }

    const updated = await prisma.project.updateMany({
      where: {
        projectEnd: { lt: currentTime },
        status: "ONGOING",
        deleted: false,
        isDraft: false,
      },
      data: {
        status: "COMPLETED",
      },
    });

    if (updated.count > 0) {
      invalidateProjectCache();
      invalidateReportCaches();
    }

    nextAutoStatusCheckAt = Date.now() + AUTO_STATUS_INTERVAL_MS;
  })().catch((error) => {
    nextAutoStatusCheckAt = 0;
    throw error;
  });

  autoStatusRun = run.finally(() => {
    autoStatusRun = null;
  });

  return autoStatusRun;
}
