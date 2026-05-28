export type ProjectRequirementValue = "required" | "na";

export type ProjectRequirementAppliesTo = [
  ProjectRequirementValue,
  ProjectRequirementValue,
  ProjectRequirementValue,
];

export interface ProjectRequirementItem {
  id: string;
  label: string;
  appliesTo: ProjectRequirementAppliesTo;
  legacyKeys?: string[];
}

export interface ProjectRequirementSection {
  id: string;
  title: string;
  items: ProjectRequirementItem[];
}

export const PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY =
  "CHECKLIST_PROJECT_REQUIREMENT_TEMPLATE";

// Edit labels, sections, order, and appliesTo values here. Keep existing item ids stable;
// changing an id breaks the link to saved checklist answers.
export const projectTypeCodes = ["1", "2", "3"] as const;

export const projectTypeCategories = [
  {
    code: projectTypeCodes[0],
    label: "Community Based & IM Component Project",
  },
  { code: projectTypeCodes[1], label: "IM Province" },
  { code: projectTypeCodes[2], label: "IM Region" },
] as const;

export type ProjectTypeCode = (typeof projectTypeCodes)[number];
export type ProjectTypeCategory = (typeof projectTypeCategories)[number];
export type ResolvedProjectTypeCategory =
  | ProjectTypeCategory
  | { code: "-"; label: "Not classified" };

export function normalizeProjectTypeCode(
  value: unknown,
): ProjectTypeCode | null {
  if (typeof value !== "string") return null;

  const source = value.trim().toLowerCase();
  if (!source) return null;

  const codeMatch = source.match(/^([123])\b/);
  if (codeMatch && projectTypeCodes.includes(codeMatch[1] as ProjectTypeCode)) {
    return codeMatch[1] as ProjectTypeCode;
  }

  const exactMatch = projectTypeCategories.find(
    (category) =>
      category.code === source || category.label.toLowerCase() === source,
  );
  if (exactMatch) return exactMatch.code;

  if (
    source.includes("im region") ||
    source.includes("regional") ||
    source === "region"
  )
    return "3";
  if (
    source.includes("im province") ||
    source.includes("provincial") ||
    source === "province"
  )
    return "2";
  if (source.includes("community") || source.includes("component")) return "1";

  return null;
}

export function getProjectTypeCategoryByCode(
  value: unknown,
): ProjectTypeCategory | null {
  const code = normalizeProjectTypeCode(value);
  return (
    projectTypeCategories.find((category) => category.code === code) ?? null
  );
}

export function resolveProjectTypeCategory(row: {
  projectType?: string | null;
  internallyManaged?: string | null;
  title?: string | null;
}): ResolvedProjectTypeCategory {
  const savedType = getProjectTypeCategoryByCode(row.projectType);
  if (savedType) return savedType;

  const inferredType = getProjectTypeCategoryByCode(
    [row.internallyManaged, row.title].filter(Boolean).join(" "),
  );
  if (inferredType) return inferredType;

  return {
    code: "-",
    label: "Not classified",
  };
}

const r = (...appliesTo: ProjectRequirementAppliesTo) => appliesTo;

