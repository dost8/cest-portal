export const CEST_ENTRY_POINT_FILTERS = [
  { value: "cestHealth", label: "Health & Nutrition" },
  { value: "cestEconomic", label: "Economic Development" },
  { value: "cestDrrm", label: "DRRM / CCA" },
  { value: "cestEnvironmental", label: "Environmental Protection" },
  { value: "cestHrd", label: "Human Resource Development" },
] as const;

export const BENEFICIARY_TYPE_FILTERS = [
  { value: "communities", label: "Communities", field: "noOfCommunities" },
  {
    value: "groups",
    label: "Group Beneficiaries",
    field: "noOfGroupBeneficiaries",
  },
  {
    value: "individuals",
    label: "Individual Beneficiaries",
    field: "noOfIndividualBeneficiaries",
  },
  { value: "fourPs", label: "4Ps Households", field: "noOf4PsBeneficiaries" },
  { value: "pwd", label: "PWD Beneficiaries", field: "pwdBeneficiaries" },
  {
    value: "seniorCitizens",
    label: "Senior Citizens",
    field: "seniorCitizenBeneficiaries",
  },
  { value: "farmers", label: "Farmers", field: "farmerBeneficiaries" },
  {
    value: "fisherfolk",
    label: "Fisherfolk",
    field: "fisherfolkBeneficiaries",
  },
  {
    value: "pdl",
    label: "Persons Deprived of Liberty",
    field: "personsDeprivedOfLiberty",
  },
] as const;

export type CestEntryPointValue =
  (typeof CEST_ENTRY_POINT_FILTERS)[number]["value"];
export type BeneficiaryTypeValue =
  (typeof BENEFICIARY_TYPE_FILTERS)[number]["value"];
export type BeneficiaryTypeField =
  (typeof BENEFICIARY_TYPE_FILTERS)[number]["field"];

export function getCestEntryPointWhere(value?: string | null) {
  const match = CEST_ENTRY_POINT_FILTERS.find(
    (filter) => filter.value === value,
  );
  return match ? { [match.value]: true } : null;
}

export function getBeneficiaryTypeWhere(value?: string | null) {
  const match = BENEFICIARY_TYPE_FILTERS.find(
    (filter) => filter.value === value,
  );
  return match ? { [match.field]: { gt: 0 } } : null;
}
