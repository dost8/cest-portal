"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  Edit,
  Shield,
  Users,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Lock,
  Trash2,
  Eye,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { TableEmptyState } from "@/components/ui/empty-state";
import type { RoleListItem, RoleStatsData } from "@/lib/role-data";
import { useTranslation } from "@/hooks/use-translation";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface RolePaginationData {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface RoleListClientProps {
  initialRoles: RoleListItem[];
  initialPagination: RolePaginationData;
  initialStats: RoleStatsData;
}

const buildRolesFetchKey = ({
  page,
  pageSize,
  search,
  type,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search: string;
  type: "all" | "system" | "custom";
  sortField: "name" | "updatedAt" | "users" | "permissions";
  sortOrder: "asc" | "desc";
}) =>
  JSON.stringify({
    page,
    pageSize,
    search,
    type,
    sortField,
    sortOrder,
  });

export function RoleListClient({
  initialRoles,
  initialPagination,
  initialStats,
}: RoleListClientProps) {
  const { t } = useTranslation();
  const [roles, setRoles] = useState<RoleListItem[]>(initialRoles);
  const [pagination, setPagination] =
    useState<RolePaginationData>(initialPagination);
  const [stats, setStats] = useState<RoleStatsData>(initialStats);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.pageSize);
  const [sortField, setSortField] = useState<
    "name" | "updatedAt" | "users" | "permissions"
  >("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    name: true,
    description: true,
    users: true,
    permissions: true,
    updatedAt: true,
  });
  const [typeFilter, setTypeFilter] = useState<"all" | "system" | "custom">(
    "all",
  );
  const initialFetchKeyRef = useRef(
    buildRolesFetchKey({
      page: initialPagination.page,
      pageSize: initialPagination.pageSize,
      search: "",
      type: "all",
      sortField: "name",
      sortOrder: "asc",
    }),
  );

  const fetchRoles = useCallback(
    async (requestedPage = currentPage) => {
      setListLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(requestedPage),
          pageSize: String(pageSize),
          sort: sortField,
          order: sortOrder,
        });

        if (deferredSearch.trim()) {
          params.set("search", deferredSearch.trim());
        }
        if (typeFilter !== "all") {
          params.set("type", typeFilter);
        }

        const res = await fetch(`/api/admin/roles?${params.toString()}`);
        if (!res.ok) {
          throw new Error(t("roles.loadFailed"));
        }

        const data = await res.json();

        if (requestedPage > data.totalPages) {
          setCurrentPage(data.totalPages);
          return;
        }

        setRoles(data.roles);
        setPagination({
          total: data.total,
          page: data.page,
          pageSize: data.pageSize,
          totalPages: data.totalPages,
        });
        setStats(data.stats);
      } catch {
        toast({
          variant: "destructive",
          title: t("roles.error"),
          description: t("roles.loadFailed"),
        });
      } finally {
        setListLoading(false);
      }
    },
    [
      currentPage,
      deferredSearch,
      pageSize,
      sortField,
      sortOrder,
      typeFilter,
      t,
    ],
  );

  useEffect(() => {
    const fetchKey = buildRolesFetchKey({
      page: currentPage,
      pageSize,
      search: deferredSearch.trim(),
      type: typeFilter,
      sortField,
      sortOrder,
    });

    if (fetchKey === initialFetchKeyRef.current) {
      return;
    }

    void fetchRoles();
  }, [
    currentPage,
    deferredSearch,
    fetchRoles,
    pageSize,
    sortField,
    sortOrder,
    typeFilter,
  ]);

  const toggleCol = (col: string) => {
    setVisibleCols((prev) => ({
      ...prev,
      [col]: !prev[col as keyof typeof visibleCols],
    }));
  };

  const handleSort = (
    field: "name" | "updatedAt" | "users" | "permissions",
  ) => {
    const newOrder =
      sortField === field && sortOrder === "asc" ? "desc" : "asc";
    setSortField(field);
    setSortOrder(newOrder);
    setCurrentPage(1);
  };

  const SortIcon = ({
    field,
  }: {
    field: "name" | "updatedAt" | "users" | "permissions";
  }) => {
    if (sortField !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/roles/${deleteId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({
          variant: "destructive",
          title: t("roles.error"),
          description: t("roles.deleteFailedAssigned"),
        });
        return;
      }

      toast({
        title: t("roles.deleteSuccess"),
        description: t("roles.deleteSuccessDescription"),
      });
      await fetchRoles();
    } catch {
      toast({
        variant: "destructive",
        title: t("roles.error"),
        description: t("common.unexpectedError"),
      });
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const kpiCards = [
    {
      title: t("roles.kpi.total"),
      value: stats.totalRoles,
      icon: Shield,
      ...KPI_COLORS.total,
    },
    {
      title: t("roles.kpi.system"),
      value: stats.systemRoles,
      icon: Lock,
      ...KPI_COLORS.blue,
    },
    {
      title: t("roles.kpi.custom"),
      value: stats.customRoles,
      icon: Edit,
      ...KPI_COLORS.green,
    },
    {
      title: t("roles.kpi.assignedUsers"),
      value: stats.totalUsers,
      icon: Users,
      ...KPI_COLORS.purple,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("roles.title"),
        description: t("roles.description"),
        actions: (
          <Button asChild size="sm" className="h-9">
            <Link href="/admin/roles/new">
              <Plus className="mr-2 h-4 w-4" />
              {t("roles.create")}
            </Link>
          </Button>
        ),
      }}
      kpiCards={kpiCards}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
    >
      <DataTableFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setCurrentPage(1);
        }}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        visibleColumns={visibleCols}
        onToggleColumn={toggleCol}
        columnLabels={{
          name: t("roles.roleName"),
          description: t("roles.roleDescription"),
          users: t("roles.users"),
          permissions: t("roles.permissions"),
          updatedAt: t("roles.lastUpdated"),
        }}
        searchPlaceholder={t("roles.searchPlaceholder")}
        hasActiveFilters={typeFilter !== "all"}
        onClearFilters={() => {
          setTypeFilter("all");
          setCurrentPage(1);
        }}
        filterContent={
          <FilterField label={t("roles.roleType")}>
            <Select
              value={typeFilter}
              onValueChange={(value) => {
                setTypeFilter(value as "all" | "system" | "custom");
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("roles.filterByRole")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("roles.allRoles")}</SelectItem>
                <SelectItem value="system">{t("roles.systemRoles")}</SelectItem>
                <SelectItem value="custom">{t("roles.customRoles")}</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        }
      />

      <DataTableCard>
        <div
          className={`w-full overflow-x-auto transition-opacity ${listLoading ? "opacity-60" : ""}`}
        >
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_td]:py-2 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                {visibleCols.name && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("name")}
                  >
                    {t("roles.roleName")} <SortIcon field="name" />
                  </TableHead>
                )}
                {visibleCols.description && (
                  <TableHead>{t("roles.roleDescription")}</TableHead>
                )}
                {visibleCols.users && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("users")}
                  >
                    {t("roles.users")} <SortIcon field="users" />
                  </TableHead>
                )}
                {visibleCols.permissions && (
                  <TableHead>{t("roles.permissions")}</TableHead>
                )}
                {visibleCols.updatedAt && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("updatedAt")}
                  >
                    {t("roles.lastUpdated")} <SortIcon field="updatedAt" />
                  </TableHead>
                )}
                <TableHead>{t("users.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.length === 0 && (
                <TableEmptyState
                  colSpan={
                    Object.values(visibleCols).filter(Boolean).length + 1
                  }
                  title={t("roles.emptyTitle")}
                  description={t("roles.emptyDescription")}
                />
              )}
              {roles.map((role) => (
                <TableRow key={role.id}>
                  {visibleCols.name && (
                    <TableCell className="font-medium">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold">{role.name}</span>
                        {role.isSystem && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] h-5 px-1.5"
                          >
                            {t("roles.system")}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                  )}
                  {visibleCols.description && (
                    <TableCell className="max-w-[200px] truncate text-muted-foreground">
                      {role.description || "-"}
                    </TableCell>
                  )}
                  {visibleCols.users && (
                    <TableCell>
                      <div className="flex items-center space-x-1">
                        <span>{role._count.users}</span>
                      </div>
                    </TableCell>
                  )}
                  {visibleCols.permissions && (
                    <TableCell>
                      <span className="text-muted-foreground text-xs">
                        {t("roles.permissionsCount", {
                          count: role._count.permissions,
                        })}
                      </span>
                    </TableCell>
                  )}
                  {visibleCols.updatedAt && (
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {format(new Date(role.updatedAt), "MMM d, yyyy")}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    <div className="flex justify-start gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                        asChild
                      >
                        <Link href={`/admin/roles/${role.id}?mode=view`}>
                          <span className="sr-only">{t("roles.viewRole")}</span>
                          <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Link>
                      </Button>

                      {role.isSystem ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7"
                          disabled
                          aria-label={t("roles.systemCannotEdit")}
                        >
                          <Edit className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                          asChild
                        >
                          <Link href={`/admin/roles/${role.id}?mode=edit`}>
                            <span className="sr-only">
                              {t("roles.editRole")}
                            </span>
                            <Edit className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          </Link>
                        </Button>
                      )}

                      {role.isSystem ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7"
                          disabled
                          aria-label={t("roles.systemCannotDelete")}
                        >
                          <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button-delete"
                          onClick={() => setDeleteId(role.id)}
                          aria-label={t("roles.deleteRole")}
                        >
                          <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalPages={pagination.totalPages}
          onPageChange={setCurrentPage}
          totalCount={pagination.total}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          recordName={t("roles.recordName")}
        />
      </DataTableCard>

      <Dialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("roles.deleteRole")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("roles.deleteConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              {t("users.cancel")}
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("users.deleting") : t("users.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
