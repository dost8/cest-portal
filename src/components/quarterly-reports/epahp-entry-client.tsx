"use client";

import { useState, useEffect } from "react";
import { Permissions } from "@/config/permissions";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { PageLayout } from "@/components/layout/page-layout";
import { DataTableCard } from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { DataTableSkeleton } from "@/components/skeletons/skeleton-primitives";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Pencil,
  Trash2,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Building2,
  Users,
  FolderOpen,
} from "lucide-react";
import { TableEmptyState } from "@/components/ui/empty-state";
import { toast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { useTranslation } from "@/hooks/use-translation";

interface QuarterOption {
  id?: number;
  year: number;
  quarter: string;
  label: string;
}

interface CboEntry {
  id: number;
  cboNumber: number;
  cboName: string | null;
  members: number;
  areaAddress: string | null;
  trainingTitle: string | null;
  amount: string;
  status: string | null;
  challenge: string | null;
  waysForward: string | null;
}

interface ProgramData {
  id: number;
  demandClusterProgram: string;
  targetDescription: string;
  cbos: CboEntry[];
}

interface EpahpEntryClientProps {
  quarters: QuarterOption[];
  kpiCardsConfig: Array<{ key: string; title: string; visible: boolean }>;
}

const emptyForm = {
  cboName: "",
  members: 0,
  areaAddress: "",
  trainingTitle: "",
  amount: "NA",
  status: "",
  challenge: "",
  waysForward: "",
};

export function EpahpEntryClient({
  quarters,
  kpiCardsConfig,
}: EpahpEntryClientProps) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const canManage = can(Permissions.REPORT_MANAGE);
  const [selectedQuarter, setSelectedQuarter] = useState(
    quarters.length > 0 ? quarters[0].quarter : "",
  );
  const [selectedYear, setSelectedYear] = useState(
    quarters.length > 0 ? String(quarters[0].year) : "",
  );
  // Auto-select current quarter if available
  useEffect(() => {
    const now = new Date();
    const currentMonth = now.getMonth() + 1; // 1-12
    const currentYear = now.getFullYear();

    let targetQuarter = "";
    if (currentMonth >= 1 && currentMonth <= 3) targetQuarter = "Q1";
    else if (currentMonth >= 4 && currentMonth <= 6) targetQuarter = "Q2";
    else if (currentMonth >= 7 && currentMonth <= 9) targetQuarter = "Q3";
    else targetQuarter = "Q4";

    const match = quarters.find(
      (q) => q.quarter === targetQuarter && q.year === currentYear,
    );

    if (match) {
      setSelectedQuarter(match.quarter);
      setSelectedYear(String(match.year));
    }
  }, [quarters]);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [programs, setPrograms] = useState<ProgramData[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(
    null,
  );

  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<ProgramData | null>(
    null,
  );
  const [programForm, setProgramForm] = useState({
    demandClusterProgram: "",
    targetDescription: "",
  });
  const [programSaving, setProgramSaving] = useState(false);
  const [deleteProgramId, setDeleteProgramId] = useState<number | null>(null);
  const [programDeleting, setProgramDeleting] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CboEntry | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const QUARTER_LABELS: Record<string, string> = {
    Q1: "January - March",
    Q2: "April - June",
    Q3: "July - September",
    Q4: "October - December",
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!selectedQuarter || !selectedYear) return;
      setLoading(true);
      try {
        const res = await fetch(
          `/api/quarterly-reports/epahp?quarter=${selectedQuarter}&year=${selectedYear}`,
        );
        if (cancelled) return;
        if (!res.ok) {
          setPrograms([]);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setPrograms(data.programs || []);
        if (data.programs?.length > 0) {
          setSelectedProgramId((prev) =>
            data.programs.some((program: ProgramData) => program.id === prev)
              ? prev
              : data.programs[0].id,
          );
        } else {
          setSelectedProgramId(null);
        }
      } catch {
        if (!cancelled) setPrograms([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [selectedQuarter, selectedYear, refreshKey]);

  function openAddProgram() {
    setEditingProgram(null);
    setProgramForm({ demandClusterProgram: "", targetDescription: "" });
    setProgramDialogOpen(true);
  }

  function openEditProgram() {
    if (!currentProgram) return;
    setEditingProgram(currentProgram);
    setProgramForm({
      demandClusterProgram: currentProgram.demandClusterProgram,
      targetDescription: currentProgram.targetDescription,
    });
    setProgramDialogOpen(true);
  }

  async function handleSaveProgram() {
    setProgramSaving(true);
    try {
      const res = await fetch(
        editingProgram
          ? `/api/quarterly-reports/epahp/programs/${editingProgram.id}`
          : "/api/quarterly-reports/epahp/programs",
        {
          method: editingProgram ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(programForm),
        },
      );
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(
          payload.error || t("quarterly.epahp.programSaveFailed"),
        );
      }
      const savedProgram = await res.json();
      toast({
        title: editingProgram
          ? t("quarterly.toast.updated")
          : t("quarterly.toast.created"),
        description: editingProgram
          ? t("quarterly.epahp.programUpdated")
          : t("quarterly.epahp.programCreated"),
      });
      setProgramDialogOpen(false);
      setEditingProgram(null);
      setProgramForm({ demandClusterProgram: "", targetDescription: "" });
      setSelectedProgramId(savedProgram.id);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      toast({
        title: t("quarterly.toast.error"),
        description:
          error instanceof Error
            ? error.message
            : t("quarterly.epahp.programSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setProgramSaving(false);
    }
  }

  async function handleDeleteProgram() {
    if (!deleteProgramId) return;
    setProgramDeleting(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/epahp/programs/${deleteProgramId}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        },
      );
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(
          payload.error || t("quarterly.epahp.programDeleteFailed"),
        );
      }
      toast({
        title: t("quarterly.toast.deleted"),
        description: t("quarterly.epahp.programDeleted"),
      });
      setDeleteProgramId(null);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      toast({
        title: t("quarterly.toast.error"),
        description:
          error instanceof Error
            ? error.message
            : t("quarterly.epahp.programDeleteFailed"),
        variant: "destructive",
      });
    } finally {
      setProgramDeleting(false);
    }
  }

  const currentProgram = programs.find((p) => p.id === selectedProgramId);
  const cbos = currentProgram?.cbos || [];

  function openAdd() {
    setEditingEntry(null);
    setForm({ ...emptyForm });
    setDialogOpen(true);
  }

  function openEdit(e: CboEntry) {
    setEditingEntry(e);
    setForm({
      cboName: e.cboName || "",
      members: e.members,
      areaAddress: e.areaAddress || "",
      trainingTitle: e.trainingTitle || "",
      amount: e.amount || "NA",
      status: e.status || "",
      challenge: e.challenge || "",
      waysForward: e.waysForward || "",
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (editingEntry) {
        const res = await fetch(
          `/api/quarterly-reports/epahp/${editingEntry.id}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          },
        );
        if (!res.ok) throw new Error();
        toast({
          title: t("quarterly.toast.updated"),
          description: t("quarterly.epahp.cboUpdated"),
        });
      } else {
        const res = await fetch("/api/quarterly-reports/epahp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quarter: selectedQuarter,
            year: Number(selectedYear),
            programId: selectedProgramId,
            ...form,
          }),
        });
        if (!res.ok) throw new Error();
        toast({
          title: t("quarterly.toast.created"),
          description: t("quarterly.epahp.cboCreated"),
        });
      }
      setDialogOpen(false);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.epahp.cboSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/quarterly-reports/epahp/${deleteId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      toast({
        title: t("quarterly.toast.deleted"),
        description: t("quarterly.epahp.cboDeleted"),
      });
      setDeleteId(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.epahp.cboDeleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleGeneratePDF() {
    setGenerating(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/epahp/report?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `EPAHP-Report-${selectedQuarter}-${selectedYear}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: t("quarterly.toast.pdfGenerated"),
        description: t("quarterly.toast.reportDownloaded"),
      });
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.toast.pdfFailed"),
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleExportExcel() {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/epahp/export?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error("Excel export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `EPAHP-Report-${selectedQuarter}-${selectedYear}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: t("quarterly.toast.excelExported"),
        description: t("quarterly.toast.reportDownloaded"),
      });
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.toast.excelFailed"),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleImport(file: File, importType: "programs" | "entries") {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("importType", importType);
      if (importType === "entries") {
        formData.append("quarter", selectedQuarter);
        formData.append("year", selectedYear);
      }

      const res = await fetch("/api/quarterly-reports/epahp/import", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || t("quarterly.toast.importFailed"));
      }

      const result = await res.json();
      toast({
        title: t("quarterly.toast.importCompleted"),
        description: t("quarterly.epahp.importCompleted", {
          count: result.imported,
          type: importType,
          errors: result.errors?.length || 0,
        }),
      });
      setRefreshKey((value) => value + 1);
    } catch (error) {
      toast({
        title: t("quarterly.toast.error"),
        description:
          error instanceof Error
            ? error.message
            : t("quarterly.toast.importFailed"),
        variant: "destructive",
      });
    }
  }

  const totalMembers = cbos.reduce((s, c) => s + c.members, 0);
  const cardTitle = (key: string, fallback: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.title || fallback;
  const cardVisible = (key: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.visible ?? true;
  const kpiCards = [
    {
      key: "programs",
      title: cardTitle("programs", t("quarterly.epahp.kpi.programs")),
      value: programs.length,
      icon: FolderOpen,
      ...KPI_COLORS.total,
    },
    {
      key: "cbos",
      title: cardTitle("cbos", t("quarterly.epahp.kpi.cbos")),
      value: cbos.length,
      icon: Building2,
      ...KPI_COLORS.orange,
    },
    {
      key: "members",
      title: cardTitle("members", t("quarterly.epahp.kpi.members")),
      value: totalMembers,
      icon: Users,
      ...KPI_COLORS.green,
    },
  ].filter((card) => cardVisible(card.key));

  return (
    <PageLayout
      header={{
        title: t("quarterly.epahp.title"),
        description: t("quarterly.epahp.description"),
        actions: (
          <>
            <Select
              value={`${selectedQuarter}|${selectedYear}`}
              onValueChange={(val) => {
                const [q, y] = val.split("|");
                setSelectedQuarter(q);
                setSelectedYear(y);
              }}
            >
              <SelectTrigger className="w-full sm:w-[240px] h-9">
                <SelectValue placeholder={t("quarterly.chooseQuarter")} />
              </SelectTrigger>
              <SelectContent className="min-w-[240px] max-h-[220px]">
                {quarters.map((q) => (
                  <SelectItem
                    key={`${q.quarter}-${q.year}`}
                    value={`${q.quarter}|${q.year}`}
                  >
                    {q.quarter} {q.year} ({q.label || QUARTER_LABELS[q.quarter]}
                    )
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {programs.length > 0 && (
              <Select
                value={String(selectedProgramId || "")}
                onValueChange={(v) => setSelectedProgramId(Number(v))}
              >
                <SelectTrigger className="w-full sm:w-[240px] h-9">
                  <SelectValue
                    placeholder={t("quarterly.epahp.chooseProgram")}
                  />
                </SelectTrigger>
                <SelectContent className="min-w-[240px]">
                  {programs.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.demandClusterProgram}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.epahp.importPrograms")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.epahp.importProgramsTitle")}
                description={t("quarterly.epahp.importProgramsDescription")}
                importLabel={t("quarterly.epahp.importPrograms")}
                onImport={(file) => handleImport(file, "programs")}
                templateUrl="/import-templates/quarterly-epahp-programs.csv"
              />
            ) : null}
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.epahp.importCboEntries")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.epahp.importCboEntriesTitle")}
                description={t("quarterly.epahp.importCboEntriesDescription")}
                importLabel={t("quarterly.epahp.importCboEntries")}
                onImport={(file) => handleImport(file, "entries")}
                templateUrl="/import-templates/quarterly-epahp-entries.csv"
              />
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleGeneratePDF}
              disabled={generating}
            >
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="mr-2 h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {t("quarterly.generatePdf")}
              </span>
              <span className="sm:hidden">PDF</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleExportExcel}
              disabled={exporting || !selectedQuarter || !selectedYear}
            >
              {exporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="mr-2 h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {t("quarterly.exportExcel")}
              </span>
              <span className="sm:hidden">Excel</span>
            </Button>
            {canManage && currentProgram ? (
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                onClick={openEditProgram}
              >
                <Pencil className="mr-1 h-4 w-4" />
                <span className="hidden sm:inline">
                  {t("quarterly.epahp.editProgram")}
                </span>
                <span className="sm:hidden">{t("common.edit")}</span>
              </Button>
            ) : null}
            {canManage && currentProgram ? (
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-destructive hover:text-destructive"
                onClick={() => setDeleteProgramId(currentProgram.id)}
              >
                <Trash2 className="mr-1 h-4 w-4" />
                <span className="hidden sm:inline">
                  {t("quarterly.epahp.deleteProgram")}
                </span>
                <span className="sm:hidden">{t("common.delete")}</span>
              </Button>
            ) : null}
            {canManage ? (
              <Button size="sm" className="h-9" onClick={openAddProgram}>
                <Plus className="mr-1 h-4 w-4" />
                <span className="hidden sm:inline">
                  {t("quarterly.epahp.addProgram")}
                </span>
                <span className="sm:hidden">{t("quarterly.add")}</span>
              </Button>
            ) : null}
          </>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-3"
      kpiCards={kpiCards}
    >
      {currentProgram && (
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium">{t("quarterly.epahp.program")}:</span>{" "}
            {currentProgram.demandClusterProgram}
            <br />
            <span className="font-medium">
              {t("quarterly.epahp.target")}:
            </span>{" "}
            {currentProgram.targetDescription}
          </p>
          {!canManage ? (
            <p className="text-xs text-muted-foreground">
              {t("quarterly.readOnly")}
            </p>
          ) : null}
        </div>
      )}

      {loading ? (
        <DataTableSkeleton rows={5} columns={10} />
      ) : (
        <DataTableCard>
          <div className="flex items-center justify-between px-3 sm:px-4 py-3 border-b bg-muted/30">
            <h3 className="text-sm sm:text-base font-semibold">
              {t("quarterly.epahp.cboEntries")} ({cbos.length})
            </h3>
            <Button
              size="sm"
              onClick={openAdd}
              disabled={!selectedProgramId || !canManage}
            >
              <Plus className="mr-1 h-4 w-4" />{" "}
              {t("quarterly.epahp.addCboEntry")}
            </Button>
          </div>
          <div className="w-full overflow-x-auto">
            <Table className="[&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_th]:text-sm lg:[&_td]:text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="border w-[50px] text-center">
                    {t("quarterly.no")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("quarterly.epahp.nameOfCbo")}
                  </TableHead>
                  <TableHead className="border w-[70px] text-center">
                    {t("quarterly.epahp.members")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("quarterly.epahp.areaAddress")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("quarterly.epahp.trainingTitle")}
                  </TableHead>
                  <TableHead className="border w-[70px] text-center">
                    {t("quarterly.epahp.amount")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("common.status")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("quarterly.epahp.challenge")}
                  </TableHead>
                  <TableHead className="border whitespace-normal break-words">
                    {t("quarterly.epahp.waysForward")}
                  </TableHead>
                  {canManage ? (
                    <TableHead className="border w-[80px]">
                      {t("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cbos.length === 0 ? (
                  <TableEmptyState
                    colSpan={canManage ? 10 : 9}
                    title={t("quarterly.epahp.noCboEntriesFound")}
                    description={t("quarterly.epahp.noCboEntriesDescription")}
                  />
                ) : (
                  cbos.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="border text-center">
                        {e.cboNumber}.
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.cboName || "-"}
                      </TableCell>
                      <TableCell className="border text-center">
                        {e.members}
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.areaAddress || "-"}
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.trainingTitle || "-"}
                      </TableCell>
                      <TableCell className="border text-center">
                        {e.amount}
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.status || "-"}
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.challenge || "-"}
                      </TableCell>
                      <TableCell className="border text-sm whitespace-normal break-words">
                        {e.waysForward || "-"}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="border">
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 action-icon-button"
                              onClick={() => openEdit(e)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 action-icon-button-delete"
                              onClick={() => setDeleteId(e.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DataTableCard>
      )}

      {/* Program Dialog */}
      <Dialog
        open={programDialogOpen && canManage}
        onOpenChange={setProgramDialogOpen}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProgram
                ? t("quarterly.epahp.editProgram")
                : t("quarterly.epahp.addProgram")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("quarterly.epahp.demandClusterProgram")}</Label>
              <Input
                value={programForm.demandClusterProgram}
                onChange={(e) =>
                  setProgramForm((f) => ({
                    ...f,
                    demandClusterProgram: e.target.value,
                  }))
                }
                placeholder={t("quarterly.epahp.programTitlePlaceholder")}
              />
            </div>
            <div>
              <Label>{t("quarterly.epahp.targetDescription")}</Label>
              <Textarea
                value={programForm.targetDescription}
                onChange={(e) =>
                  setProgramForm((f) => ({
                    ...f,
                    targetDescription: e.target.value,
                  }))
                }
                placeholder={t("quarterly.epahp.targetDescriptionPlaceholder")}
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setProgramDialogOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleSaveProgram}
                disabled={
                  programSaving ||
                  !programForm.demandClusterProgram ||
                  !programForm.targetDescription
                }
              >
                {programSaving && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editingProgram
                  ? t("quarterly.epahp.updateProgram")
                  : t("quarterly.epahp.addProgram")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen && canManage} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingEntry
                ? t("quarterly.epahp.editCboEntry")
                : t("quarterly.epahp.addCboEntry")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("quarterly.epahp.cboName")}</Label>
              <Input
                value={form.cboName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, cboName: e.target.value }))
                }
                placeholder={t("quarterly.epahp.cboNamePlaceholder")}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t("quarterly.epahp.noOfMembers")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.members || ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      members: parseInt(e.target.value) || 0,
                    }))
                  }
                  placeholder="0"
                />
              </div>
              <div>
                <Label>{t("quarterly.epahp.amount")}</Label>
                <Input
                  value={form.amount}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, amount: e.target.value }))
                  }
                  placeholder="NA"
                />
              </div>
            </div>
            <div>
              <Label>{t("quarterly.epahp.areaAddress")}</Label>
              <Input
                value={form.areaAddress}
                onChange={(e) =>
                  setForm((f) => ({ ...f, areaAddress: e.target.value }))
                }
                placeholder={t("quarterly.epahp.areaAddressPlaceholder")}
              />
            </div>
            <div>
              <Label>{t("quarterly.epahp.trainingTitle")}</Label>
              <Textarea
                value={form.trainingTitle}
                onChange={(e) =>
                  setForm((f) => ({ ...f, trainingTitle: e.target.value }))
                }
                placeholder={t("quarterly.epahp.trainingTitlePlaceholder")}
                rows={2}
              />
            </div>
            <div>
              <Label>{t("common.status")}</Label>
              <Input
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value }))
                }
                placeholder={t("quarterly.epahp.statusPlaceholder")}
              />
            </div>
            <div>
              <Label>{t("quarterly.epahp.challengeIssue")}</Label>
              <Textarea
                value={form.challenge}
                onChange={(e) =>
                  setForm((f) => ({ ...f, challenge: e.target.value }))
                }
                rows={2}
              />
            </div>
            <div>
              <Label>{t("quarterly.epahp.waysForward")}</Label>
              <Textarea
                value={form.waysForward}
                onChange={(e) =>
                  setForm((f) => ({ ...f, waysForward: e.target.value }))
                }
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingEntry ? t("common.save") : t("quarterly.create")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteProgramId && canManage}
        onOpenChange={(open) => {
          if (!open) setDeleteProgramId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.epahp.deleteProgram")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("quarterly.epahp.deleteProgramConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteProgramId(null)}
              disabled={programDeleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDeleteProgram}
              disabled={programDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {programDeleting ? t("quarterly.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={!!deleteId && canManage}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.epahp.deleteCboEntry")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("quarterly.epahp.deleteCboConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("quarterly.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
