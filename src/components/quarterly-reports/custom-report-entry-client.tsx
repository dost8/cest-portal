"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { DataTableCard } from "@/components/layout/data-table-layout";
import { PageLayout } from "@/components/layout/page-layout";
import { TableEmptyState } from "@/components/ui/empty-state";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";

interface QuarterOption {
  id?: number;
  year: number;
  quarter: string;
  label: string;
}

interface CustomReportField {
  id: string;
  label: string;
  type: "text" | "number" | "textarea";
}

interface CustomReportKpiCard {
  id: string;
  title: string;
  type: "count" | "sum";
  fieldId?: string;
  visible: boolean;
}

interface CustomReportDefinition {
  id: string;
  name: string;
  description: string;
  fields: CustomReportField[];
  kpiCards: CustomReportKpiCard[];
}

interface CustomReportEntry {
  id: string;
  values: Record<string, string | number>;
}

interface CustomReportEntryClientProps {
  definition: CustomReportDefinition;
  quarters: QuarterOption[];
  canManage: boolean;
}

const QUARTER_LABELS: Record<string, string> = {
  Q1: "January - March",
  Q2: "April - June",
  Q3: "July - September",
  Q4: "October - December",
};

function emptyValues(fields: CustomReportField[]) {
  return Object.fromEntries(
    fields.map((field) => [field.id, field.type === "number" ? 0 : ""]),
  );
}

