// Fetches courses + announcements (live or mock) and stores them locally.
// Shared by the dashboard (Refresh button) and the background worker (auto-refresh).

import { createBlackboardClient } from "./blackboardClient";
import { buildMock } from "./mockData";
import { sessionTransport } from "./sessionTransport";
import * as store from "./storage";
import type { Settings, SyncCache } from "./types";

export interface SyncResult {
  cache: SyncCache;
  errors: string[];
  /** Announcements not seen before this sync (empty on the very first sync). */
  newIds: string[];
}

export async function syncAnnouncements(settings: Settings): Promise<SyncResult> {
  let errors: string[] = [];
  let cache: SyncCache;

  if (settings.mockMode) {
    const mock = buildMock();
    cache = { courses: mock.courses, announcements: mock.announcements, lastSync: new Date().toISOString(), mock: true };
    // Seed sample summaries without overwriting real AI ones.
    const summaries = await store.get("summaries");
    for (const [k, s] of Object.entries(mock.summaries)) if (!summaries[k]) summaries[k] = s;
    await store.set("summaries", summaries);
  } else {
    const bb = createBlackboardClient(sessionTransport);
    const res = await bb.getAllAnnouncements();
    errors = res.errors;
    cache = { courses: res.courses, announcements: res.announcements, lastSync: new Date().toISOString(), mock: false };
  }
  await store.set("cache", cache);

  const known = new Set(await store.get("knownIds"));
  const firstSync = known.size === 0;
  const newIds = firstSync ? [] : cache.announcements.filter((a) => !known.has(a.id)).map((a) => a.id);
  await store.set("knownIds", [...new Set([...known, ...cache.announcements.map((a) => a.id)])].slice(-5000));

  if (firstSync) {
    // Don't greet a new user with months of "unread" posts: anything older than 14 days starts as read.
    const read = new Set(await store.get("readIds"));
    for (const a of cache.announcements) if (Date.now() - Date.parse(a.created) > 14 * 864e5) read.add(a.id);
    await store.set("readIds", [...read]);
  }

  return { cache, errors, newIds };
}
