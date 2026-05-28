/** RBAC resources, actions, role defaults, and route guards. */

import { userRoles } from "@/lib/types";

export type Role = (typeof userRoles)[number];

export const Resources = {
  PROJECT: "project",
  BUDGET: "budget",
  TRACKER: "tracker",
  USER: "user",
  REPORT: "report",
  SETTINGS: "settings",
  SYSTEM: "system",
  FUND_UTIL: "fundutil",
} as const;

export type Resource = (typeof Resources)[keyof typeof Resources];

export const Actions = {
  CREATE: "create",
  READ: "read",
  UPDATE: "update",
  DELETE: "delete",
  MANAGE: "manage", // Full access
} as const;

export type Action = (typeof Actions)[keyof typeof Actions];

// Define granular permissions
export const Permissions = {
  // Project Permissions
  PROJECT_VIEW: "project:read",
  PROJECT_CREATE: "project:create",
  PROJECT_EDIT: "project:update",
  PROJECT_DELETE: "project:delete",

  // Project Visibility Permissions (Granular)
  PROJECT_FUNDING_VIEW: "project:funding:read",
  PROJECT_BENEFICIARIES_VIEW: "project:beneficiaries:read",
  PROJECT_LIQUIDATION_VIEW: "project:liquidation:read",
  PROJECT_AUDIT_VIEW: "project:audit:read",
  PROJECT_TECHNOLOGY_VIEW: "project:technology:read",
  PROJECT_ECONOMIC_VIEW: "project:economic:read",
  PROJECT_DONATION_VIEW: "project:donation:read",
  PROJECT_INSPECTION_VIEW: "project:inspection:read",
  PROJECT_GEO_VIEW: "project:geo:read",
  PROJECT_NOTIFICATIONS_VIEW: "project:notifications:read",
  PROJECT_NOTIFICATIONS_MANAGE: "project:notifications:manage",

  // Monitoring & Checklist Permissions
  CHECKLIST_DOC_VIEW: "checklist:doc:read",
  CHECKLIST_DOC_MANAGE: "checklist:doc:manage",
  CHECKLIST_DOC_DELETE: "checklist:doc:delete",
  LOGBOOK_VIEW: "logbook:read",
  LOGBOOK_MANAGE: "logbook:manage",
  LOGBOOK_DELETE: "logbook:delete",

  // Resources Permissions
  DONATION_VIEW: "donation:read",
  DONATION_MANAGE: "donation:manage",
  DONATION_DELETE: "donation:delete",

  // Budget Permissions
  BUDGET_VIEW: "budget:read",
  BUDGET_MANAGE: "budget:manage",

  // Tracker Permissions
  TRACKER_VIEW: "tracker:read",
  TRACKER_MANAGE: "tracker:manage",

  // User Management
  USER_VIEW: "user:read",
  USER_MANAGE: "user:manage",

  // Reports
  REPORT_VIEW: "report:read",
  REPORT_MANAGE: "report:manage",

  // Fund Utilization
  FUND_UTIL_VIEW: "fundutil:read",
  FUND_UTIL_MANAGE: "fundutil:manage",

  // System/Settings
  DOST_FORMS_MANAGE: "dost_forms:manage",
  SETTINGS_MANAGE: "settings:manage",
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions];

export const PERMISSION_MODULE_ORDER = [
  "Main Sidebar Access",
  "Projects",
  "Project Details",
  "Map",
  "E-Logbook / Tracker",
  "Checklists",
  "DOST Forms",
  "Budget Allocation",
  "Quarterly Reports and Reports",
  "Fund Utilization",
  "Notifications",
  "User Management",
  "System Settings",
] as const;

export function getPermissionModuleOrder(module: string): number {
  const index = PERMISSION_MODULE_ORDER.findIndex((item) => item === module);
  return index === -1 ? PERMISSION_MODULE_ORDER.length : index;
}