export const projectRequirementSections: ProjectRequirementSection[] = [
  {
    id: "prtec-rirtec-review",
    title: "FOR PRTEC / RIRTEC REVIEW",
    items: [
      {
        id: "letter_of_intent_gia_assistance",
        label: "Letter of Intent to avail of the GIA assistance",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["0:0"],
      },
      {
        id: "pstd_project_leader_endorsement",
        label: "Endorsement of PSTDs/Project Leader",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:1"],
      },
      {
        id: "tna_report",
        label: "TNA Report",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:2"],
      },
      {
        id: "gia_proposal_format",
        label:
          "Project Proposal using GIA Proposal Format (with financial projections if project is livelihood)",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["0:3"],
      },
      {
        id: "project_line_item_budget_prtec",
        label: "Project Line-Item-Budget",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["0:4"],
      },
      {
        id: "sb_or_board_resolution",
        label: "SB Resolution/Board Resolution",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:5"],
      },
      {
        id: "detailed_equipment_specification",
        label: "Detailed Equipment Specification",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:6"],
      },
      {
        id: "equipment_market_study",
        label: "Equipment Market Study",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:7"],
      },
      {
        id: "gad_checklist",
        label: "GAD Checklist",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["0:8"],
      },
      {
        id: "facility_availability_proof",
        label: "Picture/Proof on the Availability of the Facility",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:9"],
      },
      {
        id: "beneficiaries_list",
        label: "List of Beneficiaries",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:10"],
      },
      {
        id: "community_based_beneficiaries_registration",
        label: "Registration of Community Based Beneficiaries",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:11"],
      },
      {
        id: "prtec_highlights_rirtec_review",
        label: "Highlights of PRTEC (For RIRTEC Review only)",
        appliesTo: r("required", "required", "na"),
        legacyKeys: ["0:12"],
      },
      {
        id: "prtec_comments_compliance_form_rirtec",
        label: "PRTEC Comments Compliance Form (For RIRTEC Review only)",
        appliesTo: r("required", "required", "na"),
        legacyKeys: ["0:13"],
      },
      {
        id: "project_leader_cv_or_pds",
        label: "Curriculum Vitae or PDS of Project Leader",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:14"],
      },
      {
        id: "previous_dost_project_clearance",
        label:
          "Clearance from the DOST or Funding Agency (e.g. DOST Councils) on previous DOST funded and completed projects handled by the Project Leader",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["0:15"],
      },
    ],
  },
  {
    id: "funding",
    title: "FOR FUNDING",
    items: [
      {
        id: "rirtec_report",
        label: "RIRTEC Report",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["1:0"],
      },
      {
        id: "rirtec_comments_compliance",
        label: "Compliance to RIRTEC Comments",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["1:1"],
      },
      {
        id: "rirtec_endorsement_regional_director",
        label: "RIRTEC Endorsement with approval of Regional Director",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["1:2"],
      },
      {
        id: "notarized_moa",
        label: "Notarized MOA",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["1:3"],
      },
      {
        id: "verified_bank_account_details",
        label: "Verified Bank Account Details of proponent",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["1:4"],
      },
      {
        id: "project_profile",
        label: "Project Profile",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["1:5"],
      },
    ],
  },
  {
    id: "semestral-report",
    title: "FOR SEMESTRAL REPORT",
    items: [
      {
        id: "semestral_dost_form_8_financial_report",
        label:
          "DOST Form 8 - Financial Report (FR) duly signed as to approval by the Implementing Agency (IA) (2 Original copies)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_rci_rod_certified_received_by_coa",
        label:
          "Report of Checks Issued (RCI) and Report of Disbursements (ROD) certified correct by the Certified Public Accountant and approved by the Head of Implementing Agency and duly received by COA (Original/Certified True Copy)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_dost_form_9_schedule_accounts_payable",
        label: "DOST Form 9 - Schedule of Accounts Payable (Original)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_dost_form_12_list_equipment_purchased",
        label: "DOST Form 12 - List of Equipment Purchased (LEP)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_dost_form_13_income_interest",
        label:
          "DOST Form 13 - Report of Income/Interest Generated/Earned (Original), if applicable",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_progress_report_form_6_or_7",
        label:
          "Semi-annual/Annual Progress Report that cover at least 3 quarters of the implementation period (Form 6 or 7) (Status of Project/Program/Activity Accomplishment), if applicable",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_dost_approved_line_item_budget",
        label: "DOST Approved Line-Item-Budget (Certified True Copy)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_insurance_procured_equipment",
        label: "Insurance of Procured Equipment (Certified True Copy)",
        appliesTo: r("required", "required", "required"),
      },
      {
        id: "semestral_jev_depreciation_procured_equipment",
        label: "JEV on Depreciation pertaining to the procured equipment",
        appliesTo: r("required", "required", "required"),
      },
    ],
  },
  {
    id: "realignment-savings",
    title: "REQUEST FOR REALIGNMENT/UTILIZATION OF SAVINGS",
    items: [
      {
        id: "realignment_letter_request_justification",
        label: "Letter request with justification",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["2:0"],
      },
      {
        id: "realignment_pstd_project_coordinator_endorsement",
        label: "Endorsement from PSTD/Project Coordinator (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["2:1"],
      },
      {
        id: "realignment_prtec_highlights",
        label: "PRTEC Highlights of Meeting (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["2:2"],
      },
      {
        id: "realignment_prtec_comments_compliance_form",
        label: "PRTEC Comments Compliance Form (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["2:3"],
      },
      {
        id: "realignment_semi_annual_progress_report",
        label: "Semi-Annual Progress Report",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["2:4"],
      },
      {
        id: "realignment_financial_report",
        label: "Financial Report",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["2:5"],
      },
      {
        id: "realignment_project_line_item_budget",
        label: "Project Line-Item Budget",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["2:6"],
      },
      {
        id: "realignment_project_work_plan",
        label: "Project Work Plan",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["2:7"],
      },
    ],
  },
  {
    id: "duration-extension",
    title: "REQUEST FOR CHANGE OF PROJECT DURATION/EXTENSION",
    items: [
      {
        id: "extension_letter_request_justification",
        label: "Letter request with justification",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:0"],
      },
      {
        id: "extension_pstd_project_coordinator_endorsement",
        label: "Endorsement from PSTD/Project Coordinator (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:1"],
      },
      {
        id: "extension_prtec_highlights",
        label: "PRTEC Highlights of Meeting (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:2"],
      },
      {
        id: "extension_prtec_comments_compliance_form",
        label: "PRTEC Comments Compliance Form (For RIRTEC Review)",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:3"],
      },
      {
        id: "extension_semi_annual_progress_report",
        label: "Semi/Annual Progress Report",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:4"],
      },
      {
        id: "extension_audited_financial_report",
        label: "Audited Financial Report",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:5"],
      },
      {
        id: "extension_project_work_plan",
        label: "Project Work Plan",
        appliesTo: r("required", "na", "na"),
        legacyKeys: ["3:6"],
      },
      {
        id: "extension_chronology_of_events",
        label: "Chronology of Events",
        appliesTo: r("required", "required", "required"),
        legacyKeys: ["3:7"],
      },
    ],
  },
];

