import { NextRequest, NextResponse } from "next/server";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { load } from "cheerio";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export const runtime = "nodejs";

const MAX_PREVIEW_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 5_000;
const MAX_URL_LENGTH = 2048;
const BLOCKED_HOST_SUFFIXES = [
  ".home.arpa",
  ".internal",
  ".lan",
  ".local",
  ".localhost",
];

class LinkPreviewError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "LinkPreviewError";
    this.status = status;
  }
}

function cleanText(value: string | undefined, maxLength: number) {
  return value?.replace(/\s+/g, " ").trim().slice(0, maxLength) || undefined;
}

function parsePreviewUrl(input: string) {
  let parsed: URL;

  if (input.length > MAX_URL_LENGTH) {
    throw new LinkPreviewError("URL is too long");
  }

  try {
    parsed = new URL(input);
  } catch {
    throw new LinkPreviewError("Invalid URL");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new LinkPreviewError("Only HTTP and HTTPS URLs are allowed");
  }

  if (parsed.username || parsed.password) {
    throw new LinkPreviewError(
      "URLs with embedded credentials are not allowed",
    );
  }

  if (parsed.port && !["80", "443"].includes(parsed.port)) {
    throw new LinkPreviewError("URL port is not allowed");
  }

  return parsed;
}

function isPrivateIpv4(address: string) {
  const octets = address.split(".").map((part) => Number(part));
  if (
    octets.length !== 4 ||
    octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return true;
  }

  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && octets[2] === 2) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && octets[2] === 100) ||
    (a === 203 && b === 0 && octets[2] === 113) ||
    a >= 224
  );
}

function isPrivateIpv6(address: string) {
  const normalized = address.toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    return isPrivateIpv4(normalized.replace("::ffff:", ""));
  }

  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("64:ff9b:") ||
    normalized.startsWith("2001:db8:") ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80") ||
    normalized.startsWith("ff")
  );
}

function isPrivateAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return isPrivateIpv4(address);
  if (family === 6) return isPrivateIpv6(address);
  return true;
}

async function assertPublicHttpUrl(url: URL) {
  const parsed = parsePreviewUrl(url.toString());
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    !hostname ||
    hostname.length > 253 ||
    hostname === "localhost" ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new LinkPreviewError("Private URLs are not allowed");
  }

  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new LinkPreviewError("Private URLs are not allowed");
    }
    return;
  }

  const resolvedAddresses = await lookup(hostname, {
    all: true,
    verbatim: false,
  });
  if (
    resolvedAddresses.length === 0 ||
    resolvedAddresses.some((entry) => isPrivateAddress(entry.address))
  ) {
    throw new LinkPreviewError("Private URLs are not allowed");
  }
}

async function fetchWithTimeout(url: URL) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetch(url.toString(), {
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "Mozilla/5.0 (compatible; CEST-PMEP/1.0)",
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchPreviewUrl(initialUrl: URL) {
  let currentUrl = initialUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    await assertPublicHttpUrl(currentUrl);
    const response = await fetchWithTimeout(currentUrl);

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new LinkPreviewError("Redirect target is missing");
      currentUrl = parsePreviewUrl(new URL(location, currentUrl).toString());
      continue;
    }

    return { response, url: currentUrl };
  }

  throw new LinkPreviewError("Too many redirects");
}

async function readLimitedText(response: Response) {
  const contentLength = Number(response.headers.get("content-length") || "0");
  if (contentLength > MAX_PREVIEW_BYTES) {
    throw new LinkPreviewError("Preview response is too large");
  }

  const reader = response.body?.getReader();
  if (!reader) return "";

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_PREVIEW_BYTES) {
      await reader.cancel();
      throw new LinkPreviewError("Preview response is too large");
    }

    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks).toString("utf8");
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const requestedUrl = searchParams.get("url");

  if (!requestedUrl) {
    return NextResponse.json({ error: "URL is required" }, { status: 400 });
  }

  try {
    const parsedUrl = parsePreviewUrl(requestedUrl);
    const { response, url } = await fetchPreviewUrl(parsedUrl);

    if (!response.ok)
      throw new LinkPreviewError("Failed to fetch metadata", 502);
    const contentType =
      response.headers.get("content-type")?.toLowerCase() || "";
    if (
      contentType &&
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml")
    ) {
      throw new LinkPreviewError("Preview response is not HTML", 415);
    }

    const html = await readLimitedText(response);
    const $ = load(html);

    const rawImage = $('meta[property="og:image"]').attr("content");
    let image: string | undefined;
    if (rawImage) {
      try {
        const imageUrl = parsePreviewUrl(new URL(rawImage, url).toString());
        await assertPublicHttpUrl(imageUrl);
        image = imageUrl.toString();
      } catch {
        image = undefined;
      }
    }
    const title = cleanText(
      $('meta[property="og:title"]').attr("content") || $("title").text(),
      160,
    );
    const description = cleanText(
      $('meta[property="og:description"]').attr("content") ||
        $('meta[name="description"]').attr("content"),
      300,
    );
    const siteName = cleanText(
      $('meta[property="og:site_name"]').attr("content"),
      120,
    );

    return NextResponse.json(
      {
        title: title || url.hostname,
        description,
        image,
        siteName,
        url: url.toString(),
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    if (error instanceof LinkPreviewError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Error fetching metadata:", error);
    return NextResponse.json(
      { error: "Failed to fetch metadata" },
      { status: 500 },
    );
  }
}
