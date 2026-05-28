"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageLayout } from "@/components/layout/page-layout";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";

interface KpiConfig {
  clientId: string;
  id: number | null;
  name: string;
  category: string;
  sortOrder: number;
  isSexDisaggregated: boolean;
  isIntervention: boolean;
  entryCount: number;
}

interface PstoConfig {
  clientId: string;
  id: number | null;
  name: string;
  shortName: string;
  entryCount: number;
}

interface ReportQuarterConfig {
  clientId: string;
  id: number | null;
  year: number;
  quarter: string;
  label: string;
  entryCount: number;
}

interface InitialReportQuarter {
  id: number;
  year: number;
  quarter: string;
  label: string;
  _count?: {
    cestEntries?: number;
    fourPsEntries?: number;
    fourPsEngagements?: number;
    epahpEntries?: number;
  };
}

interface InitialKpi {
  id: number;
  name: string;
  category: string;
  sortOrder: number;
  isSexDisaggregated: boolean;
  isIntervention: boolean;
  _count?: { entries?: number };
}

interface InitialPsto {
  id: number;
  name: string;
  shortName: string;
  _count?: { cestEntries?: number };
}

interface FourPsOptions {
  agencies: string[];
  programs: string[];
}

type ReportType = "cest" | "fourPs" | "epahp" | "elcac";

interface KpiCardOption {
  key: string;
  title: string;
  visible: boolean;
}

type KpiCardOptionMap = Record<ReportType, KpiCardOption[]>;

interface ElcacOptions {
  lgeMonths: number[];
  prlecMonths: number[];
}

type CustomFieldType = "text" | "number" | "textarea";

interface CustomReportFieldOption {
  id: string;
  label: string;
  type: CustomFieldType;
}

interface CustomReportKpiOption {
  id: string;
  title: string;
  type: "count" | "sum";
  fieldId?: string;
  visible: boolean;
}

interface CustomReportOption {
  id: string;
  name: string;
  description: string;
  fields: CustomReportFieldOption[];
  kpiCards: CustomReportKpiOption[];
}

interface QuarterlyReportConfigClientProps {
  initialReportQuarters: InitialReportQuarter[];
  initialKpis: InitialKpi[];
  initialPstos: InitialPsto[];
  initialFourPsOptions: FourPsOptions;
  initialKpiCards: KpiCardOptionMap;
  initialElcacOptions: ElcacOptions;
  initialCustomReports: CustomReportOption[];
  embedded?: boolean;
}

const createClientId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const quarterLabels: Record<string, string> = {
  Q1: "January - March",
  Q2: "April - June",
  Q3: "July - September",
  Q4: "October - December",
};

const quarterOptions = ["Q1", "Q2", "Q3", "Q4"] as const;

const hydrateKpis = (kpis: InitialKpi[]): KpiConfig[] =>
  kpis.map((kpi) => ({
    clientId: `kpi-${kpi.id}`,
    id: kpi.id,
    name: kpi.name,
    category: kpi.category,
    sortOrder: kpi.sortOrder,
    isSexDisaggregated: kpi.isSexDisaggregated,
    isIntervention: kpi.isIntervention,
    entryCount: kpi._count?.entries ?? 0,
  }));

const hydratePstos = (pstos: InitialPsto[]): PstoConfig[] =>
  pstos.map((psto) => ({
    clientId: `psto-${psto.id}`,
    id: psto.id,
    name: psto.name,
    shortName: psto.shortName,
    entryCount: psto._count?.cestEntries ?? 0,
  }));

const hydrateReportQuarters = (
  periods: InitialReportQuarter[],
): ReportQuarterConfig[] =>
  periods.map((period) => ({
    clientId: `period-${period.id}`,
    id: period.id,
    year: period.year,
    quarter: period.quarter,
    label: period.label,
    entryCount:
      (period._count?.cestEntries ?? 0) +
      (period._count?.fourPsEntries ?? 0) +
      (period._count?.fourPsEngagements ?? 0) +
      (period._count?.epahpEntries ?? 0),
  }));

function reindexKpis(kpis: KpiConfig[]) {
  return kpis.map((kpi, index) => ({ ...kpi, sortOrder: index + 1 }));
}

