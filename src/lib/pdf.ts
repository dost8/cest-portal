import puppeteerCore, {
  type HTTPRequest,
  type Page,
  type PuppeteerLaunchOptions,
} from "puppeteer-core";
import { getHeaderTemplate, getFooterTemplate } from "./pdf-template";
import { logger } from "@/lib/logger";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

async function getLaunchOptions(): Promise<PuppeteerLaunchOptions> {
  if (IS_PRODUCTION) {
    const { getProdLaunchOptions } = await import("./pdf-launch-options-prod");
    return getProdLaunchOptions();
  }

  const { getDevLaunchOptions } = await import("./pdf-launch-options-dev");
  return getDevLaunchOptions();
}

function shouldAllowPdfRequest(request: HTTPRequest) {
  const url = request.url();
  if (url === "about:blank") return true;

  if (url.startsWith("data:")) {
    return /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);/i.test(url);
  }

  return false;
}

async function hardenPdfPage(page: Page) {
  await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);

  page.on("request", (request) => {
    if (shouldAllowPdfRequest(request)) {
      void request.continue().catch(() => undefined);
      return;
    }

    void request.abort("blockedbyclient").catch(() => undefined);
  });
}

export async function generatePDF(
  html: string,
  landscape: boolean = false,
  useLetterhead: boolean = false,
  options?: {
    format?: "A4";
    margin?: { top: string; bottom: string; left: string; right: string };
  },
): Promise<Buffer> {
  let browser;

  try {
    const launchOpts = await getLaunchOptions();
    browser = await puppeteerCore.launch(launchOpts);

    const page = await browser.newPage();
    await hardenPdfPage(page);
    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfOptions: Record<string, unknown> = {
      format: options?.format || "A4",
      landscape,
      printBackground: true,
      margin:
        options?.margin ||
        (useLetterhead
          ? { top: "35mm", bottom: "32mm", left: "25.4mm", right: "25.4mm" }
          : {
              top: "25.4mm",
              bottom: "25.4mm",
              left: "25.4mm",
              right: "25.4mm",
            }),
    };

    if (useLetterhead) {
      pdfOptions.displayHeaderFooter = true;
      pdfOptions.headerTemplate = getHeaderTemplate();
      pdfOptions.footerTemplate = getFooterTemplate();
    }

    const pdf = await page.pdf(pdfOptions);
    await browser.close();
    return Buffer.from(pdf);
  } catch (error) {
    if (browser) {
      try {
        await browser.close();
      } catch (closeError) {
        logger.error("Error closing browser:", closeError);
      }
    }

    logger.error("PDF generation failed:", error);
    throw new Error(
      `Failed to generate PDF: ${error instanceof Error ? error.message : String(error)}. ` +
        "Environment: " +
        (IS_PRODUCTION ? "Production (Vercel)" : "Development"),
    );
  }
}
