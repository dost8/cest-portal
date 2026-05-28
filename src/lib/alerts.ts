import { emailService, sendEmail } from "@/lib/email";
import { logger, serializeError } from "@/lib/logger";
import { getSystemSettingValues } from "@/lib/system-settings";

type AlertSeverity = "warning" | "error" | "critical";

interface OperationalAlertOptions {
  title: string;
  message: string;
  severity?: AlertSeverity;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
  error?: unknown;
}

const sentAlerts = new Map<string, number>();
const DEFAULT_ALERT_COOLDOWN_MS = 15 * 60 * 1000;
const DEFAULT_ALERT_TIME_ZONE = "Asia/Manila";

const severityStyles: Record<
  AlertSeverity,
  { label: string; color: string; background: string }
> = {
  warning: {
    label: "Warning",
    color: "#92400e",
    background: "#fef3c7",
  },
  error: {
    label: "Error",
    color: "#b91c1c",
    background: "#fee2e2",
  },
  critical: {
    label: "Critical",
    color: "#ffffff",
    background: "#991b1b",
  },
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseAlertRecipients(value: string | undefined) {
  const seen = new Set<string>();

  return (value ?? "")
    .split(/[;,\n]/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .filter((entry) => {
      const key = entry.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function parseAlertCooldownMs(value: string | undefined) {
  if (!value) return DEFAULT_ALERT_COOLDOWN_MS;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0
    ? parsed
    : DEFAULT_ALERT_COOLDOWN_MS;
}

function formatJsonBlock(value: unknown) {
  return escapeHtml(JSON.stringify(value, null, 2));
}

function toTitleCase(value: string) {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function truncateSubject(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 140
    ? `${normalized.slice(0, 137).trimEnd()}...`
    : normalized;
}

function buildAlertSubject(
  options: OperationalAlertOptions,
  severity: AlertSeverity,
  environment: string,
) {
  const severityLabel = severityStyles[severity].label;
  const environmentLabel = toTitleCase(environment || "unknown");
  const environmentSuffix =
    environment.toLowerCase() === "production" ? "" : ` (${environmentLabel})`;

  return truncateSubject(
    `CEST Portal ${severityLabel}: ${options.title}${environmentSuffix}`,
  );
}

function getAlertTimeZone() {
  return process.env.ALERT_TIME_ZONE || process.env.TZ || DEFAULT_ALERT_TIME_ZONE;
}

function formatAlertTimestampForTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("month")}, ${getPart("day")}, ${getPart("year")}, ${getPart("hour")}:${getPart("minute")} ${getPart("dayPeriod")}`.trim();
}

function formatAlertTimestamp(date = new Date()) {
  try {
    return formatAlertTimestampForTimeZone(date, getAlertTimeZone());
  } catch {
    return formatAlertTimestampForTimeZone(date, DEFAULT_ALERT_TIME_ZONE);
  }
}

async function getAlertConfig() {
  const settings = await getSystemSettingValues([
    "ALERT_COOLDOWN_MS",
    "ALERT_EMAIL_TO",
    "ALERT_EMAIL_FROM",
    "SMTP_FROM",
  ]);
  const recipients = parseAlertRecipients(settings.ALERT_EMAIL_TO);

  return {
    cooldownMs: parseAlertCooldownMs(settings.ALERT_COOLDOWN_MS),
    recipients,
    from: settings.ALERT_EMAIL_FROM || settings.SMTP_FROM,
  };
}

function shouldSkipAlert(dedupeKey: string, cooldownMs: number) {
  if (cooldownMs <= 0) return false;

  const lastSentAt = sentAlerts.get(dedupeKey);
  if (!lastSentAt) {
    return false;
  }

  return Date.now() - lastSentAt < cooldownMs;
}

function recordAlert(dedupeKey: string) {
  sentAlerts.set(dedupeKey, Date.now());
}

function buildAlertHtml(options: OperationalAlertOptions) {
  const severity = options.severity ?? "error";
  const severityStyle = severityStyles[severity];
  const readableTimestamp = formatAlertTimestamp();
  const environment = toTitleCase(process.env.NODE_ENV ?? "unknown");
  const metadata = options.metadata
    ? `<pre style="white-space:pre-wrap;word-break:break-word;margin:0;padding:12px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;font:13px/1.5 ui-monospace,SFMono-Regular,Consolas,Liberation Mono,monospace;">${formatJsonBlock(options.metadata)}</pre>`
    : `<p style="margin:0;color:#64748b;">No metadata provided.</p>`;

  const errorBlock = options.error
    ? `<pre style="white-space:pre-wrap;word-break:break-word;margin:0;padding:12px;border-radius:6px;background:#fff7ed;border:1px solid #fed7aa;color:#7c2d12;font:13px/1.5 ui-monospace,SFMono-Regular,Consolas,Liberation Mono,monospace;">${formatJsonBlock(serializeError(options.error))}</pre>`
    : `<p style="margin:0;color:#64748b;">No error payload attached.</p>`;

  return `
    <div style="margin:0;padding:24px;background:#f1f5f9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;">
      <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <div style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
          <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">CEST Portal Operational Alert</div>
          <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;color:#0f172a;">${escapeHtml(options.title)}</h1>
        </div>
        <div style="padding:24px;">
          <div style="margin-bottom:18px;">
            <span style="display:inline-block;border-radius:999px;padding:6px 12px;background:${severityStyle.background};color:${severityStyle.color};font-size:12px;font-weight:700;text-transform:uppercase;">${severityStyle.label}</span>
          </div>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(options.message)}</p>
          <table style="width:100%;border-collapse:collapse;margin:0 0 24px;font-size:14px;">
            <tbody>
              <tr>
                <td style="width:140px;padding:8px 0;color:#64748b;">Environment</td>
                <td style="padding:8px 0;color:#0f172a;font-weight:600;">${escapeHtml(environment)}</td>
              </tr>
              <tr>
                <td style="width:140px;padding:8px 0;color:#64748b;">Timestamp</td>
                <td style="padding:8px 0;color:#0f172a;font-weight:600;">${escapeHtml(readableTimestamp)}</td>
              </tr>
            </tbody>
          </table>
          <h2 style="margin:0 0 10px;font-size:15px;color:#0f172a;">Metadata</h2>
          ${metadata}
          <h2 style="margin:24px 0 10px;font-size:15px;color:#0f172a;">Error</h2>
          ${errorBlock}
        </div>
      </div>
    </div>
  `;
}

function buildAlertText(options: OperationalAlertOptions) {
  const severity = options.severity ?? "error";
  const readableTimestamp = formatAlertTimestamp();
  const environment = toTitleCase(process.env.NODE_ENV ?? "unknown");

  return [
    "CEST Portal Operational Alert",
    "",
    `Severity: ${severity.toUpperCase()}`,
    `Title: ${options.title}`,
    `Message: ${options.message}`,
    `Environment: ${environment}`,
    `Timestamp: ${readableTimestamp}`,
    "",
    "Metadata:",
    options.metadata
      ? JSON.stringify(options.metadata, null, 2)
      : "No metadata provided.",
    "",
    "Error:",
    options.error
      ? JSON.stringify(serializeError(options.error), null, 2)
      : "No error payload attached.",
  ].join("\n");
}

export async function isAlertingConfigured() {
  const config = await getAlertConfig();
  return (
    (await emailService.isSMTPConfigured()) && config.recipients.length > 0
  );
}

export async function sendOperationalAlert(options: OperationalAlertOptions) {
  const alertConfig = await getAlertConfig();
  if (
    !(await emailService.isSMTPConfigured()) ||
    alertConfig.recipients.length === 0
  ) {
    return { sent: false, reason: "Alerting is not configured" as const };
  }

  const dedupeKey = options.dedupeKey ?? `${options.title}:${options.message}`;
  if (shouldSkipAlert(dedupeKey, alertConfig.cooldownMs)) {
    return {
      sent: false,
      reason: "Alert suppressed during cooldown window" as const,
    };
  }

  const severity = options.severity ?? "error";
  const environment = process.env.NODE_ENV ?? "unknown";
  const subject = buildAlertSubject(options, severity, environment);

  const result = await sendEmail({
    to: alertConfig.recipients,
    from: alertConfig.from,
    subject,
    html: buildAlertHtml(options),
    text: buildAlertText(options),
  });

  if (!result.success) {
    logger.error("Failed to send operational alert", {
      title: options.title,
      reason: result.error || result.message,
    });
    return { sent: false, reason: result.error || result.message };
  }

  recordAlert(dedupeKey);
  return { sent: true as const };
}
