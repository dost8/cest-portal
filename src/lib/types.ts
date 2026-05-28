import { z } from "zod";
import { projectTypeCodes } from "@/config/checklist-templates";

export const provinces = [
  "BILIRAN",
  "LEYTE",
  "SOUTHERN_LEYTE",
  "SAMAR",
  "EASTERN_SAMAR",
  "NORTHERN_SAMAR",
] as const;

export const budgetProvinces = [...provinces, "CEST_RPMO"] as const;

export const projectStatuses = [
  "ONGOING",
  "COMPLETED",
  "SUSPENDED",
  "TERMINATED",
  "CLEARED",
] as const;

export const liquidationStatuses = [
  "FULLY_LIQUIDATED",
  "PARTIALLY_LIQUIDATED",
  "FOR_LIQUIDATION",
  "UNLIQUIDATED",
  "CLEARED",
] as const;

export const docStatuses = [
  "SUBMITTED",
  "NOT_SUBMITTED",
  "NOT_APPLICABLE",
] as const;

export const physicalCopyStatuses = [
  "COMPLETE",
  "INCOMPLETE",
  "PARTIAL",
  "N/A",
] as const;

export const utilizationStatuses = [
  "UTILIZED",
  "PARTIALLY_UTILIZED",
  "UNEXPENDED",
] as const;

export const donationStatuses = [
  "DONATED",
  "FOR_DONATION",
  "NOT_APPLICABLE",
] as const;

export const geoTagMethods = [
  "GPS_DEVICE",
  "MOBILE_APP",
  "GOOGLE_MAPS",
  "ESTIMATED",
  "MAP_PIN",
  "BULK_UPLOAD",
] as const;

export const portalUserRoles = [
  "ADMIN",
  "DATA_MANAGER",
  "RPMO",
  "COORDINATOR",
] as const;

export const userRoles = [...portalUserRoles, "PROJECT_LEADER"] as const;

export const provinceLabels: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
  CEST_RPMO: "CEST RPMO",
  "CEST RPMO": "CEST RPMO",
  DOST_8: "DOST VIII",
  RPMO: "RPMO",
};

export const statusColors: Record<string, string> = {
  ONGOING: "bg-green-500",
  COMPLETED: "bg-blue-500",
  SUSPENDED: "bg-yellow-500",
  TERMINATED: "bg-red-500",
  CLEARED: "bg-teal-500",
};

export const statusBadgeVariant: Record<string, string> = {
  ONGOING: "default",
  COMPLETED: "secondary",
  SUSPENDED: "outline",
  TERMINATED: "destructive",
  CLEARED: "secondary",
};

export const liquidationStatusColors: Record<string, string> = {
  FULLY_LIQUIDATED: "bg-green-500",
  PARTIALLY_LIQUIDATED: "bg-yellow-500",
  FOR_LIQUIDATION: "bg-blue-500",
  UNLIQUIDATED: "bg-red-500",
  CLEARED: "bg-teal-500",
};

export const liquidationStatusLabels: Record<string, string> = {
  FULLY_LIQUIDATED: "Fully Liquidated",
  PARTIALLY_LIQUIDATED: "Partially Liquidated",
  FOR_LIQUIDATION: "For Liquidation",
  UNLIQUIDATED: "Unliquidated",
  CLEARED: "Cleared",
};

export const donationStatusLabels: Record<string, string> = {
  DONATED: "Donated",
  FOR_DONATION: "For Donation",
  NOT_APPLICABLE: "Not Applicable",
};

export const roleLabels: Record<string, string> = {
  ADMIN: "System Administrator",
  DATA_MANAGER: "PSTO Data Manager",
  RPMO: "RPMO Staff",
  COORDINATOR: "Province Coordinator",
  PROJECT_LEADER: "Project Leader",
};

