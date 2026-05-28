/**
 * Global Loading Indicator
 *
 * Displays a full-screen, branded loading spinner:
 * - Used during route transitions
 * - Used during initial app hydration
 * - Features pulsing logo animation
 * - Accessible ARIA labels
 */
"use client";

interface GlobalLoaderProps {
  fullScreen?: boolean;
  message?: string;
}

export function GlobalLoader({
  fullScreen = true,
  message = "Loading CEST Portal...",
}: GlobalLoaderProps) {
  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
          : "flex h-full w-full items-center justify-center p-8"
      }
    >
      <div className="relative flex flex-col items-center gap-4">
        <div className="relative h-24 w-24 animate-pulse">
          <img
            src="/cest_logo.png"
            alt="CEST Logo"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex flex-col items-center gap-2">
          {message && (
            <h2 className="text-lg font-semibold text-foreground">{message}</h2>
          )}
          <div className="h-1 w-32 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-1/2 animate-[shimmer_1s_infinite] bg-primary" />
          </div>
        </div>
      </div>
    </div>
  );
}
