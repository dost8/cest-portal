"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Save } from "lucide-react";
import { PageLayout } from "@/components/layout/page-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { type EmailTemplateType } from "@/lib/email-templates";
import {
  CONFIGURABLE_EMAIL_TEMPLATE_TYPES,
  getEmailTemplateBodySettingKey,
  getEmailTemplateSubjectSettingKey,
} from "@/lib/email-template-keys";
import type { PublicSystemSetting } from "@/lib/system-settings";
import { cn } from "@/lib/utils";

interface EmailTemplateSettingsClientProps {
  initialSettings: PublicSystemSetting[];
  embedded?: boolean;
}

const tokenExamples = [
  "{{cestCode}}",
  "{{title}}",
  "{{projectLeader}}",
  "{{province}}",
  "{{semestralDeadline}}",
  "{{liquidationDueDate}}",
  "{{projectEnd}}",
  "{{quarter}}",
  "{{year}}",
  "{{deadline}}",
  "{{portalUrl}}",
];

function settingFormValue(setting: PublicSystemSetting) {
  if (
    setting.key === "EMAIL_TEMPLATE_USE_SIGNATURE_IMAGE" &&
    !setting.hasEffectiveValue
  ) {
    return "true";
  }

  return setting.value;
}

function EmailPreview({
  templateType,
  values,
}: {
  templateType: EmailTemplateType;
  values: Record<string, string>;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<{
    subject: string;
    html: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/admin/email-templates/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ templateType, values }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(
            data.message || t("settings.email.previewRenderFailed"),
          );
        }

        setPreview(await response.json());
      } catch (previewError: any) {
        if (previewError.name !== "AbortError") {
          setError(
            previewError.message || t("settings.email.previewRenderFailed"),
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [t, templateType, values]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center">
          <p className="truncate text-sm font-semibold">
            {t("settings.email.preview")}
          </p>
        </div>
        {loading && (
          <Badge variant="secondary">{t("settings.email.rendering")}</Badge>
        )}
      </div>

      <div className="overflow-hidden rounded-md border bg-white">
        <div className="border-b bg-slate-50 px-3 py-2">
          <p className="truncate text-xs font-semibold text-slate-700">
            {t("settings.email.subject")}:{" "}
            {preview?.subject || t("settings.email.renderingEllipsis")}
          </p>
        </div>
        {error ? (
          <div className="p-6 text-sm text-destructive">{error}</div>
        ) : (
          <iframe
            title={t("settings.email.preview")}
            srcDoc={preview?.html || ""}
            className="h-[620px] w-full bg-white"
            referrerPolicy="no-referrer"
            sandbox=""
          />
        )}
      </div>
    </div>
  );
}

export function EmailTemplateSettingsClient({
  initialSettings,
  embedded = false,
}: EmailTemplateSettingsClientProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [settings, setSettings] = useState(initialSettings);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialSettings.map((setting) => [
        setting.key,
        settingFormValue(setting),
      ]),
    ),
  );
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("templates");
  const [selectedTemplate, setSelectedTemplate] =
    useState<EmailTemplateType>("GENERAL");

  const settingsByKey = useMemo(
    () => new Map(settings.map((setting) => [setting.key, setting])),
    [settings],
  );

  const brandingSettings = useMemo(
    () =>
      settings.filter(
        (setting) =>
          setting.group === "email_templates" &&
          !setting.key.match(/^EMAIL_TEMPLATE_[A-Z_]+_(SUBJECT|BODY)$/),
      ),
    [settings],
  );

  const applySettings = (nextSettings: PublicSystemSetting[]) => {
    setSettings(
      nextSettings.filter((setting) => setting.group === "email_templates"),
    );
    setValues(
      Object.fromEntries(
        nextSettings
          .filter((setting) => setting.group === "email_templates")
          .map((setting) => [setting.key, settingFormValue(setting)]),
      ),
    );
    setDirtyKeys(new Set());
  };

  const updateValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setDirtyKeys((current) => new Set(current).add(key));
  };

  const refreshSettings = async () => {
    setRefreshing(true);
    try {
      const response = await fetch(
        "/api/admin/system-settings?group=email_templates",
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("Failed to refresh settings");
      const data = await response.json();
      applySettings(data.settings);
      toast({ title: t("settings.email.refreshed") });
    } catch (error: any) {
      toast({
        title: t("settings.email.refreshFailed"),
        description:
          error.message || t("settings.email.refreshFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setRefreshing(false);
    }
  };

  const saveSettings = async () => {
    if (dirtyKeys.size === 0) return;

    setSaving(true);
    try {
      const payload = Array.from(dirtyKeys).reduce<Record<string, string>>(
        (acc, key) => {
          acc[key] = values[key] ?? "";
          return acc;
        },
        {},
      );

      const response = await fetch(
        "/api/admin/system-settings?group=email_templates",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ values: payload }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to save email templates");
      }

      const data = await response.json();
      applySettings(data.settings);
      toast({
        title: t("settings.email.saved"),
        description: t("settings.email.savedDescription"),
      });
    } catch (error: any) {
      toast({
        title: t("settings.saveFailed"),
        description: error.message || t("settings.email.saveFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const clearOverride = async (key: string) => {
    setSaving(true);
    try {
      const response = await fetch(
        "/api/admin/system-settings?group=email_templates",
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
      setSaving(false);
    }
  };

  const renderField = (setting: PublicSystemSetting) => {
    const value = values[setting.key] ?? "";
    const isDirty = dirtyKeys.has(setting.key);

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
              {isDirty && (
                <Badge
                  variant="outline"
                  className="h-5 border-amber-200 bg-amber-50 px-2 text-[11px] text-amber-700"
                >
                  {t("settings.unsaved")}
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
            disabled={!setting.hasOverride || saving}
            onClick={() => clearOverride(setting.key)}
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
                  updateValue(setting.key, checked ? "true" : "false")
                }
                disabled={saving}
              />
              <span className="text-sm text-muted-foreground">
                {value === "true"
                  ? t("settings.enabled")
                  : t("settings.disabled")}
              </span>
            </div>
          ) : setting.inputType === "textarea" ? (
            <Textarea
              id={setting.key}
              value={value}
              placeholder={
                setting.placeholder ||
                t("settings.email.defaultTemplatePlaceholder")
              }
              disabled={saving}
              onChange={(event) => updateValue(setting.key, event.target.value)}
              className="min-h-28 text-sm"
            />
          ) : (
            <Input
              id={setting.key}
              value={value}
              placeholder={
                setting.placeholder ||
                t("settings.email.defaultTemplatePlaceholder")
              }
              disabled={saving}
              onChange={(event) => updateValue(setting.key, event.target.value)}
              className="text-sm"
            />
          )}
        </div>
      </div>
    );
  };

  const subjectKey = getEmailTemplateSubjectSettingKey(selectedTemplate);
  const bodyKey = getEmailTemplateBodySettingKey(selectedTemplate);
  const subjectSetting = settingsByKey.get(subjectKey);
  const bodySetting = settingsByKey.get(bodyKey);
  const templateLabel = (type: EmailTemplateType) =>
    t(`settings.email.template.${type}`);

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={refreshSettings}
        disabled={refreshing || saving}
      >
        <RefreshCw
          className={cn("mr-2 h-4 w-4", refreshing && "animate-spin")}
        />
        {t("common.refresh")}
      </Button>
      <Button
        type="button"
        onClick={saveSettings}
        disabled={saving || dirtyKeys.size === 0}
      >
        <Save className="mr-2 h-4 w-4" />
        {dirtyKeys.size > 0
          ? t("settings.saveWithCount", { count: dirtyKeys.size })
          : t("common.save")}
      </Button>
    </>
  );

  const content = (
    <>
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList
          className={cn("flex w-full flex-wrap", dashboardTabsListClassName)}
        >
          <TabsTrigger
            value="templates"
            className={cn(
              dashboardTabsTriggerClassName,
              "min-w-[9rem] flex-1 whitespace-nowrap",
            )}
          >
            {t("settings.email.templates")}
          </TabsTrigger>
          <TabsTrigger
            value="branding"
            className={cn(
              dashboardTabsTriggerClassName,
              "min-w-[9rem] flex-1 whitespace-nowrap",
            )}
          >
            {t("settings.email.branding")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(360px,0.95fr)_minmax(420px,1.05fr)]">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-base">
                      {t("settings.email.templateContent")}
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("settings.email.templateContentDescription")}
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>{t("settings.email.emailTemplate")}</Label>
                  <Select
                    value={selectedTemplate}
                    onValueChange={(value) =>
                      setSelectedTemplate(value as EmailTemplateType)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONFIGURABLE_EMAIL_TEMPLATE_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {templateLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {subjectSetting && renderField(subjectSetting)}
                {bodySetting && renderField(bodySetting)}

                <div className="rounded-md border border-dashed bg-muted/30 p-3">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">
                    {t("settings.email.availablePlaceholders")}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {tokenExamples.map((token) => (
                      <Badge
                        key={token}
                        variant="outline"
                        className="text-[11px]"
                      >
                        {token}
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("settings.email.blankUsesDefault")}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {templateLabel(selectedTemplate)}
                </CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("settings.email.previewDescription")}
                </p>
              </CardHeader>
              <CardContent>
                <EmailPreview templateType={selectedTemplate} values={values} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="branding" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {t("settings.email.governmentBranding")}
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("settings.email.governmentBrandingDescription")}
              </p>
            </CardHeader>
            <CardContent className="grid gap-3 xl:grid-cols-2">
              {brandingSettings.map(renderField)}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {t("settings.email.title")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("settings.email.description")}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        </div>
        {content}
      </div>
    );
  }

  return (
    <PageLayout
      header={{
        title: t("settings.email.title"),
        description: t("settings.email.description"),
        breadcrumbs: [
          { label: t("dashboard.title"), href: "/dashboard" },
          { label: t("settings.email.title") },
        ],
        actions,
      }}
    >
      {content}
    </PageLayout>
  );
}
