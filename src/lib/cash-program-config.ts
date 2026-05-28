export interface CashProgramSignatories {
  preparedByName: string;
  preparedByDesignation: string;
  approvedByName: string;
  approvedByDesignation: string;
}

export type CashProgramSignatoryMap = Record<string, CashProgramSignatories>;

export const CASH_PROGRAM_SIGNATORIES_SETTING_KEY =
  "CASH_PROGRAM_SIGNATORIES_BY_PROVINCE";

export const CASH_PROGRAM_PROVINCES = [
  { code: "BILIRAN", label: "Biliran" },
  { code: "DOST_8", label: "DOST VIII" },
  { code: "EASTERN_SAMAR", label: "Eastern Samar" },
  { code: "LEYTE", label: "Leyte" },
  { code: "NORTHERN_SAMAR", label: "Northern Samar" },
  { code: "RPMO", label: "RPMO" },
  { code: "SAMAR", label: "Samar" },
  { code: "SOUTHERN_LEYTE", label: "Southern Leyte" },
] as const;

export const DEFAULT_CASH_PROGRAM_SIGNATORIES: CashProgramSignatories = {
  preparedByName: "",
  preparedByDesignation: "Signature over Printed Name",
  approvedByName: "",
  approvedByDesignation: "Provincial S&T Director",
};

const CASH_PROGRAM_PROVINCE_ALIASES: Record<string, string> = {
  BILIRAN: "BILIRAN",
  "DOST 8": "DOST_8",
  "DOST VIII": "DOST_8",
  DOST_8: "DOST_8",
  "EASTERN SAMAR": "EASTERN_SAMAR",
  EASTERN_SAMAR: "EASTERN_SAMAR",
  LEYTE: "LEYTE",
  "NORTHERN SAMAR": "NORTHERN_SAMAR",
  NORTHERN_SAMAR: "NORTHERN_SAMAR",
  RPMO: "RPMO",
  "CEST RPMO": "RPMO",
  CEST_RPMO: "RPMO",
  SAMAR: "SAMAR",
  "SOUTHERN LEYTE": "SOUTHERN_LEYTE",
  SOUTHERN_LEYTE: "SOUTHERN_LEYTE",
};

function createBlankSignatories(): CashProgramSignatories {
  return { ...DEFAULT_CASH_PROGRAM_SIGNATORIES };
}

function normalizeSignatories(value: unknown): CashProgramSignatories {
  const raw =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Partial<Record<keyof CashProgramSignatories, unknown>>)
      : {};

  const preparedByDesignation =
    typeof raw.preparedByDesignation === "string" &&
    raw.preparedByDesignation.trim()
      ? raw.preparedByDesignation.trim()
      : DEFAULT_CASH_PROGRAM_SIGNATORIES.preparedByDesignation;
  const approvedByDesignation =
    typeof raw.approvedByDesignation === "string" &&
    raw.approvedByDesignation.trim()
      ? raw.approvedByDesignation.trim()
      : DEFAULT_CASH_PROGRAM_SIGNATORIES.approvedByDesignation;

  return {
    preparedByName:
      typeof raw.preparedByName === "string" ? raw.preparedByName.trim() : "",
    preparedByDesignation,
    approvedByName:
      typeof raw.approvedByName === "string" ? raw.approvedByName.trim() : "",
    approvedByDesignation,
  };
}

export function createDefaultCashProgramSignatoryMap(): CashProgramSignatoryMap {
  return Object.fromEntries(
    CASH_PROGRAM_PROVINCES.map((province) => [
      province.code,
      createBlankSignatories(),
    ]),
  );
}

export function normalizeCashProgramProvince(
  value: string | null | undefined,
): string {
  const normalized = String(value || "")
    .trim()
    .replace(/-/g, "_");
  const lookupKey = normalized
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .toUpperCase();
  const directKey = normalized.toUpperCase();
  return (
    CASH_PROGRAM_PROVINCE_ALIASES[directKey] ||
    CASH_PROGRAM_PROVINCE_ALIASES[lookupKey] ||
    directKey
  );
}

export function parseCashProgramSignatoryMap(
  value: string | null | undefined,
): CashProgramSignatoryMap {
  const defaults = createDefaultCashProgramSignatoryMap();
  if (!value?.trim()) return defaults;

  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return defaults;

    const source = parsed as Record<string, unknown>;
    for (const [rawProvince, rawSignatories] of Object.entries(source)) {
      const province = normalizeCashProgramProvince(rawProvince);
      if (!defaults[province]) continue;
      defaults[province] = normalizeSignatories(rawSignatories);
    }
  } catch {
    return defaults;
  }

  return defaults;
}

export function serializeCashProgramSignatoryMap(
  signatoriesByProvince: CashProgramSignatoryMap,
): string {
  const normalized = createDefaultCashProgramSignatoryMap();
  for (const province of CASH_PROGRAM_PROVINCES) {
    normalized[province.code] = normalizeSignatories(
      signatoriesByProvince[province.code],
    );
  }
  return JSON.stringify(normalized);
}

export function resolveCashProgramSignatories(
  signatoriesByProvince: CashProgramSignatoryMap,
  province: string,
  fallbackNames: Partial<
    Pick<CashProgramSignatories, "preparedByName" | "approvedByName">
  > = {},
): CashProgramSignatories {
  const provinceCode = normalizeCashProgramProvince(province);
  const configured = normalizeSignatories(signatoriesByProvince[provinceCode]);

  return {
    ...configured,
    preparedByName:
      configured.preparedByName || fallbackNames.preparedByName || "",
    approvedByName:
      configured.approvedByName || fallbackNames.approvedByName || "",
  };
}
