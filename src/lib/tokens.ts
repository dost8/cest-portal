import crypto from "crypto";

export function generateToken(length: number = 32): string {
  return crypto.randomBytes(length).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function hashScopedToken(scope: string, token: string): string {
  return hashToken(`${scope}:${token}`);
}

export function generateSecureToken(length: number = 64): string {
  return crypto.randomBytes(length).toString("base64url");
}

export function verifyToken(token: string, hashedToken: string): boolean {
  const tokenHash = hashToken(token);
  return crypto.timingSafeEqual(
    Buffer.from(tokenHash),
    Buffer.from(hashedToken),
  );
}
