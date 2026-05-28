import "dotenv/config";

const CRON_JOBS = [
  {
    name: "notifications",
    path: "/api/notifications/run",
  },
  {
    name: "quarterly-report-check",
    path: "/api/notifications/quarterly-report/check",
  },
  {
    name: "security-maintenance",
    path: "/api/cron/security-maintenance",
  },
] as const;

function getBaseUrl() {
  const value =
    process.env.CRON_BASE_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL;

  if (!value?.trim()) {
    throw new Error(
      "Set CRON_BASE_URL, NEXT_PUBLIC_BASE_URL, AUTH_URL, or NEXTAUTH_URL.",
    );
  }

  return value.replace(/\/+$/, "");
}

async function invokeCronJob(baseUrl: string, secret: string, path: string) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
    },
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(
      `${path} failed with ${response.status}: ${body || response.statusText}`,
    );
  }

  return body;
}

async function main() {
  const baseUrl = getBaseUrl();
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    throw new Error("CRON_SECRET is required.");
  }

  const selectedNames = process.argv.slice(2);
  const jobs = selectedNames.length
    ? CRON_JOBS.filter(
        (job) => selectedNames.includes(job.name) || selectedNames.includes(job.path),
      )
    : CRON_JOBS;

  if (!jobs.length) {
    throw new Error(`No cron jobs matched: ${selectedNames.join(", ")}`);
  }

  for (const job of jobs) {
    const body = await invokeCronJob(baseUrl, secret, job.path);
    console.log(`${job.name}: ok${body ? ` - ${body}` : ""}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
