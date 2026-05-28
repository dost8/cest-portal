"use client";

import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  dashboardTabLinkActiveClassName,
  dashboardTabLinkClassName,
  dashboardTabLinkInactiveClassName,
  dashboardTabNavClassName,
} from "@/components/ui/tab-styles";

type QuarterlyReportTab =
  | "cest"
  | "four-ps"
  | "epahp"
  | "elcac"
  | `custom:${string}`;

interface QuarterlyReportsTabsProps {
  initialTab: QuarterlyReportTab;
  cest: ReactNode;
  fourPs: ReactNode;
  epahp: ReactNode;
  elcac: ReactNode;
  customReports?: Array<{
    id: string;
    label: string;
    content: ReactNode;
  }>;
}

const TAB_OPTIONS: Array<{
  value: QuarterlyReportTab;
  label: string;
}> = [
  { value: "cest", label: "CEST" },
  { value: "four-ps", label: "4Ps" },
  { value: "epahp", label: "EPAHP" },
  { value: "elcac", label: "ELCAC" },
];

export function QuarterlyReportsTabs({
  initialTab,
  cest,
  fourPs,
  epahp,
  elcac,
  customReports = [],
}: QuarterlyReportsTabsProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const activeTab = useMemo<QuarterlyReportTab>(() => {
    const currentTab = searchParams.get("tab");
    if (
      TAB_OPTIONS.some((tab) => tab.value === currentTab) ||
      customReports.some((report) => `custom:${report.id}` === currentTab)
    ) {
      return currentTab as QuarterlyReportTab;
    }

    return initialTab;
  }, [customReports, initialTab, searchParams]);

  const buildTabHref = (value: QuarterlyReportTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", value);
    return `${pathname}?${params.toString()}`;
  };

  const activeCustomReport = customReports.find(
    (report) => activeTab === `custom:${report.id}`,
  );
  const activeContent =
    activeTab === "cest"
      ? cest
      : activeTab === "four-ps"
        ? fourPs
        : activeTab === "epahp"
          ? epahp
          : activeTab === "elcac"
            ? elcac
            : (activeCustomReport?.content ?? null);

  return (
    <div className="space-y-4">
      <div
        className={cn(dashboardTabNavClassName, "grid-cols-2 sm:grid-cols-4")}
      >
        {TAB_OPTIONS.map((tab) => (
          <Link
            key={tab.value}
            href={buildTabHref(tab.value)}
            scroll={false}
            className={cn(
              dashboardTabLinkClassName,
              activeTab === tab.value
                ? dashboardTabLinkActiveClassName
                : dashboardTabLinkInactiveClassName,
            )}
          >
            {tab.label}
          </Link>
        ))}
        {customReports.map((report) => {
          const value = `custom:${report.id}` as const;
          return (
            <Link
              key={value}
              href={buildTabHref(value)}
              scroll={false}
              className={cn(
                dashboardTabLinkClassName,
                activeTab === value
                  ? dashboardTabLinkActiveClassName
                  : dashboardTabLinkInactiveClassName,
              )}
            >
              {report.label}
            </Link>
          );
        })}
      </div>

      <div key={activeTab}>{activeContent}</div>
    </div>
  );
}