export function getPermissionModule(permission: string): string {
  if (permission === Permissions.PROJECT_VIEW) {
    return "Main Sidebar Access";
  }

  if (permission === Permissions.PROJECT_GEO_VIEW) {
    return "Map";
  }

  if (
    permission === Permissions.PROJECT_CREATE ||
    permission === Permissions.PROJECT_EDIT ||
    permission === Permissions.PROJECT_DELETE
  ) {
    return "Projects";
  }

  if (
    permission === Permissions.PROJECT_NOTIFICATIONS_VIEW ||
    permission === Permissions.PROJECT_NOTIFICATIONS_MANAGE
  ) {
    return "Notifications";
  }

  if (permission.startsWith("project:")) return "Project Details";
  if (permission.startsWith("checklist")) return "Checklists";
  if (permission.startsWith("logbook")) return "E-Logbook / Tracker";
  if (permission.startsWith("donation")) return "Checklists";
  if (permission.startsWith("budget")) return "Budget Allocation";
  if (permission.startsWith("tracker")) return "E-Logbook / Tracker";
  if (permission.startsWith("dost_forms")) return "DOST Forms";
  if (permission.startsWith("user")) return "User Management";
  if (permission.startsWith("report")) return "Quarterly Reports and Reports";
  if (permission.startsWith("fundutil")) return "Fund Utilization";
  if (permission.startsWith("settings")) return "System Settings";
  return "General";
}

export function getPermissionLabel(permission: string): string {
  switch (permission) {
    case Permissions.PROJECT_VIEW:
      return "Open main sidebar pages";
    case Permissions.PROJECT_CREATE:
      return "Add new projects";
    case Permissions.PROJECT_EDIT:
      return "Edit project information";
    case Permissions.PROJECT_DELETE:
      return "Delete projects";
    case Permissions.PROJECT_FUNDING_VIEW:
      return "View funding details";
    case Permissions.PROJECT_BENEFICIARIES_VIEW:
      return "View beneficiaries";
    case Permissions.PROJECT_LIQUIDATION_VIEW:
      return "View liquidation";
    case Permissions.PROJECT_AUDIT_VIEW:
      return "View change history";
    case Permissions.PROJECT_TECHNOLOGY_VIEW:
      return "View technology";
    case Permissions.PROJECT_ECONOMIC_VIEW:
      return "View economic impact";
    case Permissions.PROJECT_DONATION_VIEW:
      return "View donation details";
    case Permissions.PROJECT_INSPECTION_VIEW:
      return "View inspection";
    case Permissions.PROJECT_GEO_VIEW:
      return "View map and locations";
    case Permissions.PROJECT_NOTIFICATIONS_VIEW:
      return "View notifications";
    case Permissions.PROJECT_NOTIFICATIONS_MANAGE:
      return "Send and manage notifications";
    case Permissions.CHECKLIST_DOC_VIEW:
      return "Open Checklists";
    case Permissions.CHECKLIST_DOC_MANAGE:
      return "Add and update checklists";
    case Permissions.CHECKLIST_DOC_DELETE:
      return "Delete checklist items";
    case Permissions.LOGBOOK_VIEW:
      return "View logbook entries";
    case Permissions.LOGBOOK_MANAGE:
      return "Add and update logbook entries";
    case Permissions.LOGBOOK_DELETE:
      return "Delete logbook entries";
    case Permissions.DONATION_VIEW:
      return "View donation records";
    case Permissions.DONATION_MANAGE:
      return "Add and update donation records";
    case Permissions.DONATION_DELETE:
      return "Delete donation records";
    case Permissions.BUDGET_VIEW:
      return "View budget allocations";
    case Permissions.BUDGET_MANAGE:
      return "Add and update budget allocations";
    case Permissions.TRACKER_VIEW:
      return "View tracker entries";
    case Permissions.TRACKER_MANAGE:
      return "Add and update tracker entries";
    case Permissions.USER_VIEW:
      return "View user accounts";
    case Permissions.USER_MANAGE:
      return "Manage user accounts";
    case Permissions.REPORT_VIEW:
      return "Open reports";
    case Permissions.REPORT_MANAGE:
      return "Add and update report data";
    case Permissions.FUND_UTIL_VIEW:
      return "View fund utilization";
    case Permissions.FUND_UTIL_MANAGE:
      return "Add and update fund utilization";
    case Permissions.DOST_FORMS_MANAGE:
      return "Manage DOST forms";
    case Permissions.SETTINGS_MANAGE:
      return "Open system settings";
    default:
      return permission;
  }
}