export const projectFormSchema = z.object({
  cestCode: z.string().min(1, "CEST Code is required"),
  title: z.string().min(1, "Project title is required"),
  year: z.coerce.number().min(1990).max(2100),
  province: z.enum(provinces),
  implementingAgency: z.string().min(1, "Implementing agency is required"),
  projectLeader: z.string().min(1, "Project leader is required"),
  projectLeaderEmail: z
    .string()
    .email()
    .nullable()
    .optional()
    .or(z.literal("")),
  projectLeaderMobile: z.string().nullable().optional(),
  secondaryImplementingAgency: z.string().nullable().optional(),
  secondaryProjectLeader: z.string().nullable().optional(),
  secondaryProjectLeaderEmail: z
    .string()
    .email()
    .nullable()
    .optional()
    .or(z.literal("")),
  secondaryProjectLeaderMobile: z.string().nullable().optional(),
  agencyEmail: z.string().email().nullable().optional().or(z.literal("")),
  agencyContactPerson: z.string().nullable().optional(),
  agencyMobile: z.string().nullable().optional(),
  fundSource: z.string().min(1, "Fund source is required"),
  amountDisbursed: z.coerce.number().nullable().optional(),
  internallyManaged: z.string().nullable().optional(),
  projectType: z.enum(projectTypeCodes).nullable().optional(),
  dostFunding: z.coerce.number().min(0),
  counterpartFundingSource: z.string().nullable().optional(),
  counterpartFunding: z.coerce.number().nullable().optional(),
  secondaryFundingSource: z.string().nullable().optional(),
  secondaryFunding: z.coerce.number().nullable().optional(),
  totalFunding: z.coerce.number().min(0),
  dateOfFundRelease: z.string().nullable().optional(),
  checkLddapNo: z.string().nullable().optional(),
  projectStart: z.string().nullable().optional(),
  projectEnd: z.string().nullable().optional(),
  extensionRealignment: z.string().nullable().optional(),
  semestralDeadline: z.string().nullable().optional(),
  firstSemestralDeadline: z.string().nullable().optional(),
  secondSemestralDeadline: z.string().nullable().optional(),
  semestralReportingDeadline: z.string().nullable().optional(),
  firstSemestralReport: z.string().nullable().optional(),
  secondSemestralReport: z.string().nullable().optional(),
  liquidationDueDate: z.string().nullable().optional(),
  status: z.enum(projectStatuses),
  liquidationStatus: z.enum(liquidationStatuses),
  donationStatus: z.enum(donationStatuses),
  technologyDeployed: z.array(z.string()).default([]),
  noOfTechnologiesDeployed: z.coerce.number().min(0).optional(),
  cestEntryPoints: z.array(z.string()).default([]),
  cestHealth: z.boolean().default(false),
  cestEconomic: z.boolean().default(false),
  cestDrrm: z.boolean().default(false),
  cestEnvironmental: z.boolean().default(false),
  cestHrd: z.boolean().default(false),
  specificTechDeployed: z.string().nullable().optional(),
  trainingToBeConducted: z.string().nullable().optional(),

  nameOfGroupBeneficiaries: z.string().nullable().optional(),
  isGIDA: z.boolean().default(false),
  isConflictArea: z.boolean().default(false),
  isWomensOrg: z.boolean().default(false),
  isIndigenousPeople: z.boolean().default(false),
  isMarginalizedCommunity: z.boolean().default(false),
  noOfCommunities: z.coerce.number().nullable().optional(),
  noOfGroupBeneficiaries: z.coerce.number().nullable().optional(),
  individualBeneficiariesMale: z.coerce.number().nullable().optional(),
  individualBeneficiariesFemale: z.coerce.number().nullable().optional(),
  noOfIndividualBeneficiaries: z.coerce.number().nullable().optional(),
  pwdBeneficiaries: z.coerce.number().nullable().optional(),
  seniorCitizenBeneficiaries: z.coerce.number().nullable().optional(),
  farmerBeneficiaries: z.coerce.number().nullable().optional(),
  fisherfolkBeneficiaries: z.coerce.number().nullable().optional(),
  personsDeprivedOfLiberty: z.coerce.number().nullable().optional(),
  fourPsCount: z.coerce.number().nullable().optional(),
  noOf4PsBeneficiaries: z.coerce.number().nullable().optional(),

  incomeBefore: z.coerce.number().nullable().optional(),
  incomeAfter: z.coerce.number().nullable().optional(),
  incomeChangePercent: z.coerce.number().nullable().optional(),
  productionBefore: z.coerce.number().nullable().optional(),
  productionAfter: z.coerce.number().nullable().optional(),
  productionChangePercent: z.coerce.number().nullable().optional(),
  employmentBefore: z.coerce.number().nullable().optional(),
  employmentAfter: z.coerce.number().nullable().optional(),
  employmentChangePercent: z.coerce.number().nullable().optional(),

  dateLiquidated: z.string().nullable().optional(),
  amountLiquidated: z.coerce.number().nullable().optional(),
  unexpendedBudget: z.coerce.number().nullable().optional(),
  utilizationOfFundsStatus: z.string().nullable().optional(),

  utilizationRate: z.coerce.number().nullable().optional(),
  driveLink: z.string().nullable().optional(),
  objectives: z.string().nullable().optional(),
  accomplishments: z.string().nullable().optional(),
  impactToLocality: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
  isDraft: z.boolean().default(false),
  latitude: z.coerce.number().nullable().optional(),
  longitude: z.coerce.number().nullable().optional(),
  municipality: z.string().nullable().optional(),
  barangay: z.string().nullable().optional(),
  locationDescription: z.string().nullable().optional(),
  geoTagMethod: z.enum(geoTagMethods).optional(),
});

