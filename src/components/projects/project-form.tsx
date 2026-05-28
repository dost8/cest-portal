"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { type ProjectFormData } from "@/lib/types";
import {
  Loader2,
  Save,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/page-layout";

// Steps
import { StepBasicInfo } from "./form-steps/step-basic-info";
import { StepTimeline } from "./form-steps/step-timeline";
import { StepFunding } from "./form-steps/step-funding";
import { StepBeneficiaries } from "./form-steps/step-beneficiaries";
import { StepTechnology } from "./form-steps/step-technology";
import { StepLiquidation } from "./form-steps/step-liquidation";
import { StepNarrative } from "./form-steps/step-narrative";
import { logger } from "@/lib/logger";
import { applyCompletedProjectLiquidationRule } from "@/lib/project-status";
import { useTranslation } from "@/hooks/use-translation";

interface ProjectFormProps {
  initialData?: Partial<ProjectFormData> & { id?: string };
  mode: "create" | "edit";
}

export function ProjectForm({ initialData, mode }: ProjectFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  // Determine back button URL based on referrer
  const getBackUrl = () => {
    if (mode === "create") {
      return "/projects";
    }

    // For edit mode, check if coming from view project page
    const fromView = searchParams.get("from") === "view";
    const projectId = initialData?.id;

    if (fromView && projectId) {
      return `/projects/${projectId}`;
    }

    return "/projects";
  };

  const getBackLabel = () => {
    if (mode === "create") {
      return t("projects.form.backToProjects");
    }

    const fromView = searchParams.get("from") === "view";

    if (fromView) {
      return t("projects.form.backToProject");
    }

    return t("projects.form.backToProjects");
  };

  const steps = [
    t("projects.step.basicInfo"),
    t("projects.step.timelineStatus"),
    t("projects.step.funding"),
    t("projects.step.beneficiaries"),
    t("projects.step.technology"),
    t("projects.step.liquidation"),
    t("projects.step.narrative"),
  ];

  // Map each form field to the step index it lives on, so we can jump to the
  // first broken step when validation fails.
  const fieldStepMap: Record<string, number> = {
    cestCode: 0,
    title: 0,
    projectType: 0,
    year: 0,
    province: 0,
    implementingAgency: 0,
    projectLeader: 0,
    projectLeaderEmail: 0,
    projectLeaderMobile: 0,
    secondaryImplementingAgency: 0,
    secondaryProjectLeader: 0,
    secondaryProjectLeaderEmail: 0,
    secondaryProjectLeaderMobile: 0,
    agencyEmail: 0,
    agencyContactPerson: 0,
    agencyMobile: 0,
    projectStart: 1,
    projectEnd: 1,
    semestralDeadline: 1,
    semestralReportingDeadline: 1,
    extensionRealignment: 1,
    status: 1,
    firstSemestralDeadline: 1,
    secondSemestralDeadline: 1,
    fundSource: 2,
    dostFunding: 2,
    counterpartFunding: 2,
    totalFunding: 2,
    secondaryFundingSource: 2,
    secondaryFunding: 2,
    dateOfFundRelease: 2,
    checkLddapNo: 2,
    liquidationDueDate: 2,
    liquidationStatus: 2,
    nameOfGroupBeneficiaries: 3,
    noOfCommunities: 3,
    noOfGroupBeneficiaries: 3,
    individualBeneficiariesMale: 3,
    individualBeneficiariesFemale: 3,
    noOfIndividualBeneficiaries: 3,
    donationStatus: 3,
    technologyDeployed: 4,
    specificTechDeployed: 4,
    noOfTechnologiesDeployed: 4,
    cestHealth: 4,
    cestEconomic: 4,
    cestDrrm: 4,
    cestEnvironmental: 4,
    cestHrd: 4,
    trainingToBeConducted: 4,
    dateLiquidated: 5,
    amountLiquidated: 5,
    unexpendedBudget: 5,
    utilizationOfFundsStatus: 5,
    objectives: 6,
    accomplishments: 6,
    impactToLocality: 6,
    remarks: 6,
    driveLink: 6,
  };

  const handleInvalid = (fieldErrors: Record<string, any>) => {
    const errorFields = Object.keys(fieldErrors);
    const firstStep = errorFields.reduce((min, field) => {
      const step = fieldStepMap[field] ?? 0;
      return step < min ? step : min;
    }, steps.length - 1);
    setCurrentStep(firstStep);
    toast({
      title: t("projects.form.validationTitle"),
      description: t("projects.form.validationDescription", {
        fields: errorFields.join(", "),
      }),
      variant: "destructive",
    });
  };

  const form = useForm<ProjectFormData>({
    defaultValues: {
      cestCode: "",
      title: "",
      year: new Date().getFullYear(),
      province: "LEYTE",
      implementingAgency: "",
      projectLeader: "",
      fundSource: "DOST",
      dostFunding: 0,
      totalFunding: 0,
      status: "ONGOING",
      liquidationStatus: "FOR_LIQUIDATION",
      donationStatus: "NOT_APPLICABLE",
      technologyDeployed: [],
      cestEntryPoints: [],
      isDraft: false,
      ...initialData,
    },
  });

  const {
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { isDirty },
  } = form;
  const watchedStatus = watch("status");
  const watchedLiquidationStatus = watch("liquidationStatus");

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const nextLifecycle = applyCompletedProjectLiquidationRule({
      status: watchedStatus,
      liquidationStatus: watchedLiquidationStatus,
    });

    if (nextLifecycle.liquidationStatus !== watchedLiquidationStatus) {
      setValue(
        "liquidationStatus",
        nextLifecycle.liquidationStatus as ProjectFormData["liquidationStatus"],
        {
          shouldDirty: true,
        },
      );
    }
  }, [setValue, watchedLiquidationStatus, watchedStatus]);

  const onSubmit = async (data: ProjectFormData) => {
    setSaving(true);
    try {
      const url =
        mode === "create"
          ? "/api/projects"
          : `/api/projects/${initialData?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json();
        // If validation errors are returned, show them
        if (err.errors) {
          if (Array.isArray(err.errors)) {
            throw new Error(
              err.errors.map((e: any) => e.message || e).join(", "),
            );
          } else if (typeof err.errors === "object") {
            const messages = Object.entries(err.errors)
              .map(
                ([field, msgs]) =>
                  `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : msgs}`,
              )
              .join(" | ");
            throw new Error(messages);
          }
          throw new Error(t("projects.form.validationFailed"));
        }
        throw new Error(err.message || t("projects.form.saveFailed"));
      }

      const result = await res.json();
      const projectId = result.data?.id || result.id;
      toast({
        title:
          mode === "create"
            ? t("projects.form.created")
            : t("projects.form.updated"),
        description: t("projects.form.savedDescription", {
          code: data.cestCode,
        }),
      });
      router.push(`/projects/${projectId}`);
      router.refresh();
    } catch (error: any) {
      toast({
        title: t("projects.form.error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsDraft = async () => {
    // Bypass handleSubmit validation so partial drafts can be saved.
    // Get the current raw form values and force isDraft = true before submitting.
    const values = getValues();
    await onSubmit({ ...values, isDraft: true });
  };

  const suggestCestCode = () => {
    const year = watch("year");
    const shortYear = String(year).slice(-2);
    setValue("cestCode", `CEST-${shortYear}-`, { shouldDirty: true });
  };

  return (
    <form
      onSubmit={(e) => {
        logger.info("Form submit event triggered");
        handleSubmit(onSubmit, handleInvalid)(e);
      }}
      className="space-y-6"
    >
      <PageHeader
        title={
          mode === "create" ? t("projects.form.addNew") : t("projects.edit")
        }
        description={
          mode === "create"
            ? t("projects.form.createDescription")
            : t("projects.form.updateDescription")
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={getBackUrl()}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {getBackLabel()}
              </Link>
            </Button>
            {mode === "create" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveAsDraft}
                disabled={saving}
              >
                {t("projects.form.saveAsDraft")}
              </Button>
            )}
            <Button type="submit" size="sm" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Save className="mr-2 h-4 w-4" />
              {mode === "create"
                ? t("projects.form.createProject")
                : t("projects.form.saveChanges")}
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-1 overflow-x-auto pb-2">
        {steps.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setCurrentStep(i)}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              i === currentStep
                ? "bg-primary text-primary-foreground"
                : i < currentStep
                  ? "bg-primary/20 text-primary"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] border border-current">
              {i + 1}
            </span>
            {label}
          </button>
        ))}
      </div>

      {currentStep === 0 && (
        <StepBasicInfo
          form={form}
          mode={mode}
          suggestCestCode={suggestCestCode}
        />
      )}

      {currentStep === 1 && <StepTimeline form={form} />}

      {currentStep === 2 && <StepFunding form={form} />}

      {currentStep === 3 && <StepBeneficiaries form={form} />}

      {currentStep === 4 && <StepTechnology form={form} />}

      {currentStep === 5 && <StepLiquidation form={form} />}

      {currentStep === 6 && <StepNarrative form={form} />}

      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
          disabled={currentStep === 0}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          {t("common.previous")}
        </Button>
        <span className="text-sm text-muted-foreground">
          {t("projects.form.stepOf", {
            current: currentStep + 1,
            total: steps.length,
          })}
        </span>
        {currentStep < steps.length - 1 ? (
          <Button
            type="button"
            onClick={() =>
              setCurrentStep((s) => Math.min(steps.length - 1, s + 1))
            }
          >
            {t("common.next")}
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <Save className="mr-2 h-4 w-4" />
            {mode === "create"
              ? t("projects.form.createProject")
              : t("projects.form.saveChanges")}
          </Button>
        )}
      </div>
    </form>
  );
}