export function getPermissionDescription(permission: string): string {
  switch (permission) {
    case Permissions.PROJECT_VIEW:
      return "Dashboard, projects, and forms.";
    case Permissions.PROJECT_CREATE:
      return "Create project records.";
    case Permissions.PROJECT_EDIT:
      return "Update project records.";
    case Permissions.PROJECT_DELETE:
      return "Remove project records.";
    case Permissions.PROJECT_FUNDING_VIEW:
      return "See funding and release details.";
    case Permissions.PROJECT_BENEFICIARIES_VIEW:
      return "See beneficiary details.";
    case Permissions.PROJECT_LIQUIDATION_VIEW:
      return "See liquidation details.";
    case Permissions.PROJECT_AUDIT_VIEW:
      return "See project change history.";
    case Permissions.PROJECT_TECHNOLOGY_VIEW:
      return "See technology details.";
    case Permissions.PROJECT_ECONOMIC_VIEW:
      return "See economic impact details.";
    case Permissions.PROJECT_DONATION_VIEW:
      return "See donation details.";
    case Permissions.PROJECT_INSPECTION_VIEW:
      return "See inspection details.";
    case Permissions.PROJECT_GEO_VIEW:
      return "Map and location access.";
    case Permissions.PROJECT_NOTIFICATIONS_VIEW:
      return "See notification history.";
    case Permissions.PROJECT_NOTIFICATIONS_MANAGE:
      return "Send and retry notifications.";
    case Permissions.CHECKLIST_DOC_VIEW:
      return "View checklist records.";
    case Permissions.CHECKLIST_DOC_MANAGE:
      return "Add and update checklists.";
    case Permissions.CHECKLIST_DOC_DELETE:
      return "Delete checklist records.";
    case Permissions.LOGBOOK_VIEW:
      return "View logbook records.";
    case Permissions.LOGBOOK_MANAGE:
      return "Add and update logbook records.";
    case Permissions.LOGBOOK_DELETE:
      return "Delete logbook records.";
    case Permissions.DONATION_VIEW:
      return "View donation records.";
    case Permissions.DONATION_MANAGE:
      return "Add and update donation records.";
    case Permissions.DONATION_DELETE:
      return "Delete donation records.";
    case Permissions.BUDGET_VIEW:
      return "View budget records.";
    case Permissions.BUDGET_MANAGE:
      return "Add and update budget records.";
    case Permissions.TRACKER_VIEW:
      return "View tracker records.";
    case Permissions.TRACKER_MANAGE:
      return "Add and update tracker records.";
    case Permissions.USER_VIEW:
      return "View user accounts.";
    case Permissions.USER_MANAGE:
      return "Manage users and roles.";
    case Permissions.REPORT_VIEW:
      return "View and export reports.";
    case Permissions.REPORT_MANAGE:
      return "Add and update report data.";
    case Permissions.FUND_UTIL_VIEW:
      return "View fund utilization.";
    case Permissions.FUND_UTIL_MANAGE:
      return "Add and update fund utilization.";
    case Permissions.DOST_FORMS_MANAGE:
      return "Manage DOST form files.";
    case Permissions.SETTINGS_MANAGE:
      return "Admin settings access.";
    default:
      return `Permission for ${permission}`;
  }
}

