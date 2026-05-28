"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CircleAlert,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FileText,
  HandHeart,
  Save,
  Trash2,
} from "lucide-react";
import { Permissions } from "@/config/permissions";
import {
  normalizeProjectRequirementEntriesForSections,
  projectRequirementSections as defaultProjectRequirementSections,
  projectTypeCategories,
  resolveProjectTypeCategory,
  type ProjectRequirementAppliesTo,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableCard,
  DataTableFilters,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { TableEmptyState } from "@/components/ui/empty-state";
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
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { percentWidthClass } from "@/lib/csp-style-classes";
import {
  applyGiaRpmoEvaluationSignatories,
  createDefaultGiaRpmoEvaluationForm,
  type GiaRpmoEvaluationSignatories,
  type GiaRpmoEvaluationForm,
} from "@/lib/gia-rpmo-evaluation-form";
import {
  createDefaultLiquidationDocumentLetterForm,
  LIQUIDATION_DOCUMENT_FIELDS,
  type LiquidationDocumentLetterForm,
} from "@/lib/liquidation-document-letter";
import { cn } from "@/lib/utils";
import { provinceLabels, provinces } from "@/lib/types";
import { translateProjectType } from "@/lib/project-i18n";

type ChecklistStatus =
  | "SUBMITTED"
  | "NOT_SUBMITTED"
  | "NOT_APPLICABLE"
  | string
  | null;

interface DonationChecklist {
  id: string;
  letterRequest: ChecklistStatus;
  endorsement: ChecklistStatus;
  equipmentList: ChecklistStatus;
  par: ChecklistStatus;
  tafr: ChecklistStatus;
  ptr: ChecklistStatus;
  itr: ChecklistStatus;
  remarks: string | null;
}

interface ProjectRequirementChecklist {
  id: string;
  entries: string;
  remarks: string | null;
  evaluationForm: GiaRpmoEvaluationForm;
  updatedAt: string | null;
}

interface LiquidationChecklist {
  id: string;
  afr: boolean;
  terminalReports: boolean;
  par: boolean;
  lep: boolean;
  personnelList: boolean;
  rci: boolean;
  rd: boolean;
  copyOfOr: boolean;
  jev: boolean;
  insuranceWarranty: boolean;
  scheduleAP: boolean;
  reportIncome: boolean;
  certCompletion: boolean;
  form14: boolean;
  acctAfr: boolean;
  acctLep: boolean;
  status: string | null;
  remarks: string | null;
  forDonation: string | null;
  letter?: LiquidationDocumentLetterForm | null;
}

export interface ChecklistWorkspaceRow {
  id: string;
  cestCode: string;
  title: string;
  year: number | null;
  province: string;
  implementingAgency: string;
  fundSource: string | null;
  amountDisbursed: number | null;
  amountLiquidated: number | null;
  internallyManaged: string | null;
  projectType: string | null;
  dostFunding: number | null;
  counterpartFunding: number | null;
  totalFunding: number | null;
  utilizationRate: number | null;
  dateOfFundRelease: string | null;
  checkLddapNo: string | null;
  extensionRealignment: string | null;
  semestralDeadline: string | null;
  firstSemestralDeadline: string | null;
  secondSemestralDeadline: string | null;
  semestralReportingDeadline: string | null;
  firstSemestralReport: string | null;
  secondSemestralReport: string | null;
  liquidationDueDate: string | null;
  liquidationStatus: string;
  donationStatus: string;
  liquidationDocChecklist: LiquidationChecklist | null;
  donationRegistry: DonationChecklist | null;
  projectRequirementChecklist: ProjectRequirementChecklist | null;
}

interface ChecklistWorkspaceClientProps {
  rows: ChecklistWorkspaceRow[];
  initialPagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  initialAvailableYears?: number[];
  projectRequirementSections: ProjectRequirementSection[];
  giaEvaluationSignatories: GiaRpmoEvaluationSignatories;
}

type LiquidationBooleanKey = Exclude<
  keyof LiquidationChecklist,
  "id" | "status" | "remarks" | "forDonation"
>;
type DonationRequirementKey = Exclude<
  keyof DonationChecklist,
  "id" | "remarks"
>;
type ChecklistDeleteType = "requirements" | "liquidation" | "donation";
type SortKey = "cestCode" | "title" | "province" | "year" | "type" | "amount";
type SortDirection = "asc" | "desc";
type DirtyGroup = "requirements" | "evaluation" | "liquidation" | "donation";
type ChecklistTone = "requirements" | "liquidation" | "donation";

interface ChecklistDeleteOption {
  type: ChecklistDeleteType;
  label: string;
}

interface ChecklistDeleteTarget {
  row: ChecklistWorkspaceRow;
  options: ChecklistDeleteOption[];
}

interface RequirementColumn {
  key: string;
  label: string;
  section: string;
  appliesTo: ProjectRequirementAppliesTo;
}

interface RequirementColumnGroup {
  key: string;
  title: string;
  columns: RequirementColumn[];
}

interface WorksheetDraft {
  requirements: Record<string, Record<string, boolean>>;
  requirementsRemarks: Record<string, string>;
  evaluationForms: Record<string, GiaRpmoEvaluationForm>;
  liquidation: Record<string, Record<LiquidationBooleanKey, boolean>>;
  liquidationRemarks: Record<string, string>;
  donation: Record<string, Record<DonationRequirementKey, boolean>>;
  donationRemarks: Record<string, string>;
}

type DirtyState = Record<DirtyGroup, Set<string>>;

const liquidationFields = LIQUIDATION_DOCUMENT_FIELDS as {
  key: LiquidationBooleanKey;
  label: string;
  short: string;
}[];

const donationFields: {
  key: DonationRequirementKey;
  labelKey: string;
  short: string;
}[] = [
  {
    key: "letterRequest",
    labelKey: "checklists.donationField.letterRequest",
    short: "Letter",
  },
  {
    key: "endorsement",
    labelKey: "checklists.donationField.endorsement",
    short: "Endorsement",
  },
  {
    key: "equipmentList",
    labelKey: "checklists.donationField.equipmentList",
    short: "Equipment",
  },
  { key: "par", labelKey: "checklists.donationField.par", short: "PAR" },
  { key: "tafr", labelKey: "checklists.donationField.tafr", short: "TAFR" },
  { key: "ptr", labelKey: "checklists.donationField.ptr", short: "PTR" },
  { key: "itr", labelKey: "checklists.donationField.itr", short: "ITR" },
];

const giaRealignmentDocumentIds = [
  "realignment_letter_request_justification",
  "realignment_pstd_project_coordinator_endorsement",
  "realignment_prtec_highlights",
  "realignment_prtec_comments_compliance_form",
  "realignment_semi_annual_progress_report",
  "realignment_financial_report",
  "realignment_project_line_item_budget",
  "realignment_project_work_plan",
] as const;

const giaExtensionDocumentIds = [
  "extension_letter_request_justification",
  "extension_pstd_project_coordinator_endorsement",
  "extension_prtec_highlights",
  "extension_prtec_comments_compliance_form",
  "extension_semi_annual_progress_report",
  "extension_audited_financial_report",
  "extension_project_work_plan",
  "extension_chronology_of_events",
] as const;

const giaTransferDocuments: Array<{
  key: DonationRequirementKey;
  labelKey: string;
}> = [
  { key: "letterRequest", labelKey: "checklists.transferField.letterRequest" },
  { key: "endorsement", labelKey: "checklists.transferField.endorsement" },
  { key: "equipmentList", labelKey: "checklists.transferField.equipmentList" },
  { key: "par", labelKey: "checklists.transferField.par" },
  { key: "tafr", labelKey: "checklists.transferField.tafr" },
  { key: "ptr", labelKey: "checklists.transferField.ptr" },
  { key: "itr", labelKey: "checklists.transferField.itr" },
];

const liquidationFieldLabelKeys: Partial<
  Record<LiquidationBooleanKey, string>
> = {
  terminalReports: "checklists.liquidationField.terminalReports",
  afr: "checklists.liquidationField.afr",
  par: "checklists.liquidationField.par",
  lep: "checklists.liquidationField.lep",
  personnelList: "checklists.liquidationField.personnelList",
  rci: "checklists.liquidationField.rci",
  rd: "checklists.liquidationField.rd",
  copyOfOr: "checklists.liquidationField.copyOfOr",
  jev: "checklists.liquidationField.jev",
  insuranceWarranty: "checklists.liquidationField.insuranceWarranty",
  scheduleAP: "checklists.liquidationField.scheduleAP",
  reportIncome: "checklists.liquidationField.reportIncome",
  certCompletion: "checklists.liquidationField.certCompletion",
  form14: "checklists.liquidationField.form14",
  acctAfr: "checklists.liquidationField.acctAfr",
  acctLep: "checklists.liquidationField.acctLep",
};

const translateTemplateSection = (
  section: Pick<RequirementColumnGroup, "key" | "title">,
  t: (key: string) => string,
) => {
  const key = `checklists.template.section.${section.key}`;
  const translated = t(key);
  return translated === key ? section.title : translated;
};

const translateTemplateItem = (
  item: Pick<RequirementColumn, "key" | "label">,
  t: (key: string) => string,
) => {
  const key = `checklists.template.item.${item.key}`;
  const translated = t(key);
  return translated === key ? item.label : translated;
};

const emptyDirtyState = (): DirtyState => ({
  requirements: new Set<string>(),
  evaluation: new Set<string>(),
  liquidation: new Set<string>(),
  donation: new Set<string>(),
});

const formatAmount = (value: number | null | undefined) => {
  if (value == null) return "PHP 0.00";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

const getProjectType = (row: ChecklistWorkspaceRow) =>
  resolveProjectTypeCategory(row);

const getRowYear = (row: ChecklistWorkspaceRow) => row.year ?? 0;

const getRowAmount = (row: ChecklistWorkspaceRow) => row.dostFunding ?? 0;

const compareText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const createRequirementColumnGroups = (
  sections: ProjectRequirementSection[],
): RequirementColumnGroup[] =>
  sections.map((section) => ({
    key: section.id,
    title: section.title,
    columns: section.items.map((item) => ({
      key: item.id,
      label: item.label,
      section: section.title,
      appliesTo: item.appliesTo,
    })),
  }));

const parseRequirementEntries = (
  entries: string | null | undefined,
  sections: ProjectRequirementSection[],
): Record<string, boolean> => {
  if (!entries) return {};

  try {
    const parsed = JSON.parse(entries);
    return normalizeProjectRequirementEntriesForSections(parsed, sections);
  } catch {
    return {};
  }
};

const getProjectTypeIndex = (row: ChecklistWorkspaceRow) => {
  const code = getProjectType(row).code;
  const index = Number.parseInt(code, 10) - 1;
  return Number.isInteger(index) &&
    index >= 0 &&
    index < projectTypeCategories.length
    ? index
    : null;
};

const getApplicableRequirementKeys = (
  row: ChecklistWorkspaceRow,
  sections: ProjectRequirementSection[],
) => {
  const projectTypeIndex = getProjectTypeIndex(row);
  return sections.flatMap((section) =>
    section.items.flatMap((requirement) => {
      const isApplicable =
        projectTypeIndex === null
          ? requirement.appliesTo.includes("required")
          : requirement.appliesTo[projectTypeIndex] === "required";
      return isApplicable ? [requirement.id] : [];
    }),
  );
};

const isRequirementApplicable = (
  row: ChecklistWorkspaceRow,
  column: RequirementColumn,
) => {
  const projectTypeIndex = getProjectTypeIndex(row);
  return projectTypeIndex === null
    ? column.appliesTo.includes("required")
    : column.appliesTo[projectTypeIndex] === "required";
};

const getRequirementsTotal = (
  row: ChecklistWorkspaceRow,
  sections: ProjectRequirementSection[],
) => getApplicableRequirementKeys(row, sections).length;

const createWorksheetDraft = (
  rows: ChecklistWorkspaceRow[],
  sections: ProjectRequirementSection[],
  signatories: GiaRpmoEvaluationSignatories,
): WorksheetDraft => ({
  requirements: Object.fromEntries(
    rows.map((row) => [
      row.id,
      parseRequirementEntries(
        row.projectRequirementChecklist?.entries,
        sections,
      ),
    ]),
  ),
  requirementsRemarks: Object.fromEntries(
    rows.map((row) => [row.id, row.projectRequirementChecklist?.remarks || ""]),
  ),
  evaluationForms: Object.fromEntries(
    rows.map((row) => [
      row.id,
      applyGiaRpmoEvaluationSignatories(
        row.projectRequirementChecklist?.evaluationForm ||
          createDefaultGiaRpmoEvaluationForm({
            extensionRealignment: row.extensionRealignment,
            utilizationRate: row.utilizationRate,
            amountLiquidated: row.amountLiquidated,
            dostFunding: row.dostFunding,
          }),
        signatories,
      ),
    ]),
  ),
  liquidation: Object.fromEntries(
    rows.map((row) => [
      row.id,
      Object.fromEntries(
        liquidationFields.map((field) => [
          field.key,
          Boolean(row.liquidationDocChecklist?.[field.key]),
        ]),
      ) as Record<LiquidationBooleanKey, boolean>,
    ]),
  ),
  liquidationRemarks: Object.fromEntries(
    rows.map((row) => [row.id, row.liquidationDocChecklist?.remarks || ""]),
  ),
  donation: Object.fromEntries(
    rows.map((row) => [
      row.id,
      Object.fromEntries(
        donationFields.map((field) => [
          field.key,
          row.donationRegistry?.[field.key] === "SUBMITTED",
        ]),
      ) as Record<DonationRequirementKey, boolean>,
    ]),
  ),
  donationRemarks: Object.fromEntries(
    rows.map((row) => [row.id, row.donationRegistry?.remarks || ""]),
  ),
});

const getDraftRequirementsDone = (
  row: ChecklistWorkspaceRow,
  draft: WorksheetDraft,
  sections: ProjectRequirementSection[],
) =>
  getApplicableRequirementKeys(row, sections).filter(
    (key) => draft.requirements[row.id]?.[key],
  ).length;

const getDraftLiquidationDone = (
  row: ChecklistWorkspaceRow,
  draft: WorksheetDraft,
) =>
  liquidationFields.filter((field) => draft.liquidation[row.id]?.[field.key])
    .length;

const getDraftDonationDone = (
  row: ChecklistWorkspaceRow,
  draft: WorksheetDraft,
) =>
  donationFields.filter((field) => draft.donation[row.id]?.[field.key]).length;

function TypeBadge({ row }: { row: ChecklistWorkspaceRow }) {
  const type = getProjectType(row);
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0">
      <span className="max-w-56 whitespace-normal text-xs leading-snug text-muted-foreground">
        {translateProjectType(type.code, type.label, t)}
      </span>
    </div>
  );
}

const dirtyHasEvaluationData = (form: GiaRpmoEvaluationForm | undefined) => {
  if (!form) return false;
  return (
    Object.entries(form.request).some(([key, value]) =>
      key === "othersText" ? Boolean(value) : value === true,
    ) ||
    [
      form.detailsOfRequest,
      form.accomplishments,
      form.preparedBy,
      form.preparedDesignation,
    ].some((value) => value.trim().length > 0)
  );
};

const getChecklistDeleteOptions = ({
  row,
  worksheetDraft,
  projectRequirementSections,
  canDeleteRequirements,
  canDeleteLiquidation,
  canDeleteDonation,
}: {
  row: ChecklistWorkspaceRow;
  worksheetDraft: WorksheetDraft;
  projectRequirementSections: ProjectRequirementSection[];
  canDeleteRequirements: boolean;
  canDeleteLiquidation: boolean;
  canDeleteDonation: boolean;
}): ChecklistDeleteOption[] => [
  ...(canDeleteRequirements &&
  row.projectRequirementChecklist?.id &&
  (getDraftRequirementsDone(row, worksheetDraft, projectRequirementSections) >
    0 ||
    dirtyHasEvaluationData(worksheetDraft.evaluationForms[row.id]))
    ? [{ type: "requirements" as const, label: "checklists.requirements" }]
    : []),
  ...(canDeleteLiquidation &&
  row.liquidationDocChecklist &&
  getDraftLiquidationDone(row, worksheetDraft) > 0
    ? [{ type: "liquidation" as const, label: "checklists.liquidation" }]
    : []),
  ...(canDeleteDonation &&
  row.donationRegistry &&
  getDraftDonationDone(row, worksheetDraft) > 0
    ? [{ type: "donation" as const, label: "checklists.donation" }]
    : []),
];

function DeleteChecklistAction({
  row,
  worksheetDraft,
  projectRequirementSections,
  canDeleteRequirements,
  canDeleteLiquidation,
  canDeleteDonation,
  onDelete,
}: {
  row: ChecklistWorkspaceRow;
  worksheetDraft: WorksheetDraft;
  projectRequirementSections: ProjectRequirementSection[];
  canDeleteLiquidation: boolean;
  canDeleteDonation: boolean;
  canDeleteRequirements: boolean;
  onDelete: (target: ChecklistDeleteTarget) => void;
}) {
  const { t } = useTranslation();
  const deleteOptions = getChecklistDeleteOptions({
    row,
    worksheetDraft,
    projectRequirementSections,
    canDeleteRequirements,
    canDeleteLiquidation,
    canDeleteDonation,
  });
  const canDeleteAny =
    canDeleteRequirements || canDeleteLiquidation || canDeleteDonation;
  if (!canDeleteAny) return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button-delete"
      onClick={() => onDelete({ row, options: deleteOptions })}
      disabled={deleteOptions.length === 0}
      aria-label={t("checklists.deleteAria", { code: row.cestCode })}
    >
      <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
    </Button>
  );
}

