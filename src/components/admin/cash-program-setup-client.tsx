"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { DataTableCard } from "@/components/layout/data-table-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import {
  CASH_PROGRAM_PROVINCES,
  CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
  serializeCashProgramSignatoryMap,
  type CashProgramSignatories,
  type CashProgramSignatoryMap,
} from "@/lib/cash-program-config";

interface CashProgramSetupClientProps {
  initialSignatoriesByProvince: CashProgramSignatoryMap;
}

export function CashProgramSetupClient({
  initialSignatoriesByProvince,
}: CashProgramSetupClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [signatoriesByProvince, setSignatoriesByProvince] =
    useState<CashProgramSignatoryMap>(initialSignatoriesByProvince);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const updateSignatory = (
    province: string,
    field: keyof CashProgramSignatories,
    value: string,
  ) => {
    setSignatoriesByProvince((current) => ({
      ...current,
      [province]: {
        ...current[province],
        [field]: value,
      },
    }));
    setDirty(true);
  };

  const saveSignatories = async () => {
    setSaving(true);
    try {
      const response = await fetch(
        "/api/admin/system-settings?group=cash_program_setup",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            values: {
              [CASH_PROGRAM_SIGNATORIES_SETTING_KEY]:
                serializeCashProgramSignatoryMap(signatoriesByProvince),
            },
          }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || t("settings.cash.saveFailed"));
      }

      setDirty(false);
      router.refresh();
      toast({ title: t("settings.cash.saved") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("settings.cash.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const renderField = (
    province: string,
    field: keyof CashProgramSignatories,
    label: string,
  ) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`cash-program-${province}-${field}`} className="sr-only">
        {label}
      </Label>
      <Input
        id={`cash-program-${province}-${field}`}
        value={signatoriesByProvince[province]?.[field] ?? ""}
        onChange={(event) =>
          updateSignatory(province, field, event.target.value)
        }
        disabled={saving}
        className="h-9 min-w-[11rem] text-sm"
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {t("settings.cash.title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("settings.cash.description")}
          </p>
        </div>
        <Button
          type="button"
          onClick={saveSignatories}
          disabled={!dirty || saving}
        >
          <Save className="mr-2 h-4 w-4" />
          {saving ? t("settings.savingEllipsis") : t("settings.cash.saveSetup")}
        </Button>
      </div>

      <DataTableCard>
        <div className="border-b bg-muted/30 px-3 py-3 sm:px-4">
          <h3 className="text-sm font-semibold sm:text-base">
            {t("settings.cash.pdfSignatories")}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                <th className="w-40 px-3 py-2">
                  {t("settings.cash.province")}
                </th>
                <th className="px-3 py-2">
                  {t("settings.cash.preparedByName")}
                </th>
                <th className="px-3 py-2">
                  {t("settings.cash.preparedByDesignation")}
                </th>
                <th className="px-3 py-2">
                  {t("settings.cash.approvedByName")}
                </th>
                <th className="px-3 py-2">
                  {t("settings.cash.approvedByDesignation")}
                </th>
              </tr>
            </thead>
            <tbody>
              {CASH_PROGRAM_PROVINCES.map((province) => (
                <tr key={province.code} className="border-b last:border-0">
                  <td className="px-3 py-2 font-medium">{province.label}</td>
                  <td className="px-3 py-2">
                    {renderField(
                      province.code,
                      "preparedByName",
                      t("settings.cash.preparedByNameFor", {
                        province: province.label,
                      }),
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {renderField(
                      province.code,
                      "preparedByDesignation",
                      t("settings.cash.preparedByDesignationFor", {
                        province: province.label,
                      }),
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {renderField(
                      province.code,
                      "approvedByName",
                      t("settings.cash.approvedByNameFor", {
                        province: province.label,
                      }),
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {renderField(
                      province.code,
                      "approvedByDesignation",
                      t("settings.cash.approvedByDesignationFor", {
                        province: province.label,
                      }),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataTableCard>
    </div>
  );
}
