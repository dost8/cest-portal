"use client";

import { useState, useCallback, createContext, useContext } from "react";
import {
  Locale,
  translate,
  LOCALE_LABELS,
  LOCALE_FLAGS,
} from "@/lib/translations";

interface TranslationContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export const TranslationContext = createContext<TranslationContextValue | null>(
  null,
);

export function useTranslation() {
  const ctx = useContext(TranslationContext);

  // Fallback for components outside the provider.
  const [fallbackLocale, setFallbackLocaleState] = useState<Locale>(() => {
    if (typeof window === "undefined") return "en";

    const stored = localStorage.getItem("app-locale");
    return stored === "tl" ||
      stored === "ceb" ||
      stored === "war" ||
      stored === "en"
      ? stored
      : "en";
  });

  const setFallbackLocale = useCallback((nextLocale: Locale) => {
    setFallbackLocaleState(nextLocale);
    if (typeof window !== "undefined") {
      localStorage.setItem("app-locale", nextLocale);
    }
  }, []);

  const fallbackT = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translate(fallbackLocale, key, params),
    [fallbackLocale],
  );

  if (ctx) return ctx;

  return {
    locale: fallbackLocale,
    setLocale: setFallbackLocale,
    t: fallbackT,
  };
}

export { LOCALE_LABELS, LOCALE_FLAGS };
export type { Locale };
