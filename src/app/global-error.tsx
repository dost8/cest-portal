"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";

export default function GlobalError({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string };
  unstable_retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    logger.error("Global app error:", error);
  }, [error]);

  const retry = unstable_retry ?? reset ?? (() => window.location.reload());

  return (
    <html lang="en">
      <body className="m-0 bg-background text-foreground">
        <main className="flex min-h-screen items-center justify-center px-4">
          <div className="w-full max-w-md text-center">
            <h1 className="text-3xl font-bold tracking-tight">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              The app ran into an unexpected error. Please try again.
            </p>

            <div className="mt-6 flex justify-center gap-3">
              <Button type="button" onClick={retry}>
                Try again
              </Button>
              <Button asChild variant="outline">
                <a href="/login">Login</a>
              </Button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
