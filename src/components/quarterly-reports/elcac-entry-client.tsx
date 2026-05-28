"use client";

import { useEffect, useState } from "react";
import {
  Plus,
  Save,
  FileDown,
  FileSpreadsheet,
  Loader2,
  FolderOpen,
  Activity,
  Users,
  Pencil,
  Trash2,
} from "lucide-react";
import { Permissions } from "@/config/permissions";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "@/hooks/use-toast";
import { PageLayout } from "@/components/layout/page-layout";
import { DataTableCard } from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import {
  DataTableSkeleton,
  TabsSkeleton,
} from "@/components/skeletons/skeleton-primitives";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TableEmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import { Textarea } from "@/components/ui/textarea";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { useTranslation } from "@/hooks/use-translation";

interface Project {
  id: number;
  papName: string;
}

interface LgeData {
  projectId: number;
  monthlyData: Record<string, { activities: number; attendees: number }>;
  remarks: string;
  issuesConcerns: string;
  narrative: string;
}

interface PrlecData {
  projectId: number;
  monthlyBeneficiaries: Record<string, number>;
  total: number;
}

interface ElcacEntryClientProps {
  yearOptions: number[];
  kpiCardsConfig: Array<{ key: string; title: string; visible: boolean }>;
  reportOptions: {
    lgeMonths: number[];
    prlecMonths: number[];
  };
}

