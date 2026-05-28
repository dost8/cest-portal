"use client";

import { ChangeEvent, useEffect, useState } from "react";
import {
  Download,
  File,
  FileSpreadsheet,
  FileText,
  Grid3X3,
  List,
  MoreHorizontal,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import {
  DataTableFilters,
  FilterField,
} from "@/components/layout/data-table-layout";
import { PageLayout } from "@/components/layout/page-layout";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/hooks/use-translation";
import { useToast } from "@/hooks/use-toast";
import { formatBytes } from "@/lib/utils";

interface DOSTFormFile {
  name: string;
  size: number;
  type: string;
  url: string;
}

interface DOSTFormsClientProps {
  files: DOSTFormFile[];
  canManage: boolean;
}

type DialogMode = "create" | "edit";
type ViewMode = "grid" | "list";

function sortFiles(files: DOSTFormFile[]) {
  return [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

export function DOSTFormsClient({
  files: initialFiles,
  canManage,
}: DOSTFormsClientProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [files, setFiles] = useState(() => sortFiles(initialFiles));
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<DialogMode>("create");
  const [activeFile, setActiveFile] = useState<DOSTFormFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [selectedUpload, setSelectedUpload] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DOSTFormFile | null>(null);

  useEffect(() => {
    setFiles(sortFiles(initialFiles));
  }, [initialFiles]);

  const filteredFiles = files
    .filter((file) => {
      const matchesSearch = file.name
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      const matchesType =
        typeFilter === "all" ||
        (file.type || "file").toLowerCase() === typeFilter;
      return matchesSearch && matchesType;
    })
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );

  const availableTypes = Array.from(
    new Set(
      files.map((file) => (file.type || "file").toLowerCase()).filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const getFileIcon = (fileName: string) => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (["doc", "docx", "odt", "rtf", "txt"].includes(ext || "")) {
      return <FileText className="h-8 w-8 text-blue-500" />;
    }
    if (["csv", "ods", "xls", "xlsm", "xlsx"].includes(ext || "")) {
      return <FileSpreadsheet className="h-8 w-8 text-emerald-500" />;
    }
    return <File className="h-8 w-8 text-slate-500" />;
  };

  const resetDialog = () => {
    setActiveFile(null);
    setSelectedUpload(null);
    setFileName("");
    setSubmitting(false);
  };

  const openCreateDialog = () => {
    setDialogMode("create");
    resetDialog();
    setDialogOpen(true);
  };

  const openEditDialog = (file: DOSTFormFile) => {
    setDialogMode("edit");
    setActiveFile(file);
    setSelectedUpload(null);
    setFileName(file.name);
    setSubmitting(false);
    setDialogOpen(true);
  };

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.target.files?.[0] || null;
    setSelectedUpload(nextFile);

    if (!nextFile) {
      return;
    }

    if (
      dialogMode === "create" ||
      !fileName.trim() ||
      fileName === activeFile?.name
    ) {
      setFileName(nextFile.name);
    }
  };

  const upsertLocalFile = (nextFile: DOSTFormFile, previousName?: string) => {
    setFiles((current) => {
      const withoutPrevious = current.filter(
        (file) => file.name !== previousName && file.name !== nextFile.name,
      );
      return sortFiles([...withoutPrevious, nextFile]);
    });
  };

  const handleSubmit = async () => {
    if (dialogMode === "create" && !selectedUpload) {
      toast({
        title: t("dostForms.fileRequired"),
        description: t("dostForms.fileRequiredDescription"),
        variant: "destructive",
      });
      return;
    }

    if (!fileName.trim()) {
      toast({
        title: t("dostForms.fileNameRequired"),
        description: t("dostForms.fileNameRequiredDescription"),
        variant: "destructive",
      });
      return;
    }

    if (dialogMode === "edit" && !activeFile) {
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("fileName", fileName.trim());
      if (selectedUpload) {
        formData.append("file", selectedUpload);
      }

      const response = await fetch(
        dialogMode === "create"
          ? "/api/dost-forms"
          : `/api/dost-forms/${encodeURIComponent(activeFile!.name)}`,
        {
          method: dialogMode === "create" ? "POST" : "PATCH",
          body: formData,
        },
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title:
            dialogMode === "create"
              ? t("dostForms.uploadFailed")
              : t("dostForms.updateFailed"),
          description: payload.error || t("dostForms.saveFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      const returnedFile = payload.file as DOSTFormFile | undefined;
      const nextFile: DOSTFormFile = returnedFile
        ? {
            ...returnedFile,
            size:
              returnedFile.size ||
              selectedUpload?.size ||
              activeFile?.size ||
              0,
          }
        : {
            name: fileName.trim(),
            size: selectedUpload?.size || activeFile?.size || 0,
            type: fileName.trim().split(".").pop()?.toLowerCase() || "",
            url: `/api/dost-forms/${encodeURIComponent(fileName.trim())}`,
          };

      upsertLocalFile(nextFile, activeFile?.name);
      setDialogOpen(false);
      resetDialog();

      toast({
        title:
          dialogMode === "create"
            ? t("dostForms.uploaded")
            : t("dostForms.updated"),
        description:
          dialogMode === "create"
            ? t("dostForms.uploadedDescription")
            : t("dostForms.updatedDescription"),
      });
    } catch (error) {
      toast({
        title:
          dialogMode === "create"
            ? t("dostForms.uploadFailed")
            : t("dostForms.updateFailed"),
        description:
          error instanceof Error
            ? error.message
            : t("dostForms.saveErrorDescription"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/dost-forms/${encodeURIComponent(deleteTarget.name)}`,
        {
          method: "DELETE",
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast({
          title: t("dostForms.deleteFailed"),
          description: payload.error || t("dostForms.deleteFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      setFiles((current) =>
        current.filter((file) => file.name !== deleteTarget.name),
      );
      setDeleteTarget(null);
      toast({
        title: t("dostForms.deleted"),
        description: t("dostForms.deletedDescription"),
      });
    } catch (error) {
      toast({
        title: t("dostForms.deleteFailed"),
        description:
          error instanceof Error
            ? error.message
            : t("dostForms.deleteErrorDescription"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const hasActiveFilters = Boolean(search.trim() || typeFilter !== "all");

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("all");
  };

  return (
    <PageLayout
      header={{
        title: t("nav.dostForms"),
        description: t("dostForms.description"),
        actions: canManage ? (
          <Button onClick={openCreateDialog}>
            <Upload className="h-4 w-4" />
            {t("dostForms.uploadForm")}
          </Button>
        ) : undefined,
      }}
    >
      <DataTableFilters
        search={search}
        onSearchChange={setSearch}
        onSearch={setSearch}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters((current) => !current)}
        searchPlaceholder={t("dostForms.searchPlaceholder")}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        filterGridClassName="grid-cols-1 sm:grid-cols-2"
        filterContent={
          <>
            <FilterField label={t("dostForms.fileType")}>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder={t("dostForms.filterByFileType")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dostForms.allFileTypes")}
                  </SelectItem>
                  {availableTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label={t("dostForms.quickInfo")}>
              <div className="flex min-h-10 items-center text-sm text-muted-foreground">
                {t("dostForms.totalForms", {
                  count: files.length,
                  plural: files.length === 1 ? "" : "s",
                })}
              </div>
            </FilterField>
          </>
        }
      >
        <div className="flex w-full sm:w-auto">
          <Button
            type="button"
            variant={viewMode === "grid" ? "default" : "outline"}
            size="icon"
            className="rounded-r-none"
            onClick={() => setViewMode("grid")}
            aria-label={t("dostForms.gridView")}
          >
            <Grid3X3 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={viewMode === "list" ? "default" : "outline"}
            size="icon"
            className="rounded-l-none border-l-0"
            onClick={() => setViewMode("list")}
            aria-label={t("dostForms.listView")}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      </DataTableFilters>

      {filteredFiles.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              title={
                files.length === 0
                  ? t("common.noFiles") || "No files found"
                  : t("dostForms.noMatching")
              }
              description={
                files.length === 0
                  ? canManage
                    ? t("dostForms.noUploadedManage")
                    : t("common.noFilesDesc") ||
                      "There are no files available for download at this time."
                  : t("dostForms.tryDifferent")
              }
            />
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredFiles.map((file) => (
            <Card
              key={file.name}
              className="border-border/60 transition-shadow hover:shadow-md"
            >
              <CardContent className="flex h-full flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="rounded-2xl bg-muted/60 p-3">
                    {getFileIcon(file.name)}
                  </div>

                  {canManage && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("dostForms.manageFile", {
                            name: file.name,
                          })}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEditDialog(file)}>
                          <Pencil className="h-4 w-4" />
                          {t("dostForms.renameReplace")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setDeleteTarget(file)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                          {t("common.delete")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="line-clamp-2 text-sm font-semibold">
                    {file.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">
                      {(file.type || "file").toUpperCase()}
                    </Badge>
                    <span>{formatBytes(file.size)}</span>
                  </div>
                </div>

                <div className="mt-auto flex gap-2">
                  <Button asChild className="flex-1">
                    <a
                      href={file.url}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="h-4 w-4" />
                      {t("common.download")}
                    </a>
                  </Button>
                  {canManage && (
                    <Button
                      variant="outline"
                      onClick={() => openEditDialog(file)}
                    >
                      <Pencil className="h-4 w-4" />
                      {t("common.edit")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFiles.map((file) => (
            <Card
              key={file.name}
              className="border-border/60 transition-shadow hover:shadow-md"
            >
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="rounded-2xl bg-muted/60 p-3">
                    {getFileIcon(file.name)}
                  </div>
                  <div className="min-w-0 space-y-2">
                    <h3 className="truncate text-sm font-semibold">
                      {file.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline">
                        {(file.type || "file").toUpperCase()}
                      </Badge>
                      <span>{formatBytes(file.size)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 sm:justify-end">
                  <Button asChild>
                    <a
                      href={file.url}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="h-4 w-4" />
                      {t("common.download")}
                    </a>
                  </Button>
                  {canManage && (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => openEditDialog(file)}
                      >
                        <Pencil className="h-4 w-4" />
                        {t("common.edit")}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={t("dostForms.manageFile", {
                              name: file.name,
                            })}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => openEditDialog(file)}
                          >
                            <Pencil className="h-4 w-4" />
                            {t("dostForms.renameReplace")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setDeleteTarget(file)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                            {t("common.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            resetDialog();
          }
        }}
      >
        <DialogContent className="max-w-xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === "create"
                ? t("dostForms.uploadTitle")
                : t("dostForms.updateTitle")}
            </DialogTitle>
            <DialogDescription>
              {dialogMode === "create"
                ? t("dostForms.uploadDescription")
                : t("dostForms.updateDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 sm:space-y-5">
            <div className="space-y-2">
              <Label htmlFor="dost-form-name">{t("dostForms.fileName")}</Label>
              <Input
                id="dost-form-name"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                placeholder={t("dostForms.fileNamePlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dost-form-file">
                {dialogMode === "create"
                  ? t("dostForms.fileUpload")
                  : t("dostForms.replacementFile")}
              </Label>
              <FileUploadField
                id="dost-form-file"
                onChange={handleFileSelect}
                onClear={() => setSelectedUpload(null)}
                accept=".csv,.doc,.docm,.docx,.odp,.ods,.odt,.pdf,.pot,.potx,.pps,.ppsx,.ppt,.pptm,.pptx,.rtf,.txt,.xls,.xlsb,.xlsm,.xlsx,.zip"
                selectedFiles={selectedUpload ? [selectedUpload] : []}
                description={
                  dialogMode === "create"
                    ? t("dostForms.uploadFieldDescription")
                    : t("dostForms.replaceFieldDescription")
                }
              />
              <p className="text-xs text-muted-foreground">
                {dialogMode === "create"
                  ? t("dostForms.uploadHelp")
                  : t("dostForms.renameOnlyHelp")}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              {dialogMode === "create"
                ? t("dostForms.uploadSubmit")
                : t("dostForms.saveChanges")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dostForms.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? t("dostForms.deleteDescription", { name: deleteTarget.name })
                : t("dostForms.deleteFallback")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={submitting}>
              {t("dostForms.deleteSubmit")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}
