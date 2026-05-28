import {
  GoogleGenerativeAI,
  HarmCategory,
  HarmBlockThreshold,
} from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getUserIP } from "@/lib/device-info";
import {
  detectIntent,
  buildIntentContext,
  searchProjects,
  getProjectsTableMarkdown,
  isProjectTableRequest,
} from "@/lib/chat-context";
import {
  getShortOutOfScopeReply,
  isLikelyOutOfScopeQuery,
} from "@/lib/chat-scope";
import { buildSystemPrompt } from "@/lib/ai-chat-config";
import {
  CHAT_FUNCTION_TOOLS,
  CHAT_FUNCTION_TOOL_CONFIG,
  executeChatFunctionCallsDetailed,
} from "@/lib/chat-function-tools";
import {
  AI_CHAT_REQUEST_MESSAGES_LIMIT,
  getAiChatRuntimeConfig,
  trimAiChatHistory,
} from "@/lib/ai-free-tier-config";
import { logger } from "@/lib/logger";
import { getSystemSettingValue } from "@/lib/system-settings";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

const MAX_MESSAGE_LENGTH = 2000;
const EMPTY_MODEL_RESPONSE =
  "I couldn't generate a useful answer from the current context. Try asking for a specific project, province, deadline, or report.";

const chatMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(MAX_MESSAGE_LENGTH),
  })
  .strict();

const chatRequestSchema = z
  .object({
    messages: z
      .array(chatMessageSchema)
      .min(1)
      .max(AI_CHAT_REQUEST_MESSAGES_LIMIT),
    pagePath: z.string().max(200).optional().nullable(),
  })
  .strict()
  .refine(
    (value) => value.messages[value.messages.length - 1]?.role === "user",
    {
      message: "Last message must be from the user.",
      path: ["messages"],
    },
  );

const SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
];

function streamTextResponse(text: string) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function chatJson(data: Record<string, unknown>, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");

  return NextResponse.json(data, {
    ...init,
    headers,
  });
}

function normalizeChatText(value: string) {
  return value
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePagePath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return undefined;
  return value.split(/[?#]/, 1)[0].slice(0, 200);
}

function getModelResponseText(response: { text: () => string }) {
  try {
    return response.text().trim();
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return chatJson({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
      return chatJson({ error: "Forbidden" }, { status: 403 });
    }

    const ip = getUserIP(req);
    const aiConfig = await getAiChatRuntimeConfig();
    const isAllowed = await checkRateLimit(
      `chat:${session.user.id}:${ip}`,
      aiConfig.rateLimitPerMinute,
      60000,
      "chat:ai",
    );
    if (!isAllowed) {
      return chatJson(
        { error: "Too many requests. Please slow down." },
        { status: 429 },
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsedBody = chatRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return chatJson({ error: "Invalid chat request." }, { status: 400 });
    }

    const messages = parsedBody.data.messages
      .map((message) => ({
        role: message.role,
        content: normalizeChatText(message.content),
      }))
      .filter((message) => message.content.length > 0);
    const pagePath = normalizePagePath(parsedBody.data.pagePath);
    const lastMessage = messages[messages.length - 1];
    const userQuery = lastMessage?.role === "user" ? lastMessage.content : "";

    if (!userQuery) {
      return chatJson({ error: "Message cannot be empty." }, { status: 400 });
    }

    if (userQuery.length > MAX_MESSAGE_LENGTH) {
      return chatJson(
        {
          error: `Message too long. Maximum ${MAX_MESSAGE_LENGTH} characters.`,
        },
        { status: 400 },
      );
    }

    // 1. Intent Detection & Context Building
    // Analyzes user query to determine intent (e.g., "funding", "status")
    const intentResult = detectIntent(userQuery);

    if (isLikelyOutOfScopeQuery(userQuery, intentResult.intents)) {
      return streamTextResponse(getShortOutOfScopeReply());
    }

    if (isProjectTableRequest(userQuery, intentResult)) {
      return streamTextResponse(
        await getProjectsTableMarkdown(intentResult, session.user as any),
      );
    }

    const geminiApiKey = await getSystemSettingValue("GEMINI_API_KEY");
    if (!geminiApiKey || geminiApiKey === "your_gemini_api_key_here") {
      return chatJson(
        { error: "AI assistant is not configured." },
        { status: 503 },
      );
    }

    const [dbContext, searchResults] = await Promise.all([
      // Fetches relevant database records based on intent
      buildIntentContext(intentResult, pagePath, session.user as any),
      (async () => {
        // performs fuzzy search if a specific project/term is detected
        if (intentResult.searchTerm) {
          return searchProjects(intentResult.searchTerm, session.user as any);
        }
        return "";
      })(),
    ]);

    // Combines DB context with search results for the LLM
    const fullContext = searchResults
      ? `${dbContext}\n\n${searchResults}`
      : dbContext;

    // Constructs the system prompt with persona, rules, and data
    const systemPrompt = buildSystemPrompt(
      fullContext || "",
      userQuery,
      intentResult.intents,
      pagePath,
    );

    // Initialize Gemini model with specific safety settings
    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const model = genAI.getGenerativeModel({
      model: aiConfig.model,
      safetySettings: SAFETY_SETTINGS,
      generationConfig: {
        maxOutputTokens: aiConfig.maxOutputTokens,
        temperature: aiConfig.temperature,
      },
      tools: CHAT_FUNCTION_TOOLS,
      toolConfig: CHAT_FUNCTION_TOOL_CONFIG,
    });

    // Trim history to last N messages to avoid token overflow
    const historyMessages = messages.slice(0, -1);
    const trimmedHistory = trimAiChatHistory(
      historyMessages,
      aiConfig.maxHistoryMessages,
    );

    const chat = model.startChat({
      history: [
        {
          role: "user",
          parts: [{ text: systemPrompt }],
        },
        {
          role: "model",
          parts: [{ text: "Understood. I am CEST AI." }],
        },
        ...trimmedHistory.map((msg: { role: string; content: string }) => ({
          role: msg.role === "assistant" ? "model" : "user",
          parts: [{ text: msg.content }],
        })),
      ],
    });

    const toolCallResult = await chat.sendMessage(userQuery);
    const response = toolCallResult.response;
    const functionCalls = response.functionCalls?.() ?? [];

    if (functionCalls.length === 0) {
      return streamTextResponse(
        getModelResponseText(response) || EMPTY_MODEL_RESPONSE,
      );
    }

    const structuredResult = await executeChatFunctionCallsDetailed(
      functionCalls,
      session.user as any,
    );
    return streamTextResponse(
      structuredResult.markdown || EMPTY_MODEL_RESPONSE,
    );
  } catch (error) {
    logger.error("Chat API error:", error);
    return chatJson({ error: "Failed to generate response." }, { status: 500 });
  }
}
