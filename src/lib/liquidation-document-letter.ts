export type LiquidationDocumentFieldKey =
  | "terminalReports"
  | "afr"
  | "par"
  | "lep"
  | "personnelList"
  | "rci"
  | "rd"
  | "copyOfOr"
  | "jev"
  | "insuranceWarranty"
  | "scheduleAP"
  | "reportIncome"
  | "certCompletion"
  | "form14"
  | "acctAfr"
  | "acctLep";

export interface LiquidationDocumentLetterForm {
  date: string;
  recipientName: string;
  recipientTitle: string;
  recipientAddress: string;
  implementingAgency: string;
  includeComment: boolean;
  comment: string;
}

export interface LiquidationDocumentLetterSignatory {
  name: string;
  designation: string;
  office: string;
}

interface LiquidationProjectSeed {
  implementingAgency?: string | null;
}

const ENVELOPE_TYPE = "LIQUIDATION_DOCUMENT_LETTER_REMARKS_V1";

export const LIQUIDATION_DOCUMENT_FIELDS: {
  key: LiquidationDocumentFieldKey;
  label: string;
  short: string;
}[] = [
  {
    key: "terminalReports",
    label: "Terminal Audited Financial Report received/signed by COA",
    short: "TAFR",
  },
  {
    key: "afr",
    label: "Annual Financial Report (for continued funding assistance)",
    short: "AFR",
  },
  {
    key: "par",
    label: "Property Acknowledgement Receipt (PAR), if any",
    short: "PAR",
  },
  { key: "lep", label: "List of Equipment Purchased, if any", short: "LEP" },
  {
    key: "personnelList",
    label: "List of Personnel Involved",
    short: "Personnel",
  },
  {
    key: "rci",
    label:
      "Report of Check Issued (RCI) certified correct by Accountant, approved by Head of Implementing Agency",
    short: "RCI",
  },
  {
    key: "rd",
    label:
      "Report of Disbursement certified correct by Accountant, approved by Head of Implementing Agency",
    short: "RD",
  },
  {
    key: "copyOfOr",
    label:
      "Copy of Official Receipt issued for the refund of Unexpended/Unutilized balance of fund transferred",
    short: "OR",
  },
  { key: "jev", label: "Journal Entry Voucher", short: "JEV" },
  {
    key: "insuranceWarranty",
    label: "Insurance/Warranty for Procurement of Equipment",
    short: "Insurance",
  },
  {
    key: "scheduleAP",
    label: "Schedule of Accounts Payable, if any",
    short: "AP",
  },
  {
    key: "reportIncome",
    label: "Report of Income/Interest Generated/Earned",
    short: "Income",
  },
  {
    key: "certCompletion",
    label:
      "Certificate of Project Completion and Certificate of Acceptance of Project Deliverables",
    short: "Completion",
  },
  {
    key: "form14",
    label: "Project Monitoring and Field Evaluation Report",
    short: "PMER",
  },
  { key: "acctAfr", label: "Accounting AFR copy", short: "Acct AFR" },
  { key: "acctLep", label: "Accounting LEP copy", short: "Acct LEP" },
];

export const LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS = [
  "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_NAME",
  "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_DESIGNATION",
  "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_OFFICE",
] as const;

export const DEFAULT_LIQUIDATION_DOCUMENT_LETTER_SIGNATORY: LiquidationDocumentLetterSignatory =
  {
    name: "JOHN GLENN D. OCANA, DMT",
    designation: "Regional Director",
    office: "DOST8",
  };

export const LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS = [
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_NAME",
    field: "name",
    label: "Liquidation letter signatory",
    description: "Name shown in the liquidation document PDF signature block.",
  },
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_DESIGNATION",
    field: "designation",
    label: "Liquidation letter designation",
    description:
      "Designation shown below the liquidation document PDF signatory name.",
  },
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_OFFICE",
    field: "office",
    label: "Liquidation letter office",
    description:
      "Office or section shown below the liquidation document PDF designation.",
  },
] as const;

type LiquidationDocumentLetterSignatorySettingKey =
  (typeof LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS)[number];

const signatoryFieldBySettingKey = new Map(
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS.map((setting) => [
    setting.key,
    setting.field,
  ]),
) as Map<
  LiquidationDocumentLetterSignatorySettingKey,
  keyof LiquidationDocumentLetterSignatory
>;

const toStringValue = (value: unknown) =>
  typeof value === "string" ? value : "";

export function formatDateForInput(value: Date = new Date()) {
  return value.toISOString().slice(0, 10);
}

export function createDefaultLiquidationDocumentLetterForm(
  project: LiquidationProjectSeed = {},
): LiquidationDocumentLetterForm {
  return {
    date: formatDateForInput(),
    recipientName: "",
    recipientTitle: "",
    recipientAddress: "",
    implementingAgency: project.implementingAgency || "",
    includeComment: false,
    comment: "",
  };
}

export function normalizeLiquidationDocumentLetterForm(
  value: unknown,
  defaults: LiquidationDocumentLetterForm = createDefaultLiquidationDocumentLetterForm(),
): LiquidationDocumentLetterForm {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return defaults;
  const raw = value as Record<string, unknown>;

  return {
    date: toStringValue(raw.date) || defaults.date,
    recipientName: toStringValue(raw.recipientName),
    recipientTitle: toStringValue(raw.recipientTitle),
    recipientAddress: toStringValue(raw.recipientAddress),
    implementingAgency:
      toStringValue(raw.implementingAgency) || defaults.implementingAgency,
    includeComment: raw.includeComment === true,
    comment: toStringValue(raw.comment),
  };
}

export function parseLiquidationDocumentRemarksEnvelope(
  remarks: string | null | undefined,
  defaults: LiquidationDocumentLetterForm = createDefaultLiquidationDocumentLetterForm(),
) {
  if (!remarks) {
    return { notes: "", letter: defaults, isEnvelope: false };
  }

  try {
    const parsed = JSON.parse(remarks);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { notes: remarks, letter: defaults, isEnvelope: false };
    }

    const raw = parsed as Record<string, unknown>;
    if (raw.type !== ENVELOPE_TYPE) {
      return { notes: remarks, letter: defaults, isEnvelope: false };
    }

    return {
      notes: toStringValue(raw.notes),
      letter: normalizeLiquidationDocumentLetterForm(raw.letter, defaults),
      isEnvelope: true,
    };
  } catch {
    return { notes: remarks, letter: defaults, isEnvelope: false };
  }
}

export function serializeLiquidationDocumentRemarksEnvelope(
  notes: string | null | undefined,
  letter: unknown,
  defaults: LiquidationDocumentLetterForm = createDefaultLiquidationDocumentLetterForm(),
) {
  return JSON.stringify({
    type: ENVELOPE_TYPE,
    notes: notes || "",
    letter: normalizeLiquidationDocumentLetterForm(letter, defaults),
  });
}

export function resolveLiquidationDocumentLetterSignatory(
  values: Partial<
    Record<LiquidationDocumentLetterSignatorySettingKey, string>
  > = {},
): LiquidationDocumentLetterSignatory {
  const signatory = { ...DEFAULT_LIQUIDATION_DOCUMENT_LETTER_SIGNATORY };
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS.forEach((key) => {
    const field = signatoryFieldBySettingKey.get(key);
    const value = values[key]?.trim();
    if (field && value) signatory[field] = value;
  });
  return signatory;
}
