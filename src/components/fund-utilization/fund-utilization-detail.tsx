"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Download,
  FileText,
  Trash2,
  ChevronDown,
  ChevronRight,
  Wallet,
  TrendingUp,
  TrendingDown,
  Building2,
  Calculator,
  Receipt,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { PageLayout } from "@/components/layout/page-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { provinceLabels } from "@/lib/types";

interface Expenditure {
  id: string;
  type: "PS" | "MOOE" | "CO";
  category: string;
  description: string;
  totalAllotment: number;
  plannedJan: number;
  plannedFeb: number;
  plannedMar: number;
  plannedApr: number;
  plannedMay: number;
  plannedJun: number;
  plannedJul: number;
  plannedAug: number;
  plannedSep: number;
  plannedOct: number;
  plannedNov: number;
  plannedDec: number;
  actualJan: number;
  actualFeb: number;
  actualMar: number;
  actualApr: number;
  actualMay: number;
  actualJun: number;
  actualJul: number;
  actualAug: number;
  actualSep: number;
  actualOct: number;
  actualNov: number;
  actualDec: number;
  plannedQ1: number;
  plannedQ2: number;
  plannedQ3: number;
  plannedQ4: number;
  actualQ1: number;
  actualQ2: number;
  actualQ3: number;
  actualQ4: number;
  plannedTotal: number;
  actualTotal: number;
  sortOrder: number;
  remarks?: string;
}

interface FundUtilization {
  id: string;
  province: string;
  year: number;
  fundSource: string;
  projectTitle?: string;
  implementingOffice?: string;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActualPS: number;
  totalActualMOOE: number;
  totalActualCO: number;
  utilizationRate: number;
  status: string;
  remarks?: string;
  preparedByName?: string;
  approvedByName?: string;
  expenditures: Expenditure[];
}

interface Props {
  item: FundUtilization;
  role: string;
  canManage: boolean;
}

const EXPENDITURE_CATEGORIES = {
  PS: [
    { value: "SALARIES_WAGES", labelKey: "fundUtil.category.salariesWages" },
    {
      value: "OTHER_PERSONNEL_BENEFITS",
      labelKey: "fundUtil.category.otherPersonnelBenefits",
    },
  ],
  MOOE: [
    {
      value: "TRAVELING_EXPENSES",
      labelKey: "fundUtil.category.travelingExpenses",
    },
    {
      value: "TRAINING_EXPENSES",
      labelKey: "fundUtil.category.trainingExpenses",
    },
    { value: "OFFICE_SUPPLIES", labelKey: "fundUtil.category.officeSupplies" },
    {
      value: "FUEL_OIL_LUBRICANTS",
      labelKey: "fundUtil.category.fuelOilLubricants",
    },
    {
      value: "COMMUNICATION_EXPENSES",
      labelKey: "fundUtil.category.communicationExpenses",
    },
    {
      value: "REPAIRS_MAINTENANCE",
      labelKey: "fundUtil.category.repairsMaintenance",
    },
    {
      value: "INSURANCE_PREMIUMS",
      labelKey: "fundUtil.category.insurancePremiums",
    },
    {
      value: "REPRESENTATION_EXPENSES",
      labelKey: "fundUtil.category.representationExpenses",
    },
    { value: "RENT_LEASE", labelKey: "fundUtil.category.rentLease" },
    {
      value: "SUBSCRIPTION_EXPENSES",
      labelKey: "fundUtil.category.subscriptionExpenses",
    },
    { value: "OTHER_MOOE", labelKey: "fundUtil.category.otherMooe" },
    { value: "EQUIPMENT_LGU", labelKey: "fundUtil.category.equipmentLgu" },
    { value: "OTHER", labelKey: "fundUtil.category.other" },
  ],
  CO: [
    {
      value: "CAPITAL_EQUIPMENT",
      labelKey: "fundUtil.category.capitalEquipment",
    },
    {
      value: "CAPITAL_INFRASTRUCTURE",
      labelKey: "fundUtil.category.capitalInfrastructure",
    },
    { value: "CAPITAL_OTHER", labelKey: "fundUtil.category.capitalOther" },
    { value: "OTHER", labelKey: "fundUtil.category.other" },
  ],
};

