// Picks the summarizer: Chrome built-in AI (default, free, no key), Claude (own key), or basic (no AI).

import { claudeDigest, claudeSummarize } from "./ai";
import { basicDigest, basicSummarize } from "./basic";
import { mapLimit } from "./blackboardClient";
import { builtinDigest, builtinSummarize } from "./builtinAi";
import type { ActionItem, Announcement, Course, Digest, Summary, SummarySource } from "./types";
import { SOURCE_RANK, summaryKey } from "./types";

/** The engine actually in use right now (after falling back when the chosen one isn't ready). */
export type ActiveEngine = { id: "builtin" } | { id: "claude"; apiKey: string } | { id: "basic" };

export const sourceOf = (e: ActiveEngine): SummarySource => (e.id === "claude" ? "ai" : e.id);

/** True when the cached summary is at least as good as what this engine would produce. */
export const isGoodEnough = (s: Summary | undefined, e: ActiveEngine) =>
  !!s && SOURCE_RANK[s.source] >= SOURCE_RANK[sourceOf(e)];

export async function summarizeMissing(
  engine: ActiveEngine,
  announcements: Announcement[],
  courses: Course[],
  cached: Record<string, Summary>,
  onEach: (s: Summary) => void,
): Promise<string[]> {
  const byId = new Map(courses.map((c) => [c.id, c]));
  const todo = announcements.filter((a) => !isGoodEnough(cached[summaryKey(a)], engine));
  if (engine.id === "basic") {
    todo.forEach((a) => onEach(basicSummarize(a, byId.get(a.courseId))));
    return [];
  }
  const errors: string[] = [];
  let stop = false;
  // The on-device model handles one request at a time; the Claude API can take a few in parallel.
  await mapLimit(todo, engine.id === "builtin" ? 1 : 3, async (a) => {
    if (stop) return;
    try {
      onEach(engine.id === "claude"
        ? await claudeSummarize(engine.apiKey, a, byId.get(a.courseId))
        : await builtinSummarize(a, byId.get(a.courseId)));
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(msg);
      // Fill the gap with a basic summary so the card isn't empty.
      onEach(basicSummarize(a, byId.get(a.courseId)));
      // A bad key, rate limit or missing model will fail every call: stop instead of retrying the whole list.
      if (/API key|isn't allowed|Rate limit|internet|isn't available|built-in AI\b(?! returned)/.test(msg)) stop = true;
    }
  });
  return [...new Set(errors)];
}

export async function makeDigest(
  engine: ActiveEngine, key: string, announcements: Announcement[], courses: Course[],
  summaries: Record<string, Summary>, openItems: ActionItem[],
): Promise<Digest> {
  if (engine.id === "basic") return basicDigest(key, openItems, courses);
  try {
    return engine.id === "claude"
      ? await claudeDigest(engine.apiKey, key, announcements, courses, summaries, openItems)
      : await builtinDigest(key, announcements, courses, summaries, openItems);
  } catch (e) {
    // Never leave the digest empty: fall back to the no-AI list, and let the caller show the error.
    const d = basicDigest(key, openItems, courses);
    (d as Digest & { error?: string }).error = (e as Error).message;
    return d;
  }
}
