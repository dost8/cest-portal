import { NextRequest } from "next/server";
import { validateCronBearerSecret } from "@/lib/cron-security";
import { noStoreMutationJson } from "@/lib/mutation-security";
import { runSessionMaintenance } from "@/lib/session-maintenance";
import { encryptPlaintextMfaSecrets } from "@/lib/mfa-secret-maintenance";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

async function runSecurityMaintenance(req: NextRequest) {
  if (!(await validateCronBearerSecret(req))) {
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [sessions, mfaSecrets] = await Promise.all([
      runSessionMaintenance(),
      encryptPlaintextMfaSecrets(),
    ]);

    return noStoreMutationJson({
      message: "Security maintenance completed",
      sessions,
      mfaSecrets,
    });
  } catch (error) {
    logger.error("Security maintenance job failed:", error);
    return noStoreMutationJson(
      { message: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  return runSecurityMaintenance(req);
}

export async function POST(req: NextRequest) {
  return runSecurityMaintenance(req);
}
