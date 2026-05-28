"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/use-permissions";
import { useTranslation } from "@/hooks/use-translation";
import { Permissions } from "@/config/permissions";
import {
  MoreHorizontal,
  Download,
  Trash2,
  Edit,
  CheckCircle,
  XCircle,
  Mail,
  Archive,
} from "lucide-react";

interface BulkActionsProps {
  selectedIds: string[];
  selectedProjects: any[];
  onSelectionChange: (ids: string[]) => void;
  onRefresh: () => void;
  role: string;
}

export function BulkActions({
  selectedIds,
  selectedProjects: _selectedProjects,
  onSelectionChange,
  onRefresh,
  role: _role,
}: BulkActionsProps) {
  const { can } = usePermissions();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [selectedAction, setSelectedAction] = useState<string>("");

  const canBulkEdit = can(Permissions.PROJECT_EDIT);
  const canBulkDelete = can(Permissions.PROJECT_DELETE);

  const readErrorMessage = async (response: Response, fallback: string) => {
    try {
      const payload = await response.json();
      return payload.error || payload.message || fallback;
    } catch {
      return fallback;
    }
  };

  const handleBulkExport = async (format: "xlsx" | "csv") => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      selectedIds.forEach((id) => params.append("ids", id));

      const response = await fetch(
        `/api/projects/export?format=${format}&${params.toString()}`,
      );
      if (!response.ok) throw new Error(t("projects.bulk.exportFailed"));

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `projects-bulk-export.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast({
        title: t("common.success"),
        description: t("projects.bulk.exported", { count: selectedIds.length }),
      });
    } catch {
      toast({
        title: t("common.error"),
        description: t("projects.bulk.exportFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/projects/bulk-delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(response, t("projects.bulk.deleteFailed")),
        );
      }

      toast({
        title: t("common.success"),
        description: t("projects.bulk.deleted", { count: selectedIds.length }),
      });
      onSelectionChange([]);
      onRefresh();
    } catch (error: any) {
      toast({
        title: t("common.error"),
        description: error.message || t("projects.bulk.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setDeleteDialogOpen(false);
    }
  };

  const handleBulkStatusUpdate = async (newStatus: string) => {
    setLoading(true);
    try {
      const response = await fetch("/api/projects/bulk-update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          updates: { status: newStatus },
        }),
      });

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(
            response,
            t("projects.bulk.statusUpdateFailed"),
          ),
        );
      }

      toast({
        title: t("common.success"),
        description: t("projects.bulk.statusUpdated", {
          count: selectedIds.length,
          status: newStatus,
        }),
      });
      onSelectionChange([]);
      onRefresh();
    } catch (error: any) {
      toast({
        title: t("common.error"),
        description: error.message || t("projects.bulk.statusUpdateFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setStatusDialogOpen(false);
    }
  };

  const handleBulkNotification = async (type: "reminder" | "deadline") => {
    setLoading(true);
    try {
      const response = await fetch("/api/projects/bulk-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          type,
        }),
      });

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(
            response,
            t("projects.bulk.notificationFailed"),
          ),
        );
      }

      toast({
        title: t("common.success"),
        description: t("projects.bulk.notificationsSent", {
          type,
          count: selectedIds.length,
        }),
      });
    } catch (error: any) {
      toast({
        title: t("common.error"),
        description: error.message || t("projects.bulk.notificationFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleBulkArchive = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/projects/bulk-archive", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(response, t("projects.bulk.archiveFailed")),
        );
      }

      toast({
        title: t("common.success"),
        description: t("projects.bulk.archived", { count: selectedIds.length }),
      });
      onSelectionChange([]);
      onRefresh();
    } catch (error: any) {
      toast({
        title: t("common.error"),
        description: error.message || t("projects.bulk.archiveFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (selectedIds.length === 0) return null;

  return (
    <>
      <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <Checkbox
            checked={selectedIds.length > 0}
            onCheckedChange={() => onSelectionChange([])}
          />
          <span className="text-sm font-medium">
            {t(
              selectedIds.length === 1
                ? "projects.bulk.projectSelected"
                : "projects.bulk.projectsSelected",
              { count: selectedIds.length },
            )}
          </span>
        </div>

        <div className="flex items-center gap-1 ml-auto">
          {canBulkEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={loading}>
                  <Edit className="mr-2 h-4 w-4" />
                  {t("projects.bulk.updateStatus")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem
                  onClick={() => {
                    setSelectedAction("ONGOING");
                    setStatusDialogOpen(true);
                  }}
                >
                  <CheckCircle className="mr-2 h-4 w-4 text-green-600" />
                  {t("projects.bulk.markOngoing")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setSelectedAction("COMPLETED");
                    setStatusDialogOpen(true);
                  }}
                >
                  <CheckCircle className="mr-2 h-4 w-4 text-blue-600" />
                  {t("projects.bulk.markCompleted")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setSelectedAction("SUSPENDED");
                    setStatusDialogOpen(true);
                  }}
                >
                  <XCircle className="mr-2 h-4 w-4 text-yellow-600" />
                  {t("projects.bulk.markSuspended")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setSelectedAction("TERMINATED");
                    setStatusDialogOpen(true);
                  }}
                >
                  <XCircle className="mr-2 h-4 w-4 text-red-600" />
                  {t("projects.bulk.markTerminated")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={loading}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleBulkExport("xlsx")}>
                <Download className="mr-2 h-4 w-4" />
                {t("projects.bulk.exportExcel")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleBulkExport("csv")}>
                <Download className="mr-2 h-4 w-4" />
                {t("projects.bulk.exportCsv")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => handleBulkNotification("reminder")}
              >
                <Mail className="mr-2 h-4 w-4" />
                {t("projects.bulk.sendReminder")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => handleBulkNotification("deadline")}
              >
                <Mail className="mr-2 h-4 w-4" />
                {t("projects.bulk.sendDeadlineNotice")}
              </DropdownMenuItem>
              {canBulkEdit && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleBulkArchive}>
                    <Archive className="mr-2 h-4 w-4" />
                    {t("projects.bulk.archiveProjects")}
                  </DropdownMenuItem>
                </>
              )}
              {canBulkDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setDeleteDialogOpen(true)}
                    className="text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    {t("projects.bulk.deleteProjects")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Status Update Confirmation */}
      <AlertDialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.bulk.updateProjectStatus")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                selectedIds.length === 1
                  ? "projects.bulk.updateStatusDescription"
                  : "projects.bulk.updateStatusesDescription",
                { count: selectedIds.length },
              )}{" "}
              <Badge variant="secondary">
                {t(`projects.status.${selectedAction.toLowerCase()}`)}
              </Badge>
              ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleBulkStatusUpdate(selectedAction)}
            >
              {t("projects.bulk.updateStatus")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.bulk.deleteProjects")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                selectedIds.length === 1
                  ? "projects.bulk.deleteDescription"
                  : "projects.bulk.deleteManyDescription",
                { count: selectedIds.length },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("projects.bulk.deleteProjects")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
