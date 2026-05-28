"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/layout/data-table-layout";
import { format } from "date-fns";
import { useTranslation } from "@/hooks/use-translation";
import type { AuditLogListItem } from "@/lib/audit-log-data";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

interface AuditLogTableProps {
  data: AuditLogListItem[];
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
}

export function AuditLogTable({
  data,
  currentPage,
  totalPages,
  totalCount,
  pageSize,
}: AuditLogTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useTranslation();

  const buildUrl = (updates: Record<string, string>) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      nextParams.set(key, value);
    });
    return `?${nextParams.toString()}`;
  };

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("settings.audit.dateTime")}</TableHead>
            <TableHead>{t("settings.audit.user")}</TableHead>
            <TableHead>{t("settings.audit.action")}</TableHead>
            <TableHead>{t("settings.audit.target")}</TableHead>
            <TableHead>{t("settings.audit.details")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center py-4 text-muted-foreground"
              >
                {t("settings.audit.noLogs")}
              </TableCell>
            </TableRow>
          ) : (
            data.map((log) => (
              <TableRow key={log.id}>
                <TableCell className="whitespace-nowrap">
                  {format(new Date(log.changedAt), "MMM d, yyyy HH:mm")}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-medium">{log.user.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {log.user.role}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={getActionVariant(log.action)}>
                    {log.action}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="capitalize">{log.resourceType}</span>
                    <span className="text-xs text-muted-foreground font-mono">
                      {log.project?.cestCode || log.resourceId.slice(0, 8)}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="max-w-[300px] truncate">
                  {getDetailsText(log, t)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        onPageChange={(value) =>
          router.push(buildUrl({ page: value.toString() }))
        }
        onPageSizeChange={(value) =>
          router.push(buildUrl({ pageSize: value.toString(), page: "1" }))
        }
        availablePageSizes={PAGE_SIZE_OPTIONS}
        recordName={t("settings.audit.logs")}
      />
    </div>
  );
}

function getActionVariant(action: string) {
  switch (action) {
    case "CREATE":
      return "default"; // or "success" if defined
    case "UPDATE":
      return "secondary"; // or "warning"
    case "DELETE":
      return "destructive";
    default:
      return "outline";
  }
}

function getDetailsText(
  log: AuditLogListItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  if (log.field === "ENTITY") {
    return log.action === "CREATE"
      ? t("settings.audit.resourceCreated")
      : t("settings.audit.resourceDeleted");
  }
  return t("settings.audit.changedField", {
    field: log.field,
    oldValue: log.oldValue ?? t("settings.audit.empty"),
    newValue: log.newValue ?? t("settings.audit.empty"),
  });
}
