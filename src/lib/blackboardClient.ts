// Blackboard Learn REST client.
//
// Transport-agnostic on purpose: the extension (Option A) passes a transport that reuses the
// student's logged-in browser session; a hosted web app (Option B) can pass one that sends an
// OAuth bearer token instead. Everything else in this file is shared.
//
// Endpoints used (Blackboard Learn public REST API):
//   GET /learn/api/public/v1/users/me
//   GET /learn/api/public/v1/users/{userId}/courses?expand=course
//   GET /learn/api/public/v1/terms/{termId}
//   GET /learn/api/public/v1/courses/{courseId}/announcements

import { htmlToText } from "./html";
import type { Announcement, Course } from "./types";

export const BLACKBOARD_BASE = "https://mapua.blackboard.com";

/** Fetches a path like "/learn/api/public/v1/users/me" and returns parsed JSON. */
export type Transport = (path: string) => Promise<unknown>;

export class BlackboardError extends Error {
  constructor(message: string, public readonly kind: "not_logged_in" | "http" | "network", public readonly status?: number) {
    super(message);
  }
}

interface Paged<T> {
  results: T[];
  paging?: { nextPage?: string };
}

interface BbDuration { type?: string; start?: string; end?: string }
interface BbAvailability { available?: string; duration?: BbDuration }

interface BbMembership {
  courseId: string;
  availability?: BbAvailability;
  course?: {
    id: string;
    courseId: string;
    name: string;
    termId?: string;
    organization?: boolean;
    availability?: BbAvailability;
    externalAccessUrl?: string;
  };
}

interface BbTerm { id: string; availability?: BbAvailability }

interface BbAnnouncement {
  id: string;
  title?: string;
  body?: string;
  draft?: boolean;
  created?: string;
  modified?: string;
  availability?: { duration?: BbDuration };
}

async function getAll<T>(transport: Transport, path: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = path;
  for (let guard = 0; next && guard < 50; guard++) {
    const page = (await transport(next)) as Paged<T>;
    out.push(...(page.results ?? []));
    next = page.paging?.nextPage;
  }
  return out;
}

/** Runs async work over items with at most `limit` in flight (keeps load on Blackboard polite). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

function isWithin(duration: BbDuration | undefined, now: number): boolean {
  if (!duration || duration.type !== "DateRange") return true;
  const start = duration.start ? Date.parse(duration.start) : -Infinity;
  const end = duration.end ? Date.parse(duration.end) : Infinity;
  return now >= start && now <= end;
}

export function createBlackboardClient(transport: Transport, baseUrl = BLACKBOARD_BASE) {
  const termCache = new Map<string, BbTerm | null>();

  async function getTerm(termId: string): Promise<BbTerm | null> {
    if (!termCache.has(termId)) {
      try {
        termCache.set(termId, (await transport(`/learn/api/public/v1/terms/${encodeURIComponent(termId)}`)) as BbTerm);
      } catch {
        termCache.set(termId, null); // students may not be allowed to read terms; that's fine
      }
    }
    return termCache.get(termId) ?? null;
  }

  /** Courses the student is enrolled in that are open right now (current term only). */
  async function getCurrentCourses(): Promise<Course[]> {
    const me = (await transport("/learn/api/public/v1/users/me")) as { id: string };
    const memberships = await getAll<BbMembership>(
      transport,
      `/learn/api/public/v1/users/${encodeURIComponent(me.id)}/courses?expand=course&limit=100`,
    );
    const now = Date.now();

    const open = memberships.filter((m) => {
      const c = m.course;
      if (!c) return false;
      // Organizations (e.g. "CareerReadiness", "EdTech_Resources" at Mapúa) aren't term courses.
      if (c.organization) return false;
      if (m.availability?.available === "No") return false;
      if (c.availability?.available === "No" || c.availability?.available === "Disabled") return false;
      return isWithin(c.availability?.duration, now);
    });

    // Drop courses whose term has ended (or hasn't started).
    const current: BbMembership[] = [];
    for (const m of open) {
      const termId = m.course!.termId;
      if (!termId) { current.push(m); continue; }
      const term = await getTerm(termId);
      if (!term) { current.push(m); continue; }
      if (term.availability?.available === "No") continue;
      if (isWithin(term.availability?.duration, now)) current.push(m);
    }

    // If term data filtered out everything (unusual setups), fall back to all open courses.
    const chosen = current.length > 0 ? current : open;
    return chosen.map((m) => {
      const c = m.course!;
      return {
        id: c.id,
        courseId: c.courseId,
        name: c.name,
        url: `${baseUrl}/ultra/courses/${c.id}/outline`,
      };
    });
  }

  async function getAnnouncements(course: Course): Promise<Announcement[]> {
    const raw = await getAll<BbAnnouncement>(
      transport,
      `/learn/api/public/v1/courses/${encodeURIComponent(course.id)}/announcements?limit=100`,
    );
    const now = Date.now();
    return raw
      .filter((a) => !a.draft)
      .filter((a) => {
        // Hide announcements scheduled for the future.
        const start = a.availability?.duration?.start;
        return !start || Date.parse(start) <= now;
      })
      .map((a) => ({
        id: a.id,
        courseId: course.id,
        title: (a.title ?? "(untitled)").trim(),
        bodyText: htmlToText(a.body),
        created: a.created ?? a.modified ?? new Date(0).toISOString(),
        modified: a.modified ?? a.created ?? new Date(0).toISOString(),
        url: `${baseUrl}/ultra/courses/${course.id}/announcements`,
      }));
  }

  /** Everything at once. Per-course failures are collected instead of failing the whole sync. */
  async function getAllAnnouncements(): Promise<{ courses: Course[]; announcements: Announcement[]; errors: string[] }> {
    const courses = await getCurrentCourses();
    const errors: string[] = [];
    const lists = await mapLimit(courses, 4, async (c) => {
      try {
        return await getAnnouncements(c);
      } catch (e) {
        errors.push(`${c.name}: ${(e as Error).message}`);
        return [];
      }
    });
    const announcements = lists.flat().sort((a, b) => b.created.localeCompare(a.created));
    return { courses, announcements, errors };
  }

  return { getCurrentCourses, getAnnouncements, getAllAnnouncements };
}

export type BlackboardClient = ReturnType<typeof createBlackboardClient>;
