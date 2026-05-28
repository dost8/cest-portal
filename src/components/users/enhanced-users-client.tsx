"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  userFormSchema,
  type UserFormData,
  portalUserRoles,
  provinces,
  provinceLabels,
  roleLabels,
} from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Pencil,
  Loader2,
  Users2,
  UserCheck,
  UserX,
  Shield,
  Trash2,
  CheckCircle,
  MoreHorizontal,
  Download,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PageLayout } from "@/components/layout/page-layout";
import { TableEmptyState } from "@/components/ui/empty-state";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { useTranslation } from "@/hooks/use-translation";
import type { UserListItem, UserStatsData } from "@/lib/user-data";

type User = UserListItem;
type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

interface UserPaginationData {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface AvailableRole {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
}

interface EnhancedUsersClientProps {
  initialUsers: User[];
  availableRoles: AvailableRole[];
  initialPagination: UserPaginationData;
  initialStats: UserStatsData;
}

const passwordStrengthColors = {
  weak: "text-red-600 bg-red-50",
  medium: "text-yellow-600 bg-yellow-50",
  strong: "text-green-600 bg-green-50",
};

const roleLabel = (role: string, t: Translate) => {
  const translated = t(`users.role.${role}`);
  return translated === `users.role.${role}`
    ? roleLabels[role] || role
    : translated;
};

const userStatusLabel = (active: boolean, t: Translate) =>
  active ? t("users.active") : t("users.inactive");

const passwordStrengthLabel = (label: string, t: Translate) =>
  label === "Weak"
    ? t("users.passwordWeak")
    : label === "Medium"
      ? t("users.passwordMedium")
      : t("users.passwordStrong");

const bulkOperationLabel = (operation: string, t: Translate) => {
  const labels: Record<string, string> = {
    activate: t("users.bulk.activate"),
    deactivate: t("users.bulk.deactivate"),
    role_change: t("users.bulk.roleChange"),
    delete: t("users.bulk.delete"),
  };
  return labels[operation] || t("users.bulk.completed");
};

const buildUsersFetchKey = ({
  page,
  pageSize,
  search,
  role,
  status,
  province,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search: string;
  role: string;
  status: string;
  province: string;
  sortField: string;
  sortOrder: "asc" | "desc";
}) =>
  JSON.stringify({
    page,
    pageSize,
    search,
    role,
    status,
    province,
    sortField,
    sortOrder,
  });

const getApiErrorMessage = async (res: Response, fallback: string) => {
  const err = await res.json().catch(() => ({}));
  const fieldErrors = err?.errors?.fieldErrors as
    | Record<string, string[] | undefined>
    | undefined;

  if (fieldErrors) {
    const firstFieldMessage = Object.values(fieldErrors).flat().find(Boolean);
    if (firstFieldMessage) return firstFieldMessage;
  }

  return err?.message || fallback;
};

const getPasswordStrength = (password: string) => {
  let strength = 0;
  if (password.length >= 8) strength++;
  if (password.length >= 12) strength++;
  if (/[A-Z]/.test(password)) strength++;
  if (/[a-z]/.test(password)) strength++;
  if (/[0-9]/.test(password)) strength++;
  if (/[^A-Za-z0-9]/.test(password)) strength++;

  if (strength <= 2)
    return { label: "Weak", color: passwordStrengthColors.weak };
  if (strength <= 4)
    return { label: "Medium", color: passwordStrengthColors.medium };
  return { label: "Strong", color: passwordStrengthColors.strong };
};

export function EnhancedUsersClient({
  initialUsers,
  availableRoles,
  initialPagination,
  initialStats,
}: EnhancedUsersClientProps) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [pagination, setPagination] =
    useState<UserPaginationData>(initialPagination);
  const [stats, setStats] = useState<UserStatsData>(initialStats);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    role: "",
    roleId: "",
    province: "",
    mobile: "",
    password: "",
  });
  const [saving, setSaving] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [showFilters, setShowFilters] = useState(false);
  const [filterRole, setFilterRole] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterProvince, setFilterProvince] = useState("");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [bulkOperation, setBulkOperation] = useState("");
  const [bulkRole, setBulkRole] = useState("");
  const [bulkRoleId, setBulkRoleId] = useState("");
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null);
  const [currentPageState, setCurrentPageState] = useState(
    initialPagination.page,
  );
  const [pageSizeState, setPageSizeState] = useState(
    initialPagination.pageSize,
  );
  const [sortField, setSortField] = useState<string>("role");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const initialFetchKeyRef = useRef(
    buildUsersFetchKey({
      page: initialPagination.page,
      pageSize: initialPagination.pageSize,
      search: "",
      role: "",
      status: "",
      province: "",
      sortField: "role",
      sortOrder: "asc",
    }),
  );
  const [visibleCols, setVisibleCols] = useState({
    select: true,
    name: true,
    email: true,
    role: true,
    province: true,
    mobile: true,
    status: true,
    lastLogin: true,
    createdAt: true,
    actions: true,
  });
  const {
    register,
    handleSubmit,
    setValue,
    reset,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      role: "DATA_MANAGER",
      roleId:
        availableRoles.find((role) => role.name === "DATA_MANAGER")?.id || "",
    },
  });

  const roleOptions = useMemo(
    () => availableRoles.filter((role) => role.name !== "PROJECT_LEADER"),
    [availableRoles],
  );
  const exportUrl = useMemo(() => {
    const params = new URLSearchParams({ format: "xlsx" });

    if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
    if (filterRole) params.set("role", filterRole);
    if (filterStatus) params.set("status", filterStatus);
    if (filterProvince) params.set("province", filterProvince);
    if (sortField) params.set("sortField", sortField);
    params.set("sortOrder", sortOrder);

    return `/api/export/users?${params.toString()}`;
  }, [
    deferredSearch,
    filterProvince,
    filterRole,
    filterStatus,
    sortField,
    sortOrder,
  ]);
  const getSystemRoleId = (roleName: string) =>
    roleOptions.find((role) => role.name === roleName)?.id || "";
  const getRoleProfileLabel = (user: User) =>
    roleLabel(user.roleProfileName, t);
  const columnLabels: Record<string, string> = {
    select: t("users.select"),
    name: t("users.name"),
    email: t("users.email"),
    role: t("users.role"),
    province: t("users.province"),
    mobile: t("users.mobile"),
    status: t("users.status"),
    lastLogin: t("users.lastLogin"),
    createdAt: t("users.created"),
    actions: t("users.actions"),
  };
  const syncProfileForScopeRole = (
    scopeRole: string,
    currentRoleId?: string,
  ) => {
    if (!currentRoleId) return getSystemRoleId(scopeRole);
    const selectedProfile = roleOptions.find(
      (role) => role.id === currentRoleId,
    );
    if (!selectedProfile || selectedProfile.isSystem) {
      return getSystemRoleId(scopeRole);
    }
    return currentRoleId;
  };

  const watchedPassword = watch("password");
  const passwordStrength = watchedPassword
    ? getPasswordStrength(watchedPassword)
    : null;

  const resetCreateDialog = useCallback(() => {
    const defaultRoleId =
      roleOptions.find((role) => role.name === "DATA_MANAGER")?.id || "";
    reset({
      name: "",
      email: "",
      password: "",
      role: "DATA_MANAGER",
      roleId: defaultRoleId,
      province: undefined,
      mobile: "",
    });
  }, [reset, roleOptions]);

  const resetBulkDialog = useCallback(() => {
    setBulkOpen(false);
    setBulkOperation("");
    setBulkRole("");
    setBulkRoleId("");
  }, []);

  const fetchUsers = useCallback(
    async (requestedPage = currentPageState) => {
      setListLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(requestedPage),
          pageSize: String(pageSizeState),
          sort: sortField,
          order: sortOrder,
        });

        if (deferredSearch.trim()) {
          params.set("search", deferredSearch.trim());
        }
        if (filterRole) {
          params.set("role", filterRole);
        }
        if (filterStatus) {
          params.set("status", filterStatus);
        }
        if (filterProvince) {
          params.set("province", filterProvince);
        }

        const res = await fetch(`/api/users?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(t("users.loadFailed"));
        }

        const data = await res.json();

        if (requestedPage > data.totalPages) {
          setCurrentPageState(data.totalPages);
          return;
        }

        setUsers(data.users);
        setPagination({
          total: data.total,
          page: data.page,
          pageSize: data.pageSize,
          totalPages: data.totalPages,
        });
        setStats(data.stats);
      } catch {
        toast({
          title: t("users.loadFailed"),
          variant: "destructive",
        });
      } finally {
        setListLoading(false);
      }
    },
    [
      currentPageState,
      deferredSearch,
      filterProvince,
      filterRole,
      filterStatus,
      pageSizeState,
      sortField,
      sortOrder,
      toast,
      t,
    ],
  );

  useEffect(() => {
    const fetchKey = buildUsersFetchKey({
      page: currentPageState,
      pageSize: pageSizeState,
      search: deferredSearch.trim(),
      role: filterRole,
      status: filterStatus,
      province: filterProvince,
      sortField,
      sortOrder,
    });

    if (fetchKey === initialFetchKeyRef.current) {
      return;
    }

    void fetchUsers();
  }, [
    currentPageState,
    deferredSearch,
    fetchUsers,
    filterProvince,
    filterRole,
    filterStatus,
    pageSizeState,
    sortField,
    sortOrder,
  ]);

  const onSubmit = async (data: UserFormData) => {
    setSaving(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, t("users.createFailed")));
      }
      toast({ title: t("users.createSuccess") });
      resetCreateDialog();
      setOpen(false);
      await fetchUsers();
    } catch (error: any) {
      toast({ title: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (user: User) => {
    setEditUser(user);
    setEditForm({
      name: user.name,
      role: user.role,
      roleId: user.roleId || getSystemRoleId(user.role),
      province: user.province || "",
      mobile: user.mobile || "",
      password: "",
    });
    setEditOpen(true);
  };

  const handleEditSave = async () => {
    if (!editUser) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: editForm.name,
        role: editForm.role,
        roleId: editForm.roleId || undefined,
        province: editForm.province || null,
        mobile: editForm.mobile || null,
      };
      if (editForm.password) payload.password = editForm.password;
      const res = await fetch(`/api/users/${editUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok)
        throw new Error(await getApiErrorMessage(res, t("users.updateFailed")));
      const result = await res.json();
      toast({ title: t("users.updateSuccess") });
      setEditOpen(false);
      setEditUser(null);

      if (result.currentUserDeactivated || result.currentUserAccessChanged) {
        await signOut({ callbackUrl: "/login" });
        return;
      }

      await fetchUsers();
    } catch (error: any) {
      toast({ title: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteUserId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${deleteUserId}/soft-delete`, {
        method: "PATCH",
      });
      if (!res.ok)
        throw new Error((await res.json()).message || t("users.deleteFailed"));
      toast({ title: t("users.deleteSuccess") });
      setSelectedItems((prev) => {
        const next = new Set(prev);
        next.delete(deleteUserId);
        return next;
      });
      await fetchUsers();
    } catch (error: any) {
      toast({ title: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
      setDeleteUserId(null);
    }
  };

  const toggleActive = async (id: string, active: boolean) => {
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, t("users.updateFailed")));
      }
      const result = await res.json();
      toast({
        title: active
          ? t("users.activateSuccess")
          : t("users.deactivateSuccess"),
      });

      if (!active && result.currentUserDeactivated) {
        await signOut({ callbackUrl: "/login?error=AccountInactive" });
        return;
      }

      await fetchUsers();
    } catch (error: any) {
      toast({
        title: error.message || t("users.updateFailed"),
        variant: "destructive",
      });
    }
  };

  const handleBulkOperation = async () => {
    if (selectedItems.size === 0) {
      toast({ title: t("users.noUsersSelected"), variant: "destructive" });
      return;
    }

    if (!bulkOperation) {
      toast({ title: t("users.selectOperation"), variant: "destructive" });
      return;
    }

    if (bulkOperation === "role_change" && !bulkRole && !bulkRoleId) {
      toast({ title: t("users.selectRoleOrProfile"), variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        userIds: Array.from(selectedItems),
        operation: bulkOperation,
        ...(bulkRole ? { role: bulkRole } : {}),
        roleId:
          bulkRoleId || (bulkRole ? getSystemRoleId(bulkRole) : undefined),
      };

      const res = await fetch("/api/users/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, t("users.bulkFailed")));
      }
      const result = await res.json();

      toast({ title: bulkOperationLabel(bulkOperation, t) });
      setSelectedItems(new Set());
      resetBulkDialog();

      if (result.currentUserDeactivated || result.currentUserAccessChanged) {
        await signOut({
          callbackUrl: result.currentUserDeactivated
            ? "/login?error=AccountInactive"
            : "/login",
        });
        return;
      }

      await fetchUsers();
    } catch (error: any) {
      toast({ title: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleImport = async (file: File) => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/users/import", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || t("users.importFailed"));
      }

      const result = await res.json();
      toast({
        title: t("users.importCompleted"),
        description: t("users.importSummary", {
          count: result.imported,
          errors: result.errors?.length || 0,
        }),
      });
      await fetchUsers();
    } catch (error: any) {
      toast({ title: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggleCol = (col: string) => {
    setVisibleCols((prev) => ({
      ...prev,
      [col]: !prev[col as keyof typeof visibleCols],
    }));
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedItems(newSelected);
  };

  const currentPageIds = users.map((u) => u.id);
  const allVisibleSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedItems.has(id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const nextSelected = new Set(selectedItems);
      currentPageIds.forEach((id) => nextSelected.delete(id));
      setSelectedItems(nextSelected);
      return;
    }

    if (currentPageIds.length === 0) {
      setSelectedItems(new Set());
    } else {
      const nextSelected = new Set(selectedItems);
      currentPageIds.forEach((id) => nextSelected.add(id));
      setSelectedItems(nextSelected);
    }
  };

  const canManage = can(Permissions.USER_MANAGE);
  const tableVisibleCols = {
    ...visibleCols,
    select: canManage && visibleCols.select,
    actions: canManage && visibleCols.actions,
  };
  const columnVisibilityOptions = Object.fromEntries(
    Object.entries(tableVisibleCols).filter(
      ([key]) => canManage || (key !== "select" && key !== "actions"),
    ),
  );

  const kpiCards = [
    {
      title: t("users.totalUsers"),
      value: stats.totalUsers,
      icon: Users2,
      color: KPI_COLORS.slate.color,
      bg: KPI_COLORS.slate.bg,
    },
    {
      title: t("users.active"),
      value: stats.activeUsers,
      icon: UserCheck,
      color: KPI_COLORS.green.color,
      bg: KPI_COLORS.green.bg,
    },
    {
      title: t("users.inactive"),
      value: stats.inactiveUsers,
      icon: UserX,
      color: KPI_COLORS.red.color,
      bg: KPI_COLORS.red.bg,
    },
    {
      title: t("users.admins"),
      value: stats.adminUsers,
      icon: Shield,
      color: KPI_COLORS.purple.color,
      bg: KPI_COLORS.purple.bg,
    },
  ];

  const headerActions = (
    <div className="flex flex-wrap gap-2">
      {canManage && selectedItems.size > 0 && (
        <Button
          onClick={() => setBulkOpen(true)}
          variant="outline"
          size="sm"
          className="h-9"
        >
          <MoreHorizontal className="mr-2 h-4 w-4" />
          {t("users.bulkActions", { count: selectedItems.size })}
        </Button>
      )}
      <Button variant="outline" size="sm" className="h-9" asChild>
        <a href={exportUrl} download>
          <Download className="mr-2 h-4 w-4" />
          {t("users.exportExcel")}
        </a>
      </Button>
      {canManage && (
        <SpreadsheetImportDialog
          buttonLabel={t("users.import.buttonLabel")}
          buttonClassName="h-9"
          buttonSize="sm"
          title={t("users.import.title")}
          description={t("users.import.description")}
          importLabel={t("users.import.importLabel")}
          onImport={handleImport}
          templateUrl="/import-templates/users.csv"
        />
      )}
      {canManage && (
        <Dialog
          open={open}
          onOpenChange={(nextOpen) => {
            setOpen(nextOpen);
            if (!nextOpen) {
              resetCreateDialog();
            }
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm" className="h-9">
              <Plus className="mr-2 h-4 w-4" />
              {t("users.addUser")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{t("users.createTitle")}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleSubmit(onSubmit as any)}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label>{t("users.fullNameRequired")}</Label>
                <Input {...register("name")} />
                {errors.name && (
                  <p className="text-sm text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("users.emailRequired")}</Label>
                <Input type="email" {...register("email")} />
                {errors.email && (
                  <p className="text-sm text-destructive">
                    {errors.email.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("users.passwordRequired")}</Label>
                <Input type="password" {...register("password")} />
                {errors.password && (
                  <p className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                )}
                {passwordStrength && (
                  <div
                    className={cn(
                      "px-2 py-1 rounded text-xs font-medium",
                      passwordStrength.color,
                    )}
                  >
                    {t("users.passwordStrength", {
                      strength: passwordStrengthLabel(
                        passwordStrength.label,
                        t,
                      ),
                    })}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("users.scopeRoleRequired")}</Label>
                <Select
                  value={watch("role")}
                  onValueChange={(v) => {
                    setValue("role", v as any);
                    setValue(
                      "roleId",
                      syncProfileForScopeRole(v, watch("roleId")),
                    );
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {portalUserRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {roleLabel(r, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.role && (
                  <p className="text-sm text-destructive">
                    {errors.role.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("users.accessProfileRequired")}</Label>
                <Select
                  value={watch("roleId") || getSystemRoleId("DATA_MANAGER")}
                  onValueChange={(v) => setValue("roleId", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("users.chooseAccessProfile")} />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {roleLabel(role.name, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.roleId && (
                  <p className="text-sm text-destructive">
                    {errors.roleId.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("users.provinceScoped")}</Label>
                <Select
                  value={watch("province") || "none"}
                  onValueChange={(v) =>
                    setValue("province", v === "none" ? undefined : (v as any))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("users.chooseProvince")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("users.none")}</SelectItem>
                    {provinces.map((p) => (
                      <SelectItem key={p} value={p}>
                        {provinceLabels[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("users.mobile")}</Label>
                <Input
                  {...register("mobile")}
                  placeholder={t("users.mobilePlaceholder")}
                />
                {errors.mobile && (
                  <p className="text-sm text-destructive">
                    {errors.mobile.message}
                  </p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("users.create")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );

  const filterContent = (
    <>
      <FilterField label={t("users.accessProfile")}>
        <Select
          value={filterRole || "all"}
          onValueChange={(v) => setFilterRole(v === "all" ? "" : v)}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("users.filterAccessProfile")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("users.allAccessProfiles")}</SelectItem>
            {roleOptions.map((role) => (
              <SelectItem key={role.id} value={role.name}>
                {roleLabel(role.name, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("users.status")}>
        <Select
          value={filterStatus || "all"}
          onValueChange={(v) => setFilterStatus(v === "all" ? "" : v)}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("logbook.filters.statusPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("logbook.filters.allStatuses")}
            </SelectItem>
            <SelectItem value="active">{t("users.active")}</SelectItem>
            <SelectItem value="inactive">{t("users.inactive")}</SelectItem>
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("users.province")}>
        <Select
          value={filterProvince || "all"}
          onValueChange={(v) => setFilterProvince(v === "all" ? "" : v)}
        >
          <SelectTrigger>
            <SelectValue
              placeholder={t("notif.log.filters.provincePlaceholder")}
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("notif.log.filters.allProvinces")}
            </SelectItem>
            {provinces.map((p) => (
              <SelectItem key={p} value={p}>
                {provinceLabels[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>
    </>
  );

  return (
    <PageLayout
      header={{
        title: t("users.title"),
        description: t("users.description"),
        actions: headerActions,
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      <DataTableFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setCurrentPageState(1);
        }}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        filterContent={filterContent}
        visibleColumns={columnVisibilityOptions}
        onToggleColumn={toggleCol}
        columnLabels={columnLabels}
        searchPlaceholder={t("users.searchPlaceholder")}
        hasActiveFilters={Boolean(filterRole || filterStatus || filterProvince)}
        onClearFilters={() => {
          setFilterRole("");
          setFilterStatus("");
          setFilterProvince("");
          setCurrentPageState(1);
        }}
      />

      <DataTableCard>
        <div
          className={`w-full overflow-x-auto transition-opacity ${listLoading ? "opacity-60" : ""}`}
        >
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_td]:py-2 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                {tableVisibleCols.select && (
                  <TableHead>
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={toggleSelectAll}
                    />
                  </TableHead>
                )}
                {tableVisibleCols.name && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("name")}
                  >
                    {t("users.name")} <SortIcon field="name" />
                  </TableHead>
                )}
                {tableVisibleCols.email && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("email")}
                  >
                    {t("users.email")} <SortIcon field="email" />
                  </TableHead>
                )}
                {tableVisibleCols.role && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("role")}
                  >
                    {t("users.role")} <SortIcon field="role" />
                  </TableHead>
                )}
                {tableVisibleCols.province && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("province")}
                  >
                    {t("users.province")} <SortIcon field="province" />
                  </TableHead>
                )}
                {tableVisibleCols.mobile && (
                  <TableHead className="whitespace-nowrap">
                    {t("users.mobile")}
                  </TableHead>
                )}
                {tableVisibleCols.status && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("status")}
                  >
                    {t("users.status")} <SortIcon field="status" />
                  </TableHead>
                )}
                {tableVisibleCols.lastLogin && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("lastLogin")}
                  >
                    {t("users.lastLogin")} <SortIcon field="lastLogin" />
                  </TableHead>
                )}
                {tableVisibleCols.createdAt && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("createdAt")}
                  >
                    {t("users.created")} <SortIcon field="createdAt" />
                  </TableHead>
                )}
                {tableVisibleCols.actions && (
                  <TableHead>{t("users.actions")}</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableEmptyState
                  colSpan={
                    Object.values(tableVisibleCols).filter(Boolean).length
                  }
                  title={t("users.emptyTitle")}
                  description={t("users.emptyDescription")}
                />
              ) : (
                users.map((user) => (
                  <TableRow key={user.id}>
                    {tableVisibleCols.select && (
                      <TableCell>
                        <Checkbox
                          checked={selectedItems.has(user.id)}
                          onCheckedChange={() => toggleSelect(user.id)}
                        />
                      </TableCell>
                    )}
                    {tableVisibleCols.name && (
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/users/${user.id}`}
                            className="hover:underline"
                          >
                            {user.name}
                          </Link>
                          {user.lastLogin && (
                            <CheckCircle
                              className="h-3 w-3 text-green-500"
                              aria-label={t("users.recentlyActive")}
                            />
                          )}
                        </div>
                      </TableCell>
                    )}
                    {tableVisibleCols.email && (
                      <TableCell>{user.email}</TableCell>
                    )}
                    {tableVisibleCols.role && (
                      <TableCell>
                        <Badge variant="outline">
                          {getRoleProfileLabel(user)}
                        </Badge>
                      </TableCell>
                    )}
                    {tableVisibleCols.province && (
                      <TableCell>
                        {user.province ? provinceLabels[user.province] : "-"}
                      </TableCell>
                    )}
                    {tableVisibleCols.mobile && (
                      <TableCell>{user.mobile ? user.mobile : "-"}</TableCell>
                    )}
                    {tableVisibleCols.status && (
                      <TableCell>
                        <Badge variant={user.active ? "default" : "secondary"}>
                          {userStatusLabel(user.active, t)}
                        </Badge>
                      </TableCell>
                    )}
                    {tableVisibleCols.lastLogin && (
                      <TableCell className="text-sm">
                        {user.lastLogin
                          ? format(
                              new Date(user.lastLogin),
                              "MMM d, yyyy HH:mm",
                            )
                          : t("users.never")}
                      </TableCell>
                    )}
                    {tableVisibleCols.createdAt && (
                      <TableCell className="text-sm">
                        {format(new Date(user.createdAt), "MMM d, yyyy")}
                      </TableCell>
                    )}
                    {tableVisibleCols.actions && (
                      <TableCell className="whitespace-nowrap">
                        <div className="flex gap-0.5">
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 sm:h-7 sm:w-7"
                              onClick={() =>
                                toggleActive(user.id, !user.active)
                              }
                              aria-label={
                                user.active
                                  ? t("users.deactivateUser")
                                  : t("users.activateUser")
                              }
                            >
                              {user.active ? (
                                <UserX className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              ) : (
                                <UserCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              )}
                            </Button>
                          )}
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                              onClick={() => openEdit(user)}
                              aria-label={t("users.editUser")}
                            >
                              <Pencil className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            </Button>
                          )}
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button-delete"
                              onClick={() => setDeleteUserId(user.id)}
                              aria-label={t("users.deleteUser")}
                            >
                              <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <Pagination
          currentPage={currentPageState}
          totalPages={pagination.totalPages}
          onPageChange={setCurrentPageState}
          totalCount={pagination.total}
          pageSize={pageSizeState}
          onPageSizeChange={(newSize) => {
            setPageSizeState(newSize);
            setCurrentPageState(1);
          }}
          recordName={t("users.recordName")}
        />
      </DataTableCard>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditUser(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("users.editUser")}</DialogTitle>
          </DialogHeader>
          {editUser && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("users.fullName")}</Label>
                <Input
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{t("users.email")}</Label>
                <Input value={editUser.email} disabled className="bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>{t("users.scopeRole")}</Label>
                <Select
                  value={editForm.role}
                  onValueChange={(v) =>
                    setEditForm({
                      ...editForm,
                      role: v,
                      roleId: syncProfileForScopeRole(v, editForm.roleId),
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {portalUserRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {roleLabel(r, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("users.accessProfile")}</Label>
                <Select
                  value={editForm.roleId}
                  onValueChange={(v) => setEditForm({ ...editForm, roleId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("users.chooseAccessProfile")} />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {roleLabel(role.name, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("users.province")}</Label>
                <Select
                  value={editForm.province || "none"}
                  onValueChange={(v) =>
                    setEditForm({
                      ...editForm,
                      province: v === "none" ? "" : v,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("users.selectProvinceOptional")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("users.none")}</SelectItem>
                    {provinces.map((p) => (
                      <SelectItem key={p} value={p}>
                        {provinceLabels[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("users.mobile")}</Label>
                <Input
                  value={editForm.mobile}
                  onChange={(e) =>
                    setEditForm({ ...editForm, mobile: e.target.value })
                  }
                  placeholder={t("users.mobilePlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("users.newPasswordOptional")}</Label>
                <Input
                  type="password"
                  value={editForm.password}
                  onChange={(e) =>
                    setEditForm({ ...editForm, password: e.target.value })
                  }
                  placeholder={t("users.newPasswordPlaceholder")}
                />
              </div>
              <Button
                onClick={handleEditSave}
                disabled={saving || !editForm.name}
                className="w-full"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("users.saveChanges")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={bulkOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            resetBulkDialog();
            return;
          }
          setBulkOpen(nextOpen);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("users.bulkOperations")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("users.operation")}</Label>
              <Select value={bulkOperation} onValueChange={setBulkOperation}>
                <SelectTrigger>
                  <SelectValue placeholder={t("users.chooseOperation")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="activate">
                    {t("users.bulk.activate")}
                  </SelectItem>
                  <SelectItem value="deactivate">
                    {t("users.bulk.deactivate")}
                  </SelectItem>
                  <SelectItem value="role_change">
                    {t("users.bulk.roleChange")}
                  </SelectItem>
                  <SelectItem value="delete">
                    {t("users.bulk.delete")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            {bulkOperation === "role_change" && (
              <>
                <div className="space-y-2">
                  <Label>{t("users.newScopeRole")}</Label>
                  <Select
                    value={bulkRole}
                    onValueChange={(value) => {
                      setBulkRole(value);
                      setBulkRoleId(syncProfileForScopeRole(value, bulkRoleId));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("users.chooseRole")} />
                    </SelectTrigger>
                    <SelectContent>
                      {portalUserRoles.map((r) => (
                        <SelectItem key={r} value={r}>
                          {roleLabel(r, t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("users.newAccessProfile")}</Label>
                  <Select value={bulkRoleId} onValueChange={setBulkRoleId}>
                    <SelectTrigger>
                      <SelectValue
                        placeholder={t("users.chooseAccessProfile")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {roleOptions.map((role) => (
                        <SelectItem key={role.id} value={role.id}>
                          {roleLabel(role.name, t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="p-3 bg-muted rounded">
              <p className="text-sm text-muted-foreground">
                {t("users.selectedCount", { count: selectedItems.size })}
              </p>
              {bulkOperation && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {bulkOperationLabel(bulkOperation, t)}
                </p>
              )}
            </div>
            <Button
              onClick={handleBulkOperation}
              disabled={
                saving ||
                !bulkOperation ||
                (bulkOperation === "role_change" && !bulkRole && !bulkRoleId)
              }
              className="w-full"
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {bulkOperation
                ? bulkOperationLabel(bulkOperation, t)
                : t("users.chooseOperation")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteUserId}
        onOpenChange={(open) => {
          if (!open) setDeleteUserId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("users.deleteUser")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("users.softDeleteDescription")}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleteUserId(null)}
              disabled={saving}
            >
              {t("users.cancel")}
            </Button>
            <Button
              onClick={handleSoftDelete}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {saving ? t("users.deleting") : t("users.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