const MONTHS = [
  { key: "Jan", planned: "plannedJan", actual: "actualJan" },
  { key: "Feb", planned: "plannedFeb", actual: "actualFeb" },
  { key: "Mar", planned: "plannedMar", actual: "actualMar" },
  { key: "Apr", planned: "plannedApr", actual: "actualApr" },
  { key: "May", planned: "plannedMay", actual: "actualMay" },
  { key: "Jun", planned: "plannedJun", actual: "actualJun" },
  { key: "Jul", planned: "plannedJul", actual: "actualJul" },
  { key: "Aug", planned: "plannedAug", actual: "actualAug" },
  { key: "Sep", planned: "plannedSep", actual: "actualSep" },
  { key: "Oct", planned: "plannedOct", actual: "actualOct" },
  { key: "Nov", planned: "plannedNov", actual: "actualNov" },
  { key: "Dec", planned: "plannedDec", actual: "actualDec" },
];

const QUARTERS = [
  { key: "Q1", planned: "plannedQ1", actual: "actualQ1" },
  { key: "Q2", planned: "plannedQ2", actual: "actualQ2" },
  { key: "Q3", planned: "plannedQ3", actual: "actualQ3" },
  { key: "Q4", planned: "plannedQ4", actual: "actualQ4" },
] as const;

function isCommunityBasedExpenditure(
  expenditure: Pick<Expenditure, "type" | "category" | "description">,
) {
  const category = expenditure.category.toUpperCase();
  const description = expenditure.description.toLowerCase();

  return (
    expenditure.type === "MOOE" &&
    (category === "EQUIPMENT_LGU" ||
      description.includes("community-based") ||
      description.includes("community based") ||
      description.includes("component"))
  );
}

