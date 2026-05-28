import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { logger } from "@/lib/logger";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function buildDatabaseUrl(): string {
  return process.env.DATABASE_URL || "";
}

function getPositiveInteger(
  value: string | undefined,
  fallback: number,
): number {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getPoolConfig(databaseUrl: string) {
  return {
    connectionString: databaseUrl,
    max: getPositiveInteger(process.env.DATABASE_POOL_MAX, 5),
    connectionTimeoutMillis: getPositiveInteger(
      process.env.DATABASE_CONNECTION_TIMEOUT_MS,
      15_000,
    ),
    idleTimeoutMillis: getPositiveInteger(
      process.env.DATABASE_IDLE_TIMEOUT_MS,
      30_000,
    ),
    maxLifetimeSeconds: getPositiveInteger(
      process.env.DATABASE_MAX_LIFETIME_SECONDS,
      600,
    ),
  };
}

function createPrismaClient(): PrismaClient {
  const databaseUrl = buildDatabaseUrl();
  const adapter = new PrismaPg(getPoolConfig(databaseUrl));
  const shouldLogPrismaErrors =
    process.env.NODE_ENV !== "development" ||
    process.env.PRISMA_LOG_ERRORS === "true";

  return new PrismaClient({
    adapter,
    log: shouldLogPrismaErrors ? ["error", "warn"] : ["warn"],
    transactionOptions: {
      maxWait: 10000,
      timeout: 30000,
    },
  });
}

// Export singleton instance
export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Prevents multiple instances during hot reloading
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

let isConnected = false;

// Helper to verify DB connection availability
export async function ensureConnection(): Promise<void> {
  if (isConnected) return;
  try {
    await prisma.$connect();
    isConnected = true;
    logger.info("Prisma connection established");
  } catch (err) {
    logger.error("Failed to connect to database", { error: err });
    isConnected = false;
  }
}