export function CustomReportEntryClient({
  definition,
  quarters,
  canManage,
}: CustomReportEntryClientProps) {
  const { t } = useTranslation();
  const hasQuarters = quarters.length > 0;
  const [selectedQuarter, setSelectedQuarter] = useState(
    hasQuarters ? quarters[0].quarter : "",
  );
  const [selectedYear, setSelectedYear] = useState(
    hasQuarters ? String(quarters[0].year) : "",
  );
  const [entries, setEntries] = useState<CustomReportEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CustomReportEntry | null>(
    null,
  );
  const [formValues, setFormValues] = useState<Record<string, string | number>>(
    () => emptyValues(definition.fields),
  );
  const [deleteEntryId, setDeleteEntryId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!selectedQuarter || !selectedYear) return;
      setLoading(true);
      try {
        const response = await fetch(
          `/api/quarterly-reports/custom/${definition.id}?quarter=${selectedQuarter}&year=${selectedYear}`,
        );
        if (cancelled) return;
        if (!response.ok) {
          setEntries([]);
          return;
        }
        const data = await response.json();
        setEntries(data.entries || []);
      } catch {
        if (!cancelled) setEntries([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [definition.id, selectedQuarter, selectedYear, refreshKey]);

  const kpiCards = useMemo(() => {
    return definition.kpiCards
      .filter((card) => card.visible)
      .map((card) => {
        const value =
          card.type === "count"
            ? entries.length
            : entries.reduce(
                (sum, entry) =>
                  sum + Number(entry.values[card.fieldId || ""] || 0),
                0,
              );

        return {
          title: card.title,
          value,
          icon: FileText,
          ...KPI_COLORS.blue,
        };
      });
  }, [definition.kpiCards, entries]);

  function openAdd() {
    setEditingEntry(null);
    setFormValues(emptyValues(definition.fields));
    setDialogOpen(true);
  }

  function openEdit(entry: CustomReportEntry) {
    setEditingEntry(entry);
    setFormValues({ ...emptyValues(definition.fields), ...entry.values });
    setDialogOpen(true);
  }

  async function saveEntry() {
    setSaving(true);
    try {
      const response = await fetch(
        `/api/quarterly-reports/custom/${definition.id}`,
        {
          method: editingEntry ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entryId: editingEntry?.id,
            quarter: selectedQuarter,
            year: Number(selectedYear),
            values: formValues,
          }),
        },
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t("quarterly.custom.saveFailed"));
      }

      toast({
        title: editingEntry
          ? t("quarterly.custom.entryUpdated")
          : t("quarterly.custom.entryCreated"),
      });
      setDialogOpen(false);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("quarterly.custom.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry() {
    if (!deleteEntryId) return;
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/quarterly-reports/custom/${definition.id}?entryId=${deleteEntryId}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(t("quarterly.custom.deleteFailed"));
      toast({ title: t("quarterly.custom.entryDeleted") });
      setDeleteEntryId(null);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("quarterly.custom.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <PageLayout
      header={{
        title: definition.name,
        description:
          definition.description || t("quarterly.custom.description"),
        actions: (
          <>
            <Select
              value={`${selectedQuarter}|${selectedYear}`}
              disabled={!hasQuarters}
              onValueChange={(value) => {
                const [quarter, year] = value.split("|");
                setSelectedQuarter(quarter);
                setSelectedYear(year);
              }}
            >
              <SelectTrigger className="h-9 w-full sm:w-[240px]">
                <SelectValue placeholder={t("quarterly.chooseQuarter")} />
              </SelectTrigger>
              <SelectContent>
                {quarters.map((quarter) => (
                  <SelectItem
                    key={`${quarter.quarter}-${quarter.year}`}
                    value={`${quarter.quarter}|${quarter.year}`}
                  >
                    {quarter.quarter} {quarter.year} (
                    {quarter.label || QUARTER_LABELS[quarter.quarter]})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage ? (
              <Button
                size="sm"
                className="h-9"
                onClick={openAdd}
                disabled={!hasQuarters}
              >
                <Plus className="mr-2 h-4 w-4" />
                {t("quarterly.custom.addEntry")}
              </Button>
            ) : null}
          </>
        ),
      }}
      kpiCards={kpiCards}
    >
      <DataTableCard>
        <div className="border-b bg-muted/30 px-3 py-3 sm:px-4">
          <h3 className="text-sm font-semibold sm:text-base">
            {t("quarterly.custom.entriesCount", { count: entries.length })}
          </h3>
        </div>
        <div className="w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {definition.fields.map((field) => (
                  <TableHead
                    key={field.id}
                    className=" border whitespace-normal break-words"
                  >
                    {field.label}
                  </TableHead>
                ))}
                {canManage ? (
                  <TableHead className="w-[86px] border text-center">
                    {t("common.actions")}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableEmptyState
                  colSpan={definition.fields.length + (canManage ? 1 : 0)}
                  title={t("quarterly.custom.loadingEntries")}
                />
              ) : entries.length === 0 ? (
                <TableEmptyState
                  colSpan={definition.fields.length + (canManage ? 1 : 0)}
                  title={t("quarterly.custom.noEntriesFound")}
                />
              ) : (
                entries.map((entry) => (
                  <TableRow key={entry.id}>
                    {definition.fields.map((field) => (
                      <TableCell
                        key={field.id}
                        className="border text-sm whitespace-normal break-words"
                      >
                        {String(entry.values[field.id] ?? "")}
                      </TableCell>
                    ))}
                    {canManage ? (
                      <TableCell className="border">
                        <div className="flex justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 action-icon-button"
                            onClick={() => openEdit(entry)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 action-icon-button-delete"
                            onClick={() => setDeleteEntryId(entry.id)}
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

      <Dialog open={dialogOpen && canManage} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingEntry
                ? t("quarterly.custom.editEntry")
                : t("quarterly.custom.addEntry")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {definition.fields.map((field) => (
              <div key={field.id} className="space-y-2">
                <Label>{field.label}</Label>
                {field.type === "textarea" ? (
                  <Textarea
                    value={String(formValues[field.id] ?? "")}
                    onChange={(event) =>
                      setFormValues((current) => ({
                        ...current,
                        [field.id]: event.target.value,
                      }))
                    }
                    rows={3}
                  />
                ) : (
                  <Input
                    type={field.type === "number" ? "number" : "text"}
                    value={String(formValues[field.id] ?? "")}
                    onChange={(event) =>
                      setFormValues((current) => ({
                        ...current,
                        [field.id]:
                          field.type === "number"
                            ? Number(event.target.value) || 0
                            : event.target.value,
                      }))
                    }
                  />
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              {t("common.cancel")}
            </Button>
            <Button onClick={saveEntry} disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {editingEntry ? t("common.update") : t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteEntryId && canManage}
        onOpenChange={(open) => {
          if (!open) setDeleteEntryId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("quarterly.custom.deleteEntry")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("quarterly.custom.deleteDescription")}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteEntryId(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={deleteEntry}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("quarterly.custom.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