// Default permissions for each role
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: Object.values(Permissions), // Admin has all permissions

  DATA_MANAGER: [
    Permissions.PROJECT_VIEW,
    Permissions.PROJECT_CREATE,
    Permissions.PROJECT_EDIT,
    Permissions.PROJECT_DELETE,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
    Permissions.PROJECT_AUDIT_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
    Permissions.PROJECT_ECONOMIC_VIEW,
    Permissions.PROJECT_DONATION_VIEW,
    Permissions.PROJECT_INSPECTION_VIEW,
    Permissions.PROJECT_GEO_VIEW,
    Permissions.PROJECT_NOTIFICATIONS_VIEW,
    Permissions.PROJECT_NOTIFICATIONS_MANAGE,
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.CHECKLIST_DOC_MANAGE,
    Permissions.CHECKLIST_DOC_DELETE,
    Permissions.LOGBOOK_VIEW,
    Permissions.LOGBOOK_MANAGE,
    Permissions.LOGBOOK_DELETE,
    Permissions.DONATION_VIEW,
    Permissions.DONATION_MANAGE,
    Permissions.DONATION_DELETE,
    Permissions.BUDGET_VIEW,
    Permissions.BUDGET_MANAGE,
    Permissions.TRACKER_MANAGE,
    Permissions.TRACKER_VIEW,
    Permissions.REPORT_VIEW,
    Permissions.REPORT_MANAGE,
    Permissions.USER_VIEW,
    Permissions.FUND_UTIL_VIEW,
    Permissions.FUND_UTIL_MANAGE,
    Permissions.DOST_FORMS_MANAGE,
  ],

  RPMO: [
    Permissions.PROJECT_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
    Permissions.PROJECT_ECONOMIC_VIEW,
    Permissions.PROJECT_DONATION_VIEW,
    Permissions.PROJECT_INSPECTION_VIEW,
    Permissions.PROJECT_GEO_VIEW,
    Permissions.PROJECT_NOTIFICATIONS_VIEW,
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.LOGBOOK_VIEW,
    Permissions.BUDGET_VIEW,
    Permissions.TRACKER_VIEW,
    Permissions.REPORT_VIEW,
    Permissions.FUND_UTIL_VIEW,
  ],

  COORDINATOR: [
    Permissions.PROJECT_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
    Permissions.PROJECT_ECONOMIC_VIEW,
    Permissions.PROJECT_DONATION_VIEW,
    Permissions.PROJECT_INSPECTION_VIEW,
    Permissions.PROJECT_GEO_VIEW,
    Permissions.PROJECT_NOTIFICATIONS_VIEW,
    Permissions.BUDGET_VIEW,
    Permissions.REPORT_VIEW,
    Permissions.FUND_UTIL_VIEW,
  ],

  PROJECT_LEADER: [
    Permissions.PROJECT_VIEW,
    Permissions.PROJECT_EDIT,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
    Permissions.PROJECT_ECONOMIC_VIEW,
    Permissions.PROJECT_DONATION_VIEW,
    Permissions.PROJECT_INSPECTION_VIEW,
    Permissions.PROJECT_GEO_VIEW,
    Permissions.PROJECT_NOTIFICATIONS_VIEW,
    Permissions.PROJECT_AUDIT_VIEW,
  ],
};

// Route mapping for Middleware
// If a user visits a route, they need AT LEAST ONE of the permissions listed.
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  "/dashboard": [Permissions.PROJECT_VIEW],
  "/announcements": [Permissions.PROJECT_VIEW],
  "/chat": [Permissions.PROJECT_VIEW],
  "/dost-forms": [Permissions.PROJECT_VIEW],
  "/projects": [Permissions.PROJECT_VIEW],
  "/quarterly-reports": [Permissions.REPORT_VIEW],
  "/checklists": [
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
  ],
  "/doc-checklist": [Permissions.CHECKLIST_DOC_VIEW],
  "/logbook": [Permissions.LOGBOOK_VIEW, Permissions.TRACKER_VIEW],
  "/donation": [Permissions.DONATION_VIEW],
  "/budget": [Permissions.BUDGET_VIEW],
  "/map": [Permissions.PROJECT_GEO_VIEW],
  "/notifications/settings": [Permissions.SETTINGS_MANAGE],
  "/notifications": [Permissions.PROJECT_NOTIFICATIONS_VIEW],
  "/tracker": [Permissions.TRACKER_VIEW],
  "/reports": [Permissions.REPORT_VIEW],
  "/fund-utilization": [Permissions.FUND_UTIL_VIEW],
  "/users": [Permissions.USER_VIEW],
  "/settings": [Permissions.SETTINGS_MANAGE],
  "/admin": [Permissions.SETTINGS_MANAGE],
};
