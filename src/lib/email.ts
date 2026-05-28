import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";
import { getSystemSettingValues } from "@/lib/system-settings";

interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  attachments?: Array<{
    filename: string;
    path?: string;
    content?: Buffer;
    contentType?: string;
    cid?: string;
  }>;
}

interface SMTPConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
}

class EmailService {
  private withDefaultInlineAttachments(
    options: EmailOptions,
  ): EmailOptions["attachments"] {
    const attachments = [...(options.attachments || [])];
    const needsSignature = Boolean(
      options.html?.includes("cid:cest_email_signature"),
    );
    const hasSignature = attachments.some(
      (attachment) => attachment.cid === "cest_email_signature",
    );
    const needsDostLogo = Boolean(options.html?.includes("cid:dost_logo"));
    const hasDostLogo = attachments.some(
      (attachment) => attachment.cid === "dost_logo",
    );
    const needsCestLogo = Boolean(options.html?.includes("cid:cest_logo"));
    const hasCestLogo = attachments.some(
      (attachment) => attachment.cid === "cest_logo",
    );
    const needsBagongPilipinasLogo = Boolean(
      options.html?.includes("cid:bagong_pilipinas_logo"),
    );
    const hasBagongPilipinasLogo = attachments.some(
      (attachment) => attachment.cid === "bagong_pilipinas_logo",
    );

    if (needsDostLogo && !hasDostLogo) {
      const logoPath = path.join(process.cwd(), "public", "logo_cover.png");
      if (fs.existsSync(logoPath)) {
        attachments.push({
          filename: "dost-region-viii-logo.png",
          path: logoPath,
          contentType: "image/png",
          cid: "dost_logo",
        });
      }
    }

    if (needsCestLogo && !hasCestLogo) {
      const logoPath = path.join(process.cwd(), "public", "cest_logo.png");
      if (fs.existsSync(logoPath)) {
        attachments.push({
          filename: "cest-logo.png",
          path: logoPath,
          contentType: "image/png",
          cid: "cest_logo",
        });
      }
    }

    if (needsBagongPilipinasLogo && !hasBagongPilipinasLogo) {
      const logoPath = path.join(
        process.cwd(),
        "public",
        "bagong_pilipinas.png",
      );
      if (fs.existsSync(logoPath)) {
        attachments.push({
          filename: "bagong-pilipinas-logo.png",
          path: logoPath,
          contentType: "image/png",
          cid: "bagong_pilipinas_logo",
        });
      }
    }

    if (needsSignature && !hasSignature) {
      const signaturePath = path.join(
        process.cwd(),
        "public",
        "email_signature.png",
      );
      if (fs.existsSync(signaturePath)) {
        attachments.push({
          filename: "cest-email-signature.png",
          path: signaturePath,
          contentType: "image/png",
          cid: "cest_email_signature",
        });
      }
    }

    return attachments;
  }

  private async getSMTPConfig(): Promise<SMTPConfig> {
    const settings = await getSystemSettingValues([
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_SECURE",
      "SMTP_USER",
      "SMTP_PASS",
    ]);

    const smtpConfig: SMTPConfig = {
      host: settings.SMTP_HOST || "localhost",
      port: parseInt(settings.SMTP_PORT || "587"),
      secure: settings.SMTP_SECURE === "true",
      auth: {
        user: settings.SMTP_USER || "",
        pass: settings.SMTP_PASS || "",
      },
    };

    return smtpConfig;
  }

  private async createTransporter(): Promise<nodemailer.Transporter | null> {
    const smtpConfig = await this.getSMTPConfig();
    if (
      !smtpConfig.auth.user ||
      !smtpConfig.auth.pass ||
      smtpConfig.host === "localhost"
    )
      return null;

    return nodemailer.createTransport(smtpConfig);
  }

  async sendEmail(
    options: EmailOptions,
  ): Promise<{ success: boolean; message: string; error?: string }> {
    const transporter = await this.createTransporter();
    if (!transporter) {
      return {
        success: false,
        message:
          "SMTP is not configured. Please check the server environment variables.",
        error: "SMTP_CONFIGURATION_MISSING",
      };
    }

    try {
      const settings = await getSystemSettingValues(["SMTP_FROM"]);
      const mailOptions = {
        from: options.from || settings.SMTP_FROM || "noreply@dost8.gov.ph",
        to: Array.isArray(options.to) ? options.to.join(", ") : options.to,
        subject: options.subject,
        text: options.text,
        html: options.html || options.text,
        attachments: this.withDefaultInlineAttachments(options),
      };

      await transporter.sendMail(mailOptions);

      return {
        success: true,
        message: "Email sent successfully",
        error: undefined,
      };
    } catch (error: any) {
      const authFailure =
        error?.code === "EAUTH" || error?.responseCode === 535;

      return {
        success: false,
        message: authFailure
          ? "SMTP authentication failed. Check SMTP_USER and SMTP_PASS, and use a valid Gmail App Password if this mailbox is hosted on Gmail."
          : error.message || "Failed to send email",
        error: error.code || "SMTP_SEND_ERROR",
      };
    }
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    const transporter = await this.createTransporter();
    if (!transporter) {
      return {
        success: false,
        message: "SMTP not configured",
      };
    }

    try {
      await transporter.verify();
      return {
        success: true,
        message: "SMTP connection successful",
      };
    } catch (error: any) {
      const authFailure =
        error?.code === "EAUTH" || error?.responseCode === 535;

      return {
        success: false,
        message: authFailure
          ? "SMTP connection failed: authentication was rejected. Verify SMTP_USER and SMTP_PASS, and use a Gmail App Password if needed."
          : `SMTP connection failed: ${error.message}`,
      };
    }
  }

  async isSMTPConfigured(): Promise<boolean> {
    const status = await this.getConfigurationStatus();
    return status.configured;
  }

  async getConfigurationStatus(): Promise<{
    configured: boolean;
    missing: string[];
  }> {
    const settings = await getSystemSettingValues([
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASS",
    ]);
    const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"];
    const missing = required.filter(
      (key) => !settings[key] || settings[key] === "",
    );

    return {
      configured: missing.length === 0,
      missing,
    };
  }
}

export const emailService = new EmailService();
export type { EmailOptions, SMTPConfig };

export const sendEmail = async (options: EmailOptions) => {
  return await emailService.sendEmail(options);
};
