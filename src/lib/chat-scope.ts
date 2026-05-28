import type { Intent } from "@/lib/chat-context";

const DOMAIN_SCOPE_REGEX =
  /\b(cest|pmep|portal|dost|project|projects|funding|budget|liquidation|beneficiar|donation|logbook|checklist|compliance|deadline|document|documents|province|biliran|leyte|samar|eastern samar|northern samar|southern leyte|qr|geo-?map|report|reports|agency|rpmo)\b/i;

const COMMON_OFF_TOPIC_REGEX =
  /\b(joke|poem|story|song|lyrics|movie|anime|basketball|nba|weather|news|recipe|translate|translation|code|programming|debug|fix my code|math|science|history|politics|religion|horoscope|love advice|who is|what is the capital|president)\b/i;

const LIGHTWEIGHT_INTENTS = new Set<Intent>(["general", "greeting", "help"]);

export function isLikelyOutOfScopeQuery(
  userQuery: string,
  intents: Intent[],
): boolean {
  const normalized = userQuery.trim().toLowerCase();
  if (!normalized) return false;

  if (DOMAIN_SCOPE_REGEX.test(normalized)) {
    return false;
  }

  if (COMMON_OFF_TOPIC_REGEX.test(normalized)) {
    return true;
  }

  return (
    intents.length > 0 &&
    intents.every((intent) => LIGHTWEIGHT_INTENTS.has(intent))
  );
}

export function getShortOutOfScopeReply(): string {
  return "I can only assist with CEST Project Monitoring Portal concerns. Please ask about projects, funding, deadlines, reports, or other portal-related matters.";
}
