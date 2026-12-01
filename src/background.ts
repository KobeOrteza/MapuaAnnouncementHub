// MV3 service worker: opens the dashboard, runs the optional auto-refresh, shows notifications,
// and keeps the unread count on the toolbar badge. It never calls the AI (that only happens
// while the dashboard is open, so you're never charged in the background).

import * as store from "./lib/storage";
import { syncAnnouncements } from "./lib/sync";
import type { Settings } from "./lib/types";

const ALARM = "auto-refresh";
const DASHBOARD = chrome.runtime.getURL("dashboard.html");

async function openDashboard() {
  const [existing] = await chrome.tabs.query({ url: DASHBOARD }).catch(() => [] as chrome.tabs.Tab[]);
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: DASHBOARD });
  }
}

async function schedule() {
  const { autoRefreshHours } = await store.get("settings");
  await chrome.alarms.clear(ALARM);
  if (autoRefreshHours > 0) chrome.alarms.create(ALARM, { periodInMinutes: autoRefreshHours * 60, delayInMinutes: 1 });
}

async function updateBadge() {
  const [cache, readIds] = await Promise.all([store.get("cache"), store.get("readIds")]);
  const { hiddenCourseIds } = await store.get("settings");
  const read = new Set(readIds);
  const hidden = new Set(hiddenCourseIds);
  const unread = cache.announcements.filter((a) => !read.has(a.id) && !hidden.has(a.courseId)).length;
  await chrome.action.setBadgeBackgroundColor({ color: "#b91c1c" });
  await chrome.action.setBadgeText({ text: unread ? String(Math.min(unread, 99)) : "" });
}

async function backgroundRefresh() {
  const settings = await store.get("settings");
  if (settings.mockMode) return;
  try {
    const { cache, newIds } = await syncAnnouncements(settings);
    const hidden = new Set(settings.hiddenCourseIds);
    const fresh = cache.announcements.filter((a) => newIds.includes(a.id) && !hidden.has(a.courseId));
    if (settings.notifications && fresh.length > 0) {
      const courseName = (id: string) => cache.courses.find((c) => c.id === id)?.name ?? "";
      chrome.notifications.create(`new-${Date.now()}`, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icon-128.png"),
        title: fresh.length === 1 ? `New announcement · ${courseName(fresh[0].courseId)}` : `${fresh.length} new announcements`,
        message: fresh.length === 1 ? fresh[0].title : fresh.slice(0, 3).map((a) => `• ${a.title}`).join("\n"),
        priority: 1,
      });
    }
  } catch (e) {
    // Not logged in or offline: stay quiet and try again next time.
    console.warn("[Announcement Hub] background refresh skipped:", (e as Error).message);
  }
  await updateBadge();
}

chrome.action.onClicked.addListener(() => void openDashboard());
chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  void openDashboard();
});
chrome.runtime.onInstalled.addListener(() => void schedule().then(updateBadge));
chrome.runtime.onStartup.addListener(() => void schedule().then(updateBadge));
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) void backgroundRefresh();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.settings) {
    const before = (changes.settings.oldValue as Settings | undefined)?.autoRefreshHours;
    const after = (changes.settings.newValue as Settings | undefined)?.autoRefreshHours;
    if (before !== after) void schedule();
  }
  if (changes.cache || changes.readIds || changes.settings) void updateBadge();
});
