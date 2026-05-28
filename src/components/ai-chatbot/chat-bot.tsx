"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Bot,
  X,
  Send,
  Loader2,
  Trash2,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  MapPin,
  FileText,
  DollarSign,
  Copy,
  Check,
  StopCircle,
  RotateCcw,
  Maximize2,
  Minimize2,
  ArrowDown,
  Download,
} from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isError?: boolean;
}

interface QuickAction {
  label: string;
  query: string;
  icon: React.ReactNode;
}

interface MetricCard {
  label: string;
  value: string;
  tone: "primary" | "success" | "warning" | "neutral";
}

interface SummaryChip {
  label: string;
  value: string;
}

const CHAT_HISTORY_STORAGE_KEY = "cest-chat-history-v2";
const CHAT_DRAFT_STORAGE_KEY = "cest-chat-draft";
const CHAT_LAYOUT_STORAGE_KEY = "cest-chat-layout";
const MAX_MESSAGE_LENGTH = 2000;
const getDraftRows = (value: string) =>
  Math.min(
    5,
    Math.max(1, value.split("\n").length + Math.floor(value.length / 80)),
  );
const MAX_AI_CONTEXT_MESSAGES = 8;
const MAX_STORED_MESSAGES = 60;

const QUICK_ACTIONS_SETS: QuickAction[][] = [
  [
    {
      label: "Portal Overview",
      query: "Give me a quick overview of all CEST projects",
      icon: <TrendingUp className="h-3 w-3" />,
    },
    {
      label: "Overdue Liquidations",
      query: "Which projects have overdue liquidation?",
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    {
      label: "Funding by Province",
      query: "Show me DOST funding breakdown per province",
      icon: <DollarSign className="h-3 w-3" />,
    },
    {
      label: "Province Deep Dive",
      query: "Tell me about Leyte projects",
      icon: <MapPin className="h-3 w-3" />,
    },
    {
      label: "Beneficiary Stats",
      query: "How many beneficiaries have been served?",
      icon: <Sparkles className="h-3 w-3" />,
    },
    {
      label: "Document Status",
      query: "Show me the funding checklist status",
      icon: <FileText className="h-3 w-3" />,
    },
  ],
  [
    {
      label: "Project Timeline",
      query: "What are the upcoming project deadlines?",
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    {
      label: "Budget Analysis",
      query: "Show me budget utilization rates",
      icon: <DollarSign className="h-3 w-3" />,
    },
    {
      label: "Regional Summary",
      query: "Compare Eastern Visayas provinces",
      icon: <MapPin className="h-3 w-3" />,
    },
    {
      label: "Success Stories",
      query: "Highlight completed projects",
      icon: <Sparkles className="h-3 w-3" />,
    },
    {
      label: "Compliance Check",
      query: "Which projects need document updates?",
      icon: <FileText className="h-3 w-3" />,
    },
    {
      label: "Performance Metrics",
      query: "Show project performance indicators",
      icon: <TrendingUp className="h-3 w-3" />,
    },
  ],
  [
    {
      label: "At Risk Projects",
      query: "Which projects are behind schedule?",
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    {
      label: "Funding Gaps",
      query: "Show projects with funding shortfalls",
      icon: <DollarSign className="h-3 w-3" />,
    },
    {
      label: "Biliran Focus",
      query: "Tell me about Biliran projects",
      icon: <MapPin className="h-3 w-3" />,
    },
    {
      label: "Impact Report",
      query: "What's the community impact so far?",
      icon: <Sparkles className="h-3 w-3" />,
    },
    {
      label: "Liquidation Status",
      query: "Show liquidation completion rates",
      icon: <FileText className="h-3 w-3" />,
    },
    {
      label: "Monthly Progress",
      query: "Show this month's project updates",
      icon: <TrendingUp className="h-3 w-3" />,
    },
  ],
];

const THINKING_PHRASES = [
  "queryingDatabase",
  "analyzingData",
  "crunchingNumbers",
  "pullingRecords",
  "checkingPortalData",
];

const getQuickActionLabelKey = (label: string) =>
  `chatbot.action.${label
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()}`;

function createMessageId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeStoredMessages(
  value: unknown,
  t: (key: string, params?: Record<string, string | number>) => string,
): Message[] {
  if (!Array.isArray(value)) return [createWelcomeMessage(t)];

  const restored = value
    .map((item): Message | null => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Partial<Message> & { timestamp?: string | Date };
      if (raw.role !== "user" && raw.role !== "assistant") return null;
      if (typeof raw.content !== "string") return null;

      const timestamp = raw.timestamp ? new Date(raw.timestamp) : new Date();
      return {
        id:
          typeof raw.id === "string" && raw.id
            ? raw.id
            : createMessageId(raw.role),
        role: raw.role,
        content: raw.content.slice(0, MAX_MESSAGE_LENGTH * 2),
        timestamp: Number.isNaN(timestamp.getTime()) ? new Date() : timestamp,
        isError: Boolean(raw.isError),
      };
    })
    .filter((item): item is Message => Boolean(item));

  const withoutDuplicateWelcome = restored.filter(
    (message, index) => message.id !== "welcome" || index === 0,
  );
  return withoutDuplicateWelcome.length > 0
    ? withoutDuplicateWelcome
    : [createWelcomeMessage(t)];
}

function getPersistableMessages(messages: Message[]) {
  const welcome = messages.find((message) => message.id === "welcome");
  const conversation = messages
    .filter((message) => message.id !== "welcome")
    .slice(-(MAX_STORED_MESSAGES - (welcome ? 1 : 0)));

  return welcome ? [welcome, ...conversation] : conversation;
}

function getSafeLinkHref(href: string) {
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  if (
    (trimmed.startsWith("/") && !trimmed.startsWith("//")) ||
    trimmed.startsWith("#")
  )
    return trimmed;
  return null;
}

async function getResponseErrorMessage(res: Response, fallback: string) {
  const contentType = res.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const data = await res.json().catch(() => null);
    if (data && typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  }

  const text = await res.text().catch(() => "");
  return text.trim() || fallback;
}

function translateQuickActionLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  label: string,
) {
  const key = getQuickActionLabelKey(label);
  const translated = t(key);
  return translated === key ? label : translated;
}

const PAGE_QUICK_ACTIONS: Array<{ match: RegExp; actions: QuickAction[] }> = [
  {
    match: /^\/dashboard(?:\/|$)/,
    actions: [
      {
        label: "Dashboard Summary",
        query: "Summarize the most important dashboard insights right now",
        icon: <TrendingUp className="h-3 w-3" />,
      },
      {
        label: "Top Risk Areas",
        query: "What are the biggest risk signals showing on the dashboard?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Best Next Checks",
        query: "What should I review next based on the dashboard?",
        icon: <Sparkles className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/projects(?:\/|$)/,
    actions: [
      {
        label: "Project Snapshot",
        query: "Summarize the current project portfolio",
        icon: <TrendingUp className="h-3 w-3" />,
      },
      {
        label: "At Risk Projects",
        query: "Which projects look behind schedule or risky?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Province Leaders",
        query: "Which provinces have the most active projects?",
        icon: <MapPin className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/fund(?:-utilization|ing-checklist|\/|$)|^\/budget(?:\/|$)/,
    actions: [
      {
        label: "Funding Breakdown",
        query: "Show funding breakdown by province",
        icon: <DollarSign className="h-3 w-3" />,
      },
      {
        label: "Budget Utilization",
        query: "Show budget utilization rates",
        icon: <TrendingUp className="h-3 w-3" />,
      },
      {
        label: "Funding Gaps",
        query: "Which areas show funding shortfalls or low utilization?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/reports(?:\/|$)|^\/map(?:\/|$)/,
    actions: [
      {
        label: "Province Compare",
        query: "Compare Eastern Visayas provinces",
        icon: <MapPin className="h-3 w-3" />,
      },
      {
        label: "Beneficiary Impact",
        query: "How many beneficiaries have been served?",
        icon: <Sparkles className="h-3 w-3" />,
      },
      {
        label: "Reporting Priorities",
        query:
          "What are the most important insights to include in a status report?",
        icon: <FileText className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/logbook(?:\/|$)/,
    actions: [
      {
        label: "Logbook Summary",
        query: "Summarize the current logbook activity",
        icon: <FileText className="h-3 w-3" />,
      },
      {
        label: "Follow Up Items",
        query: "What document items need follow-up?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Document Patterns",
        query: "Show incoming versus outgoing document patterns",
        icon: <TrendingUp className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/tracker(?:\/|$)/,
    actions: [
      {
        label: "Tracker Summary",
        query: "Summarize current tracker activity",
        icon: <FileText className="h-3 w-3" />,
      },
      {
        label: "Delayed Items",
        query: "Which tracker items look delayed or stuck?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Next Follow Ups",
        query: "What should I follow up on next in the tracker?",
        icon: <Sparkles className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/notifications(?:\/|$)/,
    actions: [
      {
        label: "Deadline Alerts",
        query: "What deadline alerts need attention?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Pending Reminders",
        query: "Summarize pending reminders",
        icon: <FileText className="h-3 w-3" />,
      },
      {
        label: "Priority Notices",
        query: "Which notifications should I prioritize today?",
        icon: <TrendingUp className="h-3 w-3" />,
      },
    ],
  },
  {
    match: /^\/users(?:\/|$)|^\/profile(?:\/|$)/,
    actions: [
      {
        label: "Page Guidance",
        query: "What can I do on this page?",
        icon: <Sparkles className="h-3 w-3" />,
      },
      {
        label: "Review Priorities",
        query: "What should I review next on this page?",
        icon: <AlertTriangle className="h-3 w-3" />,
      },
      {
        label: "Draft Update",
        query: "Draft a short monitoring update based on current portal data",
        icon: <FileText className="h-3 w-3" />,
      },
    ],
  },
];

function getSuggestedFollowUps(
  content: string,
  previousQueries: string[],
): string[] {
  const lower = content.toLowerCase();
  const asked = new Set(previousQueries.map((q) => q.toLowerCase()));
  const out: string[] = [];

  const candidates: Array<{ pattern: RegExp; suggestions: string[] }> = [
    {
      pattern: /liquidat|overdue/,
      suggestions: [
        "Which projects have overdue liquidation?",
        "Show liquidation completion rates",
      ],
    },
    {
      pattern: /biliran/,
      suggestions: [
        "Show all Biliran projects in detail",
        "Compare Biliran with other provinces",
      ],
    },
    {
      pattern: /leyte/,
      suggestions: [
        "Compare Leyte with other provinces",
        "Show Leyte project funding details",
      ],
    },
    {
      pattern: /fund|budget|php/,
      suggestions: [
        "Show budget utilization rates",
        "Which provinces have the highest funding?",
      ],
    },
    {
      pattern: /beneficiar/,
      suggestions: [
        "Break down beneficiaries by province",
        "Show beneficiary demographics",
      ],
    },
    {
      pattern: /donat/,
      suggestions: [
        "Show donation registry status",
        "Which projects have pending donations?",
      ],
    },
    {
      pattern: /checklist/,
      suggestions: [
        "Which projects need document updates?",
        "Show compliance summary by province",
      ],
    },
    {
      pattern: /completed|success/,
      suggestions: [
        "What's the community impact so far?",
        "Show funding breakdown for completed projects",
      ],
    },
    {
      pattern: /province|provincial/,
      suggestions: [
        "Compare Eastern Visayas provinces",
        "Show per-province funding detail",
      ],
    },
    {
      pattern: /deadline|due/,
      suggestions: [
        "Which projects have overdue liquidation?",
        "Show upcoming project deadlines",
      ],
    },
    {
      pattern: /samar/,
      suggestions: [
        "Compare the three Samar provinces",
        "Show Samar project funding details",
      ],
    },
  ];

  for (const { pattern, suggestions } of candidates) {
    if (pattern.test(lower)) {
      for (const s of suggestions) {
        if (out.length >= 3) break;
        if (!asked.has(s.toLowerCase()) && !out.includes(s)) out.push(s);
      }
    }
  }

  const fallbacks = [
    "What are the upcoming project deadlines?",
    "Show funding breakdown by province",
    "Give me a portal overview",
    "How many beneficiaries have been served?",
  ];
  for (const fb of fallbacks) {
    if (out.length >= 3) break;
    if (!asked.has(fb.toLowerCase()) && !out.includes(fb)) out.push(fb);
  }
  return out.slice(0, 3);
}

function getTimeGreeting(
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const hour = new Date().getHours();
  if (hour < 12) return t("chatbot.goodMorning");
  if (hour < 18) return t("chatbot.goodAfternoon");
  return t("chatbot.goodEvening");
}

function createWelcomeMessage(
  t: (key: string, params?: Record<string, string | number>) => string,
): Message {
  const greeting = getTimeGreeting(t);
  return {
    id: "welcome",
    role: "assistant",
    content: t("chatbot.welcomeMessage", { greeting }),
    timestamp: new Date(),
  };
}

function getRandomThinkingPhrase(
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const phrase =
    THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)];
  return t(`chatbot.thinking.${phrase}`);
}

function getQuickActionsForPath(pathname: string | null): QuickAction[] {
  const normalizedPath = pathname?.toLowerCase() ?? "";
  const pageSpecific =
    PAGE_QUICK_ACTIONS.find((entry) => entry.match.test(normalizedPath))
      ?.actions ?? [];
  const fallback = QUICK_ACTIONS_SETS.flat();
  const picked = [...pageSpecific, ...fallback];
  const seen = new Set<string>();

  return picked
    .filter((action) => {
      if (seen.has(action.label)) return false;
      seen.add(action.label);
      return true;
    })
    .slice(0, 6);
}

function exportChatAsText(messages: Message[]): void {
  const text = messages
    .filter((m) => m.id !== "welcome")
    .map((m) => {
      const time = m.timestamp.toLocaleString("en-PH");
      const role = m.role === "user" ? "You" : "CEST AI";
      return `[${time}] ${role}:\n${m.content}\n`;
    })
    .join("\n---\n\n");

  const blob = new Blob(
    [
      `CEST AI Chat Export - ${new Date().toLocaleString("en-PH")}\n${"=".repeat(50)}\n\n${text}`,
    ],
    { type: "text/plain" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cest-chat-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

// Markdown rendering: link support in inline
function renderInline(text: string): React.ReactNode {
  const parts = text.split(
    /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)]+\))/g,
  );
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
          return <em key={i}>{part.slice(1, -1)}</em>;
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
          return (
            <code
              key={i}
              className="bg-muted-foreground/15 px-1 rounded text-[11px] font-mono"
            >
              {part.slice(1, -1)}
            </code>
          );
        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const safeHref = getSafeLinkHref(linkMatch[2]);
          if (!safeHref) return <span key={i}>{linkMatch[1]}</span>;

          return (
            <a
              key={i}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {linkMatch[1]}
            </a>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function parseTableRows(
  lines: string[],
  startIdx: number,
): { headers: string[]; rows: string[][]; endIdx: number } | null {
  const headerLine = lines[startIdx];
  if (!headerLine || !headerLine.includes("|")) return null;
  const nextLine = lines[startIdx + 1];
  if (!nextLine || !/^[\s|:-]+$/.test(nextLine)) return null;
  const parseRow = (line: string) =>
    line
      .split("|")
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
  const headers = parseRow(headerLine);
  const rows: string[][] = [];
  let idx = startIdx + 2;
  while (
    idx < lines.length &&
    lines[idx].includes("|") &&
    lines[idx].trim() !== ""
  ) {
    rows.push(parseRow(lines[idx]));
    idx++;
  }
  if (rows.length === 0) return null;
  return { headers, rows, endIdx: idx };
}

function extractMetricCards(content: string): {
  cards: MetricCard[];
  remaining: string;
} {
  const lines = content.split("\n");
  const cards: MetricCard[] = [];
  const remaining: string[] = [];
  let inMetricsSection = false;
  let capturedAnyMetric = false;

  for (const line of lines) {
    if (line.trim() === "### Portal Metrics") {
      inMetricsSection = true;
      continue;
    }

    if (inMetricsSection && /^### /.test(line)) {
      inMetricsSection = false;
    }

    if (inMetricsSection) {
      const metricMatch = line.match(/^- ([^:]+): \*\*(.+)\*\*$/);
      if (metricMatch) {
        const label = metricMatch[1].trim();
        const value = metricMatch[2].trim();
        const lower = label.toLowerCase();
        const tone =
          lower.includes("disbursed") || lower.includes("liquidated")
            ? "success"
            : lower.includes("funding")
              ? "primary"
              : lower.includes("beneficiar") || lower.includes("project")
                ? "warning"
                : "neutral";
        cards.push({ label, value, tone });
        capturedAnyMetric = true;
        continue;
      }

      if (line.trim() === "" || /^Summary/.test(line)) {
        continue;
      }
    }

    remaining.push(line);
  }

  return {
    cards,
    remaining: capturedAnyMetric ? remaining.join("\n").trim() : content,
  };
}

function renderMetricCards(cards: MetricCard[]): React.ReactNode {
  if (cards.length === 0) return null;

  const toneClasses: Record<MetricCard["tone"], string> = {
    primary: "border-primary/20 bg-primary/5",
    success: "border-emerald-500/20 bg-emerald-500/5",
    warning: "border-amber-500/20 bg-amber-500/5",
    neutral: "border-border/50 bg-muted/40",
  };

  return (
    <div className="grid grid-cols-2 gap-2 mb-2">
      {cards.map((card, index) => (
        <div
          key={`${card.label}-${index}`}
          className={cn("rounded-lg border px-3 py-2", toneClasses[card.tone])}
        >
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {card.label}
          </p>
          <p className="mt-1 text-sm font-semibold leading-tight">
            {card.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function extractSummaryChips(content: string): {
  chips: SummaryChip[];
  remaining: string;
} {
  const lines = content.split("\n");
  const chips: SummaryChip[] = [];
  const remaining: string[] = [];
  let skipNextBlank = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1] ?? "";

    if (line.trim() === "### Top Projects") {
      const match = next.match(
        /Showing \*\*(\d+)\*\* ranked project\(s\) by \*\*([^*]+)\*\*(?: in \*\*([^*]+)\*\*)?(?: for \*\*([^*]+)\*\*)?\./,
      );
      if (match) {
        chips.push({ label: "Ranked Projects", value: match[1] });
        chips.push({ label: "Metric", value: match[2] });
        if (match[3]) chips.push({ label: "Province", value: match[3] });
        if (match[4]) chips.push({ label: "Year", value: match[4] });
        skipNextBlank = true;
        i += 1;
        continue;
      }
    }

    if (line.trim() === "### Province Comparison") {
      const match = next.match(
        /Compared \*\*(\d+)\*\* province record\(s\)(?: for \*\*([^*]+)\*\*)?\./,
      );
      if (match) {
        chips.push({ label: "Compared Provinces", value: match[1] });
        if (match[2]) chips.push({ label: "Year", value: match[2] });
        skipNextBlank = true;
        i += 1;
        continue;
      }
    }

    if (line.trim() === "### Year Comparison") {
      const match = next.match(
        /Compared \*\*(\d+)\*\* year record\(s\)(?: for \*\*([^*]+)\*\*)?\./,
      );
      if (match) {
        chips.push({ label: "Compared Years", value: match[1] });
        if (match[2]) chips.push({ label: "Province", value: match[2] });
        skipNextBlank = true;
        i += 1;
        continue;
      }
    }

    if (line.trim() === "### Overdue Projects") {
      const match = next.match(
        /Found \*\*(\d+)\*\* overdue or for-liquidation project\(s\)(?: in \*\*([^*]+)\*\*)?\./,
      );
      if (match) {
        chips.push({ label: "Overdue Projects", value: match[1] });
        if (match[2]) chips.push({ label: "Province", value: match[2] });
        skipNextBlank = true;
        i += 1;
        continue;
      }
    }

    if (line.trim() === "### Priority Projects") {
      const match = next.match(
        /Showing \*\*(\d+)\*\* monitoring priority project\(s\)(?: in \*\*([^*]+)\*\*)?\./,
      );
      if (match) {
        chips.push({ label: "Priority Projects", value: match[1] });
        if (match[2]) chips.push({ label: "Province", value: match[2] });
        skipNextBlank = true;
        i += 1;
        continue;
      }
    }

    if (skipNextBlank && line.trim() === "") {
      skipNextBlank = false;
      continue;
    }

    remaining.push(line);
  }

  return {
    chips,
    remaining: chips.length > 0 ? remaining.join("\n").trim() : content,
  };
}

function renderSummaryChips(chips: SummaryChip[]): React.ReactNode {
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {chips.map((chip, index) => (
        <div
          key={`${chip.label}-${index}`}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2.5 py-1"
        >
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {chip.label}
          </span>
          <span className="text-xs font-semibold">{chip.value}</span>
        </div>
      ))}
    </div>
  );
}

export function ChatBot() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messages, setMessages] = useState<Message[]>(() => [
    createWelcomeMessage(t),
  ]);
  const [input, setInput] = useState("");
  const hasLoadedStorageRef = useRef(false);
  useEffect(() => {
    if (hasLoadedStorageRef.current) return;
    hasLoadedStorageRef.current = true;

    try {
      const saved = localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Message[];
        if (parsed.length > 0) {
          setMessages(normalizeStoredMessages(parsed, t));
        }
      }

      const draft = localStorage.getItem(CHAT_DRAFT_STORAGE_KEY);
      if (draft) {
        setInput(draft);
      }

      const savedLayout = localStorage.getItem(CHAT_LAYOUT_STORAGE_KEY);
      if (savedLayout) {
        const parsedLayout = JSON.parse(savedLayout) as {
          isExpanded?: boolean;
        };
        if (typeof parsedLayout.isExpanded === "boolean") {
          setIsExpanded(parsedLayout.isExpanded);
        }
      }
    } catch {}
  }, [t]);
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(true);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [lastFailedQuery, setLastFailedQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [thinkingText, setThinkingText] = useState("");
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isOpenRef = useRef(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  const quickActions = useMemo(
    () => getQuickActionsForPath(pathname),
    [pathname],
  );
  const hasConversation = messages.some((message) => message.id !== "welcome");

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === "welcome") {
        return [createWelcomeMessage(t)];
      }
      return prev;
    });
  }, [t]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      const viewport = scrollRef.current.querySelector(
        "[data-radix-scroll-area-viewport]",
      );
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CHAT_HISTORY_STORAGE_KEY,
        JSON.stringify(getPersistableMessages(messages)),
      );
    } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_DRAFT_STORAGE_KEY, input);
    } catch {}
  }, [input]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CHAT_LAYOUT_STORAGE_KEY,
        JSON.stringify({ isExpanded }),
      );
    } catch {}
  }, [isExpanded]);

  // Keyboard shortcut: Ctrl+Shift+L to toggle chat, Escape to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setIsOpen((prev) => {
          if (!prev) setUnreadCount(0);
          return !prev;
        });
      }
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen]);

  // Rotate thinking phrases while loading
  useEffect(() => {
    if (!isLoading) {
      setThinkingText("");
      return;
    }
    setThinkingText(getRandomThinkingPhrase(t));
    const interval = setInterval(
      () => setThinkingText(getRandomThinkingPhrase(t)),
      2500,
    );
    return () => clearInterval(interval);
  }, [isLoading, t]);

  // Scroll-to-bottom button visibility
  useEffect(() => {
    const viewport = scrollRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]",
    );
    if (!viewport) return;
    const onScroll = () => {
      const gap =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      setShowScrollBtn(gap > 100);
    };
    viewport.addEventListener("scroll", onScroll);
    return () => viewport.removeEventListener("scroll", onScroll);
  }, [isOpen]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    setShowQuickActions(false);
    setLastFailedQuery("");

    const userMessage: Message = {
      id: createMessageId("user"),
      role: "user",
      content: trimmed,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let assistantMessageId: string | null = null;
    let shouldIncrementUnread = true;

    try {
      const apiMessages = [...messages, userMessage]
        .filter((m) => m.id !== "welcome")
        .slice(-(MAX_AI_CONTEXT_MESSAGES + 1))
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages, pagePath: pathname }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(
          await getResponseErrorMessage(res, t("chatbot.responseFailed")),
        );
      }

      if (!res.body) {
        throw new Error(t("chatbot.responseFailed"));
      }

      const nextAssistantMessageId = createMessageId("assistant");
      assistantMessageId = nextAssistantMessageId;
      setStreamingId(nextAssistantMessageId);
      setMessages((prev) => [
        ...prev,
        {
          id: nextAssistantMessageId,
          role: "assistant",
          content: "",
          timestamp: new Date(),
        },
      ]);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullContent += decoder.decode(value, { stream: true });
        const snapshot = fullContent;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMessageId ? { ...m, content: snapshot } : m,
          ),
        );
      }
      fullContent += decoder.decode();
      if (fullContent) {
        const snapshot = fullContent;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMessageId ? { ...m, content: snapshot } : m,
          ),
        );
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMessageId && !m.content.trim()
            ? {
                ...m,
                content:
                  "I couldn't generate a useful answer from the current context. Try asking for a specific project, province, or report.",
                isError: true,
              }
            : m,
        ),
      );
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        shouldIncrementUnread = false;
        setMessages((prev) =>
          prev.flatMap((message) => {
            if (message.id !== assistantMessageId) return [message];
            if (!message.content.trim()) return [];
            return [
              { ...message, content: `${message.content}\n\n_Stopped._` },
            ];
          }),
        );
        return;
      }
      setLastFailedQuery(trimmed);
      const errorMessage: Message = {
        id: createMessageId("assistant-error"),
        role: "assistant",
        content:
          error instanceof Error
            ? error.message
            : "Sorry, something went wrong. Please try again.",
        timestamp: new Date(),
        isError: true,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setStreamingId(null);
      abortRef.current = null;
      if (!isOpenRef.current && shouldIncrementUnread) {
        setUnreadCount((prev) => prev + 1);
      }
    }
  };

  const handleSend = async () => {
    await sendMessage(input);
  };

  const handleQuickAction = (query: string) => {
    sendMessage(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([createWelcomeMessage(t)]);
    setShowQuickActions(true);
    setUnreadCount(0);
    setInput("");
    try {
      localStorage.removeItem(CHAT_HISTORY_STORAGE_KEY);
      localStorage.removeItem(CHAT_DRAFT_STORAGE_KEY);
    } catch {}
  };

  const handleExport = () => {
    if (messages.filter((m) => m.id !== "welcome").length === 0) return;
    exportChatAsText(messages);
  };

  const formatMessage = (content: string): React.ReactNode => {
    const { cards, remaining: afterMetrics } = extractMetricCards(content);
    const { chips, remaining } = extractSummaryChips(afterMetrics);
    const lines = remaining.split("\n");
    const result: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Headings with level support
      if (/^#{1,3} /.test(line)) {
        const level = (line.match(/^#+/) || [""])[0].length;
        const cls =
          level === 1
            ? "font-bold text-sm mt-2 mb-1"
            : level === 2
              ? "font-semibold text-sm mt-1.5 mb-0.5"
              : "font-semibold text-[13px] mt-1 mb-0.5";
        result.push(
          <p key={i} className={cls}>
            {renderInline(line.replace(/^#+\s/, ""))}
          </p>,
        );
        i++;
        continue;
      }

      // Tables
      if (
        line.includes("|") &&
        lines[i + 1] &&
        /^[\s|:-]+$/.test(lines[i + 1])
      ) {
        const table = parseTableRows(lines, i);
        if (table) {
          result.push(
            <div
              key={`table-${i}`}
              className="my-1.5 overflow-x-auto rounded border border-border/50"
            >
              <table className="w-max min-w-full table-auto text-xs">
                <thead>
                  <tr className="bg-muted/60">
                    {table.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="break-words border-b border-border/50 px-2 py-1.5 text-left font-semibold"
                      >
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, ri) => (
                    <tr key={ri} className={ri % 2 === 1 ? "bg-muted/30" : ""}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="break-words border-b border-border/30 px-2 py-1"
                        >
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>,
          );
          i = table.endIdx;
          continue;
        }
      }

      // Code blocks
      if (line.trim().startsWith("```")) {
        const lang = line.trim().slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing ```
        result.push(
          <div
            key={`code-${i}`}
            className="my-1.5 rounded-md bg-muted-foreground/10 border border-border/40 overflow-x-auto"
          >
            {lang && (
              <div className="px-2 py-0.5 text-[10px] text-muted-foreground border-b border-border/30 font-mono">
                {lang}
              </div>
            )}
            <pre className="px-2.5 py-2 text-xs font-mono leading-relaxed">
              {codeLines.join("\n")}
            </pre>
          </div>,
        );
        continue;
      }

      // Blockquotes
      if (/^>\s/.test(line)) {
        const quoteLines: string[] = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        result.push(
          <blockquote
            key={`bq-${i}`}
            className="border-l-2 border-primary/40 pl-2.5 my-1 text-sm italic text-muted-foreground"
          >
            {quoteLines.map((ql, qi) => (
              <p key={qi}>{renderInline(ql)}</p>
            ))}
          </blockquote>,
        );
        continue;
      }

      // Unordered list
      if (/^[-*] /.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*] /.test(lines[i])) {
          items.push(lines[i].slice(2));
          i++;
        }
        result.push(
          <ul key={`ul-${i}`} className="my-0.5 space-y-0.5 pl-1">
            {items.map((item, j) => (
              <li key={j} className="flex gap-1.5 text-sm">
                <span className="text-muted-foreground mt-0.5 flex-shrink-0 text-xs">
                  &bull;
                </span>
                <span>{renderInline(item)}</span>
              </li>
            ))}
          </ul>,
        );
        continue;
      }

      // Ordered list
      if (/^\d+\. /.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\. /.test(lines[i])) {
          items.push(lines[i].replace(/^\d+\. /, ""));
          i++;
        }
        result.push(
          <ol key={`ol-${i}`} className="my-0.5 space-y-0.5 pl-1">
            {items.map((item, j) => (
              <li key={j} className="flex gap-1.5 text-sm">
                <span className="text-muted-foreground flex-shrink-0 font-mono text-xs">
                  {j + 1}.
                </span>
                <span>{renderInline(item)}</span>
              </li>
            ))}
          </ol>,
        );
        continue;
      }

      // Horizontal rule
      if (/^---+$/.test(line.trim())) {
        result.push(<hr key={i} className="my-1.5 border-border/50" />);
        i++;
        continue;
      }

      // Blank line
      if (line.trim() === "") {
        if (result.length > 0) result.push(<div key={i} className="h-1" />);
        i++;
        continue;
      }

      // Regular paragraph
      result.push(
        <p key={i} className="text-sm leading-relaxed">
          {renderInline(line)}
        </p>,
      );
      i++;
    }

    return (
      <div className="space-y-0">
        {renderMetricCards(cards)}
        {renderSummaryChips(chips)}
        {result}
      </div>
    );
  };

  const lastAssistantMsgId = [...messages]
    .reverse()
    .find(
      (m) => m.role === "assistant" && !m.isError && m.id !== "welcome",
    )?.id;

  if (pathname?.startsWith("/map") || pathname?.startsWith("/chat"))
    return null;

  return (
    <>
      {isOpen && (
        <div
          ref={widgetRef}
          className={cn(
            "fixed z-50 animate-in fade-in duration-200",
            isMobile
              ? "inset-x-0 bottom-0 w-full slide-in-from-bottom-5"
              : cn(
                  "bottom-20 right-4 slide-in-from-bottom-5",
                  isExpanded
                    ? "w-[700px] max-w-[calc(100vw-2rem)]"
                    : "w-[420px] max-w-[calc(100vw-2rem)]",
                ),
          )}
        >
          <div
            className={cn(
              "flex flex-col border bg-background shadow-2xl overflow-hidden",
              isMobile
                ? "h-[min(90dvh,calc(100dvh_-_env(safe-area-inset-bottom)))] rounded-t-2xl"
                : cn(
                    "rounded-xl",
                    isExpanded
                      ? "h-[85vh]"
                      : "h-[600px] max-h-[calc(100vh-8rem)]",
                  ),
            )}
          >
            <div
              className={cn(
                "flex items-center justify-between px-4 py-3 border-b bg-primary text-primary-foreground",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary-foreground/20">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm truncate max-w-[140px] sm:max-w-none">
                    {t("chatbot.title")}
                  </h3>
                  {thinkingText && (
                    <p className="text-[10px] opacity-70 animate-pulse">
                      {thinkingText}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:inline-flex h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  title={
                    isExpanded ? t("chatbot.collapse") : t("chatbot.expand")
                  }
                >
                  {isExpanded ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </Button>
                {isLoading && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                    onClick={() => {
                      abortRef.current?.abort();
                      setIsLoading(false);
                      setStreamingId(null);
                    }}
                    title={t("chatbot.stopGenerating")}
                  >
                    <StopCircle className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={handleExport}
                  title={t("chatbot.exportChat")}
                  disabled={!hasConversation}
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={clearChat}
                  title={t("chatbot.clearChat")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={() => setIsOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <ScrollArea className="flex-1 p-3 sm:p-4" ref={scrollRef}>
              <div className="space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "flex gap-2 group",
                      message.role === "user" ? "justify-end" : "justify-start",
                    )}
                  >
                    {message.role === "assistant" && (
                      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div className="flex min-w-0 max-w-[88%] flex-col gap-1 sm:max-w-[85%]">
                      <div
                        className={cn(
                          "rounded-lg px-3 py-2 text-sm leading-relaxed break-words",
                          message.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : message.isError
                              ? "bg-destructive/10 border border-destructive/20"
                              : "bg-muted",
                        )}
                      >
                        {message.content ? (
                          <div>
                            {formatMessage(message.content)}
                            {streamingId === message.id && (
                              <span className="inline-block w-0.5 h-3.5 bg-foreground/60 ml-0.5 animate-pulse align-middle" />
                            )}
                            {streamingId !== message.id && (
                              <p
                                className={cn(
                                  "text-[10px] mt-1.5 opacity-50",
                                  message.role === "user"
                                    ? "text-right"
                                    : "text-left",
                                )}
                              >
                                {message.timestamp.toLocaleTimeString("en-PH", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </p>
                            )}
                          </div>
                        ) : streamingId === message.id ? (
                          <div className="flex items-center gap-1.5 py-0.5">
                            <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce [animation-delay:-0.3s]" />
                            <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce [animation-delay:-0.15s]" />
                            <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce" />
                          </div>
                        ) : null}
                      </div>
                      {message.isError && lastFailedQuery && (
                        <button
                          onClick={() => {
                            setMessages((prev) =>
                              prev.filter((m) => m.id !== message.id),
                            );
                            sendMessage(lastFailedQuery);
                          }}
                          className="flex items-center gap-1 text-xs text-destructive hover:underline self-start px-1"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {t("dashboard.error.retry")}
                        </button>
                      )}
                      {message.role === "assistant" &&
                        !message.isError &&
                        message.id !== "welcome" &&
                        message.content &&
                        streamingId !== message.id && (
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    message.content,
                                  );
                                  setCopiedId(message.id);
                                  setTimeout(() => setCopiedId(null), 2000);
                                }}
                                className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-xs text-muted-foreground hover:text-foreground px-1"
                                title={t("chatbot.copyResponse")}
                              >
                                {copiedId === message.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-green-500" />
                                    <span>{t("chatbot.copied")}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>{t("chatbot.copy")}</span>
                                  </>
                                )}
                              </button>
                              {message.id === lastAssistantMsgId &&
                                lastFailedQuery === "" && (
                                  <button
                                    onClick={() => {
                                      const lastUserMessage = [...messages]
                                        .reverse()
                                        .find((item) => item.role === "user");
                                      if (lastUserMessage) {
                                        sendMessage(lastUserMessage.content);
                                      }
                                    }}
                                    className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-xs text-muted-foreground hover:text-foreground px-1"
                                    title={t("chatbot.askAgain")}
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>{t("chatbot.askAgain")}</span>
                                  </button>
                                )}
                            </div>
                          </div>
                        )}
                      {message.id === lastAssistantMsgId &&
                        !streamingId &&
                        !isLoading && (
                          <div className="pt-1">
                            <p className="text-[10px] text-muted-foreground px-1 mb-1">
                              {t("chatbot.followUp")}:
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {getSuggestedFollowUps(
                                message.content,
                                messages
                                  .filter((m) => m.role === "user")
                                  .map((m) => m.content),
                              ).map((q) => (
                                <button
                                  key={q}
                                  onClick={() => sendMessage(q)}
                                  className="max-w-full rounded-full border border-border/70 bg-background px-2 py-1 text-left text-[11px] transition-colors hover:border-primary/40 hover:bg-muted"
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                ))}

                {showQuickActions && !isLoading && messages.length <= 1 && (
                  <div className="pt-1">
                    <p className="text-xs text-muted-foreground mb-2 font-medium">
                      {pathname
                        ? t("chatbot.quickActionsForPage")
                        : t("chatbot.quickActions")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {quickActions.map((action) => (
                        <button
                          key={action.label}
                          onClick={() => handleQuickAction(action.query)}
                          className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/30 hover:bg-muted"
                        >
                          <span className="text-primary">{action.icon}</span>
                          {translateQuickActionLabel(t, action.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isLoading && !streamingId && (
                  <div className="flex gap-2 justify-start">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-muted rounded-lg px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce [animation-delay:-0.3s]" />
                        <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce [animation-delay:-0.15s]" />
                        <div className="w-2 h-2 rounded-full bg-foreground/40 animate-bounce" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            {showScrollBtn && (
              <div className="flex justify-center -mt-10 mb-2 relative z-10">
                <button
                  onClick={scrollToBottom}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary text-primary-foreground text-xs shadow-lg hover:bg-primary/90 transition-all"
                >
                  <ArrowDown className="h-3 w-3" /> {t("chatbot.newMessages")}
                </button>
              </div>
            )}

            <div className="border-t bg-background p-2 sm:p-3">
              <div className="flex min-w-0 items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => {
                    if (e.target.value.length <= MAX_MESSAGE_LENGTH)
                      setInput(e.target.value);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={t("chatbot.placeholder")}
                  disabled={isLoading}
                  rows={getDraftRows(input)}
                  className="max-h-[120px] min-w-0 flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                  aria-label={t("chatbot.askAria")}
                />
                <Button
                  size="icon"
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  className="flex-shrink-0"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <p className="text-[10px] text-muted-foreground">
                  {t("chatbot.verifyImportantData")}
                </p>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span
                    className={cn(
                      input.length > 1800 ? "text-destructive" : "",
                    )}
                  >
                    {input.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="fixed bottom-3 right-3 z-50 sm:bottom-4 sm:right-4">
        <Button
          onClick={() => {
            const opening = !isOpen;
            setIsOpen(opening);
            if (opening) setUnreadCount(0);
          }}
          size="icon"
          className={cn(
            "h-14 w-14 rounded-full shadow-lg transition-all duration-200 hover:scale-105",
            isOpen && "bg-destructive hover:bg-destructive/90",
          )}
        >
          {isOpen ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
        </Button>
        {!isOpen && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </div>
    </>
  );
}
