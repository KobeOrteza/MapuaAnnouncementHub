import type { ActionItem } from "./types";

const TZ = "Asia/Manila";

/** YYYY-MM-DD in Philippine time */
export const manilaDay = (d: Date | string | number) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });

/** A bare date ("2026-12-04") means "by the end of that day" in Manila. */
export function dueTime(due: string): number {
  return /^\d{4}-\d{2}-\d{2}$/.test(due) ? Date.parse(`${due}T23:59:59+08:00`) : Date.parse(due);
}

export function formatDue(due: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(due);
  const t = dueTime(due);
  const today = manilaDay(Date.now());
  const tomorrow = manilaDay(Date.now() + 864e5);
  const day = manilaDay(t);
  const time = new Date(t).toLocaleTimeString("en-PH", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  const label =
    day === today ? "Today" :
    day === tomorrow ? "Tomorrow" :
    new Date(t).toLocaleDateString("en-PH", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });
  return dateOnly ? label : `${label}, ${time}`;
}

export function formatPosted(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 6 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString("en-PH", { timeZone: TZ, month: "short", day: "numeric", year: diff > 300 * 864e5 ? "numeric" : undefined });
}

export type Bucket = "overdue" | "today" | "upcoming" | "nodate";

export function bucketOf(item: ActionItem, now = Date.now()): Bucket {
  if (!item.due) return "nodate";
  const t = dueTime(item.due);
  if (manilaDay(t) === manilaDay(now)) return "today";
  return t < now ? "overdue" : "upcoming";
}

// Course colors: distinct hues that read on light and dark backgrounds.
const PALETTE = ["#2563eb", "#0d9488", "#7c3aed", "#db2777", "#059669", "#0891b2", "#4f46e5", "#65a30d", "#c026d3", "#0369a1"]; // avoids red and gold so courses never blend into the theme
export function courseColorMap(courseIds: string[]): Map<string, string> {
  return new Map([...courseIds].sort().map((id, i) => [id, PALETTE[i % PALETTE.length]]));
}

export const TYPE_LABEL: Record<ActionItem["type"], string> = {
  deadline: "Deadline",
  exam: "Exam / Quiz",
  submission: "Submission",
  class_change: "Class change",
  reminder: "Reminder",
  info: "Info",
};

/** A class change, reminder or info item whose date has passed is over, not "overdue". */
export const isPastEvent = (item: ActionItem, now = Date.now()) =>
  !!item.due && dueTime(item.due) < now && (item.type === "class_change" || item.type === "reminder" || item.type === "info");
