export interface GiaRpmoRequestFlags {
  realignmentOfLib: boolean;
  firstRealignment: boolean;
  secondRealignment: boolean;
  thirdRealignment: boolean;
  extensionOfProjectDuration: boolean;
  firstExtension: boolean;
  secondExtension: boolean;
  thirdExtension: boolean;
  others: boolean;
  othersText: string;
}

export interface GiaRpmoEvaluationForm {
  request: GiaRpmoRequestFlags;
  dateEvaluated: string;
  detailsOfRequest: string;
  fundUtilizationPercent: string;
  accomplishments: string;
  recommendation: string;
  preparedBy: string;
  preparedDesignation: string;
  reviewedBy: string;
  reviewedDesignation: string;
  endorsedBy: string;
  endorsedDesignation: string;
}

export interface GiaRpmoEvaluationSignatories {
  preparedBy: string;
  preparedDesignation: string;
  reviewedBy: string;
  reviewedDesignation: string;
  endorsedBy: string;
  endorsedDesignation: string;
}

interface EvaluationProjectSeed {
  extensionRealignment?: string | null;
  utilizationRate?: number | null;
  amountLiquidated?: number | null;
  dostFunding?: number | null;
}

const ENVELOPE_TYPE = "GIA_RPMO_EVALUATION_FORM_REMARKS_V1";

export const GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS = [
  "GIA_RPMO_EVALUATION_REVIEWED_BY",
  "GIA_RPMO_EVALUATION_REVIEWED_DESIGNATION",
  "GIA_RPMO_EVALUATION_ENDORSED_BY",
  "GIA_RPMO_EVALUATION_ENDORSED_DESIGNATION",
] as const;

export const DEFAULT_GIA_RPMO_EVALUATION_SIGNATORIES: GiaRpmoEvaluationSignatories =
  {
    preparedBy: "",
    preparedDesignation: "",
    reviewedBy: "LUCIA P. DAUZ",
    reviewedDesignation: "SR.SRS/CEST Coordinator",
    endorsedBy: "MARILYN O. RADAM",
    endorsedDesignation: "ARD-TO/RIRTEC Chairperson",
  };

export const GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS = [
  {
    key: "GIA_RPMO_EVALUATION_REVIEWED_BY",
    field: "reviewedBy",
    label: "Reviewed by",
    description:
      "Name shown in the Reviewed by signature block of the GIA RPMO Evaluation Form.",
  },
  {
    key: "GIA_RPMO_EVALUATION_REVIEWED_DESIGNATION",
    field: "reviewedDesignation",
    label: "Reviewed by designation",
    description: "Designation shown below the Reviewed by name.",
  },
  {
    key: "GIA_RPMO_EVALUATION_ENDORSED_BY",
    field: "endorsedBy",
    label: "Endorsed for Approval",
    description:
      "Name shown in the Endorsed for Approval signature block of the GIA RPMO Evaluation Form.",
  },
  {
    key: "GIA_RPMO_EVALUATION_ENDORSED_DESIGNATION",
    field: "endorsedDesignation",
    label: "Endorsed for Approval designation",
    description: "Designation shown below the Endorsed for Approval name.",
  },
] as const;

type GiaRpmoEvaluationSignatorySettingKey =
  (typeof GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS)[number];

const signatoryFieldBySettingKey = new Map(
  GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS.map((setting) => [
    setting.key,
    setting.field,
  ]),
) as Map<
  GiaRpmoEvaluationSignatorySettingKey,
  keyof GiaRpmoEvaluationSignatories
>;

const emptyRequestFlags = (): GiaRpmoRequestFlags => ({
  realignmentOfLib: false,
  firstRealignment: false,
  secondRealignment: false,
  thirdRealignment: false,
  extensionOfProjectDuration: false,
  firstExtension: false,
  secondExtension: false,
  thirdExtension: false,
  others: false,
  othersText: "",
});

export function formatDateForInput(value: Date = new Date()) {
  return value.toISOString().slice(0, 10);
}

export function inferGiaRpmoRequestFlags(
  value: string | null | undefined,
): GiaRpmoRequestFlags {
  const source = String(value || "").toLowerCase();
  const flags = emptyRequestFlags();

  flags.realignmentOfLib = source.includes("realign") || source.includes("lib");
  flags.extensionOfProjectDuration =
    source.includes("extension") || source.includes("duration");
  flags.firstRealignment =
    flags.realignmentOfLib &&
    (source.includes("1st") || source.includes("first"));
  flags.secondRealignment =
    flags.realignmentOfLib &&
    (source.includes("2nd") || source.includes("second"));
  flags.thirdRealignment =
    flags.realignmentOfLib &&
    (source.includes("3rd") || source.includes("third"));
  flags.firstExtension =
    flags.extensionOfProjectDuration &&
    (source.includes("1st") || source.includes("first"));
  flags.secondExtension =
    flags.extensionOfProjectDuration &&
    (source.includes("2nd") || source.includes("second"));
  flags.thirdExtension =
    flags.extensionOfProjectDuration &&
    (source.includes("3rd") || source.includes("third"));

  if (source && !flags.realignmentOfLib && !flags.extensionOfProjectDuration) {
    flags.others = true;
    flags.othersText = value || "";
  }

  return flags;
}