export type ProjectFormData = z.infer<typeof projectFormSchema>;

export const userFormSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required")
    .max(100, "Name must be less than 100 characters"),
  email: z.string().email("Valid email is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be less than 128 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number")
    .regex(
      /[^A-Za-z0-9]/,
      "Password must contain at least one special character",
    ),
  role: z.enum(portalUserRoles),
  roleId: z.string().min(1, "Access profile is required").optional(),
  province: z.enum(provinces).optional(),
  mobile: z
    .string()
    .regex(/^09[0-9]{2}-[0-9]{3}-[0-9]{4}$/, "Mobile format: 09XX-XXX-XXXX")
    .optional()
    .or(z.literal("")),
});

export type UserFormData = z.infer<typeof userFormSchema>;

export const passwordResetSchema = z.object({
  email: z.string().email("Valid email is required"),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(1, "Token is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be less than 128 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number")
    .regex(
      /[^A-Za-z0-9]/,
      "Password must contain at least one special character",
    ),
});

export const bulkUserOperationSchema = z.object({
  userIds: z.array(z.string()).min(1, "At least one user must be selected"),
  operation: z.enum(["activate", "deactivate", "delete", "role_change"]),
  role: z.enum(portalUserRoles).optional(),
  roleId: z.string().min(1).optional(),
});

export type PasswordResetFormData = z.infer<typeof passwordResetSchema>;
export type PasswordResetConfirmFormData = z.infer<
  typeof passwordResetConfirmSchema
>;
export type BulkUserOperationFormData = z.infer<typeof bulkUserOperationSchema>;

export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  rememberMe: z.boolean().optional(),
  emailCode: z.string().optional(),
  mfaCode: z.string().optional(),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const mfaSetupSchema = z.object({
  secret: z.string(),
  qrCode: z.string(),
});

export type MfaSetupData = z.infer<typeof mfaSetupSchema>;

export const mfaVerificationSchema = z.object({
  code: z.string().length(6, "Code must be 6 digits"),
});

export type MfaVerificationData = z.infer<typeof mfaVerificationSchema>;

export const passwordStrengthSchema = z.object({
  score: z.number().min(0).max(4),
  feedback: z.array(z.string()),
  hasLowerCase: z.boolean(),
  hasUpperCase: z.boolean(),
  hasNumbers: z.boolean(),
  hasSpecialChars: z.boolean(),
  length: z.number(),
});

export type PasswordStrengthData = z.infer<typeof passwordStrengthSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  ipAddress: z.string(),
  userAgent: z.string(),
  isActive: z.boolean(),
  createdAt: z.string(),
  expiresAt: z.string(),
  lastSeen: z.string(),
});

export type SessionData = z.infer<typeof sessionSchema>;

