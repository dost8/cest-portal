"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent, KeyboardEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { loginSchema, type LoginFormData } from "@/lib/types";
import { getSafeInternalRedirectPath } from "@/lib/redirect-security";
import { useTranslation } from "@/hooks/use-translation";

type LoginStage = "credentials" | "emailCode" | "totp";

interface PendingLoginChallenge {
  challengeToken: string;
  maskedEmail: string;
}

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

function getFriendlyAuthErrorMessage(errorCode: string, t: TranslateFn) {
  switch (errorCode) {
    case "credentials":
    case "CredentialsSignin":
      return t("auth.login.signInFailed");
    case "SessionMissing":
      return t("auth.login.sessionMissing");
    case "SessionRevoked":
      return t("auth.login.sessionRevoked");
    case "MAINTENANCE_MODE":
      return t("auth.login.maintenance");
    case "Configuration":
    case "CallbackRouteError":
      return t("auth.login.verifyUnavailable");
    default:
      return errorCode;
  }
}

interface LoginFormProps {
  loginPinEnabled?: boolean;
}

export function LoginForm({ loginPinEnabled = true }: LoginFormProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const loginError = searchParams.get("error");
  const loginErrorCode = searchParams.get("code");
  const destination = useMemo(() => {
    const safePath = getSafeInternalRedirectPath(callbackUrl, "/dashboard");
    return safePath === "/" ? "/dashboard" : safePath;
  }, [callbackUrl]);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginStage, setLoginStage] = useState<LoginStage>("credentials");
  const [pendingChallenge, setPendingChallenge] =
    useState<PendingLoginChallenge | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isRequestingEmailCode, setIsRequestingEmailCode] = useState(false);
  const [isResendingEmailCode, setIsResendingEmailCode] = useState(false);
  const [resendAvailableIn, setResendAvailableIn] = useState(0);
  const emailCodeInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const mfaCodeInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [activeEmailCodeIndex, setActiveEmailCodeIndex] = useState(0);
  const [activeMfaCodeIndex, setActiveMfaCodeIndex] = useState(0);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });
  const rememberMe = useWatch({ control, name: "rememberMe" });
  const emailCodeValue = useWatch({ control, name: "emailCode" }) ?? "";
  const mfaCodeValue = useWatch({ control, name: "mfaCode" }) ?? "";
  const isEmailCodeComplete = emailCodeValue.length === 6;
  const isMfaCodeComplete = mfaCodeValue.length === 6;
  const isAuthBusy = isSubmitting || isSigningIn || isRequestingEmailCode;

  const getSubmitLabel = () => {
    if (isAuthBusy) {
      if (loginStage === "credentials" && loginPinEnabled) {
        return t("auth.login.sendingCode");
      }

      if (loginStage === "emailCode") {
        return t("auth.login.verifying");
      }

      if (loginStage === "totp") {
        return t("auth.login.signingIn");
      }

      return t("auth.login.loggingIn");
    }

    if (loginStage === "credentials") {
      return loginPinEnabled
        ? t("auth.login.continue")
        : t("auth.login.signIn");
    }

    return t("auth.login.verifyAndSignIn");
  };

  useEffect(() => {
    router.prefetch(destination);
    router.prefetch("/forgot-password");
  }, [destination, router]);

  useEffect(() => {
    if (loginError) {
      const errorCode =
        loginError === "CredentialsSignin" && loginErrorCode
          ? loginErrorCode
          : loginError;
      setError(getFriendlyAuthErrorMessage(errorCode, t));
    }
  }, [loginError, loginErrorCode, t]);

  useEffect(() => {
    if (loginStage === "emailCode") {
      emailCodeInputRefs.current[0]?.focus();
    }

    if (loginStage === "totp") {
      mfaCodeInputRefs.current[0]?.focus();
    }
  }, [loginStage]);

  useEffect(() => {
    if (loginStage !== "emailCode") {
      return;
    }

    const timer = window.setInterval(() => {
      setResendAvailableIn((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loginStage]);

  const formatCountdown = (seconds: number) => `${seconds}s`;

  const focusEmailCodeInput = (index: number) => {
    const safeIndex = Math.max(0, Math.min(index, 5));
    emailCodeInputRefs.current[safeIndex]?.focus();
    setActiveEmailCodeIndex(safeIndex);
  };

  const updateEmailCodeValue = (nextValue: string) => {
    const digitsOnly = nextValue.replace(/\D/g, "").slice(0, 6);
    setValue("emailCode", digitsOnly, {
      shouldValidate: true,
      shouldDirty: true,
    });
    return digitsOnly;
  };

  const handleEmailCodeInput = (index: number, rawValue: string) => {
    const typedDigits = rawValue.replace(/\D/g, "");
    if (!typedDigits) {
      const nextCharacters = emailCodeValue.padEnd(6, " ").split("");
      nextCharacters[index] = " ";
      const nextValue = nextCharacters.join("").trimEnd();
      updateEmailCodeValue(nextValue);
      setActiveEmailCodeIndex(index);
      return;
    }

    const nextCharacters = emailCodeValue.padEnd(6, " ").split("");

    for (
      let offset = 0;
      offset < typedDigits.length && index + offset < 6;
      offset += 1
    ) {
      nextCharacters[index + offset] = typedDigits[offset];
    }

    const nextValue = nextCharacters.join("").replace(/\s/g, "").slice(0, 6);
    const normalizedValue = updateEmailCodeValue(nextValue);
    const nextIndex = Math.min(
      index + typedDigits.length,
      5,
      normalizedValue.length,
    );
    focusEmailCodeInput(nextIndex);
  };

  const handleEmailCodeKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace") {
      event.preventDefault();

      if (emailCodeValue[index]) {
        const nextCharacters = emailCodeValue.split("");
        nextCharacters[index] = "";
        updateEmailCodeValue(nextCharacters.join(""));
        setActiveEmailCodeIndex(index);
        return;
      }

      if (index > 0) {
        const previousIndex = index - 1;
        const nextCharacters = emailCodeValue.split("");
        nextCharacters[previousIndex] = "";
        updateEmailCodeValue(nextCharacters.join(""));
        focusEmailCodeInput(previousIndex);
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusEmailCodeInput(index - 1);
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusEmailCodeInput(index + 1);
      return;
    }

    if (event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
    }
  };

  const handleEmailCodePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pastedDigits) {
      return;
    }

    const normalizedValue = updateEmailCodeValue(pastedDigits);
    focusEmailCodeInput(Math.min(normalizedValue.length, 5));
  };

  const focusMfaCodeInput = (index: number) => {
    const safeIndex = Math.max(0, Math.min(index, 5));
    mfaCodeInputRefs.current[safeIndex]?.focus();
    setActiveMfaCodeIndex(safeIndex);
  };

  const updateMfaCodeValue = (nextValue: string) => {
    const digitsOnly = nextValue.replace(/\D/g, "").slice(0, 6);
    setValue("mfaCode", digitsOnly, {
      shouldValidate: true,
      shouldDirty: true,
    });
    return digitsOnly;
  };

  const handleMfaCodeInput = (index: number, rawValue: string) => {
    const typedDigits = rawValue.replace(/\D/g, "");
    if (!typedDigits) {
      const nextCharacters = mfaCodeValue.padEnd(6, " ").split("");
      nextCharacters[index] = " ";
      const nextValue = nextCharacters.join("").trimEnd();
      updateMfaCodeValue(nextValue);
      setActiveMfaCodeIndex(index);
      return;
    }

    const nextCharacters = mfaCodeValue.padEnd(6, " ").split("");

    for (
      let offset = 0;
      offset < typedDigits.length && index + offset < 6;
      offset += 1
    ) {
      nextCharacters[index + offset] = typedDigits[offset];
    }

    const nextValue = nextCharacters.join("").replace(/\s/g, "").slice(0, 6);
    const normalizedValue = updateMfaCodeValue(nextValue);
    const nextIndex = Math.min(
      index + typedDigits.length,
      5,
      normalizedValue.length,
    );
    focusMfaCodeInput(nextIndex);
  };

  const handleMfaCodeKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace") {
      event.preventDefault();

      if (mfaCodeValue[index]) {
        const nextCharacters = mfaCodeValue.split("");
        nextCharacters[index] = "";
        updateMfaCodeValue(nextCharacters.join(""));
        setActiveMfaCodeIndex(index);
        return;
      }

      if (index > 0) {
        const previousIndex = index - 1;
        const nextCharacters = mfaCodeValue.split("");
        nextCharacters[previousIndex] = "";
        updateMfaCodeValue(nextCharacters.join(""));
        focusMfaCodeInput(previousIndex);
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusMfaCodeInput(index - 1);
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusMfaCodeInput(index + 1);
      return;
    }

    if (event.key === " " || event.key === "Spacebar") {
      event.preventDefault();
    }
  };

  const handleMfaCodePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pastedDigits) {
      return;
    }

    const normalizedValue = updateMfaCodeValue(pastedDigits);
    focusMfaCodeInput(Math.min(normalizedValue.length, 5));
  };

  const resetVerificationFlow = (message?: string) => {
    setPendingChallenge(null);
    setLoginStage("credentials");
    setValue("emailCode", "");
    setValue("mfaCode", "");
    setResendAvailableIn(0);
    setError(message ?? "");
  };

  const requestEmailCode = async (data: LoginFormData) => {
    setIsRequestingEmailCode(true);

    try {
      const response = await fetch("/api/auth/email-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: data.email,
          password: data.password,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          response.status >= 500
            ? t("auth.login.verifyUnavailable")
            : payload?.error || t("auth.login.sendCodeFailed");

        throw new Error(message);
      }

      setPendingChallenge({
        challengeToken: payload.challengeToken,
        maskedEmail: payload.maskedEmail,
      });
      setLoginStage("emailCode");
      setResendAvailableIn(payload.resendAvailableInSeconds);
      setValue("emailCode", "");
      setValue("mfaCode", "");
      setActiveEmailCodeIndex(0);
      setError("");
    } finally {
      setIsRequestingEmailCode(false);
    }
  };

  const completeSignIn = async (data: LoginFormData) => {
    const result = await signIn("credentials", {
      email: data.email,
      password: data.password,
      emailCode: data.emailCode ?? "",
      challengeToken: pendingChallenge?.challengeToken ?? "",
      mfaCode: data.mfaCode ?? "",
      redirect: false,
      callbackUrl: destination,
      rememberMe: String(data.rememberMe ?? false),
    });

    if (!result) {
      throw new Error(t("auth.login.signInFailed"));
    }

    const authErrorCode =
      result.error === "CredentialsSignin" && result.code
        ? result.code
        : result.error;

    if (authErrorCode === "EMAIL_CODE_REQUIRED") {
      setLoginStage("emailCode");
      throw new Error(t("auth.login.emailCodeRequired"));
    }

    if (authErrorCode === "EMAIL_CODE_INVALID") {
      setLoginStage("emailCode");
      throw new Error(t("auth.login.emailCodeInvalid"));
    }

    if (authErrorCode === "EMAIL_CODE_EXPIRED") {
      resetVerificationFlow(t("auth.login.emailCodeExpired"));
      return;
    }

    if (authErrorCode === "MFA_REQUIRED") {
      setLoginStage("totp");
      setError("");
      return;
    }

    if (authErrorCode === "MFA_INVALID") {
      setLoginStage("totp");
      throw new Error(t("auth.login.mfaInvalid"));
    }

    if (authErrorCode) {
      throw new Error(getFriendlyAuthErrorMessage(authErrorCode, t));
    }

    void fetch("/api/auth/track-login", {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
      },
    }).catch(() => {});

    window.location.replace(result.url ?? destination);
  };

  const handleResendCode = async () => {
    if (
      !pendingChallenge?.challengeToken ||
      isResendingEmailCode ||
      resendAvailableIn > 0
    ) {
      return;
    }

    setIsResendingEmailCode(true);
    setError("");

    try {
      const response = await fetch("/api/auth/email-code", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          challengeToken: pendingChallenge.challengeToken,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || t("auth.login.resendFailed"));
      }

      setPendingChallenge((current) =>
        current
          ? {
              ...current,
              maskedEmail: payload.maskedEmail ?? current.maskedEmail,
            }
          : current,
      );
      setResendAvailableIn(payload.resendAvailableInSeconds ?? 0);
      setValue("emailCode", "");
      setActiveEmailCodeIndex(0);
      setError("");
    } catch (resendError) {
      const message =
        resendError instanceof Error
          ? resendError.message
          : t("auth.login.resendFailed");
      setError(message);
    } finally {
      setIsResendingEmailCode(false);
    }
  };

  const onSubmit = async (data: LoginFormData) => {
    setError("");

    if (loginStage === "emailCode" && !isEmailCodeComplete) {
      setError(t("auth.login.completeCode"));
      focusEmailCodeInput(emailCodeValue.length);
      return;
    }

    if (loginStage === "totp" && !isMfaCodeComplete) {
      setError(t("auth.login.completeCode"));
      focusMfaCodeInput(mfaCodeValue.length);
      return;
    }

    setIsSigningIn(true);

    try {
      if (loginStage === "credentials") {
        if (loginPinEnabled) {
          await requestEmailCode(data);
          return;
        }

        await completeSignIn(data);
        return;
      }

      await completeSignIn(data);
    } catch (submissionError) {
      const fallback =
        loginStage === "credentials"
          ? t("auth.login.continueFailed")
          : t("auth.login.networkError");
      setError(
        submissionError instanceof Error ? submissionError.message : fallback,
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <>
      <div className="mb-6 text-center sm:mb-8">
        <h2 className="text-xl font-bold text-foreground sm:text-2xl">
          {loginStage === "credentials"
            ? t("auth.login.title")
            : loginStage === "emailCode"
              ? t("auth.login.verifyEmailTitle")
              : t("auth.login.twoFactorTitle")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {loginStage === "credentials"
            ? t("auth.login.description")
            : loginStage === "emailCode"
              ? t("auth.login.verifyDescription")
              : t("auth.login.twoFactorDescription")}
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 sm:space-y-5"
      >
        {error && (
          <Alert className="border-destructive/20 bg-destructive/5">
            <AlertDescription className="text-xs text-destructive sm:text-sm">
              {error}
            </AlertDescription>
          </Alert>
        )}

        {loginStage === "credentials" && (
          <>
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
                className="h-10 bg-card text-base text-foreground lg:text-sm"
                {...register("email")}
                autoComplete="email"
                autoFocus
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="password"
                className="text-xs font-medium text-foreground sm:text-sm"
              >
                {t("auth.login.password")}
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={t("auth.login.passwordPlaceholder")}
                  className="h-10 bg-card pr-10 text-base text-foreground sm:text-sm"
                  {...register("password")}
                  autoComplete="current-password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword
                      ? t("auth.login.hidePassword")
                      : t("auth.login.showPassword")
                  }
                >
                  {showPassword ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    >
                      <path d="M3 3l18 18" />
                      <path d="M10.58 10.58a2 2 0 1 0 2.83 2.83" />
                      <path d="M9.88 5.09A10.94 10.94 0 0 1 12 5c5 0 9.27 3.11 11 7-1 2.26-2.81 4.2-5 5.32" />
                      <path d="M6.61 6.61C4.62 7.95 3.1 9.82 2 12c1.73 3.89 6 7 10 7a10.9 10.9 0 0 0 3.39-.53" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </Button>
              </div>
              {errors.password && (
                <p className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="remember-me"
                  checked={rememberMe || false}
                  onCheckedChange={(checked) => {
                    setValue("rememberMe", checked === true);
                  }}
                />
                <Label
                  htmlFor="remember-me"
                  className="cursor-pointer select-none text-xs text-muted-foreground sm:text-sm"
                >
                  {t("auth.login.rememberMe")}
                </Label>
              </div>
              <Link
                href="/forgot-password"
                className="whitespace-nowrap text-xs text-primary hover:text-primary/80 hover:underline"
              >
                {t("auth.login.forgotPassword")}
              </Link>
            </div>
          </>
        )}

        {loginStage === "emailCode" && (
          <div className="space-y-3">
            <div className="space-y-2 text-center">
              <Label
                htmlFor="email-code"
                className="block text-center text-xs font-medium text-foreground sm:text-sm"
              >
                {t("auth.login.emailCode")}
              </Label>
              <div className="space-y-3">
                <input type="hidden" {...register("emailCode")} />
                <div className="mx-auto grid w-full max-w-[22rem] grid-cols-6 gap-1.5 sm:max-w-[32rem] sm:gap-3">
                  {Array.from({ length: 6 }).map((_, index) => {
                    const digit = emailCodeValue[index] ?? "";
                    const isActive = activeEmailCodeIndex === index;

                    return (
                      <Input
                        key={index}
                        ref={(element) => {
                          emailCodeInputRefs.current[index] = element;
                        }}
                        id={index === 0 ? "email-code" : undefined}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        value={digit}
                        onFocus={() => setActiveEmailCodeIndex(index)}
                        onClick={() => setActiveEmailCodeIndex(index)}
                        onChange={(event) =>
                          handleEmailCodeInput(index, event.target.value)
                        }
                        onKeyDown={(event) =>
                          handleEmailCodeKeyDown(index, event)
                        }
                        onPaste={handleEmailCodePaste}
                        className={`h-16 w-full bg-card px-0 text-center text-[1.1rem] font-semibold tracking-[0.08em] shadow-sm transition sm:h-24 sm:text-[1.45rem] sm:tracking-[0.18em] ${
                          isActive
                            ? "border-primary ring-2 ring-primary/20"
                            : digit
                              ? "border-primary ring-1 ring-primary/30"
                              : "border-input"
                        }`}
                        aria-label={t("auth.login.verificationDigit", {
                          number: index + 1,
                        })}
                      />
                    );
                  })}
                </div>
              </div>
              {errors.emailCode && (
                <p className="text-xs text-destructive">
                  {errors.emailCode.message}
                </p>
              )}
            </div>
          </div>
        )}

        {loginStage === "totp" && (
          <div className="space-y-3">
            <div className="space-y-2 text-center">
              <Label
                htmlFor="mfa-code"
                className="block text-center text-xs font-medium text-foreground sm:text-sm"
              >
                {t("auth.login.authCode")}
              </Label>
              <div className="space-y-3">
                <input type="hidden" {...register("mfaCode")} />
                <div className="mx-auto grid w-full max-w-[22rem] grid-cols-6 gap-1.5 sm:max-w-[32rem] sm:gap-3">
                  {Array.from({ length: 6 }).map((_, index) => {
                    const digit = mfaCodeValue[index] ?? "";
                    const isActive = activeMfaCodeIndex === index;

                    return (
                      <Input
                        key={index}
                        ref={(element) => {
                          mfaCodeInputRefs.current[index] = element;
                        }}
                        id={index === 0 ? "mfa-code" : undefined}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        value={digit}
                        onFocus={() => setActiveMfaCodeIndex(index)}
                        onClick={() => setActiveMfaCodeIndex(index)}
                        onChange={(event) =>
                          handleMfaCodeInput(index, event.target.value)
                        }
                        onKeyDown={(event) =>
                          handleMfaCodeKeyDown(index, event)
                        }
                        onPaste={handleMfaCodePaste}
                        className={`h-16 w-full bg-card px-0 text-center text-[1.1rem] font-semibold tracking-[0.08em] shadow-sm transition sm:h-24 sm:text-[1.45rem] sm:tracking-[0.18em] ${
                          isActive
                            ? "border-primary ring-2 ring-primary/20"
                            : digit
                              ? "border-primary ring-1 ring-primary/30"
                              : "border-input"
                        }`}
                        aria-label={t("auth.login.verificationDigit", {
                          number: index + 1,
                        })}
                      />
                    );
                  })}
                </div>
              </div>
              {errors.mfaCode && (
                <p className="text-xs text-destructive">
                  {errors.mfaCode.message}
                </p>
              )}
            </div>
          </div>
        )}

        {loginStage === "emailCode" && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleResendCode}
              disabled={isResendingEmailCode || resendAvailableIn > 0}
              className="w-full text-center text-xs text-primary hover:text-primary/80 disabled:text-muted-foreground sm:text-sm"
            >
              {isResendingEmailCode
                ? t("auth.login.sending")
                : resendAvailableIn > 0
                  ? t("auth.login.resendCodeIn", {
                      time: formatCountdown(resendAvailableIn),
                    })
                  : t("auth.login.resendCode")}
            </button>
            <Button
              type="submit"
              className="h-10 w-full font-semibold"
              disabled={isAuthBusy || !isEmailCodeComplete}
            >
              {getSubmitLabel()}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => resetVerificationFlow()}
              className="w-full text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t("auth.login.back")}
            </Button>
          </div>
        )}

        {loginStage !== "emailCode" && (
          <div className="space-y-3">
            <Button
              type="submit"
              className="h-10 w-full font-semibold"
              disabled={
                isAuthBusy || (loginStage === "totp" && !isMfaCodeComplete)
              }
            >
              {getSubmitLabel()}
            </Button>
            {loginStage === "totp" && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => resetVerificationFlow()}
                className="w-full text-sm"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("auth.login.back")}
              </Button>
            )}
          </div>
        )}
      </form>
    </>
  );
}
