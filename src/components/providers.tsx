/**
 * Root-level providers shared by every route.
 *
 * Keep this layer minimal so auth and public pages do not boot
 * authenticated-only realtime, translation, or heartbeat logic.
 */
"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";

export function Providers({
  children,
  nonce,
}: {
  children: React.ReactNode;
  nonce?: string | null;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
      nonce={nonce ?? undefined}
    >
      {children}
      <Toaster />
    </ThemeProvider>
  );
}
