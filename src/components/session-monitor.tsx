"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSession, signOut } from "next-auth/react";
import { logger } from "@/lib/logger";

const HEARTBEAT_INTERVAL_MS = 30 * 1000;
const INITIAL_HEARTBEAT_DELAY_MS = 1500;
const FOCUS_CHECK_DELAY_MS = 500;

async function getHeartbeatFailureReason(
  res: Response,
): Promise<"SessionMissing" | "SessionRevoked"> {
  const payload = await res.json().catch(() => null);
  const message =
    typeof payload?.error === "string" ? payload.error.toLowerCase() : "";

  return message.includes("revoked") ? "SessionRevoked" : "SessionMissing";
}

/**
 * Session Monitor Component
 *
 * Periodically sends a heartbeat to the server to check if the session is still active.
 * If the session has been revoked (server returns 401), this component forces a sign-out.
 */
export function SessionMonitor() {
  const { status } = useSession();
  const redirectingRef = useRef(false);

  const redirectToLogin = useCallback(
    async (reason: "SessionMissing" | "SessionRevoked") => {
      if (redirectingRef.current) return;
      redirectingRef.current = true;

      const currentPath = `${window.location.pathname}${window.location.search}`;
      const loginUrl = new URL("/login", window.location.origin);
      loginUrl.searchParams.set("error", reason);
      loginUrl.searchParams.set("callbackUrl", currentPath);

      try {
        await signOut({ redirect: false });
      } catch (error) {
        logger.warn(
          "Could not complete client sign-out before redirect",
          error,
        );
      } finally {
        window.location.replace(loginUrl.toString());
      }
    },
    [],
  );

  useEffect(() => {
    if (status === "unauthenticated") {
      void redirectToLogin("SessionMissing");
    }
  }, [redirectToLogin, status]);

  useEffect(() => {
    if (status !== "authenticated") return;

    let cancelled = false;
    let isChecking = false;
    let inFlightController: AbortController | null = null;

    const checkSession = async () => {
      if (cancelled || redirectingRef.current || isChecking) return;

      isChecking = true;
      inFlightController = new AbortController();

      try {
        const res = await fetch("/api/profile/heartbeat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          signal: inFlightController.signal,
        });

        if (cancelled) return;

        if (res.status === 401) {
          const reason = await getHeartbeatFailureReason(res);
          logger.info(
            "Session missing, revoked, or expired. Redirecting to login...",
            {
              reason,
            },
          );
          await redirectToLogin(reason);
        }
      } catch (error) {
        if (
          cancelled ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }

        logger.error("Session heartbeat failed", error);
      } finally {
        isChecking = false;
        inFlightController = null;
      }
    };

    const initialTimeoutId = setTimeout(
      checkSession,
      INITIAL_HEARTBEAT_DELAY_MS,
    );
    const intervalId = setInterval(checkSession, HEARTBEAT_INTERVAL_MS);

    let focusTimeout: NodeJS.Timeout;
    const onFocus = () => {
      clearTimeout(focusTimeout);
      focusTimeout = setTimeout(checkSession, FOCUS_CHECK_DELAY_MS);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        onFocus();
      }
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      inFlightController?.abort();
      clearTimeout(initialTimeoutId);
      clearInterval(intervalId);
      clearTimeout(focusTimeout);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [redirectToLogin, status]);

  return null;
}