const checklistToneClasses: Record<ChecklistTone, { fill: string }> = {
  requirements: {
    fill: "bg-sky-500",
  },
  liquidation: {
    fill: "bg-amber-500",
  },
  donation: {
    fill: "bg-emerald-500",
  },
};

const getCompletionState = (done: number, total: number) => {
  if (total === 0)
    return {
      labelKey: "checklists.status.notApplicable",
      className: "border-muted bg-muted/50 text-muted-foreground",
    };
  if (done === total)
    return {
      labelKey: "checklists.status.complete",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  if (done === 0)
    return {
      labelKey: "checklists.status.none",
      className: "border-slate-200 bg-slate-50 text-slate-600",
    };
  return {
    labelKey: "checklists.status.partial",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  };
};

function ChecklistSummaryCell({
  done,
  total,
  tone,
  dirty,
}: {
  done: number;
  total: number;
  tone: ChecklistTone;
  dirty?: boolean;
}) {
  const { t } = useTranslation();
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const state = getCompletionState(done, total);
  return (
    <div className="flex h-full min-h-12 items-center justify-center px-2 py-1.5">
      <div
        className={cn(
          "flex w-32 flex-col gap-1.5 rounded-md border border-border/60 bg-background px-2.5 py-2",
          dirty && "border-amber-300 bg-amber-50/30",
        )}
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-medium">
          <Badge
            variant="outline"
            className={cn("h-5 px-1.5 py-0 text-[10px]", state.className)}
          >
            {t(state.labelKey)}
          </Badge>
          <span className="text-foreground">
            {done}/{total}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              checklistToneClasses[tone].fill,
              percentWidthClass(percent),
            )}
          />
        </div>
      </div>
    </div>
  );
}

function ChecklistProgressPill({
  label,
  done,
  total,
  tone,
  dirty,
}: {
  label: string;
  done: number;
  total: number;
  tone: ChecklistTone;
  dirty?: boolean;
}) {
  const { t } = useTranslation();
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const state = getCompletionState(done, total);
  return (
    <div
      className={cn(
        "rounded-md border border-border/70 bg-background px-3 py-2",
        dirty && "border-amber-300 bg-amber-50/30",
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        <span className="text-xs font-semibold">
          {done}/{total}
        </span>
      </div>
      <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            checklistToneClasses[tone].fill,
            percentWidthClass(percent),
          )}
        />
      </div>
      <Badge
        variant="outline"
        className={cn("h-5 px-1.5 py-0 text-[10px]", state.className)}
      >
        {t(state.labelKey)}
      </Badge>
    </div>
  );
}

function EvaluationCheckbox({
  label,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-7 items-center gap-2 text-xs">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className="h-3.5 w-3.5"
      />
      <span>{label}</span>
    </label>
  );
}

function ReadonlyInfo({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1.5">
      <div className="font-semibold">{label}</div>
      <div className="min-h-8 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1.5 leading-snug">
        {value || "-"}
      </div>
    </div>
  );
}

function EvaluationDocumentCheckbox({
  label,
  checked,
  notApplicable = false,
}: {
  label: string;
  checked: boolean;
  notApplicable?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-8 items-start gap-2 border-b border-border/50 px-2 py-1.5 text-[11px] leading-snug last:border-b-0",
        notApplicable && "text-muted-foreground",
      )}
    >
      {notApplicable ? (
        <span className="mt-0.5 grid h-3.5 w-6 shrink-0 place-content-center rounded-sm border border-border text-[8px] font-semibold">
          N/A
        </span>
      ) : (
        <Checkbox
          checked={checked}
          aria-readonly="true"
          onCheckedChange={() => undefined}
          className="pointer-events-none mt-0.5 h-3.5 w-3.5"
        />
      )}
      <span>{label}</span>
    </div>
  );
}

function EvaluationCompletenessColumn({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-[260px] overflow-hidden border-r border-border/70 last:border-r-0">
      <div className="border-b border-border/70 bg-muted/30 px-2 py-1.5 text-center text-[11px] font-bold uppercase">
        {title}
      </div>
      <div>{children}</div>
    </div>
  );
}

