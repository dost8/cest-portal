"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/hooks/use-translation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

function getPasswordFeedback(password: string, t: TranslateFn) {
  const feedback: string[] = [];
  let score = 0;

  const hasLowerCase = /[a-z]/.test(password);
  const hasUpperCase = /[A-Z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(
    password,
  );

  if (!hasLowerCase) feedback.push(t("password.feedback.lowercase"));
  if (!hasUpperCase) feedback.push(t("password.feedback.uppercase"));
  if (!hasNumbers) feedback.push(t("password.feedback.numbers"));
  if (!hasSpecialChars) feedback.push(t("password.feedback.special"));
  if (password.length < 8) feedback.push(t("password.feedback.minLength"));
  if (password.length < 12)
    feedback.push(t("password.feedback.recommendLength"));

  if (hasLowerCase) score += 1;
  if (hasUpperCase) score += 1;
  if (hasNumbers) score += 1;
  if (hasSpecialChars) score += 1;
  if (password.length >= 8) score += 0.5;
  if (password.length >= 12) score += 0.5;

  return {
    feedback,
    isStrongEnough: Math.min(score, 4) >= 3,
  };
}

function ForgotPasswordRequest() {
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    router.prefetch("/login");
  }, [router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const normalizedEmail = email.trim();

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || data.message || t("auth.forgot.sendFailed"));
        return;
      }
      setSent(true);
    } catch {
      setError(t("auth.forgot.networkError"));
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/10 sm:h-16 sm:w-16">
          <Mail className="h-7 w-7 text-success sm:h-8 sm:w-8" />
        </div>
        <h2 className="mb-1 text-xl font-bold text-foreground sm:text-2xl">
          {t("auth.forgot.checkEmailTitle")}
        </h2>
        <p className="mb-6 break-words text-xs text-muted-foreground sm:text-sm">
          {t("auth.forgot.checkEmailDescription", { email })}
        </p>
        <p className="mb-6 text-[11px] text-muted-foreground sm:text-xs">
          {t("auth.forgot.linkExpiry")}
        </p>
        <Button asChild className="h-10 w-full font-semibold">
          <Link href="/login">{t("auth.forgot.backToLogin")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 text-center sm:mb-8">
        <h2 className="text-xl font-bold text-foreground sm:text-2xl">
          {t("auth.forgot.title")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {t("auth.forgot.description")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            {error}
          </div>
        )}
        <div className="space-y-1.5">
          <Label
            htmlFor="email"
            className="text-xs font-medium text-foreground sm:text-sm"
          >
            {t("auth.login.emailAddress")}
          </Label>
          <Input
            id="email"
            type="email"
            placeholder={t("auth.login.emailPlaceholder")}
            className="h-10 bg-card text-sm"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            autoFocus
          />
        </div>
        <Button
          type="submit"
          className="h-10 w-full font-semibold"
          disabled={loading}
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? t("auth.forgot.sending") : t("auth.forgot.sendResetLink")}
        </Button>
        <Button variant="ghost" asChild className="w-full text-sm">
          <Link href="/login">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("auth.forgot.backToLogin")}
          </Link>
        </Button>
      </form>
    </>
  );
}

function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useTranslation();
  const router = useRouter();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    router.prefetch("/login");
  }, [router]);

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError("");

    if (newPassword !== confirmPassword) {
      setError(t("auth.reset.passwordMismatch"));
      return;
    }

    const passwordFeedback = getPasswordFeedback(newPassword, t);
    if (!passwordFeedback.isStrongEnough) {
      setError(
        t("auth.reset.weakPassword", {
          feedback: passwordFeedback.feedback.join(" "),
        }),
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        const feedback =
          data.details?.feedback?.join(" ") ?? data.feedback?.join(" ") ?? "";
        setError(
          `${data.error || t("auth.reset.unable")}${feedback ? ` ${feedback}` : ""}`,
        );
        return;
      }
      setSuccess(true);
    } catch {
      setError(t("auth.forgot.networkError"));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/10 sm:h-16 sm:w-16">
          <CheckCircle2 className="h-7 w-7 text-success sm:h-8 sm:w-8" />
        </div>
        <h2 className="mb-1 text-xl font-bold text-foreground sm:text-2xl">
          {t("auth.reset.successTitle")}
        </h2>
        <p className="mb-6 text-xs text-muted-foreground sm:text-sm">
          {t("auth.reset.successDescription")}
        </p>
        <Button asChild className="h-10 w-full font-semibold">
          <Link href="/login">{t("auth.reset.goToLogin")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 text-center sm:mb-8">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
          <ShieldCheck className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-xl font-bold text-foreground sm:text-2xl">
          {t("auth.reset.title")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {t("auth.reset.description")}
        </p>
      </div>

      <form onSubmit={handleReset} className="space-y-4 sm:space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            {error}
          </div>
        )}
        <div className="space-y-1.5">
          <Label
            htmlFor="new-password"
            className="text-xs font-medium text-foreground sm:text-sm"
          >
            {t("password.new")}
          </Label>
          <Input
            id="new-password"
            type="password"
            placeholder={t("password.newPlaceholder")}
            className="h-10 bg-card text-sm"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            autoFocus
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="confirm-password"
            className="text-xs font-medium text-foreground sm:text-sm"
          >
            {t("password.confirm")}
          </Label>
          <Input
            id="confirm-password"
            type="password"
            placeholder={t("password.confirmPlaceholder")}
            className="h-10 bg-card text-sm"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
          />
        </div>
        <Button
          type="submit"
          className="h-10 w-full font-semibold"
          disabled={loading}
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? t("auth.reset.updating") : t("auth.reset.submit")}
        </Button>
      </form>
    </>
  );
}

export function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  if (token) {
    return <ResetPasswordForm token={token} />;
  }

  return <ForgotPasswordRequest />;
}
