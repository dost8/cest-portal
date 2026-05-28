/**
 * Standard Page Layout
 *
 * Reusable layout wrapper for dashboard pages:
 * - Consistent header with title, description, and actions
 * - Breadcrumb navigation support
 * - KPI Cards grid section
 * - Responsive spacing and grid adjustments
 */
"use client";

import { type Key, ReactNode, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LucideIcon, ChevronRight } from "lucide-react";
import {
  ResponsiveActionButtons,
  ResponsiveCardGrid,
  ResponsivePageContainer,
} from "@/components/layout/responsive";

interface PageHeaderProps {
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}

interface KPICardProps {
  title: ReactNode;
  value: ReactNode;
  icon: LucideIcon;
  color: string;
  bg: string;
  trend?: { value: number; label: string };
  hoverContent?: ReactNode;
}

interface PageLayoutProps {
  children: ReactNode;
  header: PageHeaderProps;
  kpiCards?: Array<KPICardProps & { key?: Key }>;
  kpiGridClassName?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: PageHeaderProps) {
  return (
    <div className="min-w-0 space-y-2">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1 text-xs text-muted-foreground sm:mx-0 sm:px-0 sm:text-sm"
          aria-label="Breadcrumb"
        >
          {breadcrumbs.map((crumb, i) => (
            <span key={i} className="flex min-w-0 shrink-0 items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3 flex-shrink-0" />}
              {crumb.href ? (
                <Link
                  href={crumb.href}
                  className="max-w-[12rem] truncate transition-colors hover:text-foreground sm:max-w-none"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="max-w-[12rem] truncate font-medium text-foreground sm:max-w-none">
                  {crumb.label}
                </span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1 max-w-4xl text-pretty text-xs text-muted-foreground sm:text-sm">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <ResponsiveActionButtons className="w-full sm:!w-full xl:!w-auto xl:shrink-0">
            {actions}
          </ResponsiveActionButtons>
        )}
      </div>
    </div>
  );
}

export function KPICard({
  title,
  value,
  icon: Icon,
  color,
  bg,
  trend,
  hoverContent,
}: KPICardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const hoverRef = useRef<HTMLDivElement | null>(null);
  const updateHoverPosition = (x: number, y: number) => {
    const hoverEl = hoverRef.current;
    if (!hoverEl) return;

    const gap = 14;
    const padding = 12;
    const width = hoverEl.offsetWidth;
    const height = hoverEl.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let nextX = x + gap;
    let nextY = y + gap;

    if (nextX + width + padding > viewportWidth) {
      nextX = x - width - gap;
    }

    if (nextY + height + padding > viewportHeight) {
      nextY = y - height - gap;
    }

    nextX = Math.max(padding, Math.min(nextX, viewportWidth - width - padding));
    nextY = Math.max(
      padding,
      Math.min(nextY, viewportHeight - height - padding),
    );

    hoverEl.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
  };

  return (
    <div
      className="relative h-full min-w-0"
      onMouseEnter={(event) => {
        setIsHovered(true);
        requestAnimationFrame(() => {
          updateHoverPosition(event.clientX, event.clientY);
        });
      }}
      onMouseLeave={() => {
        setIsHovered(false);
      }}
    >
      <Card className="h-full hover:shadow-md transition-all duration-200 border-border/50">
        <CardContent className="p-3 sm:p-4 lg:p-5">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-[10px] font-medium uppercase leading-tight tracking-wide text-muted-foreground sm:text-xs">
                {title}
              </p>
              <p className="mt-1 whitespace-nowrap text-base font-bold leading-tight tabular-nums sm:text-lg">
                {value}
              </p>
              {trend && (
                <p
                  className={cn(
                    "mt-0.5 break-words text-[10px] leading-snug sm:text-xs",
                    trend.value >= 0
                      ? "text-green-600 dark:text-green-400"
                      : "text-red-600 dark:text-red-400",
                  )}
                >
                  {trend.value >= 0 ? "+" : ""}
                  {trend.value}% {trend.label}
                </p>
              )}
            </div>
            <div
              className={cn(
                "mt-0.5 flex-shrink-0 rounded-full p-2 sm:p-2.5",
                bg,
              )}
            >
              <Icon
                className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5", color)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {hoverContent && (
        <div
          ref={hoverRef}
          className={cn(
            "pointer-events-none fixed left-0 top-0 z-20 w-max max-w-[calc(100vw-2rem)] transition-opacity duration-75",
            isHovered ? "opacity-100" : "opacity-0",
          )}
        >
          <div className="rounded-lg border border-border bg-popover px-3 py-2.5 text-sm text-popover-foreground shadow-md">
            {hoverContent}
          </div>
        </div>
      )}
    </div>
  );
}

export function PageLayout({
  children,
  header,
  kpiCards,
  kpiGridClassName,
  className,
}: PageLayoutProps) {
  return (
    <ResponsivePageContainer className={className}>
      <PageHeader {...header} />

      {kpiCards && kpiCards.length > 0 && (
        <ResponsiveCardGrid className={kpiGridClassName}>
          {kpiCards.map((kpi, index) => {
            const { key: kpiKey, ...cardProps } = kpi;
            return <KPICard key={kpiKey ?? index} {...cardProps} />;
          })}
        </ResponsiveCardGrid>
      )}

      {children}
    </ResponsivePageContainer>
  );
}
