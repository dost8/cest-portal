"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { Locale, translate } from "@/lib/translations";
import { TranslationContext } from "@/hooks/use-translation";

const VALID_LOCALES: Locale[] = ["en", "tl", "ceb", "war"];
const VALID_THEMES = ["system", "light", "dark"] as const;

function isLocale(value: string | null): value is Locale {
  return value !== null && VALID_LOCALES.includes(value as Locale);
}

function isTheme(value: unknown): value is (typeof VALID_THEMES)[number] {
  return typeof value === "string" && VALID_THEMES.includes(value as never);
}

/**
 * Provider that wraps the app to supply locale state.
 * Reads profile-backed preferences, with localStorage as a fast initial fallback.
 */
export function TranslationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window === "undefined") {
      return "en";
    }

    const stored = localStorage.getItem("app-locale");
    return isLocale(stored) ? stored : "en";
  });
  const { status } = useSession();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (status !== "authenticated") {
      return;
    }

    void fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isLocale(data?.language)) {
          setLocaleState(data.language);
          localStorage.setItem("app-locale", data.language);
        }
        if (isTheme(data?.theme)) {
          setTheme(data.theme);
        }
      })
      .catch(() => {});
  }, [setTheme, status]);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem("app-locale", newLocale);
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translate(locale, key, params),
    [locale],
  );

  return (
    <TranslationContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </TranslationContext.Provider>
  );
}
