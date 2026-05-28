"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Shield,
  Clock,
  Activity,
  ArrowLeft,
  Edit,
  CheckCircle,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { roleLabels, provinceLabels } from "@/lib/types";
import { PageLayout } from "@/components/layout/page-layout";
import { useTranslation } from "@/hooks/use-translation";

interface AuditLog {
  id: string;
  action: string;
  details: string;
  timestamp: string;
}

interface SavedView {
  id: string;
  name: string;
  description: string | null;
  filters: string;
  isDefault: boolean;
  createdAt: string;
}

interface UserProfileProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    province: string | null;
    mobile: string | null;
    active: boolean;
    lastLogin: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    auditLogs: AuditLog[];
    savedViews: SavedView[];
  };
}

export function UserProfileClient({ user }: UserProfileProps) {
  const router = useRouter();
  const { t } = useTranslation();

  const getActionIcon = (action: string) => {
    switch (action) {
      case "CREATE_USER":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "UPDATE_USER":
        return <Edit className="h-4 w-4 text-blue-500" />;
      case "DELETE_USER":
        return <XCircle className="h-4 w-4 text-red-500" />;
      case "LOGIN":
        return <User className="h-4 w-4 text-purple-500" />;
      default:
        return <Activity className="h-4 w-4 text-gray-500" />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case "CREATE_USER":
        return "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800";
      case "UPDATE_USER":
        return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800";
      case "DELETE_USER":
        return "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800";
      case "LOGIN":
        return "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-300 dark:border-gray-700";
    }
  };

  return (
    <PageLayout
      header={{
        title: t("users.profileTitle", { name: user.name }),
        description: t("users.viewActivity"),
        breadcrumbs: [
          { label: t("dashboard.title"), href: "/dashboard" },
          { label: t("users.title"), href: "/users" },
          { label: user.name },
        ],
        actions: (
          <Button variant="outline" onClick={() => router.push("/users")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t("users.backToUsers")}
          </Button>
        ),
      }}
    >
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              {t("users.userInformation")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                <User className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold">{user.name}</h3>
                <Badge variant={user.active ? "default" : "secondary"}>
                  {user.active ? t("users.active") : t("users.inactive")}
                </Badge>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{t("users.email")}:</span>
                <span>{user.email}</span>
              </div>

              <div className="flex items-center gap-2 text-sm">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{t("users.role")}:</span>
                <Badge variant="outline">
                  {roleLabels[user.role] || user.role}
                </Badge>
              </div>

              {user.province && (
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{t("users.province")}:</span>
                  <span>{provinceLabels[user.province]}</span>
                </div>
              )}

              {user.mobile && (
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{t("users.mobile")}:</span>
                  <span>{user.mobile}</span>
                </div>
              )}

              <div className="flex items-center gap-2 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{t("users.joined")}:</span>
                <span>{format(new Date(user.createdAt), "MMM d, yyyy")}</span>
              </div>

              {user.lastLogin && (
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{t("users.lastLogin")}:</span>
                  <span>
                    {format(new Date(user.lastLogin), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                {t("users.recentActivity")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {user.auditLogs.length === 0 ? (
                <EmptyState
                  title={t("users.noActivityRecorded")}
                  description={t("users.noActivityDescription")}
                />
              ) : (
                <div className="space-y-3">
                  {user.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-3 p-3 rounded-lg border"
                    >
                      <div className="mt-1">{getActionIcon(log.action)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge
                            className={getActionColor(log.action)}
                            variant="outline"
                          >
                            {log.action.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {format(
                              new Date(log.timestamp),
                              "MMM d, yyyy HH:mm",
                            )}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {log.details}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {user.savedViews.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.savedViews")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {user.savedViews.map((view) => (
                    <div
                      key={view.id}
                      className="flex items-center justify-between p-3 rounded-lg border"
                    >
                      <div>
                        <h4 className="font-medium">{view.name}</h4>
                        {view.description && (
                          <p className="text-sm text-muted-foreground">
                            {view.description}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {t("users.createdDate", {
                            date: format(
                              new Date(view.createdAt),
                              "MMM d, yyyy",
                            ),
                          })}
                        </p>
                      </div>
                      {view.isDefault && (
                        <Badge variant="secondary">
                          {t("projects.default")}
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </PageLayout>
  );
}