function normalizeOptions(options: string[]) {
  const seen = new Set<string>();
  return options
    .map((option) => option.trim())
    .filter((option) => {
      if (!option) return false;
      const key = option.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function monthsToText(months: number[]) {
  return months.join(", ");
}

function parseMonths(value: string) {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((item) => Number(item.trim()))
        .filter((item) => Number.isInteger(item) && item >= 1 && item <= 12),
    ),
  ).sort((a, b) => a - b);
}

function createSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

const reportLabels: Record<ReportType, string> = {
  cest: "CEST",
  fourPs: "4Ps",
  epahp: "EPAHP",
  elcac: "ELCAC",
};

export function QuarterlyReportConfigClient({
  initialReportQuarters,
  initialKpis,
  initialPstos,
  initialFourPsOptions,
  initialKpiCards,
  initialElcacOptions,
  initialCustomReports,
  embedded = false,
}: QuarterlyReportConfigClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [reportQuarters, setReportQuarters] = useState<ReportQuarterConfig[]>(
    () => hydrateReportQuarters(initialReportQuarters),
  );
  const [kpis, setKpis] = useState<KpiConfig[]>(() => hydrateKpis(initialKpis));
  const [pstos, setPstos] = useState<PstoConfig[]>(() =>
    hydratePstos(initialPstos),
  );
  const [deletedReportQuarterIds, setDeletedReportQuarterIds] = useState<
    number[]
  >([]);
  const [deletedKpiIds, setDeletedKpiIds] = useState<number[]>([]);
  const [deletedPstoIds, setDeletedPstoIds] = useState<number[]>([]);
  const [fourPsAgencies, setFourPsAgencies] = useState<string[]>(
    initialFourPsOptions.agencies,
  );
  const [fourPsPrograms, setFourPsPrograms] = useState<string[]>(
    initialFourPsOptions.programs,
  );
  const [kpiCards, setKpiCards] = useState<KpiCardOptionMap>(initialKpiCards);
  const [lgeMonthsText, setLgeMonthsText] = useState(
    monthsToText(initialElcacOptions.lgeMonths),
  );
  const [prlecMonthsText, setPrlecMonthsText] = useState(
    monthsToText(initialElcacOptions.prlecMonths),
  );
  const [customReports, setCustomReports] =
    useState<CustomReportOption[]>(initialCustomReports);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(
    () => ({
      periods: reportQuarters.length,
      sectionA: kpis.filter((kpi) => kpi.isSexDisaggregated).length,
      sectionB: kpis.filter((kpi) => !kpi.isSexDisaggregated).length,
      interventions: kpis.filter((kpi) => kpi.isIntervention).length,
    }),
    [kpis, reportQuarters.length],
  );

  const markDirty = () => setDirty(true);

  const updateKpi = (clientId: string, values: Partial<KpiConfig>) => {
    setKpis((current) =>
      current.map((kpi) =>
        kpi.clientId === clientId ? { ...kpi, ...values } : kpi,
      ),
    );
    markDirty();
  };

  const updateReportQuarter = (
    clientId: string,
    values: Partial<ReportQuarterConfig>,
  ) => {
    setReportQuarters((current) =>
      current.map((period) => {
        if (period.clientId !== clientId) return period;
        const next = { ...period, ...values };
        if (values.quarter && period.label === quarterLabels[period.quarter]) {
          next.label = quarterLabels[values.quarter] || next.label;
        }
        return next;
      }),
    );
    markDirty();
  };

  const updatePsto = (clientId: string, values: Partial<PstoConfig>) => {
    setPstos((current) =>
      current.map((psto) =>
        psto.clientId === clientId ? { ...psto, ...values } : psto,
      ),
    );
    markDirty();
  };

  const updateFourPsOption = (
    type: "agency" | "program",
    index: number,
    value: string,
  ) => {
    const setter = type === "agency" ? setFourPsAgencies : setFourPsPrograms;
    setter((current) =>
      current.map((option, itemIndex) =>
        itemIndex === index ? value : option,
      ),
    );
    markDirty();
  };

  const addFourPsOption = (type: "agency" | "program") => {
    const setter = type === "agency" ? setFourPsAgencies : setFourPsPrograms;
    setter((current) => [
      ...current,
      type === "agency" ? "New Agency" : "New Program",
    ]);
    markDirty();
  };

  const deleteFourPsOption = (type: "agency" | "program", index: number) => {
    const setter = type === "agency" ? setFourPsAgencies : setFourPsPrograms;
    setter((current) => current.filter((_, itemIndex) => itemIndex !== index));
    markDirty();
  };

  const updateKpiCard = (
    reportType: ReportType,
    key: string,
    values: Partial<KpiCardOption>,
  ) => {
    setKpiCards((current) => ({
      ...current,
      [reportType]: current[reportType].map((card) =>
        card.key === key ? { ...card, ...values } : card,
      ),
    }));
    markDirty();
  };

  const updateCustomReport = (
    reportIndex: number,
    values: Partial<CustomReportOption>,
  ) => {
    setCustomReports((current) =>
      current.map((report, index) =>
        index === reportIndex ? { ...report, ...values } : report,
      ),
    );
    markDirty();
  };

  const addCustomReport = () => {
    const id = `custom-${Date.now().toString(36)}`;
    setCustomReports((current) => [
      ...current,
      {
        id,
        name: t("quarterly.config.newCustomReport"),
        description: "",
        fields: [
          {
            id: "title",
            label: t("quarterly.config.titleField"),
            type: "text",
          },
        ],
        kpiCards: [
          {
            id: "entries",
            title: t("common.entries"),
            type: "count",
            visible: true,
          },
        ],
      },
    ]);
    markDirty();
  };

  const deleteCustomReport = (reportIndex: number) => {
    setCustomReports((current) =>
      current.filter((_, index) => index !== reportIndex),
    );
    markDirty();
  };

  const updateCustomField = (
    reportIndex: number,
    fieldIndex: number,
    values: Partial<CustomReportFieldOption>,
  ) => {
    setCustomReports((current) =>
      current.map((report, index) => {
        if (index !== reportIndex) return report;
        const fields = report.fields.map((field, itemIndex) =>
          itemIndex === fieldIndex ? { ...field, ...values } : field,
        );
        return { ...report, fields };
      }),
    );
    markDirty();
  };

  const addCustomField = (reportIndex: number) => {
    setCustomReports((current) =>
      current.map((report, index) => {
        if (index !== reportIndex) return report;
        const nextNumber = report.fields.length + 1;
        return {
          ...report,
          fields: [
            ...report.fields,
            {
              id: `field-${nextNumber}`,
              label: t("quarterly.config.fieldNumber", { number: nextNumber }),
              type: "text",
            },
          ],
        };
      }),
    );
    markDirty();
  };

  const deleteCustomField = (reportIndex: number, fieldIndex: number) => {
    setCustomReports((current) =>
      current.map((report, index) => {
        if (index !== reportIndex) return report;
        const deletedField = report.fields[fieldIndex];
        return {
          ...report,
          fields: report.fields.filter(
            (_, itemIndex) => itemIndex !== fieldIndex,
          ),
          kpiCards: report.kpiCards.filter(
            (card) => card.fieldId !== deletedField?.id,
          ),
        };
      }),
    );
    markDirty();
  };

  const addCustomKpiCard = (reportIndex: number) => {
    setCustomReports((current) =>
      current.map((report, index) => {
        if (index !== reportIndex) return report;
        const firstNumberField = report.fields.find(
          (field) => field.type === "number",
        );
        const nextNumber = report.kpiCards.length + 1;
        return {
          ...report,
          kpiCards: [
            ...report.kpiCards,
            {
              id: `card-${nextNumber}`,
              title: firstNumberField
                ? t("quarterly.config.totalField", {
                    field: firstNumberField.label,
                  })
                : t("quarterly.config.cardNumber", { number: nextNumber }),
              type: firstNumberField ? "sum" : "count",
              fieldId: firstNumberField?.id,
              visible: true,
            },
          ],
        };
      }),
    );
    markDirty();
  };

  const updateCustomKpiCard = (
    reportIndex: number,
    cardIndex: number,
    values: Partial<CustomReportKpiOption>,
  ) => {
    setCustomReports((current) =>
      current.map((report, index) => {
        if (index !== reportIndex) return report;
        return {
          ...report,
          kpiCards: report.kpiCards.map((card, itemIndex) =>
            itemIndex === cardIndex ? { ...card, ...values } : card,
          ),
        };
      }),
    );
    markDirty();
  };

  const deleteCustomKpiCard = (reportIndex: number, cardIndex: number) => {
    setCustomReports((current) =>
      current.map((report, index) =>
        index === reportIndex
          ? {
              ...report,
              kpiCards: report.kpiCards.filter(
                (_, itemIndex) => itemIndex !== cardIndex,
              ),
            }
          : report,
      ),
    );
    markDirty();
  };

  const addKpi = () => {
    setKpis((current) => [
      ...current,
      {
        clientId: createClientId(),
        id: null,
        name: t("quarterly.config.newKpi"),
        category: t("quarterly.config.sectionAName"),
        sortOrder: current.length + 1,
        isSexDisaggregated: true,
        isIntervention: false,
        entryCount: 0,
      },
    ]);
    markDirty();
  };

  const addReportQuarter = () => {
    const currentYear = new Date().getFullYear();
    const existingKeys = new Set(
      reportQuarters.map((period) => `${period.year}-${period.quarter}`),
    );
    let year = currentYear;
    let quarter = "Q1";
    for (
      let candidateYear = currentYear;
      candidateYear <= currentYear + 10;
      candidateYear += 1
    ) {
      const availableQuarter = quarterOptions.find(
        (item) => !existingKeys.has(`${candidateYear}-${item}`),
      );
      if (availableQuarter) {
        year = candidateYear;
        quarter = availableQuarter;
        break;
      }
    }

    setReportQuarters((current) => [
      ...current,
      {
        clientId: createClientId(),
        id: null,
        year,
        quarter,
        label: quarterLabels[quarter],
        entryCount: 0,
      },
    ]);
    markDirty();
  };

  const addPsto = () => {
    setPstos((current) => [
      ...current,
      {
        clientId: createClientId(),
        id: null,
        name: t("quarterly.config.newPsto"),
        shortName: "PSTO",
        entryCount: 0,
      },
    ]);
    markDirty();
  };

  const deleteKpi = (kpi: KpiConfig) => {
    if (kpi.id && kpi.entryCount > 0) {
      toast({
        title: t("quarterly.config.kpiInUse"),
        description: t("quarterly.config.kpiInUseDescription"),
        variant: "destructive",
      });
      return;
    }

    setKpis((current) =>
      reindexKpis(current.filter((item) => item.clientId !== kpi.clientId)),
    );
    if (kpi.id) {
      setDeletedKpiIds((current) => [...current, kpi.id as number]);
    }
    markDirty();
  };

  const deleteReportQuarter = (period: ReportQuarterConfig) => {
    if (period.id && period.entryCount > 0) {
      toast({
        title: t("quarterly.config.periodInUse"),
        description: t("quarterly.config.periodInUseDescription"),
        variant: "destructive",
      });
      return;
    }

    setReportQuarters((current) =>
      current.filter((item) => item.clientId !== period.clientId),
    );
    if (period.id) {
      setDeletedReportQuarterIds((current) => [
        ...current,
        period.id as number,
      ]);
    }
    markDirty();
  };

  const deletePsto = (psto: PstoConfig) => {
    if (psto.id && psto.entryCount > 0) {
      toast({
        title: t("quarterly.config.pstoInUse"),
        description: t("quarterly.config.pstoInUseDescription"),
        variant: "destructive",
      });
      return;
    }

    setPstos((current) =>
      current.filter((item) => item.clientId !== psto.clientId),
    );
    if (psto.id) {
      setDeletedPstoIds((current) => [...current, psto.id as number]);
    }
    markDirty();
  };

  const moveKpi = (index: number, direction: -1 | 1) => {
    setKpis((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
      return reindexKpis(copy);
    });
    markDirty();
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/quarterly-reports/config/cest", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportQuarters,
          kpis,
          pstos,
          deletedReportQuarterIds,
          deletedKpiIds,
          deletedPstoIds,
          fourPsOptions: {
            agencies: normalizeOptions(fourPsAgencies),
            programs: normalizeOptions(fourPsPrograms),
          },
          kpiCards,
          elcacOptions: {
            lgeMonths: parseMonths(lgeMonthsText),
            prlecMonths: parseMonths(prlecMonthsText),
          },
          customReports,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || t("quarterly.config.saveFailed"));
      }

      setReportQuarters(hydrateReportQuarters(data.reportQuarters || []));
      setKpis(hydrateKpis(data.kpis || []));
      setPstos(hydratePstos(data.pstos || []));
      setFourPsAgencies(data.fourPsOptions?.agencies || []);
      setFourPsPrograms(data.fourPsOptions?.programs || []);
      setKpiCards(data.kpiCards || initialKpiCards);
      setLgeMonthsText(
        monthsToText(
          data.elcacOptions?.lgeMonths || initialElcacOptions.lgeMonths,
        ),
      );
      setPrlecMonthsText(
        monthsToText(
          data.elcacOptions?.prlecMonths || initialElcacOptions.prlecMonths,
        ),
      );
      setCustomReports(data.customReports || []);
      setDeletedReportQuarterIds([]);
      setDeletedKpiIds([]);
      setDeletedPstoIds([]);
      setDirty(false);
      router.refresh();
      toast({ title: t("quarterly.config.saved") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("quarterly.config.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const actions = (
    <Button onClick={save} disabled={!dirty || saving}>
      <Save className="mr-2 h-4 w-4" />
      {saving ? t("quarterly.config.saving") : t("quarterly.config.saveSetup")}
    </Button>
  );

  const setupSummary = t("quarterly.config.setupSummary", {
    periods: totals.periods,
    kpis: kpis.length,
    pstos: pstos.length,
  });

  const content = (
    <>
      {dirty ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t("quarterly.config.unsavedChanges")}
        </div>
      ) : null}

      <Accordion
        type="single"
        collapsible
        defaultValue="reporting-periods"
        className="space-y-2"
      >
        <AccordionItem
          value="reporting-periods"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="relative bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="max-w-[calc(100%-9rem)] truncate text-sm font-semibold leading-5">
                {t("quarterly.config.reportingPeriods")}
              </span>
            </AccordionTrigger>
            <Button
              size="sm"
              onClick={addReportQuarter}
              disabled={saving}
              className="absolute right-10 top-1/2 z-10 -translate-y-1/2"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("quarterly.config.addPeriod")}
            </Button>
          </div>
          <AccordionContent className="p-0">
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[120px] border">
                      {t("projects.year")}
                    </TableHead>
                    <TableHead className="w-[140px] border">
                      {t("fundUtil.detail.quarter")}
                    </TableHead>
                    <TableHead className="border">
                      {t("quarterly.config.monthLabel")}
                    </TableHead>
                    <TableHead className="w-[90px] border text-center">
                      {t("common.entries")}
                    </TableHead>
                    <TableHead className="w-[80px] border text-center">
                      {t("common.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportQuarters.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="border p-4 text-sm text-muted-foreground"
                      >
                        {t("quarterly.config.noPeriods")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    reportQuarters.map((period) => (
                      <TableRow key={period.clientId}>
                        <TableCell className="border">
                          <Input
                            type="number"
                            value={period.year}
                            onChange={(event) =>
                              updateReportQuarter(period.clientId, {
                                year: Number(event.target.value),
                              })
                            }
                            disabled={saving}
                          />
                        </TableCell>
                        <TableCell className="border">
                          <Select
                            value={period.quarter}
                            onValueChange={(value) =>
                              updateReportQuarter(period.clientId, {
                                quarter: value,
                              })
                            }
                            disabled={saving}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {quarterOptions.map((quarter) => (
                                <SelectItem key={quarter} value={quarter}>
                                  {quarter}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="border">
                          <Input
                            value={period.label}
                            onChange={(event) =>
                              updateReportQuarter(period.clientId, {
                                label: event.target.value,
                              })
                            }
                            placeholder={
                              quarterLabels[period.quarter] ||
                              t("quarterly.config.monthLabel")
                            }
                            disabled={saving}
                          />
                        </TableCell>
                        <TableCell className="border text-center text-sm">
                          {period.entryCount}
                        </TableCell>
                        <TableCell className="border">
                          <div className="flex justify-center">
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => deleteReportQuarter(period)}
                              disabled={saving}
                              aria-label={t("quarterly.config.deletePeriod")}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="kpi-definitions"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="relative bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="max-w-[calc(100%-9rem)] truncate text-sm font-semibold leading-5">
                {t("quarterly.config.cestKpiDefinitions")}
              </span>
            </AccordionTrigger>
            <Button
              size="sm"
              onClick={addKpi}
              disabled={saving}
              className="absolute right-10 top-1/2 z-10 -translate-y-1/2"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("quarterly.config.addKpi")}
            </Button>
          </div>
          <AccordionContent className="p-0">
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[72px] border">
                      {t("quarterly.config.order")}
                    </TableHead>
                    <TableHead className=" border">
                      {t("quarterly.config.name")}
                    </TableHead>
                    <TableHead className=" border">
                      {t("quarterly.config.category")}
                    </TableHead>
                    <TableHead className="w-[150px] border text-center">
                      {t("quarterly.config.sexDisaggregated")}
                    </TableHead>
                    <TableHead className="w-[120px] border text-center">
                      {t("quarterly.config.intervention")}
                    </TableHead>
                    <TableHead className="w-[90px] border text-center">
                      {t("common.entries")}
                    </TableHead>
                    <TableHead className="w-[144px] border text-center">
                      {t("common.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kpis.map((kpi, index) => (
                    <TableRow key={kpi.clientId}>
                      <TableCell className="border text-center text-sm">
                        {index + 1}
                      </TableCell>
                      <TableCell className="border">
                        <Input
                          value={kpi.name}
                          onChange={(event) =>
                            updateKpi(kpi.clientId, {
                              name: event.target.value,
                            })
                          }
                          disabled={saving}
                        />
                      </TableCell>
                      <TableCell className="border">
                        <Input
                          value={kpi.category}
                          onChange={(event) =>
                            updateKpi(kpi.clientId, {
                              category: event.target.value,
                            })
                          }
                          disabled={saving}
                        />
                      </TableCell>
                      <TableCell className="border">
                        <div className="flex justify-center">
                          <Switch
                            checked={kpi.isSexDisaggregated}
                            onCheckedChange={(checked) =>
                              updateKpi(kpi.clientId, {
                                isSexDisaggregated: checked,
                              })
                            }
                            disabled={saving}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="border">
                        <div className="flex justify-center">
                          <Switch
                            checked={kpi.isIntervention}
                            onCheckedChange={(checked) =>
                              updateKpi(kpi.clientId, {
                                isIntervention: checked,
                              })
                            }
                            disabled={saving}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="border text-center text-sm">
                        {kpi.entryCount}
                      </TableCell>
                      <TableCell className="border">
                        <div className="flex justify-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => moveKpi(index, -1)}
                            disabled={saving || index === 0}
                            aria-label={t("quarterly.config.moveKpiUp")}
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => moveKpi(index, 1)}
                            disabled={saving || index === kpis.length - 1}
                            aria-label={t("quarterly.config.moveKpiDown")}
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => deleteKpi(kpi)}
                            disabled={saving}
                            aria-label={t("quarterly.config.deleteKpi")}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="psto-columns"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="relative bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="max-w-[calc(100%-9rem)] truncate text-sm font-semibold leading-5">
                {t("quarterly.config.pstoColumns")}
              </span>
            </AccordionTrigger>
            <Button
              size="sm"
              onClick={addPsto}
              disabled={saving}
              className="absolute right-10 top-1/2 z-10 -translate-y-1/2"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("quarterly.config.addPsto")}
            </Button>
          </div>
          <AccordionContent className="p-0">
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className=" border">
                      {t("quarterly.config.name")}
                    </TableHead>
                    <TableHead className=" border">
                      {t("quarterly.config.shortName")}
                    </TableHead>
                    <TableHead className="w-[90px] border text-center">
                      {t("common.entries")}
                    </TableHead>
                    <TableHead className="w-[80px] border text-center">
                      {t("common.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pstos.map((psto) => (
                    <TableRow key={psto.clientId}>
                      <TableCell className="border">
                        <Input
                          value={psto.name}
                          onChange={(event) =>
                            updatePsto(psto.clientId, {
                              name: event.target.value,
                            })
                          }
                          disabled={saving}
                        />
                      </TableCell>
                      <TableCell className="border">
                        <Input
                          value={psto.shortName}
                          onChange={(event) =>
                            updatePsto(psto.clientId, {
                              shortName: event.target.value,
                            })
                          }
                          disabled={saving}
                        />
                      </TableCell>
                      <TableCell className="border text-center text-sm">
                        {psto.entryCount}
                      </TableCell>
                      <TableCell className="border">
                        <div className="flex justify-center">
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => deletePsto(psto)}
                            disabled={saving}
                            aria-label={t("quarterly.config.deletePsto")}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="four-ps-options"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="truncate text-sm font-semibold leading-5">
                {t("quarterly.config.fourPsOptions")}
              </span>
            </AccordionTrigger>
          </div>
          <AccordionContent className="p-0">
            <div className="grid gap-0 lg:grid-cols-2">
              <div className="border-b lg:border-b-0 lg:border-r">
                <div className="flex items-center justify-between border-b px-3 py-3 sm:px-4">
                  <h3 className="text-sm font-semibold">
                    {t("quarterly.config.agencies")}
                  </h3>
                  <Button
                    size="sm"
                    onClick={() => addFourPsOption("agency")}
                    disabled={saving}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {t("quarterly.config.addAgency")}
                  </Button>
                </div>
                <div className="divide-y">
                  {fourPsAgencies.map((agency, index) => (
                    <div
                      key={`agency-${index}`}
                      className="grid gap-2 p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                    >
                      <Input
                        value={agency}
                        onChange={(event) =>
                          updateFourPsOption(
                            "agency",
                            index,
                            event.target.value,
                          )
                        }
                        disabled={saving}
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => deleteFourPsOption("agency", index)}
                        disabled={saving || fourPsAgencies.length <= 1}
                        aria-label={t("quarterly.config.deleteAgency")}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between border-b px-3 py-3 sm:px-4">
                  <h3 className="text-sm font-semibold">
                    {t("quarterly.config.programs")}
                  </h3>
                  <Button
                    size="sm"
                    onClick={() => addFourPsOption("program")}
                    disabled={saving}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {t("quarterly.epahp.addProgram")}
                  </Button>
                </div>
                <div className="divide-y">
                  {fourPsPrograms.map((program, index) => (
                    <div
                      key={`program-${index}`}
                      className="grid gap-2 p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                    >
                      <Input
                        value={program}
                        onChange={(event) =>
                          updateFourPsOption(
                            "program",
                            index,
                            event.target.value,
                          )
                        }
                        disabled={saving}
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => deleteFourPsOption("program", index)}
                        disabled={saving || fourPsPrograms.length <= 1}
                        aria-label={t("quarterly.config.deleteProgramOption")}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="summary-kpi-cards"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="truncate text-sm font-semibold leading-5">
                {t("quarterly.config.summaryKpiCards")}
              </span>
            </AccordionTrigger>
          </div>
          <AccordionContent className="p-0">
            <div className="divide-y">
              {(Object.keys(reportLabels) as ReportType[]).map((reportType) => (
                <div key={reportType} className="p-3 sm:p-4">
                  <h3 className="mb-3 text-sm font-semibold">
                    {reportLabels[reportType]}
                  </h3>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {kpiCards[reportType].map((card) => (
                      <div
                        key={card.key}
                        className="grid gap-2 rounded-md border border-border bg-background p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                      >
                        <Input
                          value={card.title}
                          onChange={(event) =>
                            updateKpiCard(reportType, card.key, {
                              title: event.target.value,
                            })
                          }
                          disabled={saving}
                        />
                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <span className="text-xs text-muted-foreground">
                            {t("quarterly.config.visible")}
                          </span>
                          <Switch
                            checked={card.visible}
                            onCheckedChange={(checked) =>
                              updateKpiCard(reportType, card.key, {
                                visible: checked,
                              })
                            }
                            disabled={saving}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="elcac-month-ranges"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="truncate text-sm font-semibold leading-5">
                {t("quarterly.config.elcacMonthRanges")}
              </span>
            </AccordionTrigger>
          </div>
          <AccordionContent className="p-0">
            <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-2">
              <div className="space-y-2">
                <label
                  className="text-sm font-medium"
                  htmlFor="elcac-lge-months"
                >
                  {t("quarterly.config.lgeMonths")}
                </label>
                <Input
                  id="elcac-lge-months"
                  value={lgeMonthsText}
                  onChange={(event) => {
                    setLgeMonthsText(event.target.value);
                    markDirty();
                  }}
                  disabled={saving}
                  placeholder="4, 5, 6, 7, 8, 9, 10, 11, 12"
                />
              </div>
              <div className="space-y-2">
                <label
                  className="text-sm font-medium"
                  htmlFor="elcac-prlec-months"
                >
                  {t("quarterly.config.prlecMonths")}
                </label>
                <Input
                  id="elcac-prlec-months"
                  value={prlecMonthsText}
                  onChange={(event) => {
                    setPrlecMonthsText(event.target.value);
                    markDirty();
                  }}
                  disabled={saving}
                  placeholder="1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12"
                />
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem
          value="custom-report-tabs"
          className="overflow-hidden rounded-md border border-border/60 bg-background shadow-none"
        >
          <div className="relative bg-muted/5">
            <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              <span className="max-w-[calc(100%-13rem)] truncate text-sm font-semibold leading-5">
                {t("quarterly.config.customReportTabs")}
              </span>
            </AccordionTrigger>
            <Button
              size="sm"
              onClick={addCustomReport}
              disabled={saving}
              className="absolute right-10 top-1/2 z-10 -translate-y-1/2"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("quarterly.config.addCustomReport")}
            </Button>
          </div>
          <AccordionContent className="p-0">
            <div className="divide-y">
              {customReports.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">
                  {t("quarterly.config.noCustomReports")}
                </div>
              ) : (
                customReports.map((report, reportIndex) => {
                  const numberFields = report.fields.filter(
                    (field) => field.type === "number",
                  );
                  return (
                    <div key={report.id} className="space-y-4 p-3 sm:p-4">
                      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
                        <div className="space-y-2">
                          <label className="text-sm font-medium">
                            {t("quarterly.config.tabName")}
                          </label>
                          <Input
                            value={report.name}
                            onChange={(event) =>
                              updateCustomReport(reportIndex, {
                                name: event.target.value,
                                id: createSlug(event.target.value) || report.id,
                              })
                            }
                            disabled={saving}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">
                            {t("quarterly.config.descriptionLabel")}
                          </label>
                          <Input
                            value={report.description}
                            onChange={(event) =>
                              updateCustomReport(reportIndex, {
                                description: event.target.value,
                              })
                            }
                            disabled={saving}
                          />
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => deleteCustomReport(reportIndex)}
                          disabled={saving}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t("quarterly.config.deleteReport")}
                        </Button>
                      </div>

                      <div className="rounded-md border">
                        <div className="flex items-center justify-between border-b bg-muted/20 px-3 py-2">
                          <h3 className="text-sm font-semibold">
                            {t("quarterly.config.fields")}
                          </h3>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addCustomField(reportIndex)}
                            disabled={saving}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            {t("quarterly.config.addField")}
                          </Button>
                        </div>
                        <div className="divide-y">
                          {report.fields.map((field, fieldIndex) => (
                            <div
                              key={`${field.id}-${fieldIndex}`}
                              className="grid gap-2 p-3 md:grid-cols-[1fr_180px_auto] md:items-center"
                            >
                              <Input
                                value={field.label}
                                onChange={(event) =>
                                  updateCustomField(reportIndex, fieldIndex, {
                                    label: event.target.value,
                                  })
                                }
                                disabled={saving}
                              />
                              <Select
                                value={field.type}
                                onValueChange={(value) =>
                                  updateCustomField(reportIndex, fieldIndex, {
                                    type: value as CustomFieldType,
                                  })
                                }
                                disabled={saving}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="text">
                                    {t("quarterly.config.fieldTypeText")}
                                  </SelectItem>
                                  <SelectItem value="textarea">
                                    {t("quarterly.config.fieldTypeLongText")}
                                  </SelectItem>
                                  <SelectItem value="number">
                                    {t("quarterly.config.fieldTypeNumber")}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() =>
                                  deleteCustomField(reportIndex, fieldIndex)
                                }
                                disabled={saving || report.fields.length <= 1}
                                aria-label={t("quarterly.config.deleteField")}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-md border">
                        <div className="flex items-center justify-between border-b bg-muted/20 px-3 py-2">
                          <h3 className="text-sm font-semibold">
                            {t("quarterly.config.summaryCards")}
                          </h3>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addCustomKpiCard(reportIndex)}
                            disabled={saving}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            {t("quarterly.config.addCard")}
                          </Button>
                        </div>
                        <div className="divide-y">
                          {report.kpiCards.map((card, cardIndex) => (
                            <div
                              key={`${card.id}-${cardIndex}`}
                              className="grid gap-2 p-3 lg:grid-cols-[1fr_150px_220px_auto_auto] lg:items-center"
                            >
                              <Input
                                value={card.title}
                                onChange={(event) =>
                                  updateCustomKpiCard(reportIndex, cardIndex, {
                                    title: event.target.value,
                                  })
                                }
                                disabled={saving}
                              />
                              <Select
                                value={card.type}
                                onValueChange={(value) =>
                                  updateCustomKpiCard(reportIndex, cardIndex, {
                                    type: value as "count" | "sum",
                                    fieldId:
                                      value === "sum"
                                        ? numberFields[0]?.id
                                        : undefined,
                                  })
                                }
                                disabled={saving}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="count">
                                    {t("quarterly.config.countEntries")}
                                  </SelectItem>
                                  <SelectItem value="sum">
                                    {t("quarterly.config.sumField")}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <Select
                                value={card.fieldId || "__none"}
                                onValueChange={(value) =>
                                  updateCustomKpiCard(reportIndex, cardIndex, {
                                    fieldId:
                                      value === "__none" ? undefined : value,
                                  })
                                }
                                disabled={
                                  saving ||
                                  card.type !== "sum" ||
                                  numberFields.length === 0
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue
                                    placeholder={t(
                                      "quarterly.config.numberField",
                                    )}
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none">
                                    {t("quarterly.config.noNumberField")}
                                  </SelectItem>
                                  {numberFields.map((field) => (
                                    <SelectItem key={field.id} value={field.id}>
                                      {field.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="flex items-center justify-between gap-3 lg:justify-center">
                                <span className="text-xs text-muted-foreground">
                                  {t("quarterly.config.visible")}
                                </span>
                                <Switch
                                  checked={card.visible}
                                  onCheckedChange={(checked) =>
                                    updateCustomKpiCard(
                                      reportIndex,
                                      cardIndex,
                                      { visible: checked },
                                    )
                                  }
                                  disabled={saving}
                                />
                              </div>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() =>
                                  deleteCustomKpiCard(reportIndex, cardIndex)
                                }
                                disabled={saving || report.kpiCards.length <= 1}
                                aria-label={t(
                                  "quarterly.config.deleteSummaryCard",
                                )}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {t("quarterly.config.title")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{setupSummary}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        </div>
        {content}
      </div>
    );
  }

  return (
    <PageLayout
      header={{
        title: t("quarterly.config.title"),
        description: t("quarterly.config.description"),
        breadcrumbs: [
          { label: t("nav.system") },
          { label: t("quarterly.config.title") },
        ],
        actions,
      }}
    >
      {content}
    </PageLayout>
  );
}
