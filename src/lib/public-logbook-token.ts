import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

const TOKEN_VERSION = "v2";
const LEGACY_TOKEN_VERSION = "v1";
const DEVELOPMENT_TOKEN_SECRET = "cest-portal-local-public-logbook-token";
const DEFAULT_TOKEN_TTL_DAYS = 14;
const MAX_TOKEN_TTL_DAYS = 90;

function getLegacyTokenSecret() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;

  if (secret && secret.length >= 32) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET or NEXTAUTH_SECRET must be set to verify legacy public logbook tokens.",
    );
  }

  return DEVELOPMENT_TOKEN_SECRET;
}

function normalizeDocumentNo(documentNo: string) {
  return documentNo.trim().toUpperCase();
}

function getTokenTtlDays() {
  const parsed = Number.parseInt(
    process.env.PUBLIC_LOGBOOK_UPDATE_TOKEN_TTL_DAYS || "",
    10,
  );
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TOKEN_TTL_DAYS;
  return Math.min(parsed, MAX_TOKEN_TTL_DAYS);
}

function getTokenExpiry(now = new Date()) {
  return new Date(now.getTime() + getTokenTtlDays() * 24 * 60 * 60 * 1000);
}

function hashPublicToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function createLegacyPublicLogbookUpdateToken(documentNo: string) {
  const normalized = normalizeDocumentNo(documentNo);
  const digest = createHmac("sha256", getLegacyTokenSecret())
    .update(`${LEGACY_TOKEN_VERSION}:${normalized}`)
    .digest("base64url");

  return `${LEGACY_TOKEN_VERSION}.${digest}`;
}

function verifyLegacyPublicLogbookUpdateToken(
  documentNo: string,
  token: string | null | undefined,
) {
  if (process.env.ALLOW_LEGACY_PUBLIC_LOGBOOK_TOKENS !== "true" || !token) {
    return false;
  }

  const expected = createLegacyPublicLogbookUpdateToken(documentNo);
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(token);

  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

interface CreatePublicLogbookUpdateTokenOptions {
  createdById?: string | null;
  revokeExisting?: boolean;
}

export async function createPublicLogbookUpdateToken(
  documentNo: string,
  options: CreatePublicLogbookUpdateTokenOptions = {},
) {
  const normalizedDocumentNo = normalizeDocumentNo(documentNo);
  const now = new Date();
  const rawToken = `${TOKEN_VERSION}.${randomBytes(32).toString("base64url")}`;

  if (options.revokeExisting ?? true) {
    await prisma.publicLogbookUpdateToken.updateMany({
      where: {
        documentNo: normalizedDocumentNo,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
      },
    });
  }

  await prisma.publicLogbookUpdateToken.create({
    data: {
      documentNo: normalizedDocumentNo,
      tokenHash: hashPublicToken(rawToken),
      expiresAt: getTokenExpiry(now),
      createdById: options.createdById ?? null,
    },
  });

  return rawToken;
}

export async function verifyPublicLogbookUpdateToken(
  documentNo: string,
  token: string | null | undefined,
) {
  if (!token) return false;

  if (!token.startsWith(`${TOKEN_VERSION}.`)) {
    return verifyLegacyPublicLogbookUpdateToken(documentNo, token);
  }

  const normalizedDocumentNo = normalizeDocumentNo(documentNo);
  const now = new Date();

  try {
    const storedToken = await prisma.publicLogbookUpdateToken.findFirst({
      where: {
        documentNo: normalizedDocumentNo,
        tokenHash: hashPublicToken(token),
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        id: true,
      },
    });

    if (!storedToken) return false;

    await prisma.publicLogbookUpdateToken.update({
      where: { id: storedToken.id },
      data: { lastUsedAt: now },
    });

    return true;
  } catch (error) {
    logger.error("Failed to verify public logbook update token", {
      documentNo: normalizedDocumentNo,
      error,
    });
    return false;
  }
}