export const projectRequirementKeyByLegacyKey = new Map(
  projectRequirementSections.flatMap((section) =>
    section.items.flatMap((item) =>
      (item.legacyKeys || []).map((legacyKey) => [legacyKey, item.id] as const),
    ),
  ),
);

export const validProjectRequirementKeys = new Set(
  projectRequirementSections.flatMap((section) =>
    section.items.map((item) => item.id),
  ),
);

export const normalizeProjectRequirementEntries = (
  value: unknown,
): Record<string, boolean> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return normalizeProjectRequirementEntriesForSections(
    value,
    projectRequirementSections,
  );
};

const isProjectRequirementValue = (
  value: unknown,
): value is ProjectRequirementValue => value === "required" || value === "na";

export const normalizeProjectRequirementSections = (
  value: unknown,
  fallback: ProjectRequirementSection[] = projectRequirementSections,
): ProjectRequirementSection[] => {
  if (!Array.isArray(value)) return fallback;

  const sectionIds = new Set<string>();
  const itemIds = new Set<string>();
  const sections = value.flatMap((section): ProjectRequirementSection[] => {
    if (!section || typeof section !== "object" || Array.isArray(section))
      return [];

    const rawSection = section as Record<string, unknown>;
    const id = typeof rawSection.id === "string" ? rawSection.id.trim() : "";
    const title =
      typeof rawSection.title === "string" ? rawSection.title.trim() : "";
    if (!id || !title || sectionIds.has(id) || !Array.isArray(rawSection.items))
      return [];
    sectionIds.add(id);

    const items = rawSection.items.flatMap((item): ProjectRequirementItem[] => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];

      const rawItem = item as Record<string, unknown>;
      const itemId = typeof rawItem.id === "string" ? rawItem.id.trim() : "";
      const label =
        typeof rawItem.label === "string" ? rawItem.label.trim() : "";
      const appliesTo = Array.isArray(rawItem.appliesTo)
        ? rawItem.appliesTo
        : [];
      const normalizedAppliesTo = appliesTo.slice(
        0,
        projectTypeCategories.length,
      );
      if (
        !itemId ||
        !label ||
        itemIds.has(itemId) ||
        normalizedAppliesTo.length !== projectTypeCategories.length ||
        !normalizedAppliesTo.every(isProjectRequirementValue)
      ) {
        return [];
      }
      itemIds.add(itemId);

      const legacyKeys = Array.isArray(rawItem.legacyKeys)
        ? rawItem.legacyKeys.filter(
            (key): key is string =>
              typeof key === "string" && key.trim().length > 0,
          )
        : undefined;

      return [
        {
          id: itemId,
          label,
          appliesTo: normalizedAppliesTo as ProjectRequirementAppliesTo,
          ...(legacyKeys && legacyKeys.length > 0 ? { legacyKeys } : {}),
        },
      ];
    });

    return [{ id, title, items }];
  });

  return sections.length > 0 ? sections : fallback;
};

export const normalizeProjectRequirementEntriesForSections = (
  value: unknown,
  sections: ProjectRequirementSection[],
): Record<string, boolean> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const validKeys = new Set(
    sections.flatMap((section) => section.items.map((item) => item.id)),
  );
  const keyByLegacyKey = new Map(
    sections.flatMap((section) =>
      section.items.flatMap((item) =>
        (item.legacyKeys || []).map(
          (legacyKey) => [legacyKey, item.id] as const,
        ),
      ),
    ),
  );

  return Object.entries(value as Record<string, unknown>).reduce<
    Record<string, boolean>
  >((result, [key, checked]) => {
    const stableKey = validKeys.has(key) ? key : keyByLegacyKey.get(key);
    if (stableKey) result[stableKey] = checked === true;
    return result;
  }, {});
};
