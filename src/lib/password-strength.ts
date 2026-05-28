import { PasswordStrengthData } from "@/lib/types";

export function calculatePasswordStrength(
  password: string,
): PasswordStrengthData {
  const feedback: string[] = [];
  let score = 0;

  const hasLowerCase = /[a-z]/.test(password);
  const hasUpperCase = /[A-Z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(
    password,
  );
  const length = password.length;

  if (!hasLowerCase) feedback.push("Add lowercase letters");
  if (!hasUpperCase) feedback.push("Add uppercase letters");
  if (!hasNumbers) feedback.push("Add numbers");
  if (!hasSpecialChars) feedback.push("Add special characters");
  if (length < 8) feedback.push("Use at least 8 characters");
  if (length < 12)
    feedback.push("Consider using 12+ characters for better security");

  if (hasLowerCase) score += 1;
  if (hasUpperCase) score += 1;
  if (hasNumbers) score += 1;
  if (hasSpecialChars) score += 1;
  if (length >= 8) score += 0.5;
  if (length >= 12) score += 0.5;

  score = Math.min(score, 4);

  if (score >= 3 && feedback.length === 0) {
    feedback.push("Strong password!");
  }

  return {
    score,
    feedback,
    hasLowerCase,
    hasUpperCase,
    hasNumbers,
    hasSpecialChars,
    length,
  };
}

export function getStrengthColor(score: number): string {
  if (score <= 1) return "text-red-500";
  if (score <= 2) return "text-orange-500";
  if (score <= 3) return "text-yellow-500";
  return "text-green-500";
}

export function getStrengthLabel(score: number): string {
  if (score <= 1) return "Weak";
  if (score <= 2) return "Fair";
  if (score <= 3) return "Good";
  return "Strong";
}

export function generateSecurePassword(length: number = 16): string {
  const crypto = require("crypto");
  const lowercase = "abcdefghijklmnopqrstuvwxyz";
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const numbers = "0123456789";
  const special = "!@#$%^&*()_+-=[]{}|;:,.<>?";

  const allChars = lowercase + uppercase + numbers + special;

  function secureRandomIndex(max: number): number {
    const randomBytes = crypto.randomBytes(4);
    const randomValue = randomBytes.readUInt32BE(0);
    return randomValue % max;
  }

  const chars: string[] = [];
  chars.push(lowercase[secureRandomIndex(lowercase.length)]);
  chars.push(uppercase[secureRandomIndex(uppercase.length)]);
  chars.push(numbers[secureRandomIndex(numbers.length)]);
  chars.push(special[secureRandomIndex(special.length)]);

  for (let i = 4; i < length; i++) {
    chars.push(allChars[secureRandomIndex(allChars.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}
