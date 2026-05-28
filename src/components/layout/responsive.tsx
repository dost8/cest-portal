/** Shared responsive layout primitives. */
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface ResponsiveProps {
  children: ReactNode;
  className?: string;
}

export function ResponsivePageContainer({
  children,
  className,
}: ResponsiveProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 max-w-screen-3xl space-y-4 sm:space-y-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ResponsiveActionButtons({
  children,
  className,
}: ResponsiveProps) {
  return (
    <div
      className={cn(
        "grid w-full min-w-0 grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end",
        "[&>*]:min-w-0 [&>a]:w-full [&>button]:w-full sm:[&>a]:w-auto sm:[&>button]:w-auto",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ResponsiveCardGrid({ children, className }: ResponsiveProps) {
  return (
    <div
      className={cn(
        "grid min-w-0 auto-rows-fr grid-cols-1 gap-3 min-[560px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4",
        className,
        "max-[480px]:grid-cols-1",
      )}
    >
      {children}
    </div>
  );
}

export function ResponsiveFormLayout({ children, className }: ResponsiveProps) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ResponsiveTableViewport({
  children,
  className,
}: ResponsiveProps) {
  return (
    <div
      className={cn(
        "w-full min-w-0 overflow-x-auto overscroll-x-contain",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ResponsiveModalBody({ children, className }: ResponsiveProps) {
  return (
    <div
      className={cn(
        "min-w-0 space-y-4 overflow-y-auto overscroll-contain",
        className,
      )}
    >
      {children}
    </div>
  );
}
