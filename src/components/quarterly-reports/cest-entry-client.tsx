"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Save,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Users,
  BarChart3,
  ClipboardList,
  Plus,
  Trash2,
} from "lucide-react";
import { EmptyState, TableEmptyState } from "@/components/ui/empty-state";
import { toast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { provinceLabels, provinces } from "@/lib/types";
import { useTranslation } from "@/hooks/use-translation";

interface Psto {
  id: number;
  name: string;
  shortName: string;
}

interface Kpi {
  id: number;
  name: string;
  category: string;
  sortOrder: number;
  isSexDisaggregated: boolean;
  isIntervention: boolean;
}

interface QuarterOption {
  id?: number;
  year: number;
  quarter: string;
  label: string;
}

interface SectionAItem {
  kpi: string;
  kpiId: number;
  total: number;
  psto: Record<string, { male: number; female: number }>;
}

interface SectionBItem {
  kpi: string;
  kpiId: number;
  total: number;
  psto: Record<string, number>;
}

interface JobsGeneratedRow {
  id?: string;
  province: string;
  projectTitle: string;
  q1Male: number;
  q1Female: number;
  q2Male: number;
  q2Female: number;
  q3Male: number;
  q3Female: number;
  q4Male: number;
  q4Female: number;
  sortOrder: number;
}

interface CestEntryClientProps {
  quarters: QuarterOption[];
  kpis: Kpi[];
  pstos: Psto[];
  kpiCardsConfig: Array<{ key: string; title: string; visible: boolean }>;
  canManage: boolean;
}

type SectionAState = Record<
  number,
  Record<number, { male: number; female: number }>
>;
type SectionBState = Record<number, Record<number, number>>;
type JobsNumberField = Exclude<
  keyof JobsGeneratedRow,
  "id" | "province" | "projectTitle" | "sortOrder"
>;

const numericCellInputClass =
  "h-7 rounded-none border-0 bg-transparent px-1 text-center text-xs text-foreground shadow-none placeholder:text-transparent focus-visible:ring-1";
const DEFAULT_JOBS_PROVINCE = provinces[0];
const PROVINCE_OPTIONS = provinces.map((province) => ({
  value: province,
  label: provinceLabels[province] || province.replace(/_/g, " "),
}));

function parseNonNegativeInteger(value: string) {
  const normalized = value.replace(/\D/g, "");
  return normalized === "" ? 0 : parseInt(normalized, 10) || 0;
}

function displayNumber(value: number | undefined) {
  return value ? String(value) : "";
}

function getProvinceLabel(province: string) {
  return provinceLabels[province] || province.replace(/_/g, " ");
}

export function CestEntryClient({
  quarters,
  kpis,
  pstos,
  kpiCardsConfig,
  canManage,
}: CestEntryClientProps) {
  const { t } = useTranslation();
  const hasQuarters = quarters.length > 0;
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
  }, []); // Run only on mount

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const sectionAKpis = useMemo(
    () => kpis.filter((k) => k.isSexDisaggregated),
    [kpis],
  );
  const sectionBKpis = useMemo(
    () => kpis.filter((k) => !k.isSexDisaggregated),
    [kpis],
  );

  const QUARTER_LABELS: Record<string, string> = {
    Q1: "January - March",
    Q2: "April - June",
    Q3: "July - September",
    Q4: "October - December",
  };

  const kpisRef = useRef(kpis);
  const pstosRef = useRef(pstos);
  kpisRef.current = kpis;
  pstosRef.current = pstos;

  function buildEmptyA(): SectionAState {
    const state: SectionAState = {};
    kpisRef.current
      .filter((k) => k.isSexDisaggregated)
      .forEach((kpi) => {
        state[kpi.id] = {};
        pstosRef.current.forEach((p) => {
          state[kpi.id][p.id] = { male: 0, female: 0 };
        });
      });
    return state;
  }

  function buildEmptyB(): SectionBState {
    const state: SectionBState = {};
    kpisRef.current
      .filter((k) => !k.isSexDisaggregated)
      .forEach((kpi) => {
        state[kpi.id] = {};
        pstosRef.current.forEach((p) => {
          state[kpi.id][p.id] = 0;
        });
      });
    return state;
  }

  const [sectionA, setSectionA] = useState<SectionAState>(() => buildEmptyA());
  const [sectionB, setSectionB] = useState<SectionBState>(() => buildEmptyB());
  const [jobsGenerated, setJobsGenerated] = useState<JobsGeneratedRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!selectedQuarter || !selectedYear) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/quarterly-reports/cest?quarter=${selectedQuarter}&year=${selectedYear}`,
        );
        if (cancelled) return;
        if (!res.ok) {
          setSectionA(buildEmptyA());
          setSectionB(buildEmptyB());
          setLoadError(
            res.status === 401
              ? t("quarterly.sessionExpired")
              : res.status === 403
                ? t("quarterly.viewPermissionDenied")
                : t("quarterly.cest.loadFailed"),
          );
          return;
        }
        const data = await res.json();
        if (cancelled) return;

        const curPstos = pstosRef.current;
        const newA = buildEmptyA();
        (data.section_a as SectionAItem[]).forEach((item) => {
          curPstos.forEach((p) => {
            if (newA[item.kpiId]?.[p.id] && item.psto[p.name]) {
              newA[item.kpiId][p.id] = {
                male: item.psto[p.name].male,
                female: item.psto[p.name].female,
              };
            }
          });
        });

        const newB = buildEmptyB();
        (data.section_b as SectionBItem[]).forEach((item) => {
          curPstos.forEach((p) => {
            if (
              newB[item.kpiId] !== undefined &&
              item.psto[p.name] !== undefined
            ) {
              newB[item.kpiId][p.id] = item.psto[p.name];
            }
          });
        });

        setSectionA(newA);
        setSectionB(newB);
        setJobsGenerated(
          Array.isArray(data.jobs_generated)
            ? data.jobs_generated.map(
                (row: JobsGeneratedRow, index: number) => ({
                  id: row.id,
                  province: row.province ?? DEFAULT_JOBS_PROVINCE,
                  projectTitle: row.projectTitle ?? "",
                  q1Male: row.q1Male ?? 0,
                  q1Female: row.q1Female ?? 0,
                  q2Male: row.q2Male ?? 0,
                  q2Female: row.q2Female ?? 0,
                  q3Male: row.q3Male ?? 0,
                  q3Female: row.q3Female ?? 0,
                  q4Male: row.q4Male ?? 0,
                  q4Female: row.q4Female ?? 0,
                  sortOrder: row.sortOrder ?? index,
                }),
              )
            : [],
        );
      } catch {
        if (!cancelled) {
          setSectionA(buildEmptyA());
          setSectionB(buildEmptyB());
          setLoadError(t("quarterly.cest.serverLoadFailed"));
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

  function handleAChange(
    kpiId: number,
    pstoId: number,
    field: "male" | "female",
    val: string,
  ) {
    const num = parseNonNegativeInteger(val);
    setSectionA((prev) => ({
      ...prev,
      [kpiId]: {
        ...prev[kpiId],
        [pstoId]: { ...prev[kpiId][pstoId], [field]: num },
      },
    }));
  }

  function handleBChange(kpiId: number, pstoId: number, val: string) {
    const num = parseNonNegativeInteger(val);
    setSectionB((prev) => ({
      ...prev,
      [kpiId]: { ...prev[kpiId], [pstoId]: num },
    }));
  }

  function getATotal(kpiId: number): number {
    if (!sectionA[kpiId]) return 0;
    return Object.values(sectionA[kpiId]).reduce(
      (sum, v) => sum + (v.male || 0) + (v.female || 0),
      0,
    );
  }

  function getBTotal(kpiId: number): number {
    if (!sectionB[kpiId]) return 0;
    return Object.values(sectionB[kpiId]).reduce((sum, v) => sum + (v || 0), 0);
  }

  function handleJobTitleChange(index: number, value: string) {
    setJobsGenerated((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index ? { ...row, projectTitle: value } : row,
      ),
    );
  }

  function handleJobProvinceChange(index: number, province: string) {
    setJobsGenerated((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index ? { ...row, province } : row,
      ),
    );
  }

  function handleJobNumberChange(
    index: number,
    field: JobsNumberField,
    value: string,
  ) {
    const num = parseNonNegativeInteger(value);
    setJobsGenerated((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: num } : row,
      ),
    );
  }

  function addJobRow() {
    setJobsGenerated((prev) => [
      ...prev,
      {
        province: DEFAULT_JOBS_PROVINCE,
        projectTitle: "",
        q1Male: 0,
        q1Female: 0,
        q2Male: 0,
        q2Female: 0,
        q3Male: 0,
        q3Female: 0,
        q4Male: 0,
        q4Female: 0,
        sortOrder: prev.length,
      },
    ]);
  }

  function removeJobRow(index: number) {
    setJobsGenerated((prev) =>
      prev
        .filter((_, rowIndex) => rowIndex !== index)
        .map((row, rowIndex) => ({ ...row, sortOrder: rowIndex })),
    );
  }

  function getJobsTotals() {
    return jobsGenerated.reduce(
      (totals, row) => ({
        q1Male: totals.q1Male + (row.q1Male || 0),
        q1Female: totals.q1Female + (row.q1Female || 0),
        q2Male: totals.q2Male + (row.q2Male || 0),
        q2Female: totals.q2Female + (row.q2Female || 0),
        q3Male: totals.q3Male + (row.q3Male || 0),
        q3Female: totals.q3Female + (row.q3Female || 0),
        q4Male: totals.q4Male + (row.q4Male || 0),
        q4Female: totals.q4Female + (row.q4Female || 0),
      }),
      {
        q1Male: 0,
        q1Female: 0,
        q2Male: 0,
        q2Female: 0,
        q3Male: 0,
        q3Female: 0,
        q4Male: 0,
        q4Female: 0,
      },
    );
  }

  function getJobsTotalsForRows(rows: JobsGeneratedRow[]) {
    return rows.reduce(
      (totals, row) => ({
        q1Male: totals.q1Male + (row.q1Male || 0),
        q1Female: totals.q1Female + (row.q1Female || 0),
        q2Male: totals.q2Male + (row.q2Male || 0),
        q2Female: totals.q2Female + (row.q2Female || 0),
        q3Male: totals.q3Male + (row.q3Male || 0),
        q3Female: totals.q3Female + (row.q3Female || 0),
        q4Male: totals.q4Male + (row.q4Male || 0),
        q4Female: totals.q4Female + (row.q4Female || 0),
      }),
      {
        q1Male: 0,
        q1Female: 0,
        q2Male: 0,
        q2Female: 0,
        q3Male: 0,
        q3Female: 0,
        q4Male: 0,
        q4Female: 0,
      },
    );
  }

  function getJobsProvinceGroups() {
    const groups = new Map<string, JobsGeneratedRow[]>();
    jobsGenerated.forEach((row) => {
      const province = row.province || DEFAULT_JOBS_PROVINCE;
      const rows = groups.get(province) ?? [];
      rows.push(row);
      groups.set(province, rows);
    });

    return Array.from(groups.entries())
      .sort(([provinceA], [provinceB]) => {
        const aIndex = provinces.indexOf(
          provinceA as (typeof provinces)[number],
        );
        const bIndex = provinces.indexOf(
          provinceB as (typeof provinces)[number],
        );
        if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
        if (aIndex !== -1) return -1;
        if (bIndex !== -1) return 1;
        return provinceA.localeCompare(provinceB);
      })
      .map(([province, rows]) => ({
        province,
        rows,
        totals: getJobsTotalsForRows(rows),
      }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const entries: {
        kpiId: number;
        pstoId: number;
        value: number;
        male: number | null;
        female: number | null;
      }[] = [];

      sectionAKpis.forEach((kpi) => {
        pstos.forEach((p) => {
          const d = sectionA[kpi.id]?.[p.id] || { male: 0, female: 0 };
          entries.push({
            kpiId: kpi.id,
            pstoId: p.id,
            value: d.male + d.female,
            male: d.male,
            female: d.female,
          });
        });
      });

      sectionBKpis.forEach((kpi) => {
        pstos.forEach((p) => {
          entries.push({
            kpiId: kpi.id,
            pstoId: p.id,
            value: sectionB[kpi.id]?.[p.id] ?? 0,
            male: null,
            female: null,
          });
        });
      });

      const res = await fetch("/api/quarterly-reports/cest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quarter: selectedQuarter,
          year: Number(selectedYear),
          entries,
          jobsGenerated: jobsGenerated.map((row, index) => ({
            ...row,
            sortOrder: index,
          })),
        }),
      });

      if (!res.ok) throw new Error(t("quarterly.cest.saveFailed"));
      const result = await res.json();
      toast({
        title: t("quarterly.toast.saved"),
        description: t("quarterly.cest.saved", { count: result.saved }),
      });
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.cest.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(file: File) {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("quarter", selectedQuarter);
      formData.append("year", selectedYear);

      const res = await fetch("/api/quarterly-reports/cest/import", {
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
        description: t("quarterly.cest.importCompleted", {
          count: result.imported,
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

  async function handleGeneratePDF() {
    setGenerating(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/cest/report?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error("PDF generation failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CEST-Report-${selectedQuarter}-${selectedYear}.pdf`;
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
        `/api/quarterly-reports/cest/export?quarter=${selectedQuarter}&year=${selectedYear}`,
      );
      if (!res.ok) throw new Error("Excel export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CEST-Report-${selectedQuarter}-${selectedYear}.xlsx`;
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

  const currentQ = quarters.find(
    (q) => q.quarter === selectedQuarter && String(q.year) === selectedYear,
  );

  const totalAEntries = sectionAKpis.reduce(
    (sum, kpi) => sum + getATotal(kpi.id),
    0,
  );
  const totalBEntries = sectionBKpis.reduce(
    (sum, kpi) => sum + getBTotal(kpi.id),
    0,
  );
  const jobsTotals = getJobsTotals();
  const jobsProvinceGroups = getJobsProvinceGroups();

  const cardTitle = (key: string, fallback: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.title || fallback;
  const cardVisible = (key: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.visible ?? true;
  const kpiCards = [
    {
      key: "sectionA",
      title: cardTitle("sectionA", t("quarterly.cest.kpi.sectionA")),
      value: totalAEntries,
      icon: Users,
      ...KPI_COLORS.blue,
    },
    {
      key: "sectionB",
      title: cardTitle("sectionB", t("quarterly.cest.kpi.sectionB")),
      value: totalBEntries,
      icon: BarChart3,
      ...KPI_COLORS.green,
    },
    {
      key: "kpiCategories",
      title: cardTitle("kpiCategories", t("quarterly.cest.kpi.categories")),
      value: kpis.length,
      icon: ClipboardList,
      ...KPI_COLORS.total,
    },
    {
      key: "pstos",
      title: cardTitle("pstos", t("quarterly.cest.kpi.pstos")),
      value: pstos.length,
      icon: ClipboardList,
      ...KPI_COLORS.purple,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("quarterly.cest.title"),
        description: t("quarterly.cest.description"),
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
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.cest.importSpreadsheet")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.cest.importTitle")}
                description={t("quarterly.cest.importDescription")}
                importLabel={t("quarterly.cest.importRows")}
                onImport={handleImport}
                disabled={!hasQuarters}
                templateUrl="/import-templates/quarterly-cest.csv"
              />
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleGeneratePDF}
              disabled={generating || !currentQ || !hasQuarters}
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
              disabled={exporting || !currentQ || !hasQuarters}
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
            <Button
              onClick={handleSave}
              disabled={saving || !canManage || !hasQuarters}
              size="sm"
              className="h-9"
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {t("quarterly.cest.saveAll")}
              </span>
              <span className="sm:hidden">{t("common.save")}</span>
            </Button>
          </>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards
        .filter((kpi) => cardVisible(kpi.key))
        .map((kpi) => ({
          title: kpi.title,
          value: kpi.value,
          icon: kpi.icon,
          color: kpi.color,
          bg: kpi.bg,
        }))}
    >
      {loading ? (
        <div className="space-y-6">
          <DataTableSkeleton rows={6} columns={8} />
          <DataTableSkeleton rows={6} columns={8} />
        </div>
      ) : (
        <>
          {!canManage ? (
            <DataTableCard className="border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                {t("quarterly.cest.readOnlyNotice")}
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
                description={t("quarterly.cest.noQuartersDescription")}
              />
            </DataTableCard>
          ) : null}
          {hasQuarters ? (
            <>
              <DataTableCard>
                <div className="flex items-center justify-between px-3 sm:px-4 py-3 border-b bg-muted/30">
                  <h3 className="text-sm sm:text-base font-semibold">
                    {t("quarterly.cest.sectionA")}
                  </h3>
                </div>
                <div className="w-full overflow-x-auto">
                  <Table className="![table-layout:fixed] [&_th]:px-2 [&_td]:px-2 [&_td]:py-1 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3">
                    <TableHeader>
                      <TableRow>
                        <TableHead
                          rowSpan={2}
                          className="w-[220px] align-bottom border whitespace-normal break-words"
                        >
                          {t("quarterly.cest.interventionsKpi")}
                        </TableHead>
                        <TableHead
                          rowSpan={2}
                          className="w-[56px] text-center align-bottom border"
                        >
                          {t("quarterly.elcac.total")}
                        </TableHead>
                        {pstos.map((p) => (
                          <TableHead
                            key={p.id}
                            colSpan={2}
                            className="w-[128px] text-center border"
                          >
                            {p.name}
                          </TableHead>
                        ))}
                      </TableRow>
                      <TableRow>
                        {pstos.map((p) => (
                          <TableHead
                            key={`${p.id}-sub`}
                            colSpan={2}
                            className="p-0 border"
                          >
                            <div className="flex">
                              <span className="flex-1 text-center text-xs px-1 border-r">
                                M
                              </span>
                              <span className="flex-1 text-center text-xs px-1">
                                F
                              </span>
                            </div>
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sectionAKpis.length === 0 ? (
                        <TableEmptyState
                          colSpan={2 + pstos.length * 2}
                          title={t("quarterly.cest.noInterventionsFound")}
                          description={t("quarterly.cest.noSectionA")}
                        />
                      ) : (
                        sectionAKpis.map((kpi) => (
                          <TableRow key={kpi.id}>
                            <TableCell className="font-medium border text-sm whitespace-normal break-words">
                              {kpi.name}
                            </TableCell>
                            <TableCell className="text-center font-bold border">
                              {getATotal(kpi.id)}
                            </TableCell>
                            {pstos.map((p) => {
                              const d = sectionA[kpi.id]?.[p.id] || {
                                male: 0,
                                female: 0,
                              };
                              return (
                                <TableCell
                                  key={p.id}
                                  colSpan={2}
                                  className="p-0 border"
                                >
                                  <div className="flex">
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      className={`${numericCellInputClass} border-r w-1/2`}
                                      value={displayNumber(d.male)}
                                      onChange={(e) =>
                                        handleAChange(
                                          kpi.id,
                                          p.id,
                                          "male",
                                          e.target.value,
                                        )
                                      }
                                      placeholder=""
                                      disabled={!canManage}
                                    />
                                    <Input
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      className={`${numericCellInputClass} w-1/2`}
                                      value={displayNumber(d.female)}
                                      onChange={(e) =>
                                        handleAChange(
                                          kpi.id,
                                          p.id,
                                          "female",
                                          e.target.value,
                                        )
                                      }
                                      placeholder=""
                                      disabled={!canManage}
                                    />
                                  </div>
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground px-3 sm:px-4 py-2 italic border-t">
                  {t("quarterly.cest.sexDisaggregationNote")}
                </p>
              </DataTableCard>

              <DataTableCard>
                <div className="flex items-center justify-between gap-3 px-3 sm:px-4 py-3 border-b bg-muted/30">
                  <h3 className="text-sm sm:text-base font-semibold">
                    {t("quarterly.cest.jobsGeneratedTitle", {
                      year: selectedYear,
                    })}
                  </h3>
                  {canManage ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={addJobRow}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      {t("quarterly.cest.addRow")}
                    </Button>
                  ) : null}
                </div>
                <div className="w-full overflow-x-auto">
                  <Table className="![table-layout:fixed] [&_th]:px-2 [&_td]:px-2 [&_td]:py-1 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3">
                    <TableHeader>
                      <TableRow>
                        <TableHead
                          rowSpan={3}
                          className="w-[44px] text-center align-middle border"
                        >
                          {t("quarterly.no")}
                        </TableHead>
                        <TableHead
                          rowSpan={3}
                          className="w-[150px] text-center align-middle border"
                        >
                          {t("projects.province")}
                        </TableHead>
                        <TableHead
                          rowSpan={3}
                          className="w-[620px] align-middle border"
                        >
                          {t("quarterly.cest.projectTitle")}
                        </TableHead>
                        <TableHead colSpan={8} className="text-center border">
                          {t("quarterly.cest.jobsGeneratedTitle", {
                            year: selectedYear,
                          })}
                        </TableHead>
                        {canManage ? (
                          <TableHead
                            rowSpan={3}
                            className="w-[48px] text-center align-middle border"
                          />
                        ) : null}
                      </TableRow>
                      <TableRow>
                        {["Q1", "Q2", "Q3", "Q4"].map((quarter) => (
                          <TableHead
                            key={quarter}
                            colSpan={2}
                            className="text-center border"
                          >
                            {quarter}
                          </TableHead>
                        ))}
                      </TableRow>
                      <TableRow>
                        {["q1", "q2", "q3", "q4"].flatMap((quarter) => [
                          <TableHead
                            key={`${quarter}-m`}
                            className="w-[52px] text-center border"
                          >
                            M
                          </TableHead>,
                          <TableHead
                            key={`${quarter}-f`}
                            className="w-[52px] text-center border"
                          >
                            F
                          </TableHead>,
                        ])}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {jobsGenerated.length === 0 ? (
                        <TableEmptyState
                          colSpan={canManage ? 12 : 11}
                          title={t("quarterly.cest.noJobsRows")}
                          description={t(
                            "quarterly.cest.noJobsRowsDescription",
                          )}
                        />
                      ) : (
                        jobsProvinceGroups.flatMap((group, groupIndex) => {
                          const rows = group.rows.flatMap(
                            (row, rowInGroupIndex) => {
                              const index = jobsGenerated.indexOf(row);
                              return [
                                <TableRow
                                  key={row.id ?? `${group.province}-${index}`}
                                >
                                  <TableCell className="text-center border">
                                    {rowInGroupIndex + 1}
                                  </TableCell>
                                  <TableCell className="border p-0">
                                    {canManage ? (
                                      <Select
                                        value={
                                          row.province || DEFAULT_JOBS_PROVINCE
                                        }
                                        onValueChange={(value) =>
                                          handleJobProvinceChange(index, value)
                                        }
                                      >
                                        <SelectTrigger className="h-7 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus:ring-1">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {PROVINCE_OPTIONS.map((province) => (
                                            <SelectItem
                                              key={province.value}
                                              value={province.value}
                                            >
                                              {province.label}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <div className="px-2 text-xs">
                                        {getProvinceLabel(
                                          row.province || DEFAULT_JOBS_PROVINCE,
                                        )}
                                      </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="border">
                                    <Input
                                      value={row.projectTitle}
                                      onChange={(event) =>
                                        handleJobTitleChange(
                                          index,
                                          event.target.value,
                                        )
                                      }
                                      className="h-7 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-1"
                                      disabled={!canManage}
                                    />
                                  </TableCell>
                                  {(
                                    [
                                      "q1Male",
                                      "q1Female",
                                      "q2Male",
                                      "q2Female",
                                      "q3Male",
                                      "q3Female",
                                      "q4Male",
                                      "q4Female",
                                    ] as JobsNumberField[]
                                  ).map((field) => (
                                    <TableCell
                                      key={field}
                                      className="p-0 border"
                                    >
                                      <Input
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        className={numericCellInputClass}
                                        value={displayNumber(
                                          row[field] as number,
                                        )}
                                        onChange={(event) =>
                                          handleJobNumberChange(
                                            index,
                                            field,
                                            event.target.value,
                                          )
                                        }
                                        placeholder=""
                                        disabled={!canManage}
                                      />
                                    </TableCell>
                                  ))}
                                  {canManage ? (
                                    <TableCell className="text-center border">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                        onClick={() => removeJobRow(index)}
                                        aria-label={t(
                                          "quarterly.cest.removeJobsRow",
                                        )}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TableCell>
                                  ) : null}
                                </TableRow>,
                              ];
                            },
                          );

                          rows.push(
                            <TableRow
                              key={`${group.province}-subtotal`}
                              className="bg-muted/30 font-semibold"
                            >
                              <TableCell
                                colSpan={3}
                                className="text-right border"
                              >
                                {t("quarterly.cest.provinceTotal", {
                                  province: getProvinceLabel(group.province),
                                })}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q1Male || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q1Female || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q2Male || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q2Female || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q3Male || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q3Female || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q4Male || ""}
                              </TableCell>
                              <TableCell className="text-center border">
                                {group.totals.q4Female || ""}
                              </TableCell>
                              {canManage ? (
                                <TableCell className="border" />
                              ) : null}
                            </TableRow>,
                          );

                          return rows;
                        })
                      )}
                      {jobsGenerated.length > 0 ? (
                        <TableRow className="font-bold">
                          <TableCell
                            colSpan={3}
                            className="text-right border text-base"
                          >
                            {t("quarterly.cest.grandTotal")}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q1Male || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q1Female || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q2Male || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q2Female || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q3Male || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q3Female || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q4Male || ""}
                          </TableCell>
                          <TableCell className="text-center border">
                            {jobsTotals.q4Female || ""}
                          </TableCell>
                          {canManage ? <TableCell className="border" /> : null}
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
              </DataTableCard>

              <DataTableCard>
                <div className="flex items-center justify-between px-3 sm:px-4 py-3 border-b bg-muted/30">
                  <h3 className="text-sm sm:text-base font-semibold">
                    {t("quarterly.cest.sectionB")}
                  </h3>
                </div>
                <div className="w-full overflow-x-auto">
                  <Table className="![table-layout:fixed] [&_th]:px-2 [&_td]:px-2 [&_td]:py-1 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[360px] border whitespace-normal break-words">
                          {t("quarterly.cest.kpis")}
                        </TableHead>
                        <TableHead className="w-[56px] text-center border">
                          {t("quarterly.elcac.total")}
                        </TableHead>
                        {pstos.map((p) => (
                          <TableHead
                            key={p.id}
                            className="w-[96px] text-center border"
                          >
                            {p.shortName}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sectionBKpis.length === 0 ? (
                        <TableEmptyState
                          colSpan={2 + pstos.length}
                          title={t("quarterly.cest.noKpisFound")}
                          description={t("quarterly.cest.noSectionB")}
                        />
                      ) : (
                        sectionBKpis.map((kpi) => (
                          <TableRow key={kpi.id}>
                            <TableCell className="font-medium border text-sm whitespace-normal break-words">
                              {kpi.name}
                            </TableCell>
                            <TableCell className="text-center font-bold border">
                              {getBTotal(kpi.id)}
                            </TableCell>
                            {pstos.map((p) => (
                              <TableCell key={p.id} className="p-0 border">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  className={numericCellInputClass}
                                  value={displayNumber(
                                    sectionB[kpi.id]?.[p.id],
                                  )}
                                  onChange={(e) =>
                                    handleBChange(kpi.id, p.id, e.target.value)
                                  }
                                  placeholder=""
                                  disabled={!canManage}
                                />
                              </TableCell>
                            ))}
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
    </PageLayout>
  );
}
