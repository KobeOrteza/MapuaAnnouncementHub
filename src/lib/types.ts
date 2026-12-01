export interface Course {
  /** Blackboard's internal primary id, e.g. "_12345_1" */
  id: string;
  /** Human course code, e.g. "CS101-A1" */
  courseId: string;
  name: string;
  /** Link that opens the course in Blackboard Ultra */
  url: string;
}

export interface Announcement {
  id: string;
  /** Internal id of the course it belongs to (Course.id) */
  courseId: string;
  title: string;
  /** Plain text, converted from Blackboard's HTML body. We never render raw HTML. */
  bodyText: string;
  created: string;
  modified: string;
  /** Link to the original announcement in Blackboard */
  url: string;
}

export type ActionType = "deadline" | "exam" | "submission" | "class_change" | "reminder" | "info";
export type Urgency = "high" | "medium" | "low";

export interface ActionItem {
  /** Stable id: announcement id + index, so "done" checkmarks survive re-syncs */
  id: string;
  task: string;
  courseId: string;
  /** ISO date or datetime (Asia/Manila) or null if none */
  due: string | null;
  dueUncertain: boolean;
  type: ActionType;
  sourceAnnouncementId: string;
}

export interface Summary {
  /** announcement id + ":" + modified – a changed announcement gets re-summarized */
  key: string;
  tldr: string;
  urgency: Urgency;
  actionItems: ActionItem[];
  /** ai = Claude API, builtin = Chrome on-device AI, basic = no-AI rules, sample = canned mock-data summary */
  source: SummarySource;
}

export interface Digest {
  key: string;
  generatedAt: string;
  headline: string;
  bullets: string[];
  source: SummarySource;
}

export interface Settings {
  apiKey: string;
  aiEnabled: boolean;
  /** builtin = Chrome on-device AI (default, free), basic = no AI, claude = Claude API with own key */
  aiEngine: AiEngine;
  mockMode: boolean;
  /** 0 = off */
  autoRefreshHours: number;
  notifications: boolean;
  hiddenCourseIds: string[];
}

export interface SyncCache {
  courses: Course[];
  announcements: Announcement[];
  lastSync: string | null;
  mock: boolean;
}

export const summaryKey = (a: Announcement) => `${a.id}:${a.modified}`;

export type SummarySource = "ai" | "builtin" | "basic" | "sample";
export type AiEngine = "builtin" | "basic" | "claude";

/** Which result beats which: a better source replaces a cached worse one. */
export const SOURCE_RANK: Record<SummarySource, number> = { basic: 1, sample: 2, builtin: 3, ai: 3 };
