"use client";

import { type ReactNode } from "react";
import { PageLayout } from "@/components/layout/page-layout";
import { useTranslation } from "@/hooks/use-translation";

interface QuarterlyReportsShellProps {
  children: ReactNode;
}

export function QuarterlyReportsShell({
  children,
}: QuarterlyReportsShellProps) {
  const { t } = useTranslation();

  return (
    <PageLayout
      header={{
        title: t("quarterly.title"),
        description: t("quarterly.dashboard.description"),
      }}
    >
      {children}
    </PageLayout>
  );
}
