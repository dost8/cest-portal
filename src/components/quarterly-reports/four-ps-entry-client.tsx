"use client";

import { useState, useEffect } from "react";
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
  ClipboardList,
  Users,
  Handshake,
} from "lucide-react";
import { EmptyState, TableEmptyState } from "@/components/ui/empty-state";
import { toast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { useTranslation } from "@/hooks/use-translation";

interface QuarterOption {
  id?: number;
  year: number;
  quarter: string;
  label: string;
}

interface FourPsEntry {
  id: number;
  agency: string;
  program: string;
  interventionType: string;
  location: string;
  dateConducted: string;
  beneficiariesServed: number;
  graduatingExitedServed: number | null;
}

interface Engagement {
  id: number;
  activityName: string;
  objectiveDateVenue: string | null;
  issuesConcerns: string | null;
  actionsTaken: string | null;
}

interface FourPsEntryClientProps {
  quarters: QuarterOption[];
  options: {
    agencies: string[];
    programs: string[];
  };
  kpiCardsConfig: Array<{ key: string; title: string; visible: boolean }>;
  canManage: boolean;
}

const emptyEntry: Omit<FourPsEntry, "id"> = {
  agency: "",
  program: "",
  interventionType: "",
  location: "",
  dateConducted: "",
  beneficiariesServed: 0,
  graduatingExitedServed: null,
};

const emptyEngagement: Omit<Engagement, "id"> = {
  activityName: "",
  objectiveDateVenue: "",
  issuesConcerns: "",
  actionsTaken: "",
};

function includeCurrentOption(options: string[], value: string) {
  const cleanValue = value.trim();
  if (!cleanValue) return options;
  return options.some(
    (option) => option.toLowerCase() === cleanValue.toLowerCase(),
  )
    ? options
    : [cleanValue, ...options];
}

export function FourPsEntryClient({
  quarters,
  options,
  kpiCardsConfig,
  canManage,
}: FourPsEntryClientProps) {
  const { t } = useTranslation();
  const quarterOptions = Array.from(
    new Map(
      quarters.map(
        (quarter) => [`${quarter.quarter}-${quarter.year}`, quarter] as const,
      ),
    ).values(),
  );
  const hasQuarters = quarterOptions.length > 0;
  const [selectedQuarter, setSelectedQuarter] = useState(
    quarterOptions.length > 0 ? quarterOptions[0].quarter : "",
  );
  const [selectedYear, setSelectedYear] = useState(
    quarterOptions.length > 0 ? String(quarterOptions[0].year) : "",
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

    let match = quarterOptions.find(
      (q) => q.quarter === targetQuarter && q.year === currentYear,
    );

    // If no match for current year, try to find match for the latest year available
    if (!match && quarterOptions.length > 0) {
      const latestYear = Math.max(...quarterOptions.map((q) => q.year));
      match = quarterOptions.find(
        (q) => q.quarter === targetQuarter && q.year === latestYear,
      );
    }

    if (match) {
      setSelectedQuarter(match.quarter);
      setSelectedYear(String(match.year));
    }
  }, [quarterOptions]); // Run when quarters change

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [entries, setEntries] = useState<FourPsEntry[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FourPsEntry | null>(null);
  const [entryForm, setEntryForm] = useState(emptyEntry);
  const [entrySaving, setEntrySaving] = useState(false);

  const [engDialogOpen, setEngDialogOpen] = useState(false);
  const [editingEng, setEditingEng] = useState<Engagement | null>(null);
  const [engForm, setEngForm] = useState(emptyEngagement);
  const [engSaving, setEngSaving] = useState(false);

  const QUARTER_LABELS: Record<string, string> = {
    Q1: "January - March",
    Q2: "April - June",
    Q3: "July - September",
    Q4: "October - December",
    Q4_Dec: "December",
  };

  const [deleteEntryId, setDeleteEntryId] = useState<number | null>(null);
  const [deleteEngId, setDeleteEngId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const agencyOptions = includeCurrentOption(
    options.agencies,
    entryForm.agency,
  );
  const programOptions = includeCurrentOption(
    options.programs,
    entryForm.program,
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!selectedQuarter || !selectedYear) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/quarterly-reports/four-ps?quarter=${selectedQuarter}&year=${selectedYear}`,
        );
        if (cancelled) return;
        if (!res.ok) {
          setEntries([]);
          setEngagements([]);
          setLoadError(
            res.status === 401
              ? t("quarterly.sessionExpired")
              : res.status === 403
                ? t("quarterly.viewPermissionDenied")
                : t("quarterly.4ps.loadFailed"),
          );
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setEntries(data.entries || []);
        setEngagements(data.engagements || []);
      } catch {
        if (!cancelled) {
          setEntries([]);
          setEngagements([]);
          setLoadError(t("quarterly.4ps.serverLoadFailed"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [selectedQuarter, selectedYear, refreshKey, t]);

  function openAddEntry() {
    setEditingEntry(null);
    setEntryForm({ ...emptyEntry });
    setEntryDialogOpen(true);
  }

  function openEditEntry(e: FourPsEntry) {
    setEditingEntry(e);
    setEntryForm({
      agency: e.agency,
      program: e.program,
      interventionType: e.interventionType,
      location: e.location,
      dateConducted: e.dateConducted,
      beneficiariesServed: e.beneficiariesServed,
      graduatingExitedServed: e.graduatingExitedServed,
    });
    setEntryDialogOpen(true);
  }

  async function handleSaveEntry() {
    setEntrySaving(true);
    try {
      if (editingEntry) {
        const res = await fetch(
          `/api/quarterly-reports/four-ps/${editingEntry.id}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(entryForm),
          },
        );
        if (!res.ok) throw new Error("Update failed");
        toast({
          title: t("quarterly.toast.updated"),
          description: t("quarterly.4ps.entryUpdated"),
        });
      } else {
        const res = await fetch("/api/quarterly-reports/four-ps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quarter: selectedQuarter,
            year: Number(selectedYear),
            ...entryForm,
          }),
        });
        if (!res.ok) throw new Error("Create failed");
        toast({
          title: t("quarterly.toast.created"),
          description: t("quarterly.4ps.entryCreated"),
        });
      }
      setEntryDialogOpen(false);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.4ps.entrySaveFailed"),
        variant: "destructive",
      });
    } finally {
      setEntrySaving(false);
    }
  }

  async function handleDeleteEntry() {
    if (!deleteEntryId) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/four-ps/${deleteEntryId}`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) throw new Error();
      toast({
        title: t("quarterly.toast.deleted"),
        description: t("quarterly.4ps.entryDeleted"),
      });
      setDeleteEntryId(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.4ps.entryDeleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  }

  function openAddEng() {
    setEditingEng(null);
    setEngForm({ ...emptyEngagement });
    setEngDialogOpen(true);
  }

  function openEditEng(e: Engagement) {
    setEditingEng(e);
    setEngForm({
      activityName: e.activityName,
      objectiveDateVenue: e.objectiveDateVenue || "",
      issuesConcerns: e.issuesConcerns || "",
      actionsTaken: e.actionsTaken || "",
    });
    setEngDialogOpen(true);
  }

  async function handleSaveEng() {
    setEngSaving(true);
    try {
      if (editingEng) {
        const res = await fetch(
          `/api/quarterly-reports/four-ps/engagements/${editingEng.id}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(engForm),
          },
        );
        if (!res.ok) throw new Error();
        toast({
          title: t("quarterly.toast.updated"),
          description: t("quarterly.4ps.engagementUpdated"),
        });
      } else {
        const res = await fetch("/api/quarterly-reports/four-ps/engagements", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quarter: selectedQuarter,
            year: Number(selectedYear),
            ...engForm,
          }),
        });
        if (!res.ok) throw new Error();
        toast({
          title: t("quarterly.toast.created"),
          description: t("quarterly.4ps.engagementCreated"),
        });
      }
      setEngDialogOpen(false);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.4ps.engagementSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setEngSaving(false);
    }
  }

  async function handleDeleteEng() {
    if (!deleteEngId) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/four-ps/engagements/${deleteEngId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error();
      toast({
        title: t("quarterly.toast.deleted"),
        description: t("quarterly.4ps.engagementDeleted"),
      });
      setDeleteEngId(null);
      setRefreshKey((k) => k + 1);
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.4ps.engagementDeleteFailed"),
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
        `/api/quarterly-reports/four-ps/report?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error("PDF generation failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `4Ps-Report-${selectedQuarter}-${selectedYear}.pdf`;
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
        `/api/quarterly-reports/four-ps/export?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error("Excel export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `4Ps-Report-${selectedQuarter}-${selectedYear}.xlsx`;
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

  async function handleImport(
    file: File,
    importType: "entries" | "engagements",
  ) {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("quarter", selectedQuarter);
      formData.append("year", selectedYear);
      formData.append("importType", importType);

      const res = await fetch("/api/quarterly-reports/four-ps/import", {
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
        description: t("quarterly.4ps.importCompleted", {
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

  const cardTitle = (key: string, fallback: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.title || fallback;
  const cardVisible = (key: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.visible ?? true;
  const kpiCards = [
    {
      key: "entries",
      title: cardTitle("entries", t("quarterly.4ps.kpi.entries")),
      value: entries.length,
      icon: ClipboardList,
      ...KPI_COLORS.green,
    },
    {
      key: "beneficiaries",
      title: cardTitle("beneficiaries", t("quarterly.4ps.kpi.beneficiaries")),
      value: entries.reduce((s, e) => s + e.beneficiariesServed, 0),
      icon: Users,
      ...KPI_COLORS.blue,
    },
    {
      key: "engagements",
      title: cardTitle("engagements", t("quarterly.4ps.kpi.engagements")),
      value: engagements.length,
      icon: Handshake,
      ...KPI_COLORS.orange,
    },
  ].filter((card) => cardVisible(card.key));

  return (
    <PageLayout
      header={{
        title: t("quarterly.4ps.title"),
        description: t("quarterly.4ps.description"),
        actions: (
          <>
            <Select
              value={`${selectedQuarter}|${selectedYear}`}
              disabled={!hasQuarters}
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
                {quarterOptions.map((q) => (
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
            {canManage ? (
              <>
                <SpreadsheetImportDialog
                  buttonLabel={t("quarterly.4ps.importEntries")}
                  buttonClassName="h-9"
                  buttonSize="sm"
                  title={t("quarterly.4ps.importEntriesTitle")}
                  description={t("quarterly.4ps.importEntriesDescription")}
                  importLabel={t("quarterly.4ps.importEntries")}
                  onImport={(file) => handleImport(file, "entries")}
                  disabled={!hasQuarters}
                  templateUrl="/import-templates/quarterly-four-ps-entries.csv"
                />
                <SpreadsheetImportDialog
                  buttonLabel={t("quarterly.4ps.importEngagements")}
                  buttonClassName="h-9"
                  buttonSize="sm"
                  title={t("quarterly.4ps.importEngagementsTitle")}
                  description={t("quarterly.4ps.importEngagementsDescription")}
                  importLabel={t("quarterly.4ps.importEngagements")}
                  onImport={(file) => handleImport(file, "engagements")}
                  disabled={!hasQuarters}
                  templateUrl="/import-templates/quarterly-four-ps-engagements.csv"
                />
              </>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleGeneratePDF}
              disabled={generating || !hasQuarters}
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
              disabled={exporting || !hasQuarters}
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
          </>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-3"
      kpiCards={kpiCards}
    >
      {loading ? (
        <div className="space-y-6">
          <DataTableSkeleton rows={5} columns={8} />
          <DataTableSkeleton rows={5} columns={5} />
        </div>
      ) : (
        <>
          {!canManage ? (
            <DataTableCard className="border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                {t("quarterly.readOnlyNotice")}
              </div>
            </DataTableCard>
          ) : null}
          {loadError ? (
            <DataTableCard className="border-destructive/30 bg-destructive/5">
              <div className="px-4 py-3 text-sm text-destructive">
                {loadError}
              </div>
            </DataTableCard>
          ) : null}
          {!hasQuarters ? (
            <DataTableCard>
              <EmptyState
                title={t("quarterly.noQuartersConfigured")}
                description={t("quarterly.4ps.noQuartersDescription")}
              />
            </DataTableCard>
          ) : null}
          {hasQuarters ? (
            <>
              <DataTableCard>
                <div className="flex items-center justify-between px-3 sm:px-4 py-3 border-b bg-muted/30">
                  <h3 className="text-sm sm:text-base font-semibold">
                    {t("quarterly.4ps.accomplishmentEntries")} ({entries.length}
                    )
                  </h3>
                  <Button
                    size="sm"
                    onClick={openAddEntry}
                    disabled={!canManage}
                  >
                    <Plus className="mr-1 h-4 w-4" />{" "}
                    {t("quarterly.4ps.addEntry")}
                  </Button>
                </div>
                <div className="w-full overflow-x-auto">
                  <Table className="[&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_th]:text-sm lg:[&_td]:text-sm">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.agencyCso")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.program")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.interventionType")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.location")}
                        </TableHead>
                        <TableHead className="border">
                          {t("quarterly.4ps.dateConducted")}
                        </TableHead>
                        <TableHead className="border text-center w-[80px]">
                          {t("quarterly.4ps.beneficiaries")}
                        </TableHead>
                        <TableHead className="border text-center w-[80px]">
                          {t("quarterly.4ps.graduatingExited")}
                        </TableHead>
                        <TableHead className="border w-[80px]">
                          {t("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.length === 0 ? (
                        <TableEmptyState
                          colSpan={8}
                          title={t("quarterly.4ps.noEntriesFound")}
                          description={t("quarterly.4ps.noEntriesDescription")}
                        />
                      ) : (
                        entries.map((e) => (
                          <TableRow key={e.id}>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.agency}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.program}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.interventionType}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.location}
                            </TableCell>
                            <TableCell className="border text-sm">
                              {e.dateConducted}
                            </TableCell>
                            <TableCell className="border text-center">
                              {e.beneficiariesServed}
                            </TableCell>
                            <TableCell className="border text-center">
                              {e.graduatingExitedServed ?? "-"}
                            </TableCell>
                            <TableCell className="border">
                              <div className="flex items-center gap-1">
                                {canManage ? (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 action-icon-button"
                                      onClick={() => openEditEntry(e)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 action-icon-button-delete"
                                      onClick={() => setDeleteEntryId(e.id)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </DataTableCard>

              <DataTableCard>
                <div className="flex items-center justify-between px-3 sm:px-4 py-3 border-b bg-muted/30">
                  <h3 className="text-sm sm:text-base font-semibold">
                    {t("quarterly.4ps.regionalEngagements")} (
                    {engagements.length})
                  </h3>
                  <Button size="sm" onClick={openAddEng} disabled={!canManage}>
                    <Plus className="mr-1 h-4 w-4" />{" "}
                    {t("quarterly.4ps.addEngagement")}
                  </Button>
                </div>
                <div className="w-full overflow-x-auto">
                  <Table className="[&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_th]:text-sm lg:[&_td]:text-sm">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.activityName")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.objectiveDateVenue")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.issuesConcerns")}
                        </TableHead>
                        <TableHead className="border whitespace-normal break-words">
                          {t("quarterly.4ps.actionsTaken")}
                        </TableHead>
                        <TableHead className="border w-[80px]">
                          {t("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {engagements.length === 0 ? (
                        <TableEmptyState
                          colSpan={5}
                          title={t("quarterly.4ps.noEngagementsFound")}
                          description={t(
                            "quarterly.4ps.noEngagementsDescription",
                          )}
                        />
                      ) : (
                        engagements.map((e) => (
                          <TableRow key={e.id}>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.activityName || "-"}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.objectiveDateVenue || "-"}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.issuesConcerns || "-"}
                            </TableCell>
                            <TableCell className="border text-sm whitespace-normal break-words">
                              {e.actionsTaken || "-"}
                            </TableCell>
                            <TableCell className="border">
                              <div className="flex items-center gap-1">
                                {canManage ? (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 action-icon-button"
                                      onClick={() => openEditEng(e)}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 action-icon-button-delete"
                                      onClick={() => setDeleteEngId(e.id)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </DataTableCard>
            </>
          ) : null}
        </>
      )}

      <Dialog
        open={canManage && entryDialogOpen}
        onOpenChange={setEntryDialogOpen}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingEntry
                ? t("quarterly.4ps.editEntry")
                : t("quarterly.4ps.addEntry")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("quarterly.4ps.agencyCso")}</Label>
              <Select
                value={entryForm.agency}
                onValueChange={(v) =>
                  setEntryForm((f) => ({ ...f, agency: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("quarterly.4ps.chooseAgency")} />
                </SelectTrigger>
                <SelectContent>
                  {agencyOptions.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("quarterly.4ps.programService")}</Label>
              <Select
                value={entryForm.program}
                onValueChange={(v) =>
                  setEntryForm((f) => ({ ...f, program: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("quarterly.4ps.chooseProgram")} />
                </SelectTrigger>
                <SelectContent>
                  {programOptions.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("quarterly.4ps.typeOfIntervention")}</Label>
              <Textarea
                value={entryForm.interventionType}
                onChange={(e) =>
                  setEntryForm((f) => ({
                    ...f,
                    interventionType: e.target.value,
                  }))
                }
                placeholder={t("quarterly.4ps.interventionPlaceholder")}
                rows={3}
              />
            </div>
            <div>
              <Label>{t("quarterly.4ps.location")}</Label>
              <Input
                value={entryForm.location}
                onChange={(e) =>
                  setEntryForm((f) => ({ ...f, location: e.target.value }))
                }
                placeholder={t("quarterly.4ps.locationPlaceholder")}
              />
            </div>
            <div>
              <Label>{t("quarterly.4ps.dateConducted")}</Label>
              <Input
                value={entryForm.dateConducted}
                onChange={(e) =>
                  setEntryForm((f) => ({ ...f, dateConducted: e.target.value }))
                }
                placeholder={t("quarterly.4ps.datePlaceholder")}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t("quarterly.4ps.beneficiariesServed")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={entryForm.beneficiariesServed || ""}
                  onChange={(e) =>
                    setEntryForm((f) => ({
                      ...f,
                      beneficiariesServed: parseInt(e.target.value) || 0,
                    }))
                  }
                  placeholder="0"
                />
              </div>
              <div>
                <Label>{t("quarterly.4ps.graduatingExitedServed")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={entryForm.graduatingExitedServed ?? ""}
                  onChange={(e) =>
                    setEntryForm((f) => ({
                      ...f,
                      graduatingExitedServed:
                        e.target.value === ""
                          ? null
                          : parseInt(e.target.value) || 0,
                    }))
                  }
                  placeholder={t("quarterly.4ps.amountOptionalPlaceholder")}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setEntryDialogOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button onClick={handleSaveEntry} disabled={entrySaving}>
                {entrySaving && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editingEntry ? t("common.save") : t("quarterly.create")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={canManage && engDialogOpen} onOpenChange={setEngDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingEng
                ? t("quarterly.4ps.editEngagement")
                : t("quarterly.4ps.addEngagement")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("quarterly.4ps.activityName")}</Label>
              <Input
                value={engForm.activityName}
                onChange={(e) =>
                  setEngForm((f) => ({ ...f, activityName: e.target.value }))
                }
                placeholder={t("quarterly.4ps.activityNamePlaceholder")}
              />
            </div>
            <div>
              <Label>{t("quarterly.4ps.objectiveDateVenue")}</Label>
              <Textarea
                value={engForm.objectiveDateVenue || ""}
                onChange={(e) =>
                  setEngForm((f) => ({
                    ...f,
                    objectiveDateVenue: e.target.value,
                  }))
                }
                rows={3}
              />
            </div>
            <div>
              <Label>{t("quarterly.4ps.issuesConcerns")}</Label>
              <Textarea
                value={engForm.issuesConcerns || ""}
                onChange={(e) =>
                  setEngForm((f) => ({ ...f, issuesConcerns: e.target.value }))
                }
                rows={3}
              />
            </div>
            <div>
              <Label>{t("quarterly.4ps.actionsTaken")}</Label>
              <Textarea
                value={engForm.actionsTaken || ""}
                onChange={(e) =>
                  setEngForm((f) => ({ ...f, actionsTaken: e.target.value }))
                }
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEngDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={handleSaveEng} disabled={engSaving}>
                {engSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingEng ? t("common.save") : t("quarterly.create")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Entry Confirmation */}
      <Dialog
        open={canManage && !!deleteEntryId}
        onOpenChange={(open) => {
          if (!open) setDeleteEntryId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.4ps.deleteEntry")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("quarterly.4ps.deleteEntryConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteEntryId(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDeleteEntry}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("quarterly.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Engagement Confirmation */}
      <Dialog
        open={canManage && !!deleteEngId}
        onOpenChange={(open) => {
          if (!open) setDeleteEngId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.4ps.deleteEngagement")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("quarterly.4ps.deleteEngagementConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteEngId(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDeleteEng}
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
