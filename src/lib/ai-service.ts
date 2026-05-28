import {
  GoogleGenerativeAI,
  HarmCategory,
  HarmBlockThreshold,
} from "@google/generative-ai";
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
  getAiChatRuntimeConfig,
  trimAiChatHistory,
} from "@/lib/ai-free-tier-config";
import { logger } from "@/lib/logger";
import { getSystemSettingValue } from "@/lib/system-settings";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import type { User } from "@/lib/types";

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

const EMPTY_MODEL_RESPONSE =
  "I couldn't generate a useful answer from the current context. Try asking for a specific project, province, deadline, or report.";

function getModelResponseText(response: { text: () => string }) {
  try {
    return response.text().trim();
  } catch {
    return "";
  }
}

export async function generateAIResponse(
  userQuery: string,
  history: any[] = [],
  pagePath?: string,
  viewer?: User,
): Promise<string> {
  if (!viewer || !hasPermission(viewer, Permissions.PROJECT_VIEW)) {
    return "I can only answer portal data questions for users with project view permission.";
  }

  const apiKey = await getSystemSettingValue("GEMINI_API_KEY");
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return "I'm sorry, I'm not configured correctly (missing API key).";
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const aiConfig = await getAiChatRuntimeConfig();
    // 1. Intent Detection & Context Building
    const intentResult = detectIntent(userQuery);

    if (isLikelyOutOfScopeQuery(userQuery, intentResult.intents)) {
      return getShortOutOfScopeReply();
    }

    if (isProjectTableRequest(userQuery, intentResult)) {
      return getProjectsTableMarkdown(intentResult, viewer);
    }

    const [dbContext, searchResults] = await Promise.all([
      buildIntentContext(intentResult, pagePath, viewer),
      (async () => {
        if (intentResult.searchTerm) {
          return searchProjects(intentResult.searchTerm, viewer);
        }
        return "";
      })(),
    ]);

    const fullContext = searchResults
      ? `${dbContext}\n\n${searchResults}`
      : dbContext;

    const systemPrompt = buildSystemPrompt(
      fullContext || "",
      userQuery,
      intentResult.intents,
      pagePath,
    );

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
    const trimmedHistory = trimAiChatHistory(
      history,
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
        ...trimmedHistory.map((msg) => ({
          role:
            msg.role === "assistant" || msg.role === "model" ? "model" : "user",
          parts: [{ text: String(msg.content || "").slice(0, 2000) }],
        })),
      ],
    });

    const result = await chat.sendMessage(userQuery);
    const response = await result.response;
    const functionCalls = response.functionCalls?.() ?? [];

    if (functionCalls.length === 0) {
      return getModelResponseText(response) || EMPTY_MODEL_RESPONSE;
    }

    const structuredResult = await executeChatFunctionCallsDetailed(
      functionCalls,
      viewer,
    );
    return structuredResult.markdown || EMPTY_MODEL_RESPONSE;
  } catch (error: any) {
    logger.error("AI Generation Error:", error);
    return "I encountered an error processing your request. Please try again.";
  }
}
