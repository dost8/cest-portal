import "server-only";

import crypto from "crypto";

const ENCRYPTION_PREFIX = "enc:v1:";
const AES_GCM_IV_BYTES = 12;
const AES_GCM_TAG_BYTES = 16;
const PLACEHOLDER_PATTERN =
  /generate|your-|change-me|placeholder|secret-key-here/i;
const MIN_SECRET_LENGTH = 32;

function isUsableSecret(value: string) {
  return value.length >= MIN_SECRET_LENGTH && !PLACEHOLDER_PATTERN.test(value);
}

function getSecretEncryptionMaterial() {
  const dedicatedSecret = process.env.MFA_SECRET_ENCRYPTION_KEY;
  if (dedicatedSecret) {
    if (!isUsableSecret(dedicatedSecret)) {
      throw new Error(
        "MFA_SECRET_ENCRYPTION_KEY must be a non-placeholder secret with at least 32 characters.",
      );
    }

    return dedicatedSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "MFA_SECRET_ENCRYPTION_KEY is required to encrypt MFA secrets in production.",
    );
  }

  const keyMaterial =
    process.env.SYSTEM_SETTINGS_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;

  if (!keyMaterial) {
    return "development-only-mfa-secret-encryption-key";
  }

  return keyMaterial;
}

function getEncryptionKey() {
  return crypto
    .createHash("sha256")
    .update(getSecretEncryptionMaterial(), "utf8")
    .digest();
}

export function isEncryptedSecretValue(value: string | null | undefined) {
  return Boolean(value?.startsWith(ENCRYPTION_PREFIX));
}

export function encryptSecretValue(value: string) {
  const iv = crypto.randomBytes(AES_GCM_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv, {
    authTagLength: AES_GCM_TAG_BYTES,
  });
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    ENCRYPTION_PREFIX.slice(0, -1),
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptSecretValue(value: string | null | undefined) {
  if (!value) return "";
  if (!isEncryptedSecretValue(value)) return value;

  const [, version, ivValue, tagValue, encryptedValue] = value.split(":");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) {
    throw new Error("Unsupported encrypted secret format");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivValue, "base64url"),
    { authTagLength: AES_GCM_TAG_BYTES },
  );
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
