export interface PageContextEntry {
  match: RegExp;
  description: string;
  helpTitle: string;
  helpTopics: string[];
  sampleQuestions: string[];
}

export const PAGE_CONTEXT_MAP: PageContextEntry[] = [
  {
    match: /^\/dashboard(?:\/|$)/,
    description:
      "the Dashboard page showing KPI overview, charts, and quick stats",
    helpTitle: "Dashboard guidance",
    helpTopics: [
      "summarize current KPIs and notable trends",
      "identify risk signals and overdue items",
      "suggest what data to review next",
    ],
    sampleQuestions: [
      "Summarize the most important dashboard insights right now",
      "What are the biggest risk signals showing on the dashboard?",
      "What should I review next based on the dashboard?",
    ],
  },
  {
    match: /^\/projects(?:\/|$)/,
    description:
      "the Projects page listing all CEST projects with filters and detail drawers",
    helpTitle: "Projects page guidance",
    helpTopics: [
      "find a specific project by code, title, province, or year",
      "compare project status across provinces",
      "surface high-risk, delayed, or underperforming projects",
    ],
    sampleQuestions: [
      "Summarize the current project portfolio",
      "Which projects look behind schedule or risky?",
      "Find the details for project CEST-001",
    ],
  },
  {
    match: /^\/logbook(?:\/|$)/,
    description:
      "the E-Logbook page tracking internal, incoming, and outgoing documents",
    helpTitle: "E-Logbook guidance",
    helpTopics: [
      "summarize document movement and status",
      "help interpret incoming, outgoing, or internal records",
      "suggest what to monitor for follow-up",
    ],
    sampleQuestions: [
      "Summarize the current logbook activity",
      "What document items need follow-up?",
      "Show incoming versus outgoing document patterns",
    ],
  },
  {
    match: /^\/budget(?:\/|$)/,
    description:
      "the Budget Allocation page showing yearly provincial budget distribution",
    helpTitle: "Budget Allocation guidance",
    helpTopics: [
      "compare allocated amounts across provinces and years",
      "highlight imbalances or changes in allocation",
      "summarize budget trends for reporting",
    ],
    sampleQuestions: [
      "Show budget allocation by province",
      "Compare budget allocation across years",
      "Which provinces received the highest allocations?",
    ],
  },
  {
    match: /^\/fund-utilization(?:\/|$)/,
    description:
      "the Fund Utilization page summarizing invested, utilized, and remaining balances",
    helpTitle: "Fund Utilization guidance",
    helpTopics: [
      "analyze utilization rates and remaining balances",
      "find low-utilization or high-risk records",
      "compare invested versus utilized amounts",
    ],
    sampleQuestions: [
      "Show budget utilization rates",
      "Which areas show funding shortfalls or low utilization?",
      "Compare invested and utilized amounts by province",
    ],
  },
  {
    match: /^\/map(?:\/|$)/,
    description:
      "the Geo-Map page visualizing project locations across Eastern Visayas",
    helpTitle: "Geo-Map guidance",
    helpTopics: [
      "summarize geographic coverage",
      "compare project distribution across provinces",
      "identify concentration areas and gaps",
    ],
    sampleQuestions: [
      "Compare Eastern Visayas provinces",
      "Which provinces have the most active projects?",
      "Summarize geographic project coverage",
    ],
  },
  {
    match: /^\/tracker(?:\/|$)/,
    description:
      "the Tracker page following public and internal document movement",
    helpTitle: "Tracker guidance",
    helpTopics: [
      "summarize document progress and delays",
      "identify items needing follow-up",
      "help interpret tracker status patterns",
    ],
    sampleQuestions: [
      "Summarize current tracker activity",
      "Which items look delayed or stuck?",
      "What should I follow up on next in the tracker?",
    ],
  },
  {
    match: /^\/reports(?:\/|$)/,
    description:
      "the Reports page for generating analytics and provincial summaries",
    helpTitle: "Reports guidance",
    helpTopics: [
      "prepare concise summaries for reporting",
      "compare province or year performance",
      "identify top insights worth including in a report",
    ],
    sampleQuestions: [
      "What are the most important insights to include in a status report?",
      "Compare province performance for reporting",
      "Summarize funding and beneficiary results",
    ],
  },
  {
    match: /^\/notifications(?:\/|$)/,
    description:
      "the Notifications page for deadline alerts, delivery logs, and reminder settings",
    helpTitle: "Notifications guidance",
    helpTopics: [
      "summarize pending reminders and alerts",
      "identify deadline-driven priorities",
      "suggest follow-up actions based on due items",
    ],
    sampleQuestions: [
      "What deadline alerts need attention?",
      "Summarize pending reminders",
      "Which notifications should I prioritize today?",
    ],
  },
  {
    match: /^\/chat(?:\/|$)/,
    description:
      "the internal chat workspace for team conversations, pinned messages, and AI mentions",
    helpTitle: "Chat workspace guidance",
    helpTopics: [
      "summarize portal-related information to share with teammates",
      "turn database insights into concise updates",
      "suggest follow-up questions for monitoring work",
    ],
    sampleQuestions: [
      "Summarize the latest portal insights I can share with the team",
      "Draft a short monitoring update based on current data",
      "What follow-up questions should I ask next?",
    ],
  },
  {
    match: /^\/profile(?:\/|$)/,
    description:
      "the Profile page for account settings, sessions, and personal preferences",
    helpTitle: "Profile guidance",
    helpTopics: [
      "explain profile-related portal features",
      "help interpret settings sections",
      "guide users on what profile functions are available",
    ],
    sampleQuestions: [
      "What can I manage from my profile?",
      "Explain the account settings on this page",
      "What profile-related features are available here?",
    ],
  },
  {
    match: /^\/users(?:\/|$)/,
    description:
      "the Users page for staff directories, account management, and access reviews",
    helpTitle: "Users page guidance",
    helpTopics: [
      "explain user management features in the portal",
      "summarize account oversight tasks",
      "help interpret user access review needs",
    ],
    sampleQuestions: [
      "What can I do on the Users page?",
      "Summarize user management tasks here",
      "How can I review account access from this page?",
    ],
  },
];

export function resolvePageContext(
  pagePath?: string | null,
): PageContextEntry | null {
  if (!pagePath) return null;
  const normalizedPath = pagePath.trim().toLowerCase();

  for (const entry of PAGE_CONTEXT_MAP) {
    if (entry.match.test(normalizedPath)) {
      return entry;
    }
  }

  return null;
}
