import "server-only";

import { prisma } from "@/lib/prisma";
import {
  encryptSecretValue,
  isEncryptedSecretValue,
} from "@/lib/secret-encryption";
import { logger } from "@/lib/logger";

export interface MfaSecretMaintenanceResult {
  scannedUsers: number;
  encryptedSecrets: number;
  alreadyEncryptedSecrets: number;
  skippedPlaintextSecrets: number;
  error?: string;
}

export async function encryptPlaintextMfaSecrets(batchSize = 250) {
  let scannedUsers = 0;
  let encryptedSecrets = 0;
  let alreadyEncryptedSecrets = 0;
  let skippedPlaintextSecrets = 0;
  let cursor: string | undefined;
  const canEncrypt = Boolean(process.env.MFA_SECRET_ENCRYPTION_KEY);

  for (;;) {
    const users = await prisma.user.findMany({
      where: {
        twoFactorSecret: { not: null },
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      orderBy: { id: "asc" },
      take: batchSize,
      select: {
        id: true,
        twoFactorSecret: true,
      },
    });

    if (users.length === 0) break;

    for (const user of users) {
      cursor = user.id;
      scannedUsers += 1;

      if (!user.twoFactorSecret) continue;
      if (isEncryptedSecretValue(user.twoFactorSecret)) {
        alreadyEncryptedSecrets += 1;
        continue;
      }

      if (!canEncrypt) {
        skippedPlaintextSecrets += 1;
        continue;
      }

      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorSecret: encryptSecretValue(user.twoFactorSecret),
        },
      });
      encryptedSecrets += 1;
    }

    if (users.length < batchSize) break;
  }

  const result = {
    scannedUsers,
    encryptedSecrets,
    alreadyEncryptedSecrets,
    skippedPlaintextSecrets,
    ...(skippedPlaintextSecrets > 0
      ? {
          error:
            "MFA_SECRET_ENCRYPTION_KEY is required to encrypt plaintext MFA secrets.",
        }
      : {}),
  };

  logger.info("MFA secret maintenance completed", result);
  return result;
}
