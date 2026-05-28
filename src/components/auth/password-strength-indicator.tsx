"use client";

import {
  calculatePasswordStrength,
  getStrengthColor,
  getStrengthLabel,
} from "@/lib/password-strength";
import { percentWidthClass } from "@/lib/csp-style-classes";

interface PasswordStrengthIndicatorProps {
  password: string;
  showDetails?: boolean;
}

export function PasswordStrengthIndicator({
  password,
  showDetails = true,
}: PasswordStrengthIndicatorProps) {
  const strength = calculatePasswordStrength(password);
  const colorClass = getStrengthColor(strength.score);
  const label = getStrengthLabel(strength.score);

  const getBarColor = () => {
    if (strength.score <= 1) return "bg-red-500";
    if (strength.score <= 2) return "bg-orange-500";
    if (strength.score <= 3) return "bg-yellow-500";
    return "bg-green-500";
  };

  if (!password) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Password Strength</span>
        <span className={`font-medium ${colorClass}`}>{label}</span>
      </div>

      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${getBarColor()} ${percentWidthClass((strength.score / 4) * 100)}`}
        />
      </div>

      {showDetails && strength.feedback.length > 0 && (
        <div className="space-y-1">
          {strength.feedback.map((item, index) => (
            <div
              key={index}
              className="text-xs text-muted-foreground flex items-center gap-1"
            >
              <div className="w-1 h-1 rounded-full bg-current" />
              {item}
            </div>
          ))}
        </div>
      )}

      {showDetails && (
        <div className="flex flex-wrap gap-2 text-xs">
          {strength.hasLowerCase && (
            <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
              Lowercase
            </span>
          )}
          {strength.hasUpperCase && (
            <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
              Uppercase
            </span>
          )}
          {strength.hasNumbers && (
            <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
              Numbers
            </span>
          )}
          {strength.hasSpecialChars && (
            <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
              Special
            </span>
          )}
        </div>
      )}
    </div>
  );
}
