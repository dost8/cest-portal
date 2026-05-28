/**
 * Sidebar Navigation
 *
 * Main navigation menu with:
 * - Role-based access control (RBAC) for menu items
 * - Grouped navigation sections
 * - Mobile responsive drawer behavior
 * - Active state highlighting
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/lib/store";
import {
  MessageSquare,
  LayoutDashboard,
  ClipboardList,
  MapPinned,
  BellRing,
  Megaphone,
  BarChart3,
  Users,
  Settings,
  ChevronLeft,
  CircleDollarSign,
  BookMarked,
  ClipboardCheck,
  FileSpreadsheet,
  ChartColumnBig,
  UserCog,
  SlidersHorizontal,
  LucideIcon,
  ReceiptText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";
import {
  Permissions,
  Permission,
  ROLE_PERMISSIONS,
  type Role,
} from "@/config/permissions";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

interface SidebarProps {
  userRole: string;
  userPermissions: string[];
  permissionsFromRoleProfile?: boolean;
}

// Defines navigation structure with permission requirements
const navGroups: NavGroup[] = [
  {
    title: "nav.group.overview",
    items: [
      {
        href: "/dashboard",
        label: "nav.dashboard",
        icon: LayoutDashboard,
        permission: Permissions.PROJECT_VIEW,
      },
      {
        href: "/announcements",
        label: "nav.announcements",
        icon: Megaphone,
        permission: Permissions.PROJECT_VIEW,
      },
      {
        href: "/chat",
        label: "nav.chat",
        icon: MessageSquare,
        permission: Permissions.PROJECT_VIEW,
      },
    ],
  },
  {
    title: "nav.group.projects",
    items: [
      {
        href: "/projects",
        label: "nav.projects",
        icon: ClipboardList,
        permission: Permissions.PROJECT_VIEW,
      },
    ],
  },
  {
    title: "nav.group.monitoring",
    items: [
      {
        href: "/logbook",
        label: "nav.logbook",
        icon: BookMarked,
        permission: Permissions.LOGBOOK_VIEW,
      },
      {
        href: "/checklists",
        label: "nav.checklists",
        icon: ClipboardCheck,
        permission: Permissions.CHECKLIST_DOC_VIEW,
      },
    ],
  },
  {
    title: "nav.group.resources",
    items: [
      {
        href: "/dost-forms",
        label: "nav.dostForms",
        icon: FileSpreadsheet,
        permission: Permissions.PROJECT_VIEW,
      },
      {
        href: "/budget",
        label: "nav.budget",
        icon: CircleDollarSign,
        permission: Permissions.BUDGET_VIEW,
      },
    ],
  },
  {
    title: "nav.group.analytics",
    items: [
      {
        href: "/quarterly-reports",
        label: "quarterly.title",
        icon: ChartColumnBig,
        permission: Permissions.REPORT_VIEW,
      },
      {
        href: "/fund-utilization",
        label: "nav.fundUtilization",
        icon: ReceiptText,
        permission: Permissions.FUND_UTIL_VIEW,
      },
      {
        href: "/map",
        label: "nav.map",
        icon: MapPinned,
        permission: Permissions.PROJECT_GEO_VIEW,
      },
      {
        href: "/notifications",
        label: "nav.notifications",
        icon: BellRing,
        permission: Permissions.PROJECT_NOTIFICATIONS_VIEW,
      },
      {
        href: "/reports",
        label: "nav.reports",
        icon: BarChart3,
        permission: Permissions.REPORT_VIEW,
      },
    ],
  },
  {
    title: "nav.group.system",
    items: [
      {
        href: "/users",
        label: "users.title",
        icon: Users,
        permission: Permissions.USER_VIEW,
      },
      {
        href: "/admin/roles",
        label: "nav.roleManagement",
        icon: UserCog,
        permission: Permissions.SETTINGS_MANAGE,
      },
      {
        href: "/settings",
        label: "nav.platformConfiguration",
        icon: SlidersHorizontal,
        permission: Permissions.SETTINGS_MANAGE,
      },
      {
        href: "/notifications/settings",
        label: "notif.settings",
        icon: Settings,
        permission: Permissions.SETTINGS_MANAGE,
      },
    ],
  },
];

export function Sidebar({
  userRole,
  userPermissions,
  permissionsFromRoleProfile = false,
}: SidebarProps) {
  const pathname = usePathname();
  const { isOpen, toggle, setOpen } = useSidebarStore();
  const { t } = useTranslation();

  // Lock body scroll when mobile overlay is open
  useEffect(() => {
    if (isOpen && typeof window !== "undefined" && window.innerWidth < 1024) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    const handleResize = () => {
      // Auto-collapses sidebar on smaller screens
      setOpen(window.innerWidth >= 1024);
    };
    handleResize();

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [setOpen]);

  const rolePermissions = ROLE_PERMISSIONS[userRole as Role] || [];
  const effectivePermissions =
    (permissionsFromRoleProfile || userPermissions.length > 0) &&
    userRole !== "ADMIN"
      ? userPermissions
      : rolePermissions;

  const can = (permission: Permission) => {
    if (userRole === "ADMIN") return true;
    return effectivePermissions.includes(permission);
  };

  // Filters nav items based on the server-provided session snapshot to keep
  // the first client render identical to the server render during hydration.
  const filteredGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => can(item.permission)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={toggle}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "fixed left-0 top-[3.75rem] z-40 h-[calc(100vh-3.75rem)] w-64 transition-transform duration-200 ease-in-out lg:translate-x-0 flex flex-col",
          "bg-sidebar shadow-lg lg:shadow-none",
          isOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-4 py-3 lg:hidden border-b border-white/10">
            <span className="text-sm font-semibold text-white">
              {t("nav.navigation")}
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              className="text-white/70 hover:bg-white/10 hover:text-white h-7 w-7"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3 overscroll-contain">
            {filteredGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white/40">
                  {t(group.title)}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (item.href !== "/" &&
                        pathname.startsWith(item.href) &&
                        !filteredGroups.some((g) =>
                          g.items.some(
                            (other) =>
                              other.href !== item.href &&
                              other.href.startsWith(item.href) &&
                              (pathname === other.href ||
                                pathname.startsWith(other.href + "/")),
                          ),
                        ));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => {
                          if (window.innerWidth < 1024) toggle();
                        }}
                        className={cn(
                          "flex min-w-0 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all duration-150",
                          isActive
                            ? "bg-sidebar-accent text-white shadow-sm"
                            : "text-white/70 hover:bg-white/10 hover:text-white",
                        )}
                      >
                        <item.icon
                          className={cn(
                            "h-4 w-4 flex-shrink-0",
                            isActive ? "text-white" : "text-white/50",
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {t(item.label)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
}
