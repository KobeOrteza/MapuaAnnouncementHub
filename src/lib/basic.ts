// Fallback "engine" with no AI at all: instant, free, works on any computer.
// Used while Chrome's built-in AI is downloading, or on laptops that can't run it.
// It picks the first meaningful sentences as the TL;DR and finds dates + keywords for action items.

import { dueTime, formatDue, isPastEvent } from "./format";
import type { ActionItem, ActionType, Announcement, Course, Digest, Summary } from "./types";
import { summaryKey } from "./types";

type Ymd = string; // "2026-12-04" in Asia/Manila

const toYmd = (t: number): Ymd => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const noon = (d: Ymd) => Date.parse(`${d}T12:00:00+08:00`);
const addDays = (d: Ymd, n: number): Ymd => toYmd(noon(d) + n * 864e5);
const pad = (n: number) => String(n).padStart(2, "0");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

interface Found { day: Ymd; time?: string; uncertain: boolean }

function withYear(month: number, day: number, year: number | undefined, posted: Ymd): Found | null {
  if (day < 1 || day > 31) return null;
  const py = Number(posted.slice(0, 4));
  let y = year ?? py;
  if (y < 100) y += 2000;
  let ymd = `${y}-${pad(month + 1)}-${pad(day)}`;
  // "Jan 5" posted in December means next year.
  if (!year && noon(ymd) < noon(posted) - 60 * 864e5) ymd = `${y + 1}-${pad(month + 1)}-${pad(day)}`;
  return Number.isNaN(noon(ymd)) ? null : { day: ymd, uncertain: false };
}