export function FundUtilizationDetail({ item, role: _role, canManage }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditExpenditureOpen, setIsEditExpenditureOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedExpenditure, setSelectedExpenditure] =
    useState<Expenditure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);

  // New expenditure form
  const [newExpenditure, setNewExpenditure] = useState({
    type: "PS" as "PS" | "MOOE" | "CO",
    category: "",
    description: "",
    totalAllotment: 0,
  });
  const [editExpenditure, setEditExpenditure] = useState({
    type: "PS" as "PS" | "MOOE" | "CO",
    category: "",
    description: "",
    totalAllotment: 0,
    plannedJan: 0,
    plannedFeb: 0,
    plannedMar: 0,
    plannedApr: 0,
    plannedMay: 0,
    plannedJun: 0,
    plannedJul: 0,
    plannedAug: 0,
    plannedSep: 0,
    plannedOct: 0,
    plannedNov: 0,
    plannedDec: 0,
    actualJan: 0,
    actualFeb: 0,
    actualMar: 0,
    actualApr: 0,
    actualMay: 0,
    actualJun: 0,
    actualJul: 0,
    actualAug: 0,
    actualSep: 0,
    actualOct: 0,
    actualNov: 0,
    actualDec: 0,
  });

  const psExpenditures = item.expenditures.filter((e) => e.type === "PS");
  const communityBasedExpenditures = item.expenditures.filter(
    isCommunityBasedExpenditure,
  );
  const mooeExpenditures = item.expenditures.filter(
    (e) => e.type === "MOOE" && !isCommunityBasedExpenditure(e),
  );
  const coExpenditures = item.expenditures.filter((e) => e.type === "CO");
  const totalActual =
    item.totalActualPS + item.totalActualMOOE + item.totalActualCO;
  const totalBalance = item.totalAllotment - totalActual;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "decimal",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatCurrencyFull = (value: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
    }).format(value);
  };

  const formatPercent = (value: number) => `${value.toFixed(1)}%`;

  const getQuarterRate = (actual: number, planned: number) =>
    planned > 0 ? (actual / planned) * 100 : 0;

  const quarterTotals = QUARTERS.map((quarter) => {
    const planned = item.expenditures.reduce(
      (sum, expenditure) => sum + (expenditure[quarter.planned] as number),
      0,
    );
    const actual = item.expenditures.reduce(
      (sum, expenditure) => sum + (expenditure[quarter.actual] as number),
      0,
    );
    return {
      key: quarter.key,
      planned,
      actual,
      balance: planned - actual,
      utilizationRate: getQuarterRate(actual, planned),
    };
  });
  const mooeSectionPlanned = mooeExpenditures.reduce(
    (sum, expenditure) => sum + expenditure.plannedTotal,
    0,
  );
  const mooeSectionActual = mooeExpenditures.reduce(
    (sum, expenditure) => sum + expenditure.actualTotal,
    0,
  );
  const communityBasedPlanned = communityBasedExpenditures.reduce(
    (sum, expenditure) => sum + expenditure.plannedTotal,
    0,
  );
  const communityBasedActual = communityBasedExpenditures.reduce(
    (sum, expenditure) => sum + expenditure.actualTotal,
    0,
  );

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const handleAddExpenditure = async () => {
    if (!newExpenditure.category || !newExpenditure.description) {
      toast({
        title: t("fundUtil.detail.failedAdd"),
        description: t("fundUtil.detail.categoryDescriptionRequired"),
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/fund-utilization/expenditure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fundUtilizationId: item.id,
          ...newExpenditure,
          sortOrder: item.expenditures.length,
        }),
      });

      if (!res.ok) throw new Error(t("fundUtil.detail.failedAdd"));

      toast({
        title: t("fundUtil.detail.added"),
        description: t("fundUtil.detail.added"),
      });
      setIsAddOpen(false);
      setNewExpenditure({
        type: "PS",
        category: "",
        description: "",
        totalAllotment: 0,
      });
      router.refresh();
    } catch {
      toast({
        title: t("fundUtil.detail.failedAdd"),
        description: t("fundUtil.detail.failedAdd"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditExpenditure = (expenditure: Expenditure) => {
    setSelectedExpenditure(expenditure);
    setEditExpenditure({
      type: expenditure.type,
      category: expenditure.category,
      description: expenditure.description,
      totalAllotment: expenditure.totalAllotment,
      plannedJan: expenditure.plannedJan,
      plannedFeb: expenditure.plannedFeb,
      plannedMar: expenditure.plannedMar,
      plannedApr: expenditure.plannedApr,
      plannedMay: expenditure.plannedMay,
      plannedJun: expenditure.plannedJun,
      plannedJul: expenditure.plannedJul,
      plannedAug: expenditure.plannedAug,
      plannedSep: expenditure.plannedSep,
      plannedOct: expenditure.plannedOct,
      plannedNov: expenditure.plannedNov,
      plannedDec: expenditure.plannedDec,
      actualJan: expenditure.actualJan,
      actualFeb: expenditure.actualFeb,
      actualMar: expenditure.actualMar,
      actualApr: expenditure.actualApr,
      actualMay: expenditure.actualMay,
      actualJun: expenditure.actualJun,
      actualJul: expenditure.actualJul,
      actualAug: expenditure.actualAug,
      actualSep: expenditure.actualSep,
      actualOct: expenditure.actualOct,
      actualNov: expenditure.actualNov,
      actualDec: expenditure.actualDec,
    });
    setIsEditExpenditureOpen(true);
  };

  const handleUpdateExpenditure = async () => {
    if (!selectedExpenditure) return;
    if (!editExpenditure.category || !editExpenditure.description) {
      toast({
        title: t("fundUtil.detail.failedUpdate"),
        description: t("fundUtil.detail.categoryDescriptionRequired"),
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/fund-utilization/expenditure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedExpenditure.id,
          ...editExpenditure,
        }),
      });

      if (!res.ok) throw new Error(t("fundUtil.detail.failedUpdate"));

      toast({
        title: t("fundUtil.detail.updated"),
        description: t("fundUtil.detail.updated"),
      });
      setIsEditExpenditureOpen(false);
      setSelectedExpenditure(null);
      router.refresh();
    } catch {
      toast({
        title: t("fundUtil.detail.failedUpdate"),
        description: t("fundUtil.detail.failedUpdate"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteExpenditure = async () => {
    if (!selectedExpenditure) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(
        `/api/fund-utilization/expenditure?id=${selectedExpenditure.id}`,
        {
          method: "DELETE",
        },
      );

      if (!res.ok) throw new Error(t("fundUtil.detail.failedDelete"));

      toast({
        title: t("fundUtil.detail.deleted"),
        description: t("fundUtil.detail.deleted"),
      });
      setIsDeleteOpen(false);
      setSelectedExpenditure(null);
      router.refresh();
    } catch {
      toast({
        title: t("fundUtil.detail.failedDelete"),
        description: t("fundUtil.detail.failedDelete"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const res = await fetch(
        `/api/fund-utilization/export/detail?id=${item.id}`,
      );

      if (!res.ok) {
        throw new Error(t("fundUtil.detail.exportGenerateFailed"));
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Cash_Program_${item.province}_${item.year}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (error) {
      toast({
        title: t("fundUtil.exportFailed"),
        description:
          error instanceof Error
            ? error.message
            : t("fundUtil.detail.exportDuringError"),
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const renderCell = (value: number) => {
    return (
      <span className="text-right block text-xs">{formatCurrency(value)}</span>
    );
  };

  // KPI Cards
  const kpiCards = [
    {
      title: t("fundUtil.totalAllotment"),
      value: formatCurrencyFull(item.totalAllotment),
      icon: Wallet,
      ...KPI_COLORS.emerald,
    },
    {
      title: t("fundUtil.personalServices"),
      value: formatCurrencyFull(item.totalPlannedPS),
      icon: Building2,
      ...KPI_COLORS.blue,
    },
    {
      title: "MOOE",
      value: formatCurrencyFull(item.totalPlannedMOOE),
      icon: Receipt,
      ...KPI_COLORS.purple,
    },
    {
      title: t("fundUtil.capitalOutlay"),
      value: formatCurrencyFull(item.totalPlannedCO),
      icon: Building2,
      ...KPI_COLORS.orange,
    },
    {
      title: t("fundUtil.utilized"),
      value: formatCurrencyFull(totalActual),
      icon: Calculator,
      ...KPI_COLORS.cyan,
    },
    {
      title: t("fundUtil.balance"),
      value: formatCurrencyFull(totalBalance),
      icon: Wallet,
      ...KPI_COLORS.slate,
    },
    {
      title: t("fundUtil.rate"),
      value: `${item.utilizationRate.toFixed(1)}%`,
      icon: item.utilizationRate >= 70 ? TrendingUp : TrendingDown,
      ...(item.utilizationRate >= 70
        ? KPI_COLORS.green
        : item.utilizationRate >= 50
          ? KPI_COLORS.yellow
          : KPI_COLORS.red),
    },
    {
      title: t("fundUtil.detail.fiscalYear"),
      value: item.year.toString(),
      icon: Calendar,
      ...KPI_COLORS.slate,
    },
  ];

  const renderExpenditureTable = (
    expenditures: Expenditure[],
    type: "PS" | "MOOE" | "CO",
    options?: { emptyLabel?: string; subtotalLabel?: string },
  ) => {
    const total = expenditures.reduce(
      (acc, e) => ({
        planned: acc.planned + e.plannedTotal,
        actual: acc.actual + e.actualTotal,
        allotment: acc.allotment + e.totalAllotment,
      }),
      { planned: 0, actual: 0, allotment: 0 },
    );

    return (
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-8"></TableHead>
              <TableHead className=" font-semibold">
                {t("fundUtil.detail.itemOfExpenditure")}
              </TableHead>
              <TableHead className="text-right w-28 font-semibold">
                {t("fundUtil.allotment")}
              </TableHead>
              <TableHead className="text-right w-24 font-semibold">
                Q1
              </TableHead>
              <TableHead className="text-right w-24 font-semibold">
                Q2
              </TableHead>
              <TableHead className="text-right w-24 font-semibold">
                Q3
              </TableHead>
              <TableHead className="text-right w-24 font-semibold">
                Q4
              </TableHead>
              <TableHead className="text-right w-28 font-semibold">
                {t("common.total")}
              </TableHead>
              {canManage && <TableHead className="w-20"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenditures.map((exp) => (
              <React.Fragment key={exp.id}>
                <TableRow className="hover:bg-muted/30">
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => toggleRow(exp.id)}
                      aria-label={
                        expandedRows.has(exp.id)
                          ? t("fundUtil.detail.collapseItem")
                          : t("fundUtil.detail.expandItem")
                      }
                    >
                      {expandedRows.has(exp.id) ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-sm">{exp.description}</div>
                    <div className="text-xs text-muted-foreground">
                      {EXPENDITURE_CATEGORIES[type].find(
                        (c) => c.value === exp.category,
                      )?.labelKey
                        ? t(
                            EXPENDITURE_CATEGORIES[type].find(
                              (c) => c.value === exp.category,
                            )!.labelKey,
                          )
                        : exp.category}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(exp.totalAllotment)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(exp.plannedQ1)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(exp.plannedQ2)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(exp.plannedQ3)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(exp.plannedQ4)}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(exp.plannedTotal)}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 action-icon-button"
                          onClick={() => openEditExpenditure(exp)}
                          aria-label={t("fundUtil.detail.editItem")}
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 action-icon-button-delete"
                          onClick={() => {
                            setSelectedExpenditure(exp);
                            setIsDeleteOpen(true);
                          }}
                          aria-label={t("fundUtil.detail.deleteItem")}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
                {expandedRows.has(exp.id) && (
                  <TableRow className="bg-muted/10">
                    <TableCell colSpan={canManage ? 9 : 8} className="p-0">
                      <div className="p-4 border-l-4 border-primary/30">
                        <div className="text-xs font-semibold mb-3 text-muted-foreground uppercase tracking-wide">
                          {t("fundUtil.detail.monthlyBreakdown")}
                        </div>
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <div className="text-xs font-semibold mb-2 text-blue-600 dark:text-blue-400 flex items-center gap-1">
                              <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                              {t("fundUtil.detail.plannedBudget")}
                            </div>
                            <div className="grid grid-cols-6 gap-2 text-xs">
                              {MONTHS.slice(0, 6).map((m) => (
                                <div key={m.key} className="text-center">
                                  <div className="font-semibold text-muted-foreground mb-1">
                                    {m.key}
                                  </div>
                                  {renderCell(
                                    exp[
                                      m.planned as keyof Expenditure
                                    ] as number,
                                  )}
                                </div>
                              ))}
                            </div>
                            <div className="grid grid-cols-6 gap-2 text-xs mt-2">
                              {MONTHS.slice(6).map((m) => (
                                <div key={m.key} className="text-center">
                                  <div className="font-semibold text-muted-foreground mb-1">
                                    {m.key}
                                  </div>
                                  {renderCell(
                                    exp[
                                      m.planned as keyof Expenditure
                                    ] as number,
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs font-semibold mb-2 text-green-600 dark:text-green-400 flex items-center gap-1">
                              <div className="w-2 h-2 rounded-full bg-green-500"></div>
                              {t("fundUtil.detail.actualDisbursement")}
                            </div>
                            <div className="grid grid-cols-6 gap-2 text-xs">
                              {MONTHS.slice(0, 6).map((m) => (
                                <div key={m.key} className="text-center">
                                  <div className="font-semibold text-muted-foreground mb-1">
                                    {m.key}
                                  </div>
                                  {renderCell(
                                    exp[
                                      m.actual as keyof Expenditure
                                    ] as number,
                                  )}
                                </div>
                              ))}
                            </div>
                            <div className="grid grid-cols-6 gap-2 text-xs mt-2">
                              {MONTHS.slice(6).map((m) => (
                                <div key={m.key} className="text-center">
                                  <div className="font-semibold text-muted-foreground mb-1">
                                    {m.key}
                                  </div>
                                  {renderCell(
                                    exp[
                                      m.actual as keyof Expenditure
                                    ] as number,
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            ))}
            {expenditures.length === 0 && (
              <TableRow key="empty">
                <TableCell
                  colSpan={canManage ? 9 : 8}
                  className="text-center py-8 text-muted-foreground"
                >
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  {t("fundUtil.detail.noExpenditures", {
                    label:
                      options?.emptyLabel ||
                      (type === "PS"
                        ? t("fundUtil.personalServices")
                        : type === "MOOE"
                          ? t("fundUtil.detail.mooeShort")
                          : t("fundUtil.capitalOutlay")),
                  })}
                </TableCell>
              </TableRow>
            )}
            <TableRow key="subtotal" className="bg-muted/50 font-bold">
              <TableCell colSpan={2}>
                {t("fundUtil.detail.subTotalFor", {
                  label: options?.subtotalLabel || type,
                })}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(total.allotment)}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(
                  expenditures.reduce((sum, e) => sum + e.plannedQ1, 0),
                )}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(
                  expenditures.reduce((sum, e) => sum + e.plannedQ2, 0),
                )}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(
                  expenditures.reduce((sum, e) => sum + e.plannedQ3, 0),
                )}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(
                  expenditures.reduce((sum, e) => sum + e.plannedQ4, 0),
                )}
              </TableCell>
              <TableCell className="text-right">
                {formatCurrency(total.planned)}
              </TableCell>
              {canManage && <TableCell></TableCell>}
            </TableRow>
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <PageLayout
      className="animate-in fade-in duration-700"
      header={{
        title: t("fundUtil.detail.cashProgramTitle", {
          province: provinceLabels[item.province] || item.province,
          year: item.year,
        }),
        description: t("fundUtil.detail.reviewDetails"),
        actions: (
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/fund-utilization")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t("common.back")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={isExporting}
            >
              <Download className="mr-2 h-4 w-4" />
              {isExporting ? t("fundUtil.exporting") : t("fundUtil.exportPdf")}
            </Button>
          </div>
        ),
      }}
      kpiCards={kpiCards}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4 lg:grid-cols-8"
    >
      <div className="space-y-4">
        {/* Expenditure Tables */}
        <Tabs defaultValue="planned" className="space-y-4">
          <div className="flex items-center justify-between">
            <TabsList
              className={`grid w-full max-w-md grid-cols-2 ${dashboardTabsListClassName}`}
            >
              <TabsTrigger
                value="planned"
                className={dashboardTabsTriggerClassName}
              >
                {t("fundUtil.detail.plannedBudget")}
              </TabsTrigger>
              <TabsTrigger
                value="actual"
                className={dashboardTabsTriggerClassName}
              >
                {t("fundUtil.detail.actualDisbursement")}
              </TabsTrigger>
            </TabsList>
            {canManage && (
              <Button onClick={() => setIsAddOpen(true)} size="sm">
                <Plus className="mr-2 h-4 w-4" />
                {t("fundUtil.detail.addExpenditure")}
              </Button>
            )}
          </div>

          <TabsContent value="planned" className="space-y-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">
                  {t("fundUtil.detail.sectionPersonalServices")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderExpenditureTable(psExpenditures, "PS")}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">
                  {t("fundUtil.detail.sectionMooe")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderExpenditureTable(mooeExpenditures, "MOOE")}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">
                  {t("fundUtil.detail.sectionCapitalOutlay")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderExpenditureTable(coExpenditures, "CO")}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">
                  {t("fundUtil.detail.sectionCommunityBased")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderExpenditureTable(communityBasedExpenditures, "MOOE", {
                  emptyLabel: t("fundUtil.detail.communityBased"),
                  subtotalLabel: t("fundUtil.detail.communityBased"),
                })}
              </CardContent>
            </Card>

            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="pt-6">
                <div className="flex justify-between items-center text-lg font-bold">
                  <span>{t("fundUtil.detail.grandTotal")}</span>
                  <span>{formatCurrencyFull(item.totalAllotment)}</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="actual" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  {t("fundUtil.detail.actualSummaryTitle")}
                </CardTitle>
                <CardDescription>
                  {t("fundUtil.detail.actualSummaryDescription")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-3 rounded-lg bg-muted/50">
                    <span>{t("fundUtil.personalServices")}</span>
                    <div className="text-right">
                      <div className="font-bold">
                        {formatCurrencyFull(item.totalActualPS)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("fundUtil.detail.ofPlanned", {
                          amount: formatCurrencyFull(item.totalPlannedPS),
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-muted/50">
                    <span>MOOE</span>
                    <div className="text-right">
                      <div className="font-bold">
                        {formatCurrencyFull(mooeSectionActual)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("fundUtil.detail.ofPlanned", {
                          amount: formatCurrencyFull(mooeSectionPlanned),
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-muted/50">
                    <span>{t("fundUtil.capitalOutlay")}</span>
                    <div className="text-right">
                      <div className="font-bold">
                        {formatCurrencyFull(item.totalActualCO)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("fundUtil.detail.ofPlanned", {
                          amount: formatCurrencyFull(item.totalPlannedCO),
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-muted/50">
                    <span>{t("fundUtil.detail.communityBased")}</span>
                    <div className="text-right">
                      <div className="font-bold">
                        {formatCurrencyFull(communityBasedActual)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("fundUtil.detail.ofPlanned", {
                          amount: formatCurrencyFull(communityBasedPlanned),
                        })}
                      </div>
                    </div>
                  </div>
                  <hr />
                  <div className="flex justify-between items-center text-lg font-bold p-3 rounded-lg bg-primary/10">
                    <span>{t("fundUtil.totalUtilized")}</span>
                    <span>{formatCurrencyFull(totalActual)}</span>
                  </div>
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50">
                          <TableHead>{t("fundUtil.detail.quarter")}</TableHead>
                          <TableHead className="text-right">
                            {t("fundUtil.detail.planned")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("fundUtil.utilized")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("fundUtil.balance")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("fundUtil.rate")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {quarterTotals.map((quarter) => (
                          <TableRow key={quarter.key}>
                            <TableCell className="font-medium">
                              {quarter.key}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(quarter.planned)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(quarter.actual)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(quarter.balance)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatPercent(quarter.utilizationRate)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Add Expenditure Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("fundUtil.detail.addExpenditure")}</DialogTitle>
            <DialogDescription>
              {t("fundUtil.detail.addDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.type")}</Label>
              <Select
                value={newExpenditure.type}
                onValueChange={(value: "PS" | "MOOE" | "CO") =>
                  setNewExpenditure({
                    ...newExpenditure,
                    type: value,
                    category: "",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PS">
                    {t("fundUtil.detail.personalServicesWithCode")}
                  </SelectItem>
                  <SelectItem value="MOOE">
                    {t("fundUtil.detail.mooeFull")}
                  </SelectItem>
                  <SelectItem value="CO">
                    {t("fundUtil.detail.capitalOutlayWithCode")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.category")}</Label>
              <Select
                value={newExpenditure.category}
                onValueChange={(value) =>
                  setNewExpenditure({ ...newExpenditure, category: value })
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("fundUtil.detail.chooseCategory")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {EXPENDITURE_CATEGORIES[newExpenditure.type].map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {t(cat.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.description")}</Label>
              <Input
                value={newExpenditure.description}
                onChange={(e) =>
                  setNewExpenditure({
                    ...newExpenditure,
                    description: e.target.value,
                  })
                }
                placeholder={t("fundUtil.detail.descriptionPlaceholder")}
              />
            </div>
            <div className="grid gap-2">
              <Label>
                {t("fundUtil.detail.totalAllotmentFiscalYear", {
                  year: item.year,
                })}
              </Label>
              <Input
                type="number"
                value={newExpenditure.totalAllotment || ""}
                onChange={(e) =>
                  setNewExpenditure({
                    ...newExpenditure,
                    totalAllotment: parseFloat(e.target.value) || 0,
                  })
                }
                placeholder="0.00"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleAddExpenditure} disabled={isSubmitting}>
              {isSubmitting
                ? t("fundUtil.detail.adding")
                : t("fundUtil.detail.addExpenditure")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isEditExpenditureOpen}
        onOpenChange={setIsEditExpenditureOpen}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("fundUtil.detail.editExpenditure")}</DialogTitle>
            <DialogDescription>
              {t("fundUtil.detail.editDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.type")}</Label>
              <Select
                value={editExpenditure.type}
                onValueChange={(value: "PS" | "MOOE" | "CO") =>
                  setEditExpenditure({
                    ...editExpenditure,
                    type: value,
                    category: "",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PS">
                    {t("fundUtil.detail.personalServicesWithCode")}
                  </SelectItem>
                  <SelectItem value="MOOE">
                    {t("fundUtil.detail.mooeFull")}
                  </SelectItem>
                  <SelectItem value="CO">
                    {t("fundUtil.detail.capitalOutlayWithCode")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.category")}</Label>
              <Select
                value={editExpenditure.category}
                onValueChange={(value) =>
                  setEditExpenditure({ ...editExpenditure, category: value })
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("fundUtil.detail.chooseCategory")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {EXPENDITURE_CATEGORIES[editExpenditure.type].map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {t(cat.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>{t("fundUtil.detail.description")}</Label>
              <Input
                value={editExpenditure.description}
                onChange={(e) =>
                  setEditExpenditure({
                    ...editExpenditure,
                    description: e.target.value,
                  })
                }
                placeholder={t("fundUtil.detail.descriptionPlaceholder")}
              />
            </div>
            <div className="grid gap-2">
              <Label>
                {t("fundUtil.detail.totalAllotmentFiscalYear", {
                  year: item.year,
                })}
              </Label>
              <Input
                type="number"
                value={editExpenditure.totalAllotment || ""}
                onChange={(e) =>
                  setEditExpenditure({
                    ...editExpenditure,
                    totalAllotment: parseFloat(e.target.value) || 0,
                  })
                }
                placeholder="0.00"
              />
            </div>
            <Tabs defaultValue="planned" className="space-y-3">
              <TabsList
                className={`grid w-full grid-cols-2 ${dashboardTabsListClassName}`}
              >
                <TabsTrigger
                  value="planned"
                  className={dashboardTabsTriggerClassName}
                >
                  {t("fundUtil.detail.plannedBudget")}
                </TabsTrigger>
                <TabsTrigger
                  value="actual"
                  className={dashboardTabsTriggerClassName}
                >
                  {t("fundUtil.detail.actualDisbursement")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="planned" className="rounded-md border p-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {MONTHS.map((month) => (
                    <div key={month.planned} className="grid gap-1.5">
                      <Label className="text-xs">{month.key}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={
                          editExpenditure[
                            month.planned as keyof typeof editExpenditure
                          ] || ""
                        }
                        onChange={(e) =>
                          setEditExpenditure({
                            ...editExpenditure,
                            [month.planned]: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="0.00"
                      />
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="actual" className="rounded-md border p-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {MONTHS.map((month) => (
                    <div key={month.actual} className="grid gap-1.5">
                      <Label className="text-xs">{month.key}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={
                          editExpenditure[
                            month.actual as keyof typeof editExpenditure
                          ] || ""
                        }
                        onChange={(e) =>
                          setEditExpenditure({
                            ...editExpenditure,
                            [month.actual]: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="0.00"
                      />
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditExpenditureOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button onClick={handleUpdateExpenditure} disabled={isSubmitting}>
              {isSubmitting
                ? t("fundUtil.detail.saving")
                : t("fundUtil.detail.saveChanges")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("fundUtil.detail.deleteExpenditureTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("fundUtil.detail.deleteExpenditureDescription", {
                description: selectedExpenditure?.description || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteExpenditure}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isSubmitting}
            >
              {isSubmitting ? t("fundUtil.deleting") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}
