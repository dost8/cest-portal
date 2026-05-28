"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Mail, Send, Loader2, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { emailTemplateLabels, EmailTemplateType } from "@/lib/email-templates";

interface SendEmailDialogProps {
  projectId: string;
  projectLeaderEmail?: string | null;
  secondaryProjectLeaderEmail?: string | null;
  agencyEmail?: string | null;
  cestCode: string;
  semestralDeadline?: string | null;
  semestralReportingDeadline?: string | null;
  liquidationDueDate?: string | null;
  projectEnd?: string | null;
}

const templateBadgeColor: Record<EmailTemplateType, string> = {
  SEMESTRAL_DUE: "bg-yellow-100 text-yellow-800",
  SEMESTRAL_OVERDUE: "bg-red-100 text-red-800",
  SEMESTRAL_REPORTING_DUE: "bg-yellow-100 text-yellow-800",
  SEMESTRAL_REPORTING_OVERDUE: "bg-red-100 text-red-800",
  LIQUIDATION_DUE: "bg-yellow-100 text-yellow-800",
  LIQUIDATION_OVERDUE: "bg-red-100 text-red-800",
  TIMELINE_EXPIRY: "bg-blue-100 text-blue-800",
  TIMELINE_EXPIRED: "bg-purple-100 text-purple-800",
  GENERAL: "bg-slate-100 text-slate-800",
  LIQUIDATION_STATUS_UPDATE: "bg-blue-100 text-blue-800",
  QUARTERLY_REPORT_REMINDER: "bg-yellow-100 text-yellow-800",
  QUARTERLY_REPORT_URGENT: "bg-red-100 text-red-800",
  TEST: "bg-gray-100 text-gray-800",
};