export function getDefaultFundUtilizationPercent(
  project: EvaluationProjectSeed,
) {
  if (
    typeof project.utilizationRate === "number" &&
    Number.isFinite(project.utilizationRate)
  ) {
    return String(Math.round(project.utilizationRate * 100) / 100);
  }

  if (
    typeof project.amountLiquidated === "number" &&
    typeof project.dostFunding === "number" &&
    project.dostFunding > 0
  ) {
    return String(
      Math.round((project.amountLiquidated / project.dostFunding) * 10000) /
        100,
    );
  }

  return "";
}

export function createDefaultGiaRpmoEvaluationForm(
  project: EvaluationProjectSeed = {},
): GiaRpmoEvaluationForm {
  return {
    request: inferGiaRpmoRequestFlags(project.extensionRealignment),
    dateEvaluated: formatDateForInput(),
    detailsOfRequest: "",
    fundUtilizationPercent: getDefaultFundUtilizationPercent(project),
    accomplishments: "",
    recommendation:
      "Request has been reviewed and complying with GIA Guidelines. Endorsed for approval of Regional Director",
    ...DEFAULT_GIA_RPMO_EVALUATION_SIGNATORIES,
  };
}

export function resolveGiaRpmoEvaluationSignatories(
  values: Partial<Record<GiaRpmoEvaluationSignatorySettingKey, string>> = {},
): GiaRpmoEvaluationSignatories {
  const signatories = { ...DEFAULT_GIA_RPMO_EVALUATION_SIGNATORIES };
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS.forEach((key) => {
    const field = signatoryFieldBySettingKey.get(key);
    const value = values[key]?.trim();
    if (field && value) signatories[field] = value;
  });
  return signatories;
}

export function applyGiaRpmoEvaluationSignatories(
  form: GiaRpmoEvaluationForm,
  signatories: GiaRpmoEvaluationSignatories,
): GiaRpmoEvaluationForm {
  return {
    ...form,
    reviewedBy: signatories.reviewedBy,
    reviewedDesignation: signatories.reviewedDesignation,
    endorsedBy: signatories.endorsedBy,
    endorsedDesignation: signatories.endorsedDesignation,
  };
}

const toBoolean = (value: unknown) => value === true;
const toStringValue = (value: unknown) =>
  typeof value === "string" ? value : "";

export function normalizeGiaRpmoEvaluationForm(
  value: unknown,
  defaults: GiaRpmoEvaluationForm = createDefaultGiaRpmoEvaluationForm(),
): GiaRpmoEvaluationForm {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return defaults;

  const raw = value as Record<string, unknown>;
  const rawRequest =
    raw.request &&
    typeof raw.request === "object" &&
    !Array.isArray(raw.request)
      ? (raw.request as Record<string, unknown>)
      : {};

  return {
    request: {
      realignmentOfLib: toBoolean(rawRequest.realignmentOfLib),
      firstRealignment: toBoolean(rawRequest.firstRealignment),
      secondRealignment: toBoolean(rawRequest.secondRealignment),
      thirdRealignment: toBoolean(rawRequest.thirdRealignment),
      extensionOfProjectDuration: toBoolean(
        rawRequest.extensionOfProjectDuration,
      ),
      firstExtension: toBoolean(rawRequest.firstExtension),
      secondExtension: toBoolean(rawRequest.secondExtension),
      thirdExtension: toBoolean(rawRequest.thirdExtension),
      others: toBoolean(rawRequest.others),
      othersText: toStringValue(rawRequest.othersText),
    },
    dateEvaluated: toStringValue(raw.dateEvaluated) || defaults.dateEvaluated,
    detailsOfRequest: toStringValue(raw.detailsOfRequest),
    fundUtilizationPercent:
      toStringValue(raw.fundUtilizationPercent) ||
      defaults.fundUtilizationPercent,
    accomplishments: toStringValue(raw.accomplishments),
    recommendation:
      toStringValue(raw.recommendation) || defaults.recommendation,
    preparedBy: toStringValue(raw.preparedBy),
    preparedDesignation: toStringValue(raw.preparedDesignation),
    reviewedBy: toStringValue(raw.reviewedBy),
    reviewedDesignation: toStringValue(raw.reviewedDesignation),
    endorsedBy: toStringValue(raw.endorsedBy),
    endorsedDesignation: toStringValue(raw.endorsedDesignation),
  };
}

export function parseProjectRequirementRemarksEnvelope(
  remarks: string | null | undefined,
  defaults: GiaRpmoEvaluationForm = createDefaultGiaRpmoEvaluationForm(),
) {
  if (!remarks) {
    return { notes: "", evaluationForm: defaults };
  }

  try {
    const parsed = JSON.parse(remarks);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { notes: remarks, evaluationForm: defaults };
    }

    const raw = parsed as Record<string, unknown>;
    if (raw.type !== ENVELOPE_TYPE) {
      return { notes: remarks, evaluationForm: defaults };
    }

    return {
      notes: toStringValue(raw.notes),
      evaluationForm: normalizeGiaRpmoEvaluationForm(
        raw.evaluationForm,
        defaults,
      ),
    };
  } catch {
    return { notes: remarks, evaluationForm: defaults };
  }
}

export function serializeProjectRequirementRemarksEnvelope(
  notes: string | null | undefined,
  evaluationForm: unknown,
  defaults: GiaRpmoEvaluationForm = createDefaultGiaRpmoEvaluationForm(),
) {
  const normalizedForm = normalizeGiaRpmoEvaluationForm(
    evaluationForm,
    defaults,
  );
  return JSON.stringify({
    type: ENVELOPE_TYPE,
    notes: notes || "",
    evaluationForm: applyGiaRpmoEvaluationSignatories(normalizedForm, defaults),
  });
}