export const donationRegistryFormSchema = z.object({
  projectId: z.string().min(1),
  seqNo: z.coerce.number().nullable().optional(),
  province: z.enum(provinces),
  letterRequest: z.enum(docStatuses),
  letterRequestUrl: z.string().url().nullable().optional().or(z.literal("")),
  endorsement: z.enum(docStatuses),
  endorsementUrl: z.string().url().nullable().optional().or(z.literal("")),
  equipmentList: z.enum(docStatuses),
  equipmentListUrl: z.string().url().nullable().optional().or(z.literal("")),
  par: z.enum(docStatuses),
  parUrl: z.string().url().nullable().optional().or(z.literal("")),
  tafr: z.enum(docStatuses),
  tafrUrl: z.string().url().nullable().optional().or(z.literal("")),
  ptr: z.enum(docStatuses),
  ptrUrl: z.string().url().nullable().optional().or(z.literal("")),
  itr: z.enum(docStatuses),
  itrUrl: z.string().url().nullable().optional().or(z.literal("")),
  remarks: z.string().nullable().optional(),
});

export type DonationRegistryFormData = z.infer<
  typeof donationRegistryFormSchema
>;

export const liquidationDocChecklistFormSchema = z.object({
  projectId: z.string().min(1),
  seqNo: z.coerce.number().nullable().optional(),
  dateReleased: z.string().nullable().optional(),
  implementationStart: z.string().nullable().optional(),
  implementationEnd: z.string().nullable().optional(),
  afr: z.boolean().default(false),
  terminalReports: z.boolean().default(false),
  par: z.boolean().default(false),
  lep: z.boolean().default(false),
  personnelList: z.boolean().default(false),
  rci: z.boolean().default(false),
  rd: z.boolean().default(false),
  copyOfOr: z.boolean().default(false),
  jev: z.boolean().default(false),
  insuranceWarranty: z.boolean().default(false),
  scheduleAP: z.boolean().default(false),
  reportIncome: z.boolean().default(false),
  certCompletion: z.boolean().default(false),
  form14: z.boolean().default(false),
  status: z.string().default("PENDING"),
  remarks: z.string().nullable().optional(),
  forDonation: z.string().nullable().optional(),
  acctAfr: z.boolean().default(false),
  acctLep: z.boolean().default(false),
});

export type LiquidationDocChecklistFormData = z.infer<
  typeof liquidationDocChecklistFormSchema
>;

export const budgetAllocationFormSchema = z.object({
  province: z.enum(budgetProvinces),
  year: z.coerce.number().min(2021).max(2030),
  allotted: z.coerce.number().min(0).default(0),
  ciiGia: z.coerce.number().min(0).default(0),
  leverageFund: z.coerce.number().min(0).default(0),
  dostInvested: z.coerce.number().min(0).default(0),
  actualUtilized: z.coerce.number().min(0).default(0),
  counterpart: z.coerce.number().min(0).default(0),
  cest2: z.coerce.number().min(0).default(0),
  others: z.coerce.number().min(0).default(0),
});

export type BudgetAllocationFormData = z.infer<
  typeof budgetAllocationFormSchema
>;

export const docChecklistStatuses = [
  "COMPLETE",
  "PENDING",
  "LIQUIDATED",
] as const;

export const docChecklistLabels: Record<string, string> = {
  afr: "AFR",
  terminalReports: "Terminal Reports w/ Pictures",
  par: "PAR",
  lep: "LEP",
  personnelList: "List of Personnel Involved",
  rci: "RCI",
  rd: "RD",
  copyOfOr: "Copy of OR for Return of UB",
  jev: "JEV for Equipment Procurement",
  insuranceWarranty: "Insurance/Warranty",
  scheduleAP: "Schedule of Accounts Payable",
  reportIncome: "Report of Income/Interest",
  certCompletion: "Certificate of Completion & Acceptance",
  form14: "Form 14",
};

// -- ADDED TYPES --
export type Role = (typeof userRoles)[number];
export type PortalUserRole = (typeof portalUserRoles)[number];

export interface User {
  id: string;
  role: Role;
  province?: string | null;
  email?: string | null;
  permissions?: string[];
  permissionsFromRoleProfile?: boolean;
}

export interface Project {
  id: string;
  province: string;
  projectLeaderEmail?: string | null;
  secondaryProjectLeaderEmail?: string | null;
  isDraft?: boolean;
}
