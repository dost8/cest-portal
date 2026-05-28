import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { logger } from "@/lib/logger";
import { getSystemSettingValue } from "@/lib/system-settings";
import { checkRateLimit } from "@/lib/rate-limit";
import { getUserIP } from "@/lib/device-info";
import { FileValidationError, validateUploadFile } from "@/lib/file-security";
import { noStoreMutationJson } from "@/lib/mutation-security";
import { sanitizeString } from "@/lib/sanitize";
import { getGroqVisionRuntimeConfig } from "@/lib/ai-free-tier-config";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"] as const;
const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
const ALLOWED_CATEGORIES = new Set([
  "Equipment",
  "Materials",
  "Infrastructure",
  "Safety",
  "Site Conditions",
  "Documentation",
  "Other",
]);
const ALLOWED_RATINGS = new Set(["GOOD", "FAIR", "POOR"]);

function normalizeAnalysisPayload(parsed: any) {
  const category = sanitizeString(String(parsed?.category || "Other"), 40);
  const suggestedRating = sanitizeString(
    String(parsed?.suggestedRating || "GOOD"),
    10,
  ).toUpperCase();

  return {
    itemName: sanitizeString(String(parsed?.itemName || ""), 100),
    description: sanitizeString(String(parsed?.description || ""), 500),
    category: ALLOWED_CATEGORIES.has(category) ? category : "Other",
    tags: Array.isArray(parsed?.tags)
      ? parsed.tags
          .map((tag: unknown) => sanitizeString(String(tag || ""), 40))
          .filter(Boolean)
          .slice(0, 10)
      : [],
    suggestedRating: ALLOWED_RATINGS.has(suggestedRating)
      ? suggestedRating
      : "GOOD",
    ratingReason: sanitizeString(String(parsed?.ratingReason || ""), 300),
  };
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session.user as any, Permissions.PROJECT_INSPECTION_VIEW)
  ) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }

  const rateLimitKey = session.user.id || getUserIP(req) || "unknown";
  const visionConfig = await getGroqVisionRuntimeConfig();
  const isAllowed = await checkRateLimit(
    rateLimitKey,
    visionConfig.rateLimitPer15Minutes,
    15 * 60 * 1000,
    "inspection-photo-analysis",
  );
  if (!isAllowed) {
    return noStoreMutationJson(
      { error: "Too many analysis requests" },
      { status: 429 },
    );
  }

  const apiKey = await getSystemSettingValue("GROQ_API_KEY");
  if (!apiKey) {
    return noStoreMutationJson(
      { error: "Vision API not configured" },
      { status: 503 },
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return noStoreMutationJson(
        { error: "No file provided" },
        { status: 400 },
      );
    }

    const upload = await validateUploadFile(file, {
      allowedExtensions: ALLOWED_IMAGE_EXTENSIONS,
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
      maxBytes: visionConfig.maxImageBytes,
      label: "inspection analysis photo",
    });
    const dataUrl = `data:${upload.contentType};base64,${upload.buffer.toString("base64")}`;

    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: visionConfig.model,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `You are an AI assistant for a government project site inspection system in the Philippines (DOST Region VIII Eastern Visayas). Analyze this photo taken during a field inspection.

Return a JSON object with these exact fields:
{
  "itemName": "short name of what is shown (e.g. Water Pump Unit, Concrete Path, Solar Panel Array)",
  "description": "1-2 sentence description of what is visible and its apparent condition",
  "category": "one of: Equipment, Materials, Infrastructure, Safety, Site Conditions, Documentation, Other",
  "tags": ["array", "of", "descriptive", "tags", "for", "what", "is", "seen"],
  "suggestedRating": "GOOD, FAIR, or POOR based on visible condition",
  "ratingReason": "brief reason for the condition rating"
}

Only return valid JSON, no markdown, no extra text.`,
              },
              {
                type: "image_url",
                image_url: { url: dataUrl },
              },
            ],
          },
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: visionConfig.maxOutputTokens,
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      if (response.status === 429) {
        return noStoreMutationJson(
          {
            error:
              "Vision API rate limit reached. Please try again in a moment.",
          },
          {
            status: 429,
            headers: response.headers.get("retry-after")
              ? { "Retry-After": response.headers.get("retry-after")! }
              : undefined,
          },
        );
      }
      throw new Error(
        `Groq API error ${response.status}: ${JSON.stringify(err)}`,
      );
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content?.trim() ?? "";
    const cleaned = text
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    return noStoreMutationJson(normalizeAnalysisPayload(parsed));
  } catch (error) {
    if (error instanceof FileValidationError) {
      return noStoreMutationJson(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error("Photo analysis error:", error);
    return noStoreMutationJson({ error: "Analysis failed" }, { status: 500 });
  }
}
