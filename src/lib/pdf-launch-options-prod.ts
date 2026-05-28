import type { PuppeteerLaunchOptions } from "puppeteer-core";
import { logger } from "@/lib/logger";

type SandboxMode = "auto" | "enabled" | "disabled";

function getSandboxMode(): SandboxMode {
  const rawMode = process.env.PDF_CHROMIUM_SANDBOX_MODE?.trim().toLowerCase();
  if (rawMode === "enabled" || rawMode === "disabled" || rawMode === "auto") {
    return rawMode;
  }

  return "auto";
}

function isServerlessRuntime() {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.AWS_EXECUTION_ENV,
  );
}

function getSandboxArgs(serverlessRuntime: boolean) {
  const mode = getSandboxMode();
  const disableSandbox =
    mode === "disabled" || (mode === "auto" && serverlessRuntime);

  if (!disableSandbox) {
    return [];
  }

  logger.warn("Launching Chromium without sandbox for PDF rendering", {
    mode,
    serverlessRuntime,
  });

  return ["--no-sandbox", "--disable-setuid-sandbox"];
}

function getChromiumArgs(baseArgs: string[], serverlessRuntime: boolean) {
  const sandboxArgs = getSandboxArgs(serverlessRuntime);
  const filteredBaseArgs =
    sandboxArgs.length > 0
      ? baseArgs
      : baseArgs.filter(
          (arg) => arg !== "--no-sandbox" && arg !== "--disable-setuid-sandbox",
        );

  return [
    ...filteredBaseArgs,
    ...sandboxArgs,
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--single-process",
  ];
}

export async function getProdLaunchOptions(): Promise<PuppeteerLaunchOptions> {
  const serverlessRuntime = isServerlessRuntime();
  process.env.AWS_EXECUTION_ENV =
    process.env.AWS_EXECUTION_ENV || "AWS_Lambda_nodejs20.x";

  const chromium = (await import("@sparticuz/chromium")).default;

  try {
    chromium.setGraphicsMode = false;
  } catch (error) {
    logger.warn("Could not set graphics mode to false:", error);
  }

  const remotePackUrl =
    "https://github.com/Sparticuz/chromium/releases/download/v131.0.1/chromium-v131.0.1-pack.tar";
  const executablePath = await chromium.executablePath(remotePackUrl);

  if (executablePath) {
    const path = await import("path");
    const execDir = path.dirname(executablePath);
    const libPaths = [
      execDir,
      path.join(execDir, "al2"),
      path.join(execDir, "al2023"),
      path.join(execDir, "al2023", "lib"),
      path.join(
        /*turbopackIgnore: true*/ process.cwd(),
        "node_modules/@sparticuz/chromium/bin",
      ),
      path.join(
        /*turbopackIgnore: true*/ process.cwd(),
        "node_modules/@sparticuz/chromium/bin",
        "al2023",
        "lib",
      ),
      "/usr/lib64",
    ];

    process.env.LD_LIBRARY_PATH = libPaths
      .concat(process.env.LD_LIBRARY_PATH ? [process.env.LD_LIBRARY_PATH] : [])
      .join(":");
  }

  return {
    args: getChromiumArgs(chromium.args, serverlessRuntime),
    defaultViewport: chromium.defaultViewport,
    executablePath,
    headless: chromium.headless,
  };
}
