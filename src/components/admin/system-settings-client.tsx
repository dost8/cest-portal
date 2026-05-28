"use client";

import { type ReactNode, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { RefreshCw, RotateCcw } from "lucide-react";
import { DataTableCard } from "@/components/layout/data-table-layout";
import { PageLayout } from "@/components/layout/page-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  dashboardTabLinkActiveClassName,
  dashboardTabLinkClassName,
  dashboardTabLinkInactiveClassName,
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import type { PublicSystemSetting } from "@/lib/system-settings";

interface ApiGroup {
  id: string;
  title: string;
  description: string;
  keys: string[];
}

interface SystemSettingsClientProps {
  initialGroups: ApiGroup[];
  initialSettings: PublicSystemSetting[];
  checklistSetup?: ReactNode;
  cashProgramSetup?: ReactNode;
  emailTemplates?: ReactNode;
  quarterlyReportSetup?: ReactNode;
}

type ConfigurationTab =
  | "platform"
  | "email-templates"
  | "quarterly-report-setup"
  | "checklist-setup"
  | "cash-program-setup";

const CONFIGURATION_TABS: Array<{
  value: ConfigurationTab;
  labelKey: string;
}> = [
  { value: "platform", labelKey: "settings.tabs.portalControls" },
  { value: "email-templates", labelKey: "settings.tabs.emailTemplates" },
  { value: "checklist-setup", labelKey: "settings.tabs.checklistSetup" },
  {
    value: "quarterly-report-setup",
    labelKey: "settings.tabs.quarterlyReportsSetup",
  },
  { value: "cash-program-setup", labelKey: "settings.tabs.cashProgramSetup" },
];

export function SystemSettingsClient({
  initialGroups,
  initialSettings,
  checklistSetup,
  cashProgramSetup,
  emailTemplates,
  quarterlyReportSetup,
}: SystemSettingsClientProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [groups] = useState(initialGroups);
  const [settings, setSettings] = useState(initialSettings);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialSettings.map((setting) => [setting.key, setting.value]),
    ),
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const activeConfigurationTab = useMemo<ConfigurationTab>(() => {
    const currentTab = searchParams.get("tab");
    if (CONFIGURATION_TABS.some((tab) => tab.value === currentTab)) {
      return currentTab as ConfigurationTab;
    }

    return "platform";
  }, [searchParams]);

  const buildConfigurationTabHref = (value: ConfigurationTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", value);
    return `${pathname}?${params.toString()}`;
  };

  const settingsByKey = useMemo(
    () => new Map(settings.map((setting) => [setting.key, setting])),
    [settings],
  );

  const applySettings = (nextSettings: PublicSystemSetting[]) => {
    setSettings(nextSettings);
    setValues(
      Object.fromEntries(
        nextSettings.map((setting) => [setting.key, setting.value]),
      ),
    );
  };

  const updateValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const refreshSettings = async () => {
    setRefreshing(true);
    try {
      const response = await fetch(
        "/api/admin/system-settings?surface=platform",
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("Failed to refresh settings");
      const data = await response.json();
      applySettings(data.settings);
      toast({ title: t("settings.reloaded") });
    } catch (error: any) {
      toast({
        title: t("settings.reloadFailed"),
        description: error.message || t("settings.refreshFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setRefreshing(false);
    }
  };

  const saveSetting = async (key: string, value: string) => {
    const previousValue = values[key] ?? "";
    updateValue(key, value);
    setSavingKey(key);
    try {
      const response = await fetch(
        "/api/admin/system-settings?surface=platform",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ values: { [key]: value } }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to save settings");
      }

      const data = await response.json();
      applySettings(data.settings);
      toast({
        title: t("settings.saved"),
        description: t("settings.savedDescription"),
      });
    } catch (error: any) {
      updateValue(key, previousValue);
      toast({
        title: t("settings.saveFailed"),
        description: error.message || t("settings.saveFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSavingKey(null);
    }
  };

  const clearOverride = async (key: string) => {
    setSavingKey(key);
    try {
      const response = await fetch(
        "/api/admin/system-settings?surface=platform",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys: [key] }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to clear override");
      }

      const data = await response.json();
      applySettings(data.settings);
      toast({ title: t("settings.overrideCleared") });
    } catch (error: any) {
      toast({
        title: t("settings.clearFailed"),
        description: error.message || t("settings.clearFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSavingKey(null);
    }
  };

  const renderField = (setting: PublicSystemSetting) => {
    const value = values[setting.key] ?? "";
    const isSaving = savingKey === setting.key;
    const settingsBusy = savingKey !== null || refreshing;
    const placeholder = setting.isSecret
      ? setting.maskedValue || t("settings.notConfigured")
      : setting.placeholder || "";

    return (
      <div
        key={setting.key}
        className="rounded-md border border-border bg-background p-4"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor={setting.key} className="text-sm font-semibold">
                {setting.label}
              </Label>
              {setting.isSecret && (
                <Badge variant="secondary" className="h-5 px-2 text-[11px]">
                  {t("settings.secret")}
                </Badge>
              )}
              {isSaving && (
                <Badge
                  variant="outline"
                  className="h-5 border-sky-200 bg-sky-50 px-2 text-[11px] text-sky-700"
                >
                  {t("settings.saving")}
                </Badge>
              )}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {setting.description}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!setting.hasOverride || settingsBusy}
            onClick={() => clearOverride(setting.key)}
            aria-label={t("settings.resetAria", { label: setting.label })}
            title={t("settings.resetTitle")}
            className="h-8 shrink-0"
          >
            <RotateCcw className="mr-2 h-3.5 w-3.5" />
            {t("settings.reset")}
          </Button>
        </div>

        <div className="mt-3">
          {setting.inputType === "boolean" ? (
            <div className="flex h-10 items-center gap-3">
              <Switch
                checked={value === "true"}
                onCheckedChange={(checked) =>
                  saveSetting(setting.key, checked ? "true" : "false")
                }
                disabled={settingsBusy}
              />
              <span className="text-sm text-muted-foreground">
                {value === "true" ? t("settings.true") : t("settings.false")}
              </span>
            </div>
          ) : setting.inputType === "textarea" ? (
            <Textarea
              id={setting.key}
              value={value}
              placeholder={placeholder}
              disabled={settingsBusy}
              onChange={(event) => updateValue(setting.key, event.target.value)}
              onBlur={(event) => {
                if (
                  event.target.value !==
                  (settingsByKey.get(setting.key)?.value ?? "")
                ) {
                  saveSetting(setting.key, event.target.value);
                }
              }}
              className="min-h-24 font-mono text-sm"
            />
          ) : (
            <Input
              id={setting.key}
              type={
                setting.inputType === "password"
                  ? "password"
                  : setting.inputType
              }
              value={value}
              placeholder={placeholder}
              disabled={settingsBusy}
              onChange={(event) => updateValue(setting.key, event.target.value)}
              onBlur={(event) => {
                if (
                  event.target.value !==
                  (settingsByKey.get(setting.key)?.value ?? "")
                ) {
                  saveSetting(setting.key, event.target.value);
                }
              }}
              className="font-mono text-sm"
            />
          )}
        </div>
      </div>
    );
  };

  const renderSettingsGroup = (group: ApiGroup) => {
    const groupSettings = group.keys
      .map((key) => settingsByKey.get(key))
      .filter(Boolean) as PublicSystemSetting[];
    const title =
      group.id === "platform" ? t("settings.availabilitySignIn") : group.title;

    return (
      <DataTableCard key={group.id}>
        <div className="flex flex-col gap-3 border-b bg-muted/30 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div>
            <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
            <p className="text-xs text-muted-foreground">
              {group.id === "platform"
                ? t("settings.availabilitySignInDescription")
                : group.description}
            </p>
          </div>
        </div>
        <div className="space-y-3 p-3 sm:p-4">
          {groupSettings.map(renderField)}
        </div>
      </DataTableCard>
    );
  };

  const platformActions = (
    <Button
      type="button"
      variant="outline"
      onClick={refreshSettings}
      disabled={refreshing || savingKey !== null}
      title={t("settings.reloadTitle")}
    >
      <RefreshCw className={cn("mr-2 h-4 w-4", refreshing && "animate-spin")} />
      {t("settings.reload")}
    </Button>
  );

  return (
    <PageLayout
      header={{
        title: t("settings.platformConfiguration"),
        description: t("settings.managePlatformSettings"),
      }}
    >
      <div className="space-y-4">
        <div
          className={cn(
            "flex w-full flex-wrap rounded-lg bg-muted text-muted-foreground",
            dashboardTabsListClassName,
          )}
        >
          {CONFIGURATION_TABS.map((tab) => (
            <Link
              key={tab.value}
              href={buildConfigurationTabHref(tab.value)}
              scroll={false}
              className={cn(
                dashboardTabLinkClassName,
                dashboardTabsTriggerClassName,
                "min-w-[9rem] flex-1 whitespace-nowrap",
                activeConfigurationTab === tab.value
                  ? dashboardTabLinkActiveClassName
                  : dashboardTabLinkInactiveClassName,
              )}
            >
              <span className="truncate">{t(tab.labelKey)}</span>
            </Link>
          ))}
        </div>

        {activeConfigurationTab === "platform" ? (
          <div className="space-y-4 sm:space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {t("settings.portalControls")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("settings.portalControlsDescription")}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {platformActions}
              </div>
            </div>
            <div className="space-y-4">{groups.map(renderSettingsGroup)}</div>
          </div>
        ) : null}

        {activeConfigurationTab === "email-templates" ? emailTemplates : null}
        {activeConfigurationTab === "quarterly-report-setup"
          ? quarterlyReportSetup
          : null}
        {activeConfigurationTab === "checklist-setup" ? checklistSetup : null}
        {activeConfigurationTab === "cash-program-setup"
          ? cashProgramSetup
          : null}
      </div>
    </PageLayout>
  );
}