const MONTH_NAMES = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_FULL = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function ElcacEntryClient({
  yearOptions,
  kpiCardsConfig,
  reportOptions,
}: ElcacEntryClientProps) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const canManage = can(Permissions.REPORT_MANAGE);
  const lgeMonths = reportOptions.lgeMonths;
  const prlecMonths = reportOptions.prlecMonths;
  const currentYear = new Date().getFullYear();
  const preferredInitialYear = yearOptions.includes(currentYear)
    ? currentYear
    : (yearOptions[0] ?? currentYear);
  const [selectedYear, setSelectedYear] = useState(
    String(preferredInitialYear),
  );
  const [loading, setLoading] = useState(false);
  const [savingLge, setSavingLge] = useState(false);
  const [savingPrlec, setSavingPrlec] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [lge, setLge] = useState<LgeData[]>([]);
  const [prlec, setPrlec] = useState<PrlecData[]>([]);

  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [addingProject, setAddingProject] = useState(false);
  const [deleteProjectId, setDeleteProjectId] = useState<number | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!yearOptions.some((year) => String(year) === selectedYear)) {
      setSelectedYear(
        String(
          yearOptions.includes(currentYear)
            ? currentYear
            : (yearOptions[0] ?? currentYear),
        ),
      );
    }
  }, [currentYear, selectedYear, yearOptions]);

  function buildEmptyLge(projs: Project[]): LgeData[] {
    return projs.map((project) => {
      const monthlyData: Record<
        string,
        { activities: number; attendees: number }
      > = {};
      lgeMonths.forEach((month) => {
        monthlyData[String(month)] = { activities: 0, attendees: 0 };
      });
      return {
        projectId: project.id,
        monthlyData,
        remarks: "",
        issuesConcerns: "",
        narrative: "",
      };
    });
  }

  function buildEmptyPrlec(projs: Project[]): PrlecData[] {
    return projs.map((project) => {
      const monthlyBeneficiaries: Record<string, number> = {};
      prlecMonths.forEach((month) => {
        monthlyBeneficiaries[String(month)] = 0;
      });
      return { projectId: project.id, monthlyBeneficiaries, total: 0 };
    });
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/quarterly-reports/elcac?year=${selectedYear}`,
        );
        if (cancelled) return;

        if (!res.ok) {
          setProjects([]);
          setLge([]);
          setPrlec([]);
          return;
        }

        const data = await res.json();
        if (cancelled) return;

        const projs: Project[] = data.projects || [];
        setProjects(projs);
        setLge(data.lge?.length ? data.lge : buildEmptyLge(projs));
        setPrlec(data.prlec?.length ? data.prlec : buildEmptyPrlec(projs));
      } catch {
        if (!cancelled) {
          setProjects([]);
          setLge([]);
          setPrlec([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [selectedYear, refreshKey]);

  function handleLgeChange(
    projectId: number,
    month: number,
    field: "activities" | "attendees",
    val: string,
  ) {
    const num = val === "" ? 0 : parseInt(val, 10) || 0;
    setLge((prev) =>
      prev.map((item) =>
        item.projectId === projectId
          ? {
              ...item,
              monthlyData: {
                ...item.monthlyData,
                [String(month)]: {
                  ...item.monthlyData[String(month)],
                  [field]: num,
                },
              },
            }
          : item,
      ),
    );
  }

  function handleLgeText(
    projectId: number,
    field: "remarks" | "issuesConcerns" | "narrative",
    val: string,
  ) {
    setLge((prev) =>
      prev.map((item) =>
        item.projectId === projectId ? { ...item, [field]: val } : item,
      ),
    );
  }

  function handlePrlecChange(projectId: number, month: number, val: string) {
    const num = val === "" ? 0 : parseInt(val, 10) || 0;
    setPrlec((prev) =>
      prev.map((item) => {
        if (item.projectId !== projectId) return item;
        const updated = { ...item.monthlyBeneficiaries, [String(month)]: num };
        const total = Object.values(updated).reduce(
          (sum, value) => sum + value,
          0,
        );
        return { ...item, monthlyBeneficiaries: updated, total };
      }),
    );
  }

  async function handleSaveLge() {
    setSavingLge(true);
    try {
      const entries: {
        projectId: number;
        month: number;
        activities: number;
        attendees: number;
        remarks?: string;
        issuesConcerns?: string;
        narrative?: string;
      }[] = [];

      lge.forEach((item) => {
        lgeMonths.forEach((month) => {
          const data = item.monthlyData[String(month)] || {
            activities: 0,
            attendees: 0,
          };
          entries.push({
            projectId: item.projectId,
            month,
            activities: data.activities,
            attendees: data.attendees,
            remarks: item.remarks || undefined,
            issuesConcerns: item.issuesConcerns || undefined,
            narrative: item.narrative || undefined,
          });
        });
      });

      const res = await fetch("/api/quarterly-reports/elcac/lge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: Number(selectedYear), entries }),
      });
      if (!res.ok) throw new Error();

      const result = await res.json();
      toast({
        title: t("quarterly.toast.saved"),
        description: t("quarterly.elcac.lgeSaved", { count: result.saved }),
      });
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.elcac.lgeSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setSavingLge(false);
    }
  }

  async function handleSavePrlec() {
    setSavingPrlec(true);
    try {
      const entries: {
        projectId: number;
        month: number;
        beneficiaries: number;
      }[] = [];

      prlec.forEach((item) => {
        prlecMonths.forEach((month) => {
          entries.push({
            projectId: item.projectId,
            month,
            beneficiaries: item.monthlyBeneficiaries[String(month)] ?? 0,
          });
        });
      });

      const res = await fetch("/api/quarterly-reports/elcac/prlec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: Number(selectedYear), entries }),
      });
      if (!res.ok) throw new Error();

      const result = await res.json();
      toast({
        title: t("quarterly.toast.saved"),
        description: t("quarterly.elcac.prlecSaved", { count: result.saved }),
      });
    } catch {
      toast({
        title: t("quarterly.toast.error"),
        description: t("quarterly.elcac.prlecSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setSavingPrlec(false);
    }
  }

  function openAddProject() {
    setEditingProject(null);
    setNewProjectName("");
    setAddProjectOpen(true);
  }

  function openEditProject(project: Project) {
    setEditingProject(project);
    setNewProjectName(project.papName);
    setAddProjectOpen(true);
  }

  async function handleSaveProject() {
    if (!newProjectName.trim()) return;

    setAddingProject(true);
    try {
      const res = await fetch(
        editingProject
          ? `/api/quarterly-reports/elcac/projects/${editingProject.id}`
          : "/api/quarterly-reports/elcac/projects",
        {
          method: editingProject ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ papName: newProjectName }),
        },
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t("quarterly.elcac.projectSaveFailed"));
      }

      toast({
        title: editingProject
          ? t("quarterly.toast.updated")
          : t("quarterly.toast.created"),
        description: editingProject
          ? t("quarterly.elcac.projectUpdated")
          : t("quarterly.elcac.projectCreated"),
      });
      setAddProjectOpen(false);
      setEditingProject(null);
      setNewProjectName("");
      setRefreshKey((key) => key + 1);
    } catch (error: any) {
      toast({
        title: t("quarterly.toast.error"),
        description: error.message || t("quarterly.elcac.projectSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setAddingProject(false);
    }
  }

  async function handleDeleteProject() {
    if (!deleteProjectId) return;

    setDeletingProject(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/elcac/projects/${deleteProjectId}`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || t("quarterly.elcac.projectDeleteFailed"));
      }

      toast({
        title: t("quarterly.toast.deleted"),
        description: t("quarterly.elcac.projectDeleted"),
      });
      setDeleteProjectId(null);
      setRefreshKey((key) => key + 1);
    } catch (error: any) {
      toast({
        title: t("quarterly.toast.error"),
        description: error.message || t("quarterly.elcac.projectDeleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeletingProject(false);
    }
  }

  async function handleGeneratePDF() {
    setGenerating(true);
    try {
      const res = await fetch(
        `/api/quarterly-reports/elcac/report?year=${selectedYear}`,
      );
      if (!res.ok) throw new Error();

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ELCAC-Report-${selectedYear}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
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
        `/api/quarterly-reports/elcac/export?year=${selectedYear}`,
      );
      if (!res.ok) throw new Error();

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ELCAC-Report-${selectedYear}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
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
    importType: "projects" | "lge" | "prlec",
  ) {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("importType", importType);
      if (importType !== "projects") {
        formData.append("year", selectedYear);
      }

      const res = await fetch("/api/quarterly-reports/elcac/import", {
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
        description: t("quarterly.elcac.importCompleted", {
          count: result.imported,
          type: importType,
          errors: result.errors?.length || 0,
        }),
      });
      setRefreshKey((value) => value + 1);
    } catch (error: any) {
      toast({
        title: t("quarterly.toast.error"),
        description: error.message || t("quarterly.toast.importFailed"),
        variant: "destructive",
      });
    }
  }

  const totalLgeActivities = lge.reduce(
    (sum, item) =>
      sum +
      lgeMonths.reduce(
        (subtotal, month) =>
          subtotal + (item.monthlyData[String(month)]?.activities || 0),
        0,
      ),
    0,
  );
  const totalLgeAttendees = lge.reduce(
    (sum, item) =>
      sum +
      lgeMonths.reduce(
        (subtotal, month) =>
          subtotal + (item.monthlyData[String(month)]?.attendees || 0),
        0,
      ),
    0,
  );
  const totalPrlecBeneficiaries = prlec.reduce(
    (sum, item) =>
      sum +
      prlecMonths.reduce(
        (subtotal, month) =>
          subtotal + (item.monthlyBeneficiaries[String(month)] || 0),
        0,
      ),
    0,
  );
  const cardTitle = (key: string, fallback: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.title || fallback;
  const cardVisible = (key: string) =>
    kpiCardsConfig.find((card) => card.key === key)?.visible ?? true;
  const kpiCards = [
    {
      key: "projects",
      title: cardTitle("projects", t("quarterly.elcac.kpi.projects")),
      value: projects.length,
      icon: FolderOpen,
      ...KPI_COLORS.total,
    },
    {
      key: "lgeActivities",
      title: cardTitle("lgeActivities", t("quarterly.elcac.kpi.lgeActivities")),
      value: totalLgeActivities,
      icon: Activity,
      ...KPI_COLORS.red,
    },
    {
      key: "lgeAttendees",
      title: cardTitle("lgeAttendees", t("quarterly.elcac.kpi.lgeAttendees")),
      value: totalLgeAttendees,
      icon: Users,
      ...KPI_COLORS.blue,
    },
    {
      key: "prlecBeneficiaries",
      title: cardTitle(
        "prlecBeneficiaries",
        t("quarterly.elcac.kpi.prlecBeneficiaries"),
      ),
      value: totalPrlecBeneficiaries,
      icon: Users,
      ...KPI_COLORS.green,
    },
  ].filter((card) => cardVisible(card.key));

  return (
    <PageLayout
      header={{
        title: t("quarterly.elcac.title"),
        description: t("quarterly.elcac.description"),
        actions: (
          <>
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="h-9 w-full sm:w-[240px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="min-w-[240px] max-h-[220px]">
                {yearOptions.map((year) => (
                  <SelectItem key={year} value={String(year)}>
                    {year} ({t("quarterly.elcac.januaryDecember")})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.elcac.importProjects")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.elcac.importProjectsTitle")}
                description={t("quarterly.elcac.importProjectsDescription")}
                importLabel={t("quarterly.elcac.importProjects")}
                onImport={(file) => handleImport(file, "projects")}
                templateUrl="/import-templates/quarterly-elcac-projects.csv"
              />
            ) : null}
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.elcac.importLge")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.elcac.importLgeTitle")}
                description={t("quarterly.elcac.importLgeDescription")}
                importLabel={t("quarterly.elcac.importLge")}
                onImport={(file) => handleImport(file, "lge")}
                templateUrl="/import-templates/quarterly-elcac-lge.csv"
              />
            ) : null}
            {canManage ? (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.elcac.importPrlec")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("quarterly.elcac.importPrlecTitle")}
                description={t("quarterly.elcac.importPrlecDescription")}
                importLabel={t("quarterly.elcac.importPrlec")}
                onImport={(file) => handleImport(file, "prlec")}
                templateUrl="/import-templates/quarterly-elcac-prlec.csv"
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
              disabled={exporting}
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
            {canManage ? (
              <Button size="sm" className="h-9" onClick={openAddProject}>
                <Plus className="mr-1 h-4 w-4" />
                <span className="hidden sm:inline">
                  {t("quarterly.elcac.addProject")}
                </span>
                <span className="sm:hidden">{t("quarterly.add")}</span>
              </Button>
            ) : null}
          </>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      <p className="text-sm text-muted-foreground">
        {t("quarterly.elcac.yearFilterNote")}
      </p>

      {loading ? (
        <div className="space-y-6">
          <TabsSkeleton tabs={2} />
          <DataTableSkeleton rows={6} columns={8} />
        </div>
      ) : (
        <Tabs defaultValue="lge">
          <TabsList
            className={`grid w-full grid-cols-2 ${dashboardTabsListClassName}`}
          >
            <TabsTrigger value="lge" className={dashboardTabsTriggerClassName}>
              {t("quarterly.elcac.lgeTab")}
            </TabsTrigger>
            <TabsTrigger
              value="prlec"
              className={dashboardTabsTriggerClassName}
            >
              {t("quarterly.elcac.prlecTab")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="lge">
            <DataTableCard>
              <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-3 sm:px-4">
                <h3 className="text-sm font-semibold sm:text-base">
                  {t("quarterly.elcac.lgeTitle")}
                </h3>
                {canManage ? (
                  <Button
                    size="sm"
                    onClick={handleSaveLge}
                    disabled={savingLge}
                  >
                    {savingLge ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {t("quarterly.elcac.saveLge")}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {t("quarterly.readOnly")}
                  </span>
                )}
              </div>
              <div className="w-full overflow-x-auto">
                <Table className="[&_td]:px-2 [&_td]:py-2 [&_td]:text-xs [&_th]:px-2 [&_th]:text-xs sm:[&_td]:px-3 sm:[&_th]:px-3 lg:[&_td]:px-4 lg:[&_td]:text-sm lg:[&_th]:px-4 lg:[&_th]:text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        rowSpan={2}
                        className=" border align-bottom whitespace-normal break-words"
                      >
                        {t("quarterly.elcac.projectName")}
                      </TableHead>
                      {lgeMonths.map((month) => (
                        <TableHead
                          key={month}
                          colSpan={2}
                          className="border text-center text-xs"
                        >
                          {MONTH_FULL[month]}
                        </TableHead>
                      ))}
                      <TableHead
                        rowSpan={2}
                        className=" border align-bottom text-xs whitespace-normal break-words"
                      >
                        {t("quarterly.elcac.remarks")}
                      </TableHead>
                      <TableHead
                        rowSpan={2}
                        className=" border align-bottom text-xs whitespace-normal break-words"
                      >
                        {t("quarterly.elcac.issues")}
                      </TableHead>
                      <TableHead
                        rowSpan={2}
                        className=" border align-bottom text-xs whitespace-normal break-words"
                      >
                        {t("quarterly.elcac.narrative")}
                      </TableHead>
                      {canManage ? (
                        <TableHead
                          rowSpan={2}
                          className="w-[86px] border align-bottom text-center"
                        >
                          {t("common.actions")}
                        </TableHead>
                      ) : null}
                    </TableRow>
                    <TableRow>
                      {lgeMonths.flatMap((month) => [
                        <TableHead
                          key={`${month}-act`}
                          className="border min-w-[52px] px-1 text-center text-[10px]"
                        >
                          {t("quarterly.elcac.act")}
                        </TableHead>,
                        <TableHead
                          key={`${month}-att`}
                          className="border min-w-[52px] px-1 text-center text-[10px]"
                        >
                          {t("quarterly.elcac.att")}
                        </TableHead>,
                      ])}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projects.length === 0 ? (
                      <TableEmptyState
                        colSpan={
                          1 + (canManage ? 1 : 0) + lgeMonths.length * 2 + 3
                        }
                        title={t("quarterly.elcac.noProjectsFound")}
                        description={t("quarterly.elcac.noProjectsDescription")}
                      />
                    ) : (
                      projects.map((project) => {
                        const item = lge.find(
                          (entry) => entry.projectId === project.id,
                        );
                        return (
                          <TableRow key={project.id}>
                            <TableCell className="border align-top text-xs font-medium whitespace-normal break-words">
                              {project.papName}
                            </TableCell>
                            {lgeMonths.flatMap((month) => {
                              const data = item?.monthlyData[String(month)] || {
                                activities: 0,
                                attendees: 0,
                              };
                              return [
                                <TableCell
                                  key={`${month}-act`}
                                  className="border p-0"
                                >
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    className="h-9 rounded-none border-0 px-1 text-center text-xs disabled:cursor-default disabled:opacity-100 disabled:text-foreground"
                                    value={String(data.activities ?? 0)}
                                    onChange={(e) =>
                                      handleLgeChange(
                                        project.id,
                                        month,
                                        "activities",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                    disabled={!canManage}
                                  />
                                </TableCell>,
                                <TableCell
                                  key={`${month}-att`}
                                  className="border p-0"
                                >
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    className="h-9 rounded-none border-0 px-1 text-center text-xs disabled:cursor-default disabled:opacity-100 disabled:text-foreground"
                                    value={String(data.attendees ?? 0)}
                                    onChange={(e) =>
                                      handleLgeChange(
                                        project.id,
                                        month,
                                        "attendees",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                    disabled={!canManage}
                                  />
                                </TableCell>,
                              ];
                            })}
                            <TableCell className="border p-0">
                              <Textarea
                                className="min-h-[32px] resize-none rounded-none border-0 text-xs"
                                value={item?.remarks || ""}
                                onChange={(e) =>
                                  handleLgeText(
                                    project.id,
                                    "remarks",
                                    e.target.value,
                                  )
                                }
                                rows={1}
                                disabled={!canManage}
                              />
                            </TableCell>
                            <TableCell className="border p-0">
                              <Textarea
                                className="min-h-[32px] resize-none rounded-none border-0 text-xs"
                                value={item?.issuesConcerns || ""}
                                onChange={(e) =>
                                  handleLgeText(
                                    project.id,
                                    "issuesConcerns",
                                    e.target.value,
                                  )
                                }
                                rows={1}
                                disabled={!canManage}
                              />
                            </TableCell>
                            <TableCell className="border p-0">
                              <Textarea
                                className="min-h-[32px] resize-none rounded-none border-0 text-xs"
                                value={item?.narrative || ""}
                                onChange={(e) =>
                                  handleLgeText(
                                    project.id,
                                    "narrative",
                                    e.target.value,
                                  )
                                }
                                rows={1}
                                disabled={!canManage}
                              />
                            </TableCell>
                            {canManage ? (
                              <TableCell className="border align-top">
                                <div className="flex justify-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 action-icon-button"
                                    onClick={() => openEditProject(project)}
                                    aria-label={t(
                                      "quarterly.elcac.editProject",
                                    )}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 action-icon-button-delete"
                                    onClick={() =>
                                      setDeleteProjectId(project.id)
                                    }
                                    aria-label={t(
                                      "quarterly.elcac.deleteProject",
                                    )}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            ) : null}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </DataTableCard>
          </TabsContent>

          <TabsContent value="prlec">
            <DataTableCard>
              <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-3 sm:px-4">
                <h3 className="text-sm font-semibold sm:text-base">
                  {t("quarterly.elcac.prlecTitle")}
                </h3>
                {canManage ? (
                  <Button
                    size="sm"
                    onClick={handleSavePrlec}
                    disabled={savingPrlec}
                  >
                    {savingPrlec ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {t("quarterly.elcac.savePrlec")}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {t("quarterly.readOnly")}
                  </span>
                )}
              </div>
              <div className="w-full overflow-x-auto">
                <Table className="[&_td]:px-2 [&_td]:py-2 [&_td]:text-xs [&_th]:px-2 [&_th]:text-xs sm:[&_td]:px-3 sm:[&_th]:px-3 lg:[&_td]:px-4 lg:[&_td]:text-sm lg:[&_th]:px-4 lg:[&_th]:text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead className=" border whitespace-normal break-words">
                        {t("quarterly.elcac.projectName")}
                      </TableHead>
                      {prlecMonths.map((month) => (
                        <TableHead
                          key={month}
                          className=" border text-center text-xs"
                        >
                          {MONTH_NAMES[month]}
                        </TableHead>
                      ))}
                      <TableHead className="w-[60px] border text-center text-xs font-bold">
                        {t("quarterly.elcac.total")}
                      </TableHead>
                      {canManage ? (
                        <TableHead className="w-[86px] border text-center">
                          {t("common.actions")}
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projects.length === 0 ? (
                      <TableEmptyState
                        colSpan={
                          1 + (canManage ? 1 : 0) + prlecMonths.length + 1
                        }
                        title={t("quarterly.elcac.noProjectsFound")}
                        description={t("quarterly.elcac.noProjectsDescription")}
                      />
                    ) : (
                      projects.map((project) => {
                        const item = prlec.find(
                          (entry) => entry.projectId === project.id,
                        );
                        const total = item
                          ? prlecMonths.reduce(
                              (sum, month) =>
                                sum +
                                (item.monthlyBeneficiaries[String(month)] || 0),
                              0,
                            )
                          : 0;

                        return (
                          <TableRow key={project.id}>
                            <TableCell className="border text-xs font-medium whitespace-normal break-words">
                              {project.papName}
                            </TableCell>
                            {prlecMonths.map((month) => (
                              <TableCell key={month} className="border p-0">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  className="h-9 rounded-none border-0 text-center text-xs disabled:cursor-default disabled:opacity-100 disabled:text-foreground"
                                  value={String(
                                    item?.monthlyBeneficiaries[String(month)] ??
                                      0,
                                  )}
                                  onChange={(e) =>
                                    handlePrlecChange(
                                      project.id,
                                      month,
                                      e.target.value,
                                    )
                                  }
                                  placeholder="0"
                                  disabled={!canManage}
                                />
                              </TableCell>
                            ))}
                            <TableCell className="border text-center text-xs font-bold">
                              {total}
                            </TableCell>
                            {canManage ? (
                              <TableCell className="border">
                                <div className="flex justify-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 action-icon-button"
                                    onClick={() => openEditProject(project)}
                                    aria-label={t(
                                      "quarterly.elcac.editProject",
                                    )}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 action-icon-button-delete"
                                    onClick={() =>
                                      setDeleteProjectId(project.id)
                                    }
                                    aria-label={t(
                                      "quarterly.elcac.deleteProject",
                                    )}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            ) : null}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </DataTableCard>
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={addProjectOpen} onOpenChange={setAddProjectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProject
                ? t("quarterly.elcac.editProject")
                : t("quarterly.elcac.addProject")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("quarterly.elcac.projectPapName")}</Label>
              <Textarea
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder={t("quarterly.elcac.projectNamePlaceholder")}
                rows={3}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                {t("quarterly.elcac.projectAvailabilityNote")}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setAddProjectOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleSaveProject}
                disabled={addingProject || !newProjectName.trim()}
              >
                {addingProject ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {editingProject
                  ? t("quarterly.elcac.updateProject")
                  : t("quarterly.elcac.addProject")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteProjectId}
        onOpenChange={(open) => {
          if (!open) setDeleteProjectId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.elcac.deleteProject")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("quarterly.elcac.deleteProjectConfirm")}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setDeleteProjectId(null)}
                disabled={deletingProject}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleDeleteProject}
                disabled={deletingProject}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deletingProject ? t("quarterly.deleting") : t("common.delete")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
