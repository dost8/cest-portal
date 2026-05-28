"use client";

import { useState, useEffect } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, CheckCircle2, Circle } from "lucide-react";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

type Permission = {
  id: string;
  action: string;
  label: string;
  description: string;
  module: string;
};

type GroupedPermissions = Record<string, Permission[]>;

interface PermissionMatrixProps {
  selectedPermissions: string[];
  onChange: (permissions: string[]) => void;
  disabled?: boolean;
}

export function PermissionMatrix({
  selectedPermissions,
  onChange,
  disabled = false,
}: PermissionMatrixProps) {
  const { t } = useTranslation();
  const [permissions, setPermissions] = useState<GroupedPermissions>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const fetchPermissions = async () => {
      try {
        const res = await fetch("/api/admin/permissions");
        if (!res.ok) throw new Error(t("roles.permissionsLoadFailed"));
        const data = await res.json();
        setPermissions(data);
      } catch (err) {
        setError(t("roles.permissionsLoadFailed"));
        logger.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchPermissions();
  }, [t]);

  const handleTogglePermission = (action: string) => {
    if (disabled) return;

    if (selectedPermissions.includes(action)) {
      onChange(selectedPermissions.filter((p) => p !== action));
    } else {
      onChange([...selectedPermissions, action]);
    }
  };

  const handleToggleModule = (
    module: string,
    modulePermissions: Permission[],
  ) => {
    if (disabled) return;

    const allActions = modulePermissions.map((p) => p.action);
    const allSelected = allActions.every((action) =>
      selectedPermissions.includes(action),
    );

    if (allSelected) {
      // Deselect all
      onChange(selectedPermissions.filter((p) => !allActions.includes(p)));
    } else {
      // Select all (merge unique)
      const newPermissions = new Set([...selectedPermissions, ...allActions]);
      onChange(Array.from(newPermissions));
    }
  };

  const handleSelectAll = () => {
    if (disabled) return;
    const allActions = Object.values(permissions).flatMap((perms) =>
      perms.map((p) => p.action),
    );
    const newPermissions = new Set([...selectedPermissions, ...allActions]);
    onChange(Array.from(newPermissions));
  };

  const handleDeselectAll = () => {
    if (disabled) return;
    const allActions = Object.values(permissions).flatMap((perms) =>
      perms.map((p) => p.action),
    );
    onChange(selectedPermissions.filter((p) => !allActions.includes(p)));
  };

  const filteredPermissions = Object.entries(permissions).reduce(
    (acc, [module, perms]) => {
      const filtered = perms.filter(
        (p) =>
          p.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
          module.toLowerCase().includes(searchQuery.toLowerCase()),
      );
      if (filtered.length > 0) {
        acc[module] = filtered;
      }
      return acc;
    },
    {} as GroupedPermissions,
  );

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return <div className="text-destructive">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("roles.searchAccess")}
            className="pl-8"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSelectAll}
            disabled={disabled}
            className="flex-1 sm:flex-none"
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            {t("roles.selectAll")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDeselectAll}
            disabled={disabled}
            className="flex-1 sm:flex-none"
          >
            <Circle className="mr-2 h-4 w-4" />
            {t("roles.deselectAll")}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(filteredPermissions).length === 0 ? (
          <div className="col-span-full text-center py-8 text-muted-foreground">
            {t("roles.noAccessFound", { query: searchQuery })}
          </div>
        ) : (
          Object.entries(filteredPermissions).map(([module, perms]) => {
            const allModuleActions = perms.map((p) => p.action);
            const selectedCount = perms.filter((p) =>
              selectedPermissions.includes(p.action),
            ).length;
            const isModuleSelected = allModuleActions.every((action) =>
              selectedPermissions.includes(action),
            );
            const isModuleIndeterminate =
              allModuleActions.some((action) =>
                selectedPermissions.includes(action),
              ) && !isModuleSelected;

            return (
              <Card key={module} className="h-full flex flex-col">
                <CardHeader className="pb-3 bg-muted/30">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-base font-semibold">
                        {module}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {t("roles.permissionsSelectedCount", {
                          selected: selectedCount,
                          total: perms.length,
                        })}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id={`module-${module}`}
                        checked={
                          isModuleSelected ||
                          (isModuleIndeterminate ? "indeterminate" : false)
                        }
                        onCheckedChange={() =>
                          handleToggleModule(module, perms)
                        }
                        disabled={disabled}
                      />
                      <Label htmlFor={`module-${module}`} className="sr-only">
                        {t("roles.selectAllModule", { module })}
                      </Label>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4 flex-1">
                  {perms.map((perm) => (
                    <div
                      key={perm.id}
                      className="flex items-start space-x-2 group hover:bg-muted/50 p-1.5 -mx-1.5 rounded-md transition-colors"
                    >
                      <Checkbox
                        id={perm.id}
                        checked={selectedPermissions.includes(perm.action)}
                        onCheckedChange={() =>
                          handleTogglePermission(perm.action)
                        }
                        disabled={disabled}
                        className="mt-1"
                      />
                      <div className="grid gap-1.5 leading-none">
                        <Label
                          htmlFor={perm.id}
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          {perm.label}
                        </Label>
                        <p className="text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                          {perm.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
