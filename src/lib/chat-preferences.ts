export type ChatPreferences = {
  readReceipts: boolean;
};

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = {
  readReceipts: true,
};

export function parseChatPreferences(
  raw: string | null | undefined,
): ChatPreferences {
  if (!raw) {
    return DEFAULT_CHAT_PREFERENCES;
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      readReceipts:
        typeof parsed?.chatReadReceipts === "boolean"
          ? parsed.chatReadReceipts
          : DEFAULT_CHAT_PREFERENCES.readReceipts,
    };
  } catch {
    return DEFAULT_CHAT_PREFERENCES;
  }
}

export function mergeChatPreferences(
  raw: string | null | undefined,
  updates: Partial<ChatPreferences>,
) {
  let parsed: Record<string, unknown> = {};

  if (raw) {
    try {
      const rawParsed = JSON.parse(raw);
      if (
        rawParsed &&
        typeof rawParsed === "object" &&
        !Array.isArray(rawParsed)
      ) {
        parsed = rawParsed;
      }
    } catch {
      parsed = {};
    }
  }

  const next = {
    ...parsed,
  } as Record<string, unknown>;

  if (updates.readReceipts !== undefined) {
    next.chatReadReceipts = updates.readReceipts;
  }

  return JSON.stringify(next);
}
