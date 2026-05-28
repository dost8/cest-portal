"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { PermissionMatrix } from "./permission-matrix";
import { useTranslation } from "@/hooks/use-translation";

const roleSchema = z.object({
  name: z.string().min(2, "Role name must be at least 2 characters."),
  description: z.string().optional(),
  permissions: z.array(z.string()).min(1, "Select at least one permission."),
});

type RoleFormValues = z.infer<typeof roleSchema>;

import { PageHeader } from "@/components/layout/page-layout";
import { Edit, Loader2, Save, ArrowLeft } from "lucide-react";
import Link from "next/link";

interface RoleFormProps {
  initialData?: {
    id: string;
    name: string;
    description?: string;
    permissions: string[];
    isSystem: boolean;
  };
  mode?: "create" | "edit" | "view";
}

export function RoleForm({ initialData, mode = "create" }: RoleFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const isViewMode = mode === "view";
  const isSystemRole = Boolean(initialData?.isSystem);

  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: {
      name: initialData?.name || "",
      description: initialData?.description || "",
      permissions: initialData?.permissions || [],
    },
  });

  // Warn about unsaved changes
  useEffect(() => {
    if (isViewMode) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [form.formState.isDirty, isViewMode]);

  const onSubmit = async (data: RoleFormValues) => {
    setLoading(true);
    try {
      const url = initialData
        ? `/api/admin/roles/${initialData.id}`
        : "/api/admin/roles";
      const method = initialData ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || t("common.unexpectedError"));
      }

      toast({
        title: initialData
          ? t("roles.updateSuccess")
          : t("roles.createSuccess"),
        description: t(
          initialData
            ? "roles.updateSuccessDescription"
            : "roles.createSuccessDescription",
          { name: data.name },
        ),
      });

      router.push("/admin/roles");
      router.refresh();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("roles.error"),
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const getBackUrl = () => "/admin/roles";

  const getBackLabel = () => t("roles.backToRoles");

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          mode === "create"
            ? t("roles.create")
            : isViewMode
              ? t("roles.viewRole")
              : t("roles.editRole")
        }
        description={
          mode === "create"
            ? t("roles.createDescription")
            : isViewMode
              ? t("roles.viewDescription")
              : t("roles.editDescription")
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={getBackUrl()}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {getBackLabel()}
              </Link>
            </Button>
            {isViewMode && initialData ? (
              !isSystemRole && (
                <Button type="button" size="sm" asChild>
                  <Link href={`/admin/roles/${initialData.id}?mode=edit`}>
                    <Edit className="mr-2 h-4 w-4" />
                    {t("roles.editRole")}
                  </Link>
                </Button>
              )
            ) : (
              <Button
                type="submit"
                size="sm"
                disabled={loading}
                onClick={form.handleSubmit(onSubmit)}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <Save className="mr-2 h-4 w-4" />
                {mode === "create" ? t("roles.create") : t("users.saveChanges")}
              </Button>
            )}
          </div>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("roles.roleName")}</FormLabel>
                  <FormControl>
                    <Input
                      disabled={loading || isViewMode || initialData?.isSystem}
                      placeholder={t("roles.roleNamePlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("roles.roleDescription")}</FormLabel>
                  <FormControl>
                    <Textarea
                      disabled={loading || isViewMode || isSystemRole}
                      placeholder={t("roles.descriptionPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">{t("roles.permissions")}</h3>
            </div>
            <FormField
              control={form.control}
              name="permissions"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <PermissionMatrix
                      selectedPermissions={field.value}
                      onChange={field.onChange}
                      disabled={loading || isViewMode || isSystemRole}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </form>
      </Form>
    </div>
  );
}