export function SendEmailDialog({
  projectId,
  projectLeaderEmail,
  secondaryProjectLeaderEmail,
  agencyEmail,
  cestCode,
  semestralDeadline,
  semestralReportingDeadline,
  liquidationDueDate,
  projectEnd,
}: SendEmailDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [templateType, setTemplateType] =
    useState<EmailTemplateType>("GENERAL");
  const [recipient, setRecipient] = useState(
    projectLeaderEmail || secondaryProjectLeaderEmail || agencyEmail || "",
  );
  const [customMessage, setCustomMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleOpenChange = (val: boolean) => {
    setOpen(val);
    if (val) {
      setRecipient(
        projectLeaderEmail || secondaryProjectLeaderEmail || agencyEmail || "",
      );
      setTemplateType("GENERAL");
      setCustomMessage("");
      setSendError(null);
    }
  };

  const handleTemplateChange = (val: EmailTemplateType) => {
    setTemplateType(val);
  };

  const handleSend = async () => {
    if (!recipient || !templateType) return;
    setSending(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateType,
          recipient,
          customMessage: customMessage || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data.message || t("common.unexpectedError");
        setSendError(msg);
        toast({
          title: t("projects.email.sendFailed"),
          description: msg,
          variant: "destructive",
        });
        return;
      }

      setSendError(null);

      toast({
        title: t("projects.email.sent"),
        description: t("projects.email.sentDescription", {
          subject: data.subject,
          recipient,
        }),
      });
      setOpen(false);
      router.refresh();
    } catch {
      toast({ title: t("projects.email.sendFailed"), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const missingDeadlineWarning = (): string | null => {
    if (
      templateType === "SEMESTRAL_DUE" ||
      templateType === "SEMESTRAL_OVERDUE"
    ) {
      if (!semestralDeadline) return t("projects.email.noSemestralDeadline");
    }
    if (
      templateType === "SEMESTRAL_REPORTING_DUE" ||
      templateType === "SEMESTRAL_REPORTING_OVERDUE"
    ) {
      if (!semestralReportingDeadline)
        return t("projects.email.noSecondSemestralDeadline");
    }
    if (
      templateType === "LIQUIDATION_DUE" ||
      templateType === "LIQUIDATION_OVERDUE"
    ) {
      if (!liquidationDueDate) return t("projects.email.noLiquidationDueDate");
    }
    if (
      templateType === "TIMELINE_EXPIRY" ||
      templateType === "TIMELINE_EXPIRED"
    ) {
      if (!projectEnd) return t("projects.email.noEndDate");
    }
    return null;
  };

  const warning = missingDeadlineWarning();

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Mail className="mr-2 h-4 w-4" />
          {t("projects.email.sendEmail")}
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("projects.email.sendNotification")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {sendError && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5">
              <Info className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive font-medium">
                {sendError}
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>{t("projects.email.emailTemplate")}</Label>
            <Select
              value={templateType}
              onValueChange={(v) =>
                handleTemplateChange(v as EmailTemplateType)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(emailTemplateLabels) as EmailTemplateType[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {t(`settings.email.template.${key}`)}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
            {templateType && (
              <p className="text-xs text-muted-foreground mt-1">
                {t(`projects.email.templateDescription.${templateType}`)}
              </p>
            )}
          </div>

          {warning && (
            <div className="flex items-start gap-2 rounded-md border border-yellow-200 bg-yellow-50 px-3 py-2.5">
              <Info className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-yellow-800">{warning}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>{t("projects.email.recipient")}</Label>
            <div className="flex gap-2 flex-wrap mb-1.5">
              {projectLeaderEmail && (
                <button
                  type="button"
                  onClick={() => setRecipient(projectLeaderEmail)}
                  className={`text-xs px-2 py-1 rounded border transition-colors ${recipient === projectLeaderEmail ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary"}`}
                >
                  {t("projects.email.projectLeader")}
                </button>
              )}
              {agencyEmail && agencyEmail !== projectLeaderEmail && (
                <button
                  type="button"
                  onClick={() => setRecipient(agencyEmail)}
                  className={`text-xs px-2 py-1 rounded border transition-colors ${recipient === agencyEmail ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary"}`}
                >
                  {t("projects.email.agency")}
                </button>
              )}
              {secondaryProjectLeaderEmail &&
                secondaryProjectLeaderEmail !== projectLeaderEmail &&
                secondaryProjectLeaderEmail !== agencyEmail && (
                  <button
                    type="button"
                    onClick={() => setRecipient(secondaryProjectLeaderEmail)}
                    className={`text-xs px-2 py-1 rounded border transition-colors ${recipient === secondaryProjectLeaderEmail ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary"}`}
                  >
                    {t("projects.email.secondaryLeader")}
                  </button>
                )}
            </div>
            <Input
              type="email"
              placeholder={t("projects.email.recipientPlaceholder")}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
          </div>

          {templateType === "GENERAL" && (
            <div className="space-y-1.5">
              <Label>{t("projects.email.customMessage")}</Label>
              <Textarea
                placeholder={t("projects.email.customMessagePlaceholder")}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                rows={4}
              />
            </div>
          )}

          <div className="rounded-md border bg-muted/40 p-3 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("projects.email.preview")}
            </p>
            <p className="text-xs">
              <span className="text-muted-foreground">
                {t("projects.email.to")}:
              </span>{" "}
              {recipient || "-"}
            </p>
            <p className="text-xs">
              <span className="text-muted-foreground">
                {t("projects.email.project")}:
              </span>{" "}
              {cestCode}
            </p>
            <p className="text-xs">
              <span className="text-muted-foreground">
                {t("projects.email.template")}:
              </span>{" "}
              <span
                className={`inline-block text-[11px] font-medium px-1.5 py-0.5 rounded ${templateBadgeColor[templateType]}`}
              >
                {t(`settings.email.template.${templateType}`)}
              </span>
            </p>
          </div>

          <Button
            className="w-full"
            onClick={handleSend}
            disabled={sending || !recipient || !templateType}
          >
            {sending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                {t("projects.email.sending")}
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />{" "}
                {t("projects.email.sendEmail")}
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
