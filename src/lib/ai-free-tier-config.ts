import { getSystemSettingValues } from "@/lib/system-settings";

export const AI_CHAT_REQUEST_MESSAGES_LIMIT = 25;
export const AI_CHAT_CLIENT_CONTEXT_MESSAGES = 8;

const DEFAULT_AI_CHAT_MODEL = "gemini-2.5-flash-lite";
const DEFAULT_AI_CHAT_MAX_HISTORY_MESSAGES = 8;
const DEFAULT_AI_CHAT_MAX_OUTPUT_TOKENS = 700;
const DEFAULT_AI_CHAT_TEMPERATURE = 0.3;
const DEFAULT_AI_CHAT_RATE_LIMIT_PER_MINUTE = 12;
const DEFAULT_GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const DEFAULT_GROQ_VISION_MAX_OUTPUT_TOKENS = 320;
const DEFAULT_GROQ_VISION_RATE_LIMIT_PER_15_MINUTES = 4;
const DEFAULT_GROQ_VISION_MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function parsePositiveInteger(
  value: string | undefined,
  fallback: number,
  options: { min?: number; max?: number } = {},
) {
  const parsed = Number.parseInt(value || "", 10);
  if (!Number.isFinite(parsed)) return fallback;

  const min = options.min ?? 1;
  const max = options.max ?? Number.MAX_SAFE_INTEGER;
  return Math.min(max, Math.max(min, parsed));
}

function parseNumber(
  value: string | undefined,
  fallback: number,
  options: { min?: number; max?: number } = {},
) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;

  const min = options.min ?? Number.NEGATIVE_INFINITY;
  const max = options.max ?? Number.POSITIVE_INFINITY;
  return Math.min(max, Math.max(min, parsed));
}

export async function getAiChatRuntimeConfig() {
  const settings = await getSystemSettingValues([
    "GEMINI_CHAT_MODEL",
    "AI_CHAT_MAX_HISTORY_MESSAGES",
    "AI_CHAT_MAX_OUTPUT_TOKENS",
    "AI_CHAT_TEMPERATURE",
    "AI_CHAT_RATE_LIMIT_PER_MINUTE",
  ]);

  return {
    model: settings.GEMINI_CHAT_MODEL || DEFAULT_AI_CHAT_MODEL,
    maxHistoryMessages: parsePositiveInteger(
      settings.AI_CHAT_MAX_HISTORY_MESSAGES,
      DEFAULT_AI_CHAT_MAX_HISTORY_MESSAGES,
      { min: 2, max: 12 },
    ),
    maxOutputTokens: parsePositiveInteger(
      settings.AI_CHAT_MAX_OUTPUT_TOKENS,
      DEFAULT_AI_CHAT_MAX_OUTPUT_TOKENS,
      { min: 200, max: 1200 },
    ),
    temperature: parseNumber(
      settings.AI_CHAT_TEMPERATURE,
      DEFAULT_AI_CHAT_TEMPERATURE,
      {
        min: 0,
        max: 1,
      },
    ),
    rateLimitPerMinute: parsePositiveInteger(
      settings.AI_CHAT_RATE_LIMIT_PER_MINUTE,
      DEFAULT_AI_CHAT_RATE_LIMIT_PER_MINUTE,
      { min: 2, max: 30 },
    ),
  };
}

export async function getGroqVisionRuntimeConfig() {
  const settings = await getSystemSettingValues([
    "GROQ_VISION_MODEL",
    "GROQ_VISION_MAX_OUTPUT_TOKENS",
    "GROQ_VISION_RATE_LIMIT_PER_15_MINUTES",
    "GROQ_VISION_MAX_IMAGE_BYTES",
  ]);

  return {
    model: settings.GROQ_VISION_MODEL || DEFAULT_GROQ_VISION_MODEL,
    maxOutputTokens: parsePositiveInteger(
      settings.GROQ_VISION_MAX_OUTPUT_TOKENS,
      DEFAULT_GROQ_VISION_MAX_OUTPUT_TOKENS,
      { min: 150, max: 700 },
    ),
    rateLimitPer15Minutes: parsePositiveInteger(
      settings.GROQ_VISION_RATE_LIMIT_PER_15_MINUTES,
      DEFAULT_GROQ_VISION_RATE_LIMIT_PER_15_MINUTES,
      { min: 1, max: 10 },
    ),
    maxImageBytes: parsePositiveInteger(
      settings.GROQ_VISION_MAX_IMAGE_BYTES,
      DEFAULT_GROQ_VISION_MAX_IMAGE_BYTES,
      { min: 512 * 1024, max: 4 * 1024 * 1024 },
    ),
  };
}

export function trimAiChatHistory<T>(history: T[], maxHistoryMessages: number) {
  return history.slice(-maxHistoryMessages);
}