function findDate(s: string, posted: Ymd): Found | null {
  const t = s.toLowerCase();
  let m = t.match(new RegExp(`\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`));
  if (m) return withYear(MONTHS.indexOf(m[1].slice(0, 3)), Number(m[2]), m[3] ? Number(m[3]) : undefined, posted);
  m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\b(?:,?\\s*(\\d{4}))?`));
  if (m) return withYear(MONTHS.indexOf(m[2].slice(0, 3)), Number(m[1]), m[3] ? Number(m[3]) : undefined, posted);
  m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m && Number(m[1]) <= 12) {
    const f = withYear(Number(m[1]) - 1, Number(m[2]), m[3] ? Number(m[3]) : undefined, posted);
    return f && { ...f, uncertain: true };
  }
  if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(t)) return { day: posted, uncertain: false };
  if (/\btomorrow\b/.test(t)) return { day: addDays(posted, 1), uncertain: false };
  m = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (m) {
    const dow = new Date(noon(posted)).getUTCDay();
    const delta = (WEEKDAYS.indexOf(m[1]) - dow + 7) % 7 || 7;
    return { day: addDays(posted, delta), uncertain: true };
  }
  return null;
}

function findTime(s: string): string | undefined {
  const t = s.toLowerCase();
  if (/\bmidnight\b/.test(t)) return "23:59";
  if (/\bnoon\b/.test(t)) return "12:00";
  const m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/);
  if (!m) return undefined;
  let h = Number(m[1]) % 12;
  if (m[3].startsWith("p")) h += 12;
  return `${pad(h)}:${m[2] ?? "00"}`;
}

const TYPES: [ActionType, RegExp][] = [
  ["exam", /\b(exam|quiz|quizzes|long test|midterms?|finals?|assessment|recitation|seatwork|practical)\b/i],
  ["submission", /\b(submit|submission|upload|turn in|turnitin|pass your|deliverable)\b/i],
  ["class_change", /\b(online class|no class|no face-to-face|cancel(?:l?ed)?|suspended|moved to|resched\w*|asynchronous|zoom|ms teams|google meet)\b/i],
  ["deadline", /\b(due|deadline|on or before|not later than|cut-?off|until)\b/i],
  ["reminder", /\b(bring|remind\w*|don'?t forget|do not forget|prepare|wear|attendance)\b/i],
];
const typeOf = (s: string): ActionType => TYPES.find(([, re]) => re.test(s))?.[0] ?? "info";

function sentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[!?])\s+|(?<=[a-z0-9)"”][.])\s+(?=[A-Z])/)
    .map((s) => s.replace(/^[•\-*\s]+/, "").trim())
    .filter((s) => s.length > 2);
}

// "Dear class, ..." / "Good morning everyone! ..." — only strip up to the greeting's own punctuation.
const GREETING = /^(good (morning|afternoon|evening|day)|hi|hello|hey|greetings|dear)\b[^.!?,:]{0,30}[,.!:]\s+/i;
const ONLY_GREETING = /^(good (morning|afternoon|evening|day)|hi|hello|hey|greetings|dear|regards|thank you|thanks|god bless|see you)\b[^.!?]{0,40}[.!,]?$/i;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function basicSummarize(a: Announcement, _course?: Course): Summary {
  const posted = toYmd(Date.parse(a.created));
  const body = a.bodyText;
  const zoom = /inviting you to a scheduled zoom meeting/i.test(body);

  // TL;DR
  let tldr: string;
  if (zoom) {
    const time = body.match(/time:\s*([^\n]+)/i)?.[1]?.trim();
    tldr = `Zoom link for an online class${time ? ` (${clip(time, 60)})` : ""}. Open the original for the link and passcode.`;
  } else {
    const parts: string[] = [];
    for (const s of sentences(body)) {
      if (ONLY_GREETING.test(s)) continue;
      parts.push(s.replace(GREETING, "").replace(/^./, (c) => c.toUpperCase()));
      if (parts.join(" ").length >= 70 || parts.length === 2) break;
    }
    tldr = clip(parts.join(" ") || a.title, 220);
  }

  // Action items: the title plus each sentence that mentions a date.
  const items: ActionItem[] = [];
  const seen = new Set<string>();
  for (const s of [a.title, ...sentences(body)]) {
    const found = findDate(s, posted);
    if (!found) continue;
    // A plain "due Friday" inside an announcement titled "EXAM 1" is about the exam.
    const titleType = typeOf(a.title);
    let type = zoom ? "class_change" : typeOf(s);
    if ((type === "deadline" || type === "info") && (titleType === "exam" || titleType === "submission")) type = titleType;
    const time = findTime(s);
    const due = time ? `${found.day}T${time}:00+08:00` : found.day;
    const dedupe = `${found.day}|${type}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const task = zoom ? "Online class via Zoom (link in the announcement)" : clip(s.replace(GREETING, ""), 110);
    items.push({
      id: `${a.id}#${items.length}`, task, courseId: a.courseId, due,
      dueUncertain: found.uncertain, type, sourceAnnouncementId: a.id,
    });
    if (items.length === 3) break;
  }

  const soon = items.some((i) => i.due && dueTime(i.due) - noon(posted) < 3.5 * 864e5);
  const urgency = items.some((i) => i.type === "exam" || i.type === "class_change") || soon ? "high" : items.length ? "medium" : "low";
  return { key: summaryKey(a), tldr, urgency, actionItems: items, source: "basic" };
}

/** A no-AI "This week" list built straight from the action items. */
export function basicDigest(key: string, openItems: ActionItem[], courses: Course[]): Digest {
  const name = new Map(courses.map((c) => [c.id, c.name]));
  const now = Date.now();
  const relevant = openItems
    .filter((i) => i.due && !isPastEvent(i, now) && dueTime(i.due) > now - 7 * 864e5 && dueTime(i.due) < now + 7 * 864e5)
    .sort((x, y) => dueTime(x.due!) - dueTime(y.due!));
  const overdue = relevant.filter((i) => dueTime(i.due!) < now).length;
  const upcoming = relevant.length - overdue;
  const headline = relevant.length === 0
    ? "Nothing with a date in the next 7 days."
    : `${upcoming} thing${upcoming === 1 ? "" : "s"} coming up in the next 7 days${overdue ? `, plus ${overdue} overdue` : ""}.`;
  return {
    key, generatedAt: new Date().toISOString(), headline, source: "basic",
    bullets: relevant.slice(0, 8).map((i) => `${dueTime(i.due!) < now ? "Overdue: " : ""}${name.get(i.courseId) ?? "Course"}: ${i.task} (${formatDue(i.due!)}${i.dueUncertain ? ", date unsure" : ""})`),
  };
}