function RowChecklistDialog({
  row,
  worksheetDraft,
  projectRequirementSections,
  requirementColumnGroups,
  giaEvaluationSignatories,
  dirty,
  saving,
  canManageRequirements,
  canManageLiquidation,
  canManageDonation,
  canGenerateLiquidationPdf,
  onToggleRequirement,
  onRequirementsRemarksChange,
  onEvaluationFormChange,
  onToggleLiquidation,
  onLiquidationRemarksChange,
  onToggleDonation,
  onDonationRemarksChange,
  onSave,
  onReset,
}: {
  row: ChecklistWorkspaceRow;
  worksheetDraft: WorksheetDraft;
  projectRequirementSections: ProjectRequirementSection[];
  requirementColumnGroups: RequirementColumnGroup[];
  giaEvaluationSignatories: GiaRpmoEvaluationSignatories;
  dirty: DirtyState;
  saving: boolean;
  canManageRequirements: boolean;
  canManageLiquidation: boolean;
  canManageDonation: boolean;
  canGenerateLiquidationPdf: boolean;
  onToggleRequirement: (
    row: ChecklistWorkspaceRow,
    column: RequirementColumn,
    checked: boolean,
  ) => void;
  onRequirementsRemarksChange: (rowId: string, value: string) => void;
  onEvaluationFormChange: (rowId: string, value: GiaRpmoEvaluationForm) => void;
  onToggleLiquidation: (
    rowId: string,
    key: LiquidationBooleanKey,
    checked: boolean,
  ) => void;
  onLiquidationRemarksChange: (rowId: string, value: string) => void;
  onToggleDonation: (
    rowId: string,
    key: DonationRequirementKey,
    checked: boolean,
  ) => void;
  onDonationRemarksChange: (rowId: string, value: string) => void;
  onSave: (row: ChecklistWorkspaceRow) => Promise<boolean>;
  onReset: (rowId: string) => void;
}) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const requirementsDone = getDraftRequirementsDone(
    row,
    worksheetDraft,
    projectRequirementSections,
  );
  const requirementsTotal = getRequirementsTotal(
    row,
    projectRequirementSections,
  );
  const liquidationDone = getDraftLiquidationDone(row, worksheetDraft);
  const donationDone = getDraftDonationDone(row, worksheetDraft);
  const evaluationForm =
    worksheetDraft.evaluationForms[row.id] ||
    applyGiaRpmoEvaluationSignatories(
      createDefaultGiaRpmoEvaluationForm(row),
      giaEvaluationSignatories,
    );
  const hasDirty =
    dirty.requirements.has(row.id) ||
    dirty.evaluation.has(row.id) ||
    dirty.liquidation.has(row.id) ||
    dirty.donation.has(row.id);
  const hasSavedEvaluationForm = Boolean(row.projectRequirementChecklist?.id);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingLiquidationPdf, setGeneratingLiquidationPdf] =
    useState(false);
  const [liquidationLetter, setLiquidationLetter] =
    useState<LiquidationDocumentLetterForm>(
      row.liquidationDocChecklist?.letter ||
        createDefaultLiquidationDocumentLetterForm({
          implementingAgency: row.implementingAgency,
        }),
    );
  const exportDisabled =
    saving || generatingPdf || (!hasSavedEvaluationForm && !hasDirty);
  const liquidationExportDisabled =
    saving || generatingLiquidationPdf || !canGenerateLiquidationPdf;
  const updateEvaluation = (value: GiaRpmoEvaluationForm) =>
    onEvaluationFormChange(row.id, value);
  const updateRequest = (
    key: keyof GiaRpmoEvaluationForm["request"],
    value: boolean | string,
  ) => {
    updateEvaluation({
      ...evaluationForm,
      request: {
        ...evaluationForm.request,
        [key]: value,
      },
    });
  };
  const updateField = (
    key: keyof Omit<GiaRpmoEvaluationForm, "request">,
    value: string,
  ) => {
    updateEvaluation({ ...evaluationForm, [key]: value });
  };
  const requirementColumnById = useMemo(
    () =>
      new Map(
        requirementColumnGroups.flatMap((group) =>
          group.columns.map((column) => [column.key, column] as const),
        ),
      ),
    [requirementColumnGroups],
  );
  const realignmentDocuments = giaRealignmentDocumentIds.flatMap((id) => {
    const column = requirementColumnById.get(id);
    return column ? [column] : [];
  });
  const extensionDocuments = giaExtensionDocumentIds.flatMap((id) => {
    const column = requirementColumnById.get(id);
    return column ? [column] : [];
  });
  const generateEvaluationPdf = async () => {
    if (exportDisabled) return;
    setGeneratingPdf(true);
    try {
      if (hasDirty) {
        const saved = await onSave(row);
        if (!saved) return;
      }
      window.location.href = `/api/export/checklists/${row.id}?format=pdf`;
    } finally {
      setGeneratingPdf(false);
    }
  };
  const updateLiquidationLetter = (
    field: keyof LiquidationDocumentLetterForm,
    value: string | boolean,
  ) => {
    setLiquidationLetter((current) => ({ ...current, [field]: value }));
  };
  const generateLiquidationPdf = async () => {
    if (liquidationExportDisabled) return;
    setGeneratingLiquidationPdf(true);
    try {
      if (hasDirty) {
        const saved = await onSave(row);
        if (!saved) return;
      }
      const response = await fetch(`/api/export/liquidation-letter/${row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ letter: liquidationLetter }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          data.message || t("checklists.liquidationLetterSaveFailed"),
        );
      }
      window.location.href = `/api/export/liquidation-letter/${row.id}`;
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("liquidation.exportFailed"),
        variant: "destructive",
      });
    } finally {
      setGeneratingLiquidationPdf(false);
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "h-6 w-6 sm:h-7 sm:w-7 action-icon-button",
            hasDirty && "bg-amber-50 text-amber-700 ring-1 ring-amber-300",
          )}
          aria-label={t("checklists.viewAria", { code: row.cestCode })}
        >
          <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-6xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b bg-muted/20 px-4 py-3 pr-10 sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <DialogTitle className="text-base">{row.cestCode}</DialogTitle>
              <DialogDescription className="line-clamp-2">
                {row.title}
              </DialogDescription>
            </div>
            {hasDirty && (
              <Badge
                variant="outline"
                className="w-fit border-amber-200 bg-amber-50 text-amber-700"
              >
                {t("checklists.unsaved")}
              </Badge>
            )}
          </div>
        </DialogHeader>

        <div className="grid gap-3 px-4 py-3 sm:px-5">
          <div className="grid gap-2 md:grid-cols-3">
            <ChecklistProgressPill
              label={t("checklists.requirements")}
              done={requirementsDone}
              total={requirementsTotal}
              tone="requirements"
              dirty={dirty.requirements.has(row.id)}
            />
            <ChecklistProgressPill
              label={t("checklists.liquidation")}
              done={liquidationDone}
              total={liquidationFields.length}
              tone="liquidation"
              dirty={dirty.liquidation.has(row.id)}
            />
            <ChecklistProgressPill
              label={t("checklists.donation")}
              done={donationDone}
              total={donationFields.length}
              tone="donation"
              dirty={dirty.donation.has(row.id)}
            />
          </div>

          <div className="max-h-[62vh] overflow-y-auto pr-1">
            <Accordion
              type="multiple"
              defaultValue={["requirements"]}
              className="grid gap-3"
            >
              <AccordionItem
                value="evaluation"
                className="order-last overflow-hidden rounded-md border border-border/70 bg-background"
              >
                <AccordionTrigger className="px-3 py-2 text-sm font-semibold hover:bg-muted/30 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-3">
                    <span>{t("checklists.evaluation.title")}</span>
                    {dirty.evaluation.has(row.id) && (
                      <Badge
                        variant="outline"
                        className="h-5 border-amber-200 bg-amber-50 px-1.5 py-0 text-[10px] text-amber-700"
                      >
                        {t("checklists.unsaved")}
                      </Badge>
                    )}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="border-t border-border/70 p-3">
                  <div className="grid gap-3">
                    <div className="rounded-md border border-border/70">
                      <div className="grid gap-3 p-3">
                        <div className="grid gap-2 lg:grid-cols-[1fr_1fr_1fr]">
                          <div className="space-y-1.5 rounded-md border border-border/60 p-2.5">
                            <div className="text-xs font-semibold">
                              {t("checklists.evaluation.request")}
                            </div>
                            <EvaluationCheckbox
                              label={t("checklists.evaluation.realignmentLib")}
                              checked={evaluationForm.request.realignmentOfLib}
                              disabled={!canManageRequirements || saving}
                              onCheckedChange={(checked) =>
                                updateRequest("realignmentOfLib", checked)
                              }
                            />
                            <div className="ml-5 grid gap-1">
                              {[
                                [
                                  "firstRealignment",
                                  t("checklists.evaluation.firstRealignment"),
                                ],
                                [
                                  "secondRealignment",
                                  t("checklists.evaluation.secondRealignment"),
                                ],
                                [
                                  "thirdRealignment",
                                  t("checklists.evaluation.thirdRealignment"),
                                ],
                              ].map(([key, label]) => (
                                <EvaluationCheckbox
                                  key={key}
                                  label={label}
                                  checked={
                                    evaluationForm.request[
                                      key as keyof GiaRpmoEvaluationForm["request"]
                                    ] === true
                                  }
                                  disabled={!canManageRequirements || saving}
                                  onCheckedChange={(checked) =>
                                    updateRequest(
                                      key as keyof GiaRpmoEvaluationForm["request"],
                                      checked,
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1.5 rounded-md border border-border/60 p-2.5">
                            <div className="text-xs font-semibold">
                              {t("checklists.evaluation.duration")}
                            </div>
                            <EvaluationCheckbox
                              label={t(
                                "checklists.evaluation.extensionDuration",
                              )}
                              checked={
                                evaluationForm.request
                                  .extensionOfProjectDuration
                              }
                              disabled={!canManageRequirements || saving}
                              onCheckedChange={(checked) =>
                                updateRequest(
                                  "extensionOfProjectDuration",
                                  checked,
                                )
                              }
                            />
                            <div className="ml-5 grid gap-1">
                              {[
                                [
                                  "firstExtension",
                                  t("checklists.evaluation.firstExtension"),
                                ],
                                [
                                  "secondExtension",
                                  t("checklists.evaluation.secondExtension"),
                                ],
                                [
                                  "thirdExtension",
                                  t("checklists.evaluation.thirdExtension"),
                                ],
                              ].map(([key, label]) => (
                                <EvaluationCheckbox
                                  key={key}
                                  label={label}
                                  checked={
                                    evaluationForm.request[
                                      key as keyof GiaRpmoEvaluationForm["request"]
                                    ] === true
                                  }
                                  disabled={!canManageRequirements || saving}
                                  onCheckedChange={(checked) =>
                                    updateRequest(
                                      key as keyof GiaRpmoEvaluationForm["request"],
                                      checked,
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1.5 rounded-md border border-border/60 p-2.5">
                            <div className="text-xs font-semibold">
                              {t("checklists.evaluation.otherRequest")}
                            </div>
                            <EvaluationCheckbox
                              label={t("checklists.evaluation.others")}
                              checked={evaluationForm.request.others}
                              disabled={!canManageRequirements || saving}
                              onCheckedChange={(checked) =>
                                updateRequest("others", checked)
                              }
                            />
                            <Input
                              value={evaluationForm.request.othersText}
                              disabled={!canManageRequirements || saving}
                              onChange={(event) =>
                                updateRequest("othersText", event.target.value)
                              }
                              placeholder={t(
                                "checklists.evaluation.pleaseSpecify",
                              )}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid gap-2 text-xs md:grid-cols-2">
                          <ReadonlyInfo
                            label={t("checklists.evaluation.projectTitle")}
                            value={row.title}
                          />
                          <ReadonlyInfo
                            label={t("checklists.evaluation.proponent")}
                            value={row.implementingAgency}
                          />
                          <ReadonlyInfo
                            label={t("checklists.evaluation.amount")}
                            value={formatAmount(
                              row.amountDisbursed ?? row.dostFunding,
                            )}
                          />
                          <div className="grid gap-1.5">
                            <label
                              className="font-semibold"
                              htmlFor={`evaluation-date-${row.id}`}
                            >
                              {t("checklists.evaluation.dateEvaluated")}
                            </label>
                            <Input
                              id={`evaluation-date-${row.id}`}
                              type="date"
                              value={evaluationForm.dateEvaluated}
                              disabled={!canManageRequirements || saving}
                              onChange={(event) =>
                                updateField("dateEvaluated", event.target.value)
                              }
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
                          <div className="space-y-1.5">
                            <label
                              className="text-xs font-semibold"
                              htmlFor={`evaluation-details-${row.id}`}
                            >
                              {t("checklists.evaluation.detailsRequest")}
                            </label>
                            <Textarea
                              id={`evaluation-details-${row.id}`}
                              value={evaluationForm.detailsOfRequest}
                              onChange={(event) =>
                                updateField(
                                  "detailsOfRequest",
                                  event.target.value,
                                )
                              }
                              disabled={!canManageRequirements || saving}
                              placeholder={t(
                                "checklists.evaluation.detailsPlaceholder",
                              )}
                              className="min-h-20 resize-y text-sm"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label
                              className="text-xs font-semibold"
                              htmlFor={`evaluation-utilization-${row.id}`}
                            >
                              {t(
                                "checklists.evaluation.fundUtilizationPercent",
                              )}
                            </label>
                            <div className="flex items-center gap-2">
                              <Input
                                id={`evaluation-utilization-${row.id}`}
                                value={evaluationForm.fundUtilizationPercent}
                                onChange={(event) =>
                                  updateField(
                                    "fundUtilizationPercent",
                                    event.target.value,
                                  )
                                }
                                disabled={!canManageRequirements || saving}
                                inputMode="decimal"
                                className="h-8 text-xs"
                              />
                              <span className="text-xs text-muted-foreground">
                                %
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            className="text-xs font-semibold"
                            htmlFor={`evaluation-accomplishments-${row.id}`}
                          >
                            {t("checklists.evaluation.accomplishments")}
                          </label>
                          <Textarea
                            id={`evaluation-accomplishments-${row.id}`}
                            value={evaluationForm.accomplishments}
                            onChange={(event) =>
                              updateField("accomplishments", event.target.value)
                            }
                            disabled={!canManageRequirements || saving}
                            placeholder={t(
                              "checklists.evaluation.accomplishmentsPlaceholder",
                            )}
                            className="min-h-28 resize-y text-sm"
                          />
                        </div>

                        <div className="overflow-hidden rounded-md border border-border/70">
                          <div className="border-b border-border/70 px-3 py-2 text-xs font-semibold">
                            {t("checklists.evaluation.completeness")}
                            <span className="ml-2 font-normal text-muted-foreground">
                              {t("checklists.evaluation.synced")}
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <div className="grid min-w-[780px] grid-cols-3">
                              <EvaluationCompletenessColumn
                                title={t(
                                  "checklists.evaluation.realignmentLibColumn",
                                )}
                              >
                                {realignmentDocuments.map((column) => {
                                  const applicable = isRequirementApplicable(
                                    row,
                                    column,
                                  );
                                  return (
                                    <EvaluationDocumentCheckbox
                                      key={column.key}
                                      label={translateTemplateItem(column, t)}
                                      checked={
                                        applicable &&
                                        worksheetDraft.requirements[row.id]?.[
                                          column.key
                                        ] === true
                                      }
                                      notApplicable={!applicable}
                                    />
                                  );
                                })}
                              </EvaluationCompletenessColumn>
                              <EvaluationCompletenessColumn
                                title={t(
                                  "checklists.evaluation.extensionDurationColumn",
                                )}
                              >
                                {extensionDocuments.map((column) => {
                                  const applicable = isRequirementApplicable(
                                    row,
                                    column,
                                  );
                                  return (
                                    <EvaluationDocumentCheckbox
                                      key={column.key}
                                      label={translateTemplateItem(column, t)}
                                      checked={
                                        applicable &&
                                        worksheetDraft.requirements[row.id]?.[
                                          column.key
                                        ] === true
                                      }
                                      notApplicable={!applicable}
                                    />
                                  );
                                })}
                              </EvaluationCompletenessColumn>
                              <EvaluationCompletenessColumn
                                title={t(
                                  "checklists.evaluation.transferOwnership",
                                )}
                              >
                                {giaTransferDocuments.map((document) => {
                                  return (
                                    <EvaluationDocumentCheckbox
                                      key={document.key}
                                      label={t(document.labelKey)}
                                      checked={
                                        worksheetDraft.donation[row.id]?.[
                                          document.key
                                        ] === true
                                      }
                                    />
                                  );
                                })}
                              </EvaluationCompletenessColumn>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            className="text-xs font-semibold"
                            htmlFor={`evaluation-recommendation-${row.id}`}
                          >
                            {t("checklists.evaluation.recommendation")}
                          </label>
                          <Textarea
                            id={`evaluation-recommendation-${row.id}`}
                            value={evaluationForm.recommendation}
                            onChange={(event) =>
                              updateField("recommendation", event.target.value)
                            }
                            disabled={!canManageRequirements || saving}
                            className="min-h-16 resize-y text-sm"
                          />
                        </div>

                        <div className="grid gap-2 md:grid-cols-3">
                          {[
                            [
                              "prepared",
                              t("checklists.evaluation.preparedBy"),
                              "preparedBy",
                              "preparedDesignation",
                            ],
                            [
                              "reviewed",
                              t("checklists.evaluation.reviewedBy"),
                              "reviewedBy",
                              "reviewedDesignation",
                            ],
                            [
                              "endorsed",
                              t("checklists.evaluation.endorsedForApproval"),
                              "endorsedBy",
                              "endorsedDesignation",
                            ],
                          ].map(([id, label, nameKey, designationKey]) => {
                            const editable = id === "prepared";
                            return (
                              <div
                                key={id}
                                className="grid gap-1.5 rounded-md border border-border/60 p-2.5"
                              >
                                <div className="text-xs font-semibold">
                                  {label}
                                </div>
                                {editable ? (
                                  <>
                                    <Input
                                      value={
                                        evaluationForm[
                                          nameKey as keyof GiaRpmoEvaluationForm
                                        ] as string
                                      }
                                      onChange={(event) =>
                                        updateField(
                                          nameKey as keyof Omit<
                                            GiaRpmoEvaluationForm,
                                            "request"
                                          >,
                                          event.target.value,
                                        )
                                      }
                                      disabled={
                                        !canManageRequirements || saving
                                      }
                                      placeholder={t(
                                        "checklists.evaluation.name",
                                      )}
                                      className="h-8 text-xs font-semibold uppercase"
                                    />
                                    <Input
                                      value={
                                        evaluationForm[
                                          designationKey as keyof GiaRpmoEvaluationForm
                                        ] as string
                                      }
                                      onChange={(event) =>
                                        updateField(
                                          designationKey as keyof Omit<
                                            GiaRpmoEvaluationForm,
                                            "request"
                                          >,
                                          event.target.value,
                                        )
                                      }
                                      disabled={
                                        !canManageRequirements || saving
                                      }
                                      placeholder={t(
                                        "checklists.evaluation.designation",
                                      )}
                                      className="h-8 text-xs"
                                    />
                                  </>
                                ) : (
                                  <>
                                    <div className="min-h-8 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1.5 text-xs font-semibold uppercase leading-snug">
                                      {
                                        evaluationForm[
                                          nameKey as keyof GiaRpmoEvaluationForm
                                        ] as string
                                      }
                                    </div>
                                    <div className="min-h-8 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1.5 text-xs leading-snug">
                                      {
                                        evaluationForm[
                                          designationKey as keyof GiaRpmoEvaluationForm
                                        ] as string
                                      }
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 border-t border-border/70 pt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={exportDisabled}
                            onClick={() => void generateEvaluationPdf()}
                          >
                            <Download className="mr-2 h-4 w-4" />
                            {generatingPdf
                              ? t("checklists.generating")
                              : t("checklists.generatePdf")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem
                value="requirements"
                className="overflow-hidden rounded-md border border-border/70 bg-background"
              >
                <AccordionTrigger className="px-3 py-2 text-sm font-semibold hover:bg-muted/30 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-3">
                    <span>{t("checklists.projectRequirements")}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-1.5 py-0 text-[10px]",
                        getCompletionState(requirementsDone, requirementsTotal)
                          .className,
                      )}
                    >
                      {requirementsDone}/{requirementsTotal}
                    </Badge>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="border-t border-border/70 p-3">
                  <Accordion type="multiple" className="grid gap-2">
                    {requirementColumnGroups.map((group) => {
                      const applicableColumns = group.columns.filter((column) =>
                        isRequirementApplicable(row, column),
                      );
                      const done = applicableColumns.filter(
                        (column) =>
                          worksheetDraft.requirements[row.id]?.[column.key] ===
                          true,
                      ).length;

                      return (
                        <AccordionItem
                          key={group.key}
                          value={group.key}
                          className="overflow-hidden rounded-md border border-border/60 bg-background"
                        >
                          <AccordionTrigger className="px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/30 hover:no-underline">
                            <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-3">
                              <span className="truncate">
                                {translateTemplateSection(group, t)}
                              </span>
                              <span className="shrink-0 text-[11px] font-semibold text-foreground">
                                {done}/{applicableColumns.length}
                              </span>
                            </span>
                          </AccordionTrigger>
                          <AccordionContent className="space-y-1.5 border-t border-border/60 p-2.5">
                            {group.columns.map((column) => {
                              const applicable = isRequirementApplicable(
                                row,
                                column,
                              );
                              const checked =
                                applicable &&
                                worksheetDraft.requirements[row.id]?.[
                                  column.key
                                ] === true;
                              return (
                                <label
                                  key={column.key}
                                  className={cn(
                                    "flex min-h-9 items-start gap-2 rounded-md border border-border/60 bg-background px-2.5 py-2 text-xs leading-snug transition-colors hover:bg-muted/30",
                                    checked && "border-primary/30 bg-primary/5",
                                    !applicable &&
                                      "bg-muted/30 text-muted-foreground hover:bg-muted/30",
                                  )}
                                >
                                  <Checkbox
                                    checked={checked}
                                    disabled={
                                      !applicable ||
                                      !canManageRequirements ||
                                      saving
                                    }
                                    onCheckedChange={(value) =>
                                      onToggleRequirement(
                                        row,
                                        column,
                                        value === true,
                                      )
                                    }
                                    className="mt-0.5 h-3.5 w-3.5"
                                  />
                                  <span>
                                    {translateTemplateItem(column, t)}
                                  </span>
                                </label>
                              );
                            })}
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                  <div className="mt-3 space-y-1.5">
                    <label
                      className="text-xs font-semibold text-foreground"
                      htmlFor={`requirements-remarks-${row.id}`}
                    >
                      {t("checklists.requirementsRemarks")}
                    </label>
                    <Textarea
                      id={`requirements-remarks-${row.id}`}
                      value={worksheetDraft.requirementsRemarks[row.id] || ""}
                      onChange={(event) =>
                        onRequirementsRemarksChange(row.id, event.target.value)
                      }
                      disabled={!canManageRequirements || saving}
                      placeholder={t("checklists.requirementsNotesPlaceholder")}
                      className="min-h-24 resize-y text-sm"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem
                value="liquidation"
                className="overflow-hidden rounded-md border border-border/70 bg-background"
              >
                <AccordionTrigger className="px-3 py-2 text-sm font-semibold hover:bg-muted/30 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-3">
                    <span>{t("checklists.liquidationDocuments")}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-1.5 py-0 text-[10px]",
                        getCompletionState(
                          liquidationDone,
                          liquidationFields.length,
                        ).className,
                      )}
                    >
                      {liquidationDone}/{liquidationFields.length}
                    </Badge>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="border-t border-border/70 p-3">
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {liquidationFields.map((field) => (
                      <label
                        key={field.key}
                        className={cn(
                          "flex min-h-9 items-start gap-2 rounded-md border border-border/60 bg-background px-2.5 py-2 text-xs leading-snug transition-colors hover:bg-muted/30",
                          worksheetDraft.liquidation[row.id]?.[field.key] ===
                            true && "border-primary/30 bg-primary/5",
                        )}
                      >
                        <Checkbox
                          checked={
                            worksheetDraft.liquidation[row.id]?.[field.key] ===
                            true
                          }
                          disabled={!canManageLiquidation || saving}
                          onCheckedChange={(value) =>
                            onToggleLiquidation(
                              row.id,
                              field.key,
                              value === true,
                            )
                          }
                          className="mt-0.5 h-3.5 w-3.5"
                        />
                        <span>
                          {t(
                            liquidationFieldLabelKeys[field.key] || field.label,
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <label
                      className="text-xs font-semibold text-foreground"
                      htmlFor={`liquidation-remarks-${row.id}`}
                    >
                      {t("checklists.liquidationRemarks")}
                    </label>
                    <Textarea
                      id={`liquidation-remarks-${row.id}`}
                      value={worksheetDraft.liquidationRemarks[row.id] || ""}
                      onChange={(event) =>
                        onLiquidationRemarksChange(row.id, event.target.value)
                      }
                      disabled={!canManageLiquidation || saving}
                      placeholder={t("checklists.liquidationNotesPlaceholder")}
                      className="min-h-24 resize-y text-sm"
                    />
                  </div>
                  <div className="mt-3 rounded-md border border-border/70 bg-muted/10 p-3">
                    <div className="mb-3 text-xs font-semibold text-foreground">
                      {t("checklists.ackLetterDetails")}
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      <div className="grid gap-1.5">
                        <label
                          className="text-xs font-semibold"
                          htmlFor={`liquidation-letter-date-${row.id}`}
                        >
                          {t("checklists.letterDate")}
                        </label>
                        <Input
                          id={`liquidation-letter-date-${row.id}`}
                          type="date"
                          value={liquidationLetter.date}
                          onChange={(event) =>
                            updateLiquidationLetter("date", event.target.value)
                          }
                          disabled={liquidationExportDisabled}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <label
                          className="text-xs font-semibold"
                          htmlFor={`liquidation-letter-agency-${row.id}`}
                        >
                          {t("checklists.implementingAgency")}
                        </label>
                        <Input
                          id={`liquidation-letter-agency-${row.id}`}
                          value={liquidationLetter.implementingAgency}
                          onChange={(event) =>
                            updateLiquidationLetter(
                              "implementingAgency",
                              event.target.value,
                            )
                          }
                          disabled={liquidationExportDisabled}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <label
                          className="text-xs font-semibold"
                          htmlFor={`liquidation-letter-recipient-${row.id}`}
                        >
                          {t("checklists.recipientName")}
                        </label>
                        <Input
                          id={`liquidation-letter-recipient-${row.id}`}
                          value={liquidationLetter.recipientName}
                          onChange={(event) =>
                            updateLiquidationLetter(
                              "recipientName",
                              event.target.value,
                            )
                          }
                          disabled={liquidationExportDisabled}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <label
                          className="text-xs font-semibold"
                          htmlFor={`liquidation-letter-title-${row.id}`}
                        >
                          {t("checklists.recipientTitle")}
                        </label>
                        <Input
                          id={`liquidation-letter-title-${row.id}`}
                          value={liquidationLetter.recipientTitle}
                          onChange={(event) =>
                            updateLiquidationLetter(
                              "recipientTitle",
                              event.target.value,
                            )
                          }
                          disabled={liquidationExportDisabled}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="grid gap-1.5 md:col-span-2">
                        <label
                          className="text-xs font-semibold"
                          htmlFor={`liquidation-letter-address-${row.id}`}
                        >
                          {t("checklists.recipientAddress")}
                        </label>
                        <Textarea
                          id={`liquidation-letter-address-${row.id}`}
                          value={liquidationLetter.recipientAddress}
                          onChange={(event) =>
                            updateLiquidationLetter(
                              "recipientAddress",
                              event.target.value,
                            )
                          }
                          disabled={liquidationExportDisabled}
                          placeholder={t("checklists.officeAddressPlaceholder")}
                          className="min-h-16 resize-y text-xs"
                        />
                      </div>
                      <label className="flex items-center gap-2 rounded-md border border-border/60 bg-background px-2.5 py-2 text-xs md:col-span-2">
                        <Checkbox
                          checked={liquidationLetter.includeComment}
                          onCheckedChange={(value) =>
                            updateLiquidationLetter(
                              "includeComment",
                              value === true,
                            )
                          }
                          disabled={liquidationExportDisabled}
                          className="h-3.5 w-3.5"
                        />
                        <span className="font-semibold">
                          {t("checklists.includeComments")}
                        </span>
                      </label>
                      {liquidationLetter.includeComment && (
                        <div className="grid gap-1.5 md:col-span-2">
                          <label
                            className="text-xs font-semibold"
                            htmlFor={`liquidation-letter-comment-${row.id}`}
                          >
                            {t("checklists.commentsRemarks")}
                          </label>
                          <Textarea
                            id={`liquidation-letter-comment-${row.id}`}
                            value={liquidationLetter.comment}
                            onChange={(event) =>
                              updateLiquidationLetter(
                                "comment",
                                event.target.value,
                              )
                            }
                            disabled={liquidationExportDisabled}
                            placeholder={t("checklists.commentPlaceholder")}
                            className="min-h-20 resize-y text-xs"
                          />
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => void generateLiquidationPdf()}
                        disabled={liquidationExportDisabled}
                      >
                        <FileText className="mr-2 h-3.5 w-3.5" />
                        {generatingLiquidationPdf
                          ? t("checklists.generating")
                          : t("checklists.generateAckLetter")}
                      </Button>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem
                value="donation"
                className="overflow-hidden rounded-md border border-border/70 bg-background"
              >
                <AccordionTrigger className="px-3 py-2 text-sm font-semibold hover:bg-muted/30 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-3">
                    <span>{t("checklists.donationDocuments")}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-1.5 py-0 text-[10px]",
                        getCompletionState(donationDone, donationFields.length)
                          .className,
                      )}
                    >
                      {donationDone}/{donationFields.length}
                    </Badge>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="border-t border-border/70 p-3">
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {donationFields.map((field) => (
                      <label
                        key={field.key}
                        className={cn(
                          "flex min-h-9 items-start gap-2 rounded-md border border-border/60 bg-background px-2.5 py-2 text-xs leading-snug transition-colors hover:bg-muted/30",
                          worksheetDraft.donation[row.id]?.[field.key] ===
                            true && "border-primary/30 bg-primary/5",
                        )}
                      >
                        <Checkbox
                          checked={
                            worksheetDraft.donation[row.id]?.[field.key] ===
                            true
                          }
                          disabled={!canManageDonation || saving}
                          onCheckedChange={(value) =>
                            onToggleDonation(row.id, field.key, value === true)
                          }
                          className="mt-0.5 h-3.5 w-3.5"
                        />
                        <span>{t(field.labelKey)}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <label
                      className="text-xs font-semibold text-foreground"
                      htmlFor={`donation-remarks-${row.id}`}
                    >
                      {t("checklists.donationRemarks")}
                    </label>
                    <Textarea
                      id={`donation-remarks-${row.id}`}
                      value={worksheetDraft.donationRemarks[row.id] || ""}
                      onChange={(event) =>
                        onDonationRemarksChange(row.id, event.target.value)
                      }
                      disabled={!canManageDonation || saving}
                      placeholder={t("checklists.donationNotesPlaceholder")}
                      className="min-h-24 resize-y text-sm"
                    />
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>

        <DialogFooter className="border-t bg-background px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onReset(row.id)}
            disabled={!hasDirty || saving}
          >
            {t("checklists.reset")}
          </Button>
          <Button
            type="button"
            onClick={() => void onSave(row)}
            disabled={!hasDirty || saving}
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? t("checklists.saving") : t("checklists.saveChecklist")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ChecklistWorkspaceClient({
  rows,
  initialPagination,
  initialAvailableYears,
  projectRequirementSections,
  giaEvaluationSignatories,
}: ChecklistWorkspaceClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const { can } = usePermissions();
  const activeProjectRequirementSections =
    projectRequirementSections.length > 0
      ? projectRequirementSections
      : defaultProjectRequirementSections;
  const requirementColumnGroups = useMemo(
    () => createRequirementColumnGroups(activeProjectRequirementSections),
    [activeProjectRequirementSections],
  );
  const serverDriven = Boolean(initialPagination);
  const didMountRef = useRef(false);
  const [workspaceRows, setWorkspaceRows] = useState(rows);
  const [availableYearsFromServer, setAvailableYearsFromServer] = useState(
    initialAvailableYears ?? [],
  );
  const [serverPagination, setServerPagination] = useState(
    initialPagination ?? {
      page: 1,
      pageSize: 10,
      total: rows.length,
      totalPages: Math.max(1, Math.ceil(rows.length / 10)),
    },
  );
  const [loadingRows, setLoadingRows] = useState(false);
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [provinceFilter, setProvinceFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [requirementsFilter, setRequirementsFilter] = useState("all");
  const [liquidationFilter, setLiquidationFilter] = useState("all");
  const [donationFilter, setDonationFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("cestCode");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [visibleCols, setVisibleCols] = useState({
    cestCode: true,
    title: true,
    province: true,
    year: true,
    type: true,
    amount: true,
    requirements: true,
    liquidation: true,
    donation: true,
    remarks: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<ChecklistDeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [worksheetDraft, setWorksheetDraft] = useState<WorksheetDraft>(() =>
    createWorksheetDraft(
      workspaceRows,
      activeProjectRequirementSections,
      giaEvaluationSignatories,
    ),
  );
  const [dirty, setDirty] = useState<DirtyState>(() => emptyDirtyState());

  const canManageRequirements = can(Permissions.CHECKLIST_DOC_MANAGE);
  const canDeleteRequirements = can(Permissions.CHECKLIST_DOC_DELETE);
  const canManageLiquidation = can(Permissions.CHECKLIST_DOC_MANAGE);
  const canGenerateLiquidationPdf = can(Permissions.CHECKLIST_DOC_VIEW);
  const canDeleteLiquidation = can(Permissions.CHECKLIST_DOC_DELETE);
  const canManageDonation = can(Permissions.DONATION_MANAGE);
  const canDeleteDonation = can(Permissions.DONATION_DELETE);

  useEffect(() => {
    setWorkspaceRows(rows);
    setAvailableYearsFromServer(initialAvailableYears ?? []);
    if (initialPagination) {
      setServerPagination(initialPagination);
      setCurrentPage(initialPagination.page);
      setPageSize(initialPagination.pageSize);
    }
  }, [initialAvailableYears, initialPagination, rows]);

  const loadWorkspaceRows = useCallback(async () => {
    if (!serverDriven) return;

    setLoadingRows(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        pageSize: String(pageSize),
        sortKey,
        sortDirection,
      });
      if (search.trim()) params.set("search", search.trim());
      if (provinceFilter !== "all") params.set("province", provinceFilter);
      if (yearFilter !== "all") params.set("year", yearFilter);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (requirementsFilter !== "all")
        params.set("requirements", requirementsFilter);
      if (liquidationFilter !== "all")
        params.set("liquidation", liquidationFilter);
      if (donationFilter !== "all") params.set("donation", donationFilter);

      const response = await fetch(
        `/api/checklists/workspace?${params.toString()}`,
        {
          cache: "no-store",
        },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Unable to load checklist records");
      }

      const data = await response.json();
      setWorkspaceRows(Array.isArray(data.rows) ? data.rows : []);
      if (data.pagination) setServerPagination(data.pagination);
      if (Array.isArray(data.availableYears))
        setAvailableYearsFromServer(data.availableYears);
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("checklists.loadFailed"),
        variant: "destructive",
      });
    } finally {
      setLoadingRows(false);
    }
  }, [
    currentPage,
    donationFilter,
    liquidationFilter,
    pageSize,
    provinceFilter,
    requirementsFilter,
    search,
    serverDriven,
    sortDirection,
    sortKey,
    toast,
    typeFilter,
    yearFilter,
  ]);

  useEffect(() => {
    if (!serverDriven) return;
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    void loadWorkspaceRows();
  }, [loadWorkspaceRows, serverDriven]);

  useEffect(() => {
    setWorksheetDraft(
      createWorksheetDraft(
        workspaceRows,
        activeProjectRequirementSections,
        giaEvaluationSignatories,
      ),
    );
    setDirty(emptyDirtyState());
  }, [
    activeProjectRequirementSections,
    giaEvaluationSignatories,
    workspaceRows,
  ]);

  const rowById = useMemo(
    () => new Map(workspaceRows.map((row) => [row.id, row])),
    [workspaceRows],
  );

  const availableYears = useMemo(
    () =>
      (serverDriven && availableYearsFromServer.length > 0
        ? availableYearsFromServer
        : Array.from(
            new Set(
              workspaceRows.map((row) => row.year).filter(Boolean) as number[],
            ),
          )
      ).sort((a, b) => b - a),
    [availableYearsFromServer, serverDriven, workspaceRows],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = workspaceRows.filter((row) => {
      const projectType = getProjectType(row);
      if (provinceFilter !== "all" && row.province !== provinceFilter)
        return false;
      if (yearFilter !== "all" && String(row.year || "") !== yearFilter)
        return false;
      if (typeFilter !== "all" && projectType.code !== typeFilter) return false;
      if (requirementsFilter !== "all") {
        const done = getDraftRequirementsDone(
          row,
          worksheetDraft,
          activeProjectRequirementSections,
        );
        const total = getRequirementsTotal(
          row,
          activeProjectRequirementSections,
        );
        if (requirementsFilter === "complete" && done !== total) return false;
        if (requirementsFilter === "partial" && (done === 0 || done === total))
          return false;
        if (requirementsFilter === "none" && done !== 0) return false;
      }
      if (liquidationFilter !== "all") {
        const done = getDraftLiquidationDone(row, worksheetDraft);
        if (
          liquidationFilter === "complete" &&
          done !== liquidationFields.length
        )
          return false;
        if (
          liquidationFilter === "partial" &&
          (done === 0 || done === liquidationFields.length)
        )
          return false;
        if (liquidationFilter === "none" && done !== 0) return false;
      }
      if (donationFilter !== "all") {
        const done = getDraftDonationDone(row, worksheetDraft);
        if (donationFilter === "complete" && done !== donationFields.length)
          return false;
        if (
          donationFilter === "partial" &&
          (done === 0 || done === donationFields.length)
        )
          return false;
        if (donationFilter === "none" && done !== 0) return false;
      }
      if (!query) return true;
      return [
        row.cestCode,
        row.title,
        row.fundSource,
        row.province,
        row.year ? String(row.year) : "",
        row.internallyManaged,
        projectType.label,
        projectType.code,
        row.projectRequirementChecklist?.remarks,
        row.liquidationDocChecklist?.remarks,
        row.donationRegistry?.remarks,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });

    return [...filtered].sort((a, b) => {
      let result = 0;
      switch (sortKey) {
        case "cestCode":
          result = compareText(a.cestCode, b.cestCode);
          break;
        case "title":
          result = compareText(a.title, b.title);
          break;
        case "province":
          result = compareText(
            provinceLabels[a.province] || a.province,
            provinceLabels[b.province] || b.province,
          );
          break;
        case "year":
          result = getRowYear(a) - getRowYear(b);
          break;
        case "type":
          result = compareText(
            getProjectType(a).label,
            getProjectType(b).label,
          );
          break;
        case "amount":
          result = getRowAmount(a) - getRowAmount(b);
          break;
      }
      return sortDirection === "asc" ? result : -result;
    });
  }, [
    activeProjectRequirementSections,
    donationFilter,
    liquidationFilter,
    provinceFilter,
    requirementsFilter,
    search,
    sortDirection,
    sortKey,
    typeFilter,
    workspaceRows,
    worksheetDraft,
    yearFilter,
  ]);

  const hasActiveFilters =
    provinceFilter !== "all" ||
    yearFilter !== "all" ||
    typeFilter !== "all" ||
    requirementsFilter !== "all" ||
    liquidationFilter !== "all" ||
    donationFilter !== "all";

  const summary = useMemo(() => {
    const requirementsComplete = workspaceRows.filter(
      (row) =>
        getDraftRequirementsDone(
          row,
          worksheetDraft,
          activeProjectRequirementSections,
        ) === getRequirementsTotal(row, activeProjectRequirementSections),
    ).length;
    const liquidationComplete = workspaceRows.filter(
      (row) =>
        getDraftLiquidationDone(row, worksheetDraft) ===
        liquidationFields.length,
    ).length;
    const donationComplete = workspaceRows.filter(
      (row) =>
        getDraftDonationDone(row, worksheetDraft) === donationFields.length,
    ).length;
    const needsAttention = workspaceRows.filter((row) => {
      const requirementsDone = getDraftRequirementsDone(
        row,
        worksheetDraft,
        activeProjectRequirementSections,
      );
      const requirementsTotal = getRequirementsTotal(
        row,
        activeProjectRequirementSections,
      );
      const liquidationDone = getDraftLiquidationDone(row, worksheetDraft);
      const donationDone = getDraftDonationDone(row, worksheetDraft);
      return (
        requirementsDone < requirementsTotal ||
        liquidationDone < liquidationFields.length ||
        (donationDone > 0 && donationDone < donationFields.length)
      );
    }).length;

    return {
      total: serverDriven ? serverPagination.total : workspaceRows.length,
      requirementsComplete,
      liquidationComplete,
      donationComplete,
      needsAttention,
    };
  }, [
    activeProjectRequirementSections,
    serverDriven,
    serverPagination.total,
    workspaceRows,
    worksheetDraft,
  ]);

  const totalPages = serverDriven
    ? serverPagination.totalPages
    : Math.ceil(filteredRows.length / pageSize);
  const activePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const paginatedRows = useMemo(() => {
    if (serverDriven) return filteredRows;
    const start = (activePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [activePage, filteredRows, pageSize, serverDriven]);

  const visibleProjectColumnCount = [
    visibleCols.cestCode,
    visibleCols.title,
    visibleCols.province,
    visibleCols.year,
    visibleCols.type,
    visibleCols.amount,
  ].filter(Boolean).length;
  const visibleRequirementColumnCount = visibleCols.requirements ? 1 : 0;
  const visibleLiquidationColumnCount = visibleCols.liquidation ? 1 : 0;
  const visibleDonationColumnCount = visibleCols.donation ? 1 : 0;
  const colSpan =
    visibleProjectColumnCount +
    visibleRequirementColumnCount +
    visibleLiquidationColumnCount +
    visibleDonationColumnCount +
    (visibleCols.remarks ? 1 : 0) +
    1;

  const markDirty = (group: DirtyGroup, rowId: string) => {
    setDirty((current) => {
      const nextGroup = new Set(current[group]);
      nextGroup.add(rowId);
      return { ...current, [group]: nextGroup };
    });
  };

  const toggleRequirement = (
    row: ChecklistWorkspaceRow,
    column: RequirementColumn,
    checked: boolean,
  ) => {
    if (!isRequirementApplicable(row, column)) return;
    setWorksheetDraft((current) => {
      const nextRequirements = {
        ...(current.requirements[row.id] || {}),
        [column.key]: checked,
      };

      return {
        ...current,
        requirements: {
          ...current.requirements,
          [row.id]: nextRequirements,
        },
      };
    });
    markDirty("requirements", row.id);
  };

  const updateRequirementsRemarks = (rowId: string, value: string) => {
    setWorksheetDraft((current) => ({
      ...current,
      requirementsRemarks: {
        ...current.requirementsRemarks,
        [rowId]: value,
      },
    }));
    markDirty("requirements", rowId);
  };

  const updateEvaluationForm = (
    rowId: string,
    value: GiaRpmoEvaluationForm,
  ) => {
    setWorksheetDraft((current) => ({
      ...current,
      evaluationForms: {
        ...current.evaluationForms,
        [rowId]: value,
      },
    }));
    markDirty("evaluation", rowId);
  };

  const toggleLiquidation = (
    rowId: string,
    key: LiquidationBooleanKey,
    checked: boolean,
  ) => {
    setWorksheetDraft((current) => ({
      ...current,
      liquidation: {
        ...current.liquidation,
        [rowId]: {
          ...current.liquidation[rowId],
          [key]: checked,
        },
      },
    }));
    markDirty("liquidation", rowId);
  };

  const updateLiquidationRemarks = (rowId: string, value: string) => {
    setWorksheetDraft((current) => ({
      ...current,
      liquidationRemarks: {
        ...current.liquidationRemarks,
        [rowId]: value,
      },
    }));
    markDirty("liquidation", rowId);
  };

  const toggleDonation = (
    rowId: string,
    key: DonationRequirementKey,
    checked: boolean,
  ) => {
    setWorksheetDraft((current) => ({
      ...current,
      donation: {
        ...current.donation,
        [rowId]: {
          ...current.donation[rowId],
          [key]: checked,
        },
      },
    }));
    markDirty("donation", rowId);
  };

  const updateDonationRemarks = (rowId: string, value: string) => {
    setWorksheetDraft((current) => ({
      ...current,
      donationRemarks: {
        ...current.donationRemarks,
        [rowId]: value,
      },
    }));
    markDirty("donation", rowId);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const toggleCol = (col: string) => {
    setVisibleCols((prev) => ({
      ...prev,
      [col]: !prev[col as keyof typeof visibleCols],
    }));
  };

  const handleSort = (key: SortKey) => {
    setCurrentPage(1);
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "cestCode" ? "desc" : "asc");
  };

  const clearFilters = () => {
    setProvinceFilter("all");
    setYearFilter("all");
    setTypeFilter("all");
    setRequirementsFilter("all");
    setLiquidationFilter("all");
    setDonationFilter("all");
    setCurrentPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setCurrentPage(1);
  };

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams({ format: "xlsx" });
    if (search.trim()) params.set("search", search.trim());
    if (provinceFilter !== "all") params.set("province", provinceFilter);
    if (yearFilter !== "all") params.set("year", yearFilter);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (requirementsFilter !== "all")
      params.set("requirements", requirementsFilter);
    if (liquidationFilter !== "all")
      params.set("liquidation", liquidationFilter);
    if (donationFilter !== "all") params.set("donation", donationFilter);
    return `/api/export/checklists?${params.toString()}`;
  }, [
    donationFilter,
    liquidationFilter,
    provinceFilter,
    requirementsFilter,
    search,
    typeFilter,
    yearFilter,
  ]);

  const handleImport = async (file: File) => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/checklists/import", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t("checklists.importFailed"));
      }

      const result = await response.json();
      toast({
        title: t("checklists.importCompleted"),
        description: t("checklists.importSummary", {
          count: result.imported,
          errors: result.errors?.length || 0,
        }),
      });
      router.refresh();
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("checklists.importFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveJson = async (
    url: string,
    method: "POST" | "PATCH",
    payload: Record<string, unknown>,
  ) => {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Failed to save ${url}`);
    }
  };

  const saveRowChanges = async (row: ChecklistWorkspaceRow) => {
    const hasRowChanges =
      dirty.requirements.has(row.id) ||
      dirty.evaluation.has(row.id) ||
      dirty.liquidation.has(row.id) ||
      dirty.donation.has(row.id);
    if (!hasRowChanges) return true;

    setSaving(true);
    try {
      if (dirty.requirements.has(row.id) || dirty.evaluation.has(row.id)) {
        const applicableKeys = new Set(
          getApplicableRequirementKeys(row, activeProjectRequirementSections),
        );
        await saveJson(
          "/api/requirements-checklist",
          row.projectRequirementChecklist?.id ? "PATCH" : "POST",
          {
            ...(row.projectRequirementChecklist?.id
              ? { id: row.projectRequirementChecklist.id }
              : {}),
            projectId: row.id,
            entries: Object.fromEntries(
              Object.entries(worksheetDraft.requirements[row.id] || {}).filter(
                ([key]) => applicableKeys.has(key),
              ),
            ),
            remarks: worksheetDraft.requirementsRemarks[row.id] || "",
            evaluationForm:
              worksheetDraft.evaluationForms[row.id] ||
              applyGiaRpmoEvaluationSignatories(
                createDefaultGiaRpmoEvaluationForm(row),
                giaEvaluationSignatories,
              ),
          },
        );
      }

      if (dirty.liquidation.has(row.id)) {
        const values =
          worksheetDraft.liquidation[row.id] ||
          ({} as Record<LiquidationBooleanKey, boolean>);
        const completed = liquidationFields.every((field) => values[field.key]);
        await saveJson(
          "/api/doc-checklist",
          row.liquidationDocChecklist?.id ? "PATCH" : "POST",
          {
            ...(row.liquidationDocChecklist?.id
              ? { id: row.liquidationDocChecklist.id }
              : {}),
            projectId: row.id,
            allowUpsert: true,
            ...Object.fromEntries(
              liquidationFields.map((field) => [
                field.key,
                values[field.key] === true,
              ]),
            ),
            status: completed ? "COMPLETE" : "PENDING",
            remarks: worksheetDraft.liquidationRemarks[row.id] || "",
            forDonation: row.liquidationDocChecklist?.forDonation || "",
          },
        );
      }

      if (dirty.donation.has(row.id)) {
        const values =
          worksheetDraft.donation[row.id] ||
          ({} as Record<DonationRequirementKey, boolean>);
        await saveJson(
          "/api/donation",
          row.donationRegistry?.id ? "PATCH" : "POST",
          {
            ...(row.donationRegistry?.id
              ? { id: row.donationRegistry.id }
              : {}),
            projectId: row.id,
            ...Object.fromEntries(
              donationFields.map((field) => [
                field.key,
                values[field.key] ? "SUBMITTED" : "NOT_SUBMITTED",
              ]),
            ),
            remarks: worksheetDraft.donationRemarks[row.id] || "",
          },
        );
      }

      toast({ title: t("checklists.saveSuccess", { code: row.cestCode }) });
      setDirty((current) => ({
        requirements: new Set(
          [...current.requirements].filter((rowId) => rowId !== row.id),
        ),
        evaluation: new Set(
          [...current.evaluation].filter((rowId) => rowId !== row.id),
        ),
        liquidation: new Set(
          [...current.liquidation].filter((rowId) => rowId !== row.id),
        ),
        donation: new Set(
          [...current.donation].filter((rowId) => rowId !== row.id),
        ),
      }));
      router.refresh();
      return true;
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("checklists.saveFailed"),
        variant: "destructive",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const resetRowChanges = (rowId: string) => {
    const row = rowById.get(rowId);
    if (!row) return;
    setWorksheetDraft((current) => ({
      requirements: {
        ...current.requirements,
        [rowId]: parseRequirementEntries(
          row.projectRequirementChecklist?.entries,
          activeProjectRequirementSections,
        ),
      },
      requirementsRemarks: {
        ...current.requirementsRemarks,
        [rowId]: row.projectRequirementChecklist?.remarks || "",
      },
      evaluationForms: {
        ...current.evaluationForms,
        [rowId]: applyGiaRpmoEvaluationSignatories(
          row.projectRequirementChecklist?.evaluationForm ||
            createDefaultGiaRpmoEvaluationForm(row),
          giaEvaluationSignatories,
        ),
      },
      liquidation: {
        ...current.liquidation,
        [rowId]: Object.fromEntries(
          liquidationFields.map((field) => [
            field.key,
            Boolean(row.liquidationDocChecklist?.[field.key]),
          ]),
        ) as Record<LiquidationBooleanKey, boolean>,
      },
      liquidationRemarks: {
        ...current.liquidationRemarks,
        [rowId]: row.liquidationDocChecklist?.remarks || "",
      },
      donation: {
        ...current.donation,
        [rowId]: Object.fromEntries(
          donationFields.map((field) => [
            field.key,
            row.donationRegistry?.[field.key] === "SUBMITTED",
          ]),
        ) as Record<DonationRequirementKey, boolean>,
      },
      donationRemarks: {
        ...current.donationRemarks,
        [rowId]: row.donationRegistry?.remarks || "",
      },
    }));
    setDirty((current) => ({
      requirements: new Set(
        [...current.requirements].filter((id) => id !== rowId),
      ),
      evaluation: new Set([...current.evaluation].filter((id) => id !== rowId)),
      liquidation: new Set(
        [...current.liquidation].filter((id) => id !== rowId),
      ),
      donation: new Set([...current.donation].filter((id) => id !== rowId)),
    }));
  };

  const deleteChecklist = async () => {
    if (!deleteTarget || deleteTarget.options.length === 0) return;

    setDeleting(true);
    try {
      const endpoint = {
        requirements: "/api/requirements-checklist",
        liquidation: "/api/doc-checklist",
        donation: "/api/donation",
      };
      const ids = {
        requirements: deleteTarget.row.projectRequirementChecklist?.id,
        liquidation: deleteTarget.row.liquidationDocChecklist?.id,
        donation: deleteTarget.row.donationRegistry?.id,
      };

      for (const option of deleteTarget.options) {
        const id = ids[option.type];
        if (!id) continue;

        const response = await fetch(
          `${endpoint[option.type]}?id=${encodeURIComponent(id)}`,
          { method: "DELETE" },
        );
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(
            data.error ||
              `Failed to delete ${option.label.toLowerCase()} checklist`,
          );
        }
      }

      toast({
        title: t("checklists.deleted"),
        description: t("checklists.deletedDescription", {
          code: deleteTarget.row.cestCode,
        }),
      });
      setDirty((current) => ({
        requirements: new Set(
          [...current.requirements].filter(
            (rowId) => rowId !== deleteTarget.row.id,
          ),
        ),
        evaluation: new Set(
          [...current.evaluation].filter(
            (rowId) => rowId !== deleteTarget.row.id,
          ),
        ),
        liquidation: new Set(
          [...current.liquidation].filter(
            (rowId) => rowId !== deleteTarget.row.id,
          ),
        ),
        donation: new Set(
          [...current.donation].filter(
            (rowId) => rowId !== deleteTarget.row.id,
          ),
        ),
      }));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("checklists.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const SortIcon = ({ field }: { field: SortKey }) => {
    if (sortKey !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return sortDirection === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const SortableHead = ({
    field,
    children,
    className,
    rowSpan,
  }: {
    field: SortKey;
    children: ReactNode;
    className?: string;
    rowSpan?: number;
  }) => (
    <TableHead
      rowSpan={rowSpan}
      className={cn("cursor-pointer select-none whitespace-nowrap", className)}
      onClick={() => handleSort(field)}
      aria-sort={
        sortKey === field
          ? sortDirection === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <span
        className={cn(
          "inline-flex items-center",
          className?.includes("text-right") && "justify-end w-full",
        )}
      >
        {children}
        <SortIcon field={field} />
      </span>
    </TableHead>
  );

  const kpiCards = [
    {
      title: t("checklists.records"),
      value: summary.total,
      icon: ClipboardCheck,
      ...KPI_COLORS.total,
    },
    {
      title: t("checklists.requirements"),
      value: summary.requirementsComplete,
      icon: ClipboardCheck,
      ...KPI_COLORS.blue,
    },
    {
      title: t("checklists.liquidation"),
      value: summary.liquidationComplete,
      icon: FileCheck2,
      ...KPI_COLORS.warning,
    },
    {
      title: t("checklists.donation"),
      value: summary.donationComplete,
      icon: HandHeart,
      ...KPI_COLORS.green,
    },
    {
      title: t("checklists.needsAttention"),
      value: summary.needsAttention,
      icon: CircleAlert,
      ...KPI_COLORS.error,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("checklists.title"),
        description: t("checklists.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild size="sm" className="h-9">
              <a href={exportUrl} download>
                <Download className="mr-2 h-4 w-4" />
                {t("checklists.exportExcel")}
              </a>
            </Button>
            {(canManageRequirements ||
              canManageLiquidation ||
              canManageDonation) && (
              <SpreadsheetImportDialog
                buttonClassName="h-9"
                buttonLabel={t("checklists.importSpreadsheet")}
                buttonSize="sm"
                title={t("checklists.importTitle")}
                description={t("checklists.importDescription")}
                importLabel={t("checklists.importLabel")}
                onImport={handleImport}
                disabled={saving}
                templateUrl="/import-templates/funding-checklist.csv"
              />
            )}
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      kpiCards={kpiCards}
    >
      <DataTableFilters
        search={search}
        onSearchChange={handleSearchChange}
        onSearch={handleSearchChange}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters((value) => !value)}
        searchPlaceholder={t("checklists.searchPlaceholder")}
        visibleColumns={visibleCols}
        onToggleColumn={toggleCol}
        columnLabels={{
          cestCode: t("projects.cestCode"),
          title: t("checklists.projectTitle"),
          province: t("projects.province"),
          year: t("projects.year"),
          type: t("checklists.typeOfProjects"),
          amount: t("liquidation.amount"),
          requirements: t("checklists.requirements"),
          liquidation: t("checklists.liquidation"),
          donation: t("checklists.donation"),
          remarks: t("liquidation.remarks"),
        }}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        filterContent={
          <>
            <FilterField label={t("projects.province")}>
              <Select
                value={provinceFilter}
                onValueChange={(value) => {
                  setProvinceFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("dashboard.filters.filterByProvince")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dashboard.filters.allProvinces")}
                  </SelectItem>
                  {provinces.map((province) => (
                    <SelectItem key={province} value={province}>
                      {provinceLabels[province]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.year")}>
              <Select
                value={yearFilter}
                onValueChange={(value) => {
                  setYearFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("dashboard.filters.filterByYear")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("dashboard.filters.allYears")}
                  </SelectItem>
                  {availableYears.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("checklists.typeOfProjects")}>
              <Select
                value={typeFilter}
                onValueChange={(value) => {
                  setTypeFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("checklists.filterByType")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("checklists.allTypes")}
                  </SelectItem>
                  {projectTypeCategories.map((type) => (
                    <SelectItem key={type.code} value={type.code}>
                      {type.code}.{" "}
                      {translateProjectType(type.code, type.label, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("checklists.requirements")}>
              <Select
                value={requirementsFilter}
                onValueChange={(value) => {
                  setRequirementsFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("checklists.filterByCompletion")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("checklists.all")}</SelectItem>
                  <SelectItem value="complete">
                    {t("checklists.complete")}
                  </SelectItem>
                  <SelectItem value="partial">
                    {t("checklists.partial")}
                  </SelectItem>
                  <SelectItem value="none">
                    {t("checklists.noSubmissions")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("checklists.liquidation")}>
              <Select
                value={liquidationFilter}
                onValueChange={(value) => {
                  setLiquidationFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("checklists.filterByCompletion")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("checklists.all")}</SelectItem>
                  <SelectItem value="complete">
                    {t("checklists.complete")}
                  </SelectItem>
                  <SelectItem value="partial">
                    {t("checklists.partial")}
                  </SelectItem>
                  <SelectItem value="none">
                    {t("checklists.noSubmissions")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("checklists.donation")}>
              <Select
                value={donationFilter}
                onValueChange={(value) => {
                  setDonationFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("checklists.filterByCompletion")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("checklists.all")}</SelectItem>
                  <SelectItem value="complete">
                    {t("checklists.complete")}
                  </SelectItem>
                  <SelectItem value="partial">
                    {t("checklists.partial")}
                  </SelectItem>
                  <SelectItem value="none">
                    {t("checklists.noSubmissions")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
          </>
        }
      />

      <DataTableCard>
        <div
          className={cn("w-full overflow-x-auto", loadingRows && "opacity-60")}
        >
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_td]:py-2 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                {visibleCols.cestCode && (
                  <SortableHead field="cestCode">
                    {t("projects.cestCode")}
                  </SortableHead>
                )}
                {visibleCols.title && (
                  <SortableHead field="title">
                    {t("checklists.projectTitle")}
                  </SortableHead>
                )}
                {visibleCols.province && (
                  <SortableHead field="province">
                    {t("projects.province")}
                  </SortableHead>
                )}
                {visibleCols.type && (
                  <SortableHead field="type">
                    {t("checklists.typeOfProjects")}
                  </SortableHead>
                )}
                {visibleCols.amount && (
                  <SortableHead field="amount" className="text-right">
                    {t("liquidation.amount")}
                  </SortableHead>
                )}
                {visibleCols.year && (
                  <SortableHead field="year">{t("projects.year")}</SortableHead>
                )}
                {visibleCols.requirements && (
                  <TableHead className="text-center whitespace-nowrap">
                    {t("checklists.requirements")}
                  </TableHead>
                )}
                {visibleCols.liquidation && (
                  <TableHead className="text-center whitespace-nowrap">
                    {t("checklists.liquidation")}
                  </TableHead>
                )}
                {visibleCols.donation && (
                  <TableHead className="text-center whitespace-nowrap">
                    {t("checklists.donation")}
                  </TableHead>
                )}
                {visibleCols.remarks && (
                  <TableHead className="text-center whitespace-nowrap">
                    {t("liquidation.remarks")}
                  </TableHead>
                )}
                <TableHead className="text-center whitespace-nowrap">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.length === 0 && (
                <TableEmptyState
                  colSpan={colSpan}
                  title={t("checklists.noRecords")}
                  description={t("checklists.emptyDescription")}
                />
              )}
              {paginatedRows.map((row) => (
                <TableRow key={row.id}>
                  {visibleCols.cestCode && (
                    <TableCell className="font-medium whitespace-nowrap">
                      {row.cestCode}
                    </TableCell>
                  )}
                  {visibleCols.title && (
                    <TableCell className="max-w-[220px] sm:max-w-[280px] truncate">
                      {row.title}
                    </TableCell>
                  )}
                  {visibleCols.province && (
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className="bg-background font-medium"
                      >
                        {provinceLabels[row.province] || row.province}
                      </Badge>
                    </TableCell>
                  )}
                  {visibleCols.type && (
                    <TableCell className="max-w-[180px] sm:max-w-[220px]">
                      <TypeBadge row={row} />
                    </TableCell>
                  )}
                  {visibleCols.amount && (
                    <TableCell className="text-right font-medium whitespace-nowrap">
                      {formatAmount(row.dostFunding)}
                    </TableCell>
                  )}
                  {visibleCols.year && (
                    <TableCell className="text-center">
                      {row.year || "N/A"}
                    </TableCell>
                  )}
                  {visibleCols.requirements && (
                    <TableCell className="h-12 w-32">
                      <ChecklistSummaryCell
                        done={getDraftRequirementsDone(
                          row,
                          worksheetDraft,
                          activeProjectRequirementSections,
                        )}
                        total={getRequirementsTotal(
                          row,
                          activeProjectRequirementSections,
                        )}
                        tone="requirements"
                        dirty={dirty.requirements.has(row.id)}
                      />
                    </TableCell>
                  )}
                  {visibleCols.liquidation && (
                    <TableCell className="h-12 w-32">
                      <ChecklistSummaryCell
                        done={getDraftLiquidationDone(row, worksheetDraft)}
                        total={liquidationFields.length}
                        tone="liquidation"
                        dirty={dirty.liquidation.has(row.id)}
                      />
                    </TableCell>
                  )}
                  {visibleCols.donation && (
                    <TableCell className="h-12 w-32">
                      <ChecklistSummaryCell
                        done={getDraftDonationDone(row, worksheetDraft)}
                        total={donationFields.length}
                        tone="donation"
                        dirty={dirty.donation.has(row.id)}
                      />
                    </TableCell>
                  )}
                  {visibleCols.remarks && (
                    <TableCell className="max-w-56 text-xs text-muted-foreground">
                      <div className="line-clamp-2">
                        {worksheetDraft.requirementsRemarks[row.id] ||
                          worksheetDraft.liquidationRemarks[row.id] ||
                          worksheetDraft.donationRemarks[row.id] ||
                          "-"}
                      </div>
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    <div className="flex justify-center gap-0.5">
                      <RowChecklistDialog
                        row={row}
                        worksheetDraft={worksheetDraft}
                        projectRequirementSections={
                          activeProjectRequirementSections
                        }
                        requirementColumnGroups={requirementColumnGroups}
                        giaEvaluationSignatories={giaEvaluationSignatories}
                        dirty={dirty}
                        saving={saving}
                        canManageRequirements={canManageRequirements}
                        canManageLiquidation={canManageLiquidation}
                        canManageDonation={canManageDonation}
                        canGenerateLiquidationPdf={canGenerateLiquidationPdf}
                        onToggleRequirement={toggleRequirement}
                        onRequirementsRemarksChange={updateRequirementsRemarks}
                        onEvaluationFormChange={updateEvaluationForm}
                        onToggleLiquidation={toggleLiquidation}
                        onLiquidationRemarksChange={updateLiquidationRemarks}
                        onToggleDonation={toggleDonation}
                        onDonationRemarksChange={updateDonationRemarks}
                        onSave={saveRowChanges}
                        onReset={resetRowChanges}
                      />
                      <DeleteChecklistAction
                        row={row}
                        worksheetDraft={worksheetDraft}
                        projectRequirementSections={
                          activeProjectRequirementSections
                        }
                        canDeleteRequirements={canDeleteRequirements}
                        canDeleteLiquidation={canDeleteLiquidation}
                        canDeleteDonation={canDeleteDonation}
                        onDelete={setDeleteTarget}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination
          currentPage={activePage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalCount={
            serverDriven ? serverPagination.total : filteredRows.length
          }
          pageSize={pageSize}
          onPageSizeChange={handlePageSizeChange}
          recordName={t("checklists.recordName")}
        />
      </DataTableCard>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("checklists.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("checklists.deleteDescription", {
                code: deleteTarget?.row.cestCode || "",
              })}
            </DialogDescription>
          </DialogHeader>
          {deleteTarget && (
            <div className="rounded-md border border-border/70 bg-muted/20 p-3 text-sm">
              <div className="font-medium">{deleteTarget.row.title}</div>
              <div className="mt-2 text-xs text-muted-foreground">
                {t("checklists.deleting")}:{" "}
                {deleteTarget.options
                  .map((option) => t(option.label))
                  .join(", ")}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={deleteChecklist}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("checklists.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
