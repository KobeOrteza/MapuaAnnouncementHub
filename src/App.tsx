import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionPanel } from "./components/ActionPanel";
import { AnnouncementCard } from "./components/AnnouncementCard";
import { DigestCard } from "./components/DigestCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { BuiltinSetupCard } from "./components/BuiltinSetupCard";
import { BlackboardError, BLACKBOARD_BASE } from "./lib/blackboardClient";
import { builtinStatus, downloadBuiltinModel, type BuiltinStatus } from "./lib/builtinAi";
import { makeDigest, sourceOf, summarizeMissing, type ActiveEngine } from "./lib/engines";
import { courseColorMap, dueTime, formatPosted, isPastEvent, manilaDay } from "./lib/format";
import { buildMock } from "./lib/mockData";
import * as store from "./lib/storage";
import { DEFAULT_SETTINGS, isExtension } from "./lib/storage";
import { syncAnnouncements } from "./lib/sync";
import type { ActionItem, Announcement, Digest, Settings, Summary, SyncCache } from "./lib/types";
import { summaryKey } from "./lib/types";

const STALE_MS = 15 * 60_000;
const DAY = 864e5;

interface Filters { course: string; unread: boolean; deadline: boolean; week: boolean }
const NO_FILTERS: Filters = { course: "all", unread: false, deadline: false, week: false };

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** The engine to use now: the chosen one if it's ready, otherwise the instant no-AI summarizer. */
function activeEngine(s: Settings, builtin: BuiltinStatus): ActiveEngine {
  if (s.aiEngine === "claude" && s.apiKey) return { id: "claude", apiKey: s.apiKey };
  if (s.aiEngine === "builtin" && builtin === "available") return { id: "builtin" };
  return { id: "basic" };
}

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [cache, setCache] = useState<SyncCache>({ courses: [], announcements: [], lastSync: null, mock: false });
  const [summaries, setSummaries] = useState<Record<string, Summary>>({});
  const [digest, setDigest] = useState<Digest | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());

  const [syncing, setSyncing] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [digesting, setDigesting] = useState(false);
  const [syncError, setSyncError] = useState<{ msg: string; loginNeeded: boolean } | null>(null);
  const [partialErrors, setPartialErrors] = useState<string[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [builtin, setBuiltin] = useState<BuiltinStatus>("unsupported");
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [unreadSnapshot, setUnreadSnapshot] = useState<Set<string>>(new Set());

  // Refs so async work always sees the latest values.
  const settingsRef = useRef(settings);
  const cacheRef = useRef(cache);
  const summariesRef = useRef(summaries);
  const builtinRef = useRef(builtin);
  const aiRunning = useRef(false);
  settingsRef.current = settings;
  cacheRef.current = cache;
  builtinRef.current = builtin;

  const hidden = useMemo(() => new Set(settings.hiddenCourseIds), [settings.hiddenCourseIds]);
  const courses = useMemo(() => new Map(cache.courses.map((c) => [c.id, c])), [cache.courses]);
  const colors = useMemo(() => courseColorMap(cache.courses.map((c) => c.id)), [cache.courses]);
  const visible = useMemo(() => cache.announcements.filter((a) => !hidden.has(a.courseId)), [cache.announcements, hidden]);

  const putSummary = useCallback((s: Summary) => {
    summariesRef.current = { ...summariesRef.current, [s.key]: s };
    setSummaries(summariesRef.current);
    void store.set("summaries", summariesRef.current);
  }, []);

  const digestKeyFor = (list: Announcement[], engine: ActiveEngine) => {
    const recent = list.filter((a) => Date.now() - Date.parse(a.created) < 14 * DAY);
    return hash(sourceOf(engine) + "|" + manilaDay(Date.now()) + "|" + recent.map((a) => summariesRef.current[summaryKey(a)]?.key ?? a.id).join(","));
  };

  const openItemsFor = (list: Announcement[], done: Set<string>): ActionItem[] =>
    list.flatMap((a) => summariesRef.current[summaryKey(a)]?.actionItems ?? []).filter((i) => !done.has(i.id));

  const runDigest = useCallback(async (force: boolean) => {
    const s = settingsRef.current;
    const c = cacheRef.current;
    if (!s.aiEnabled) return;
    const list = c.announcements.filter((a) => !s.hiddenCourseIds.includes(a.courseId));
    if (!list.length) return;
    const engine = activeEngine(s, builtinRef.current);
    // Sample data without AI ready: the hand-written sample digest reads better than the no-AI list.
    if (c.mock && engine.id === "basic") { setDigest(buildMock().digest); return; }
    const key = digestKeyFor(list, engine);
    const current = await store.get("digest");
    if (!force && engine.id !== "basic" && current?.key === key) { setDigest(current); return; }
    setDigesting(engine.id !== "basic");
    try {
      const doneNow = new Set(await store.get("doneItemIds"));
      const d = await makeDigest(engine, key, list, c.courses, summariesRef.current, openItemsFor(list, doneNow));
      const err = (d as Digest & { error?: string }).error;
      if (err) setAiError(err);
      setDigest(d);
      if (!err) await store.set("digest", d);
    } finally {
      setDigesting(false);
    }
  }, []);

  const runAi = useCallback(async () => {
    const s = settingsRef.current;
    const c = cacheRef.current;
    if (!s.aiEnabled || aiRunning.current) return;
    aiRunning.current = true;
    setAiError(null);
    setSummarizing(true);
    try {
      const list = c.announcements.filter((a) => !s.hiddenCourseIds.includes(a.courseId));
      const errs = await summarizeMissing(activeEngine(s, builtinRef.current), list, c.courses, summariesRef.current, putSummary);
      if (errs.length) setAiError(errs.join(" · "));
    } finally {
      setSummarizing(false);
      aiRunning.current = false;
    }
    await runDigest(false);
  }, [putSummary, runDigest]);

  /** One click starts Chrome's one-time model download; summaries upgrade automatically when it finishes. */
  const startBuiltinDownload = useCallback(async () => {
    setDownloadProgress(0);
    setAiError(null);
    try {
      await downloadBuiltinModel((p) => setDownloadProgress(p));
      const status = await builtinStatus();
      builtinRef.current = status;
      setBuiltin(status);
      if (status === "available") void runAi();
    } catch (e) {
      setAiError(`Couldn't download Chrome's built-in AI: ${(e as Error).message}`);
    } finally {
      setDownloadProgress(null);
    }
  }, [runAi]);

  const refresh = useCallback(async (s: Settings = settingsRef.current) => {
    setSyncError(null);
    setPartialErrors([]);
    if (!isExtension && !s.mockMode) {
      setSyncError({ msg: "Live Blackboard data only works inside the extension. Load it in Chrome (see the README) or turn sample data back on in Settings.", loginNeeded: false });
      return;
    }
    setSyncing(true);
    try {
      const r = await syncAnnouncements(s);
      cacheRef.current = r.cache;
      setCache(r.cache);
      summariesRef.current = await store.get("summaries");
      setSummaries(summariesRef.current);
      setPartialErrors(r.errors);
      setReadIds(new Set(await store.get("readIds")));
    } catch (e) {
      const loginNeeded = e instanceof BlackboardError && e.kind === "not_logged_in";
      setSyncError({ msg: (e as Error).message, loginNeeded });
    } finally {
      setSyncing(false);
    }
    void runAi();
  }, [runAi]);

  // Initial load.
  useEffect(() => {
    (async () => {
      const [s, c, sum, d, r, dn] = await Promise.all([
        store.get("settings"), store.get("cache"), store.get("summaries"),
        store.get("digest"), store.get("readIds"), store.get("doneItemIds"),
      ]);
      settingsRef.current = s;
      cacheRef.current = c;
      summariesRef.current = sum;
      setSettings(s); setCache(c); setSummaries(sum); setDigest(d);
      setReadIds(new Set(r)); setDoneIds(new Set(dn));
      const b = await builtinStatus();
      builtinRef.current = b;
      setBuiltin(b);
      setLoaded(true);
      const stale = !c.lastSync || Date.now() - Date.parse(c.lastSync) > STALE_MS || c.mock !== s.mockMode;
      if (stale) void refresh(s);
      else void runAi();
    })();
  }, [refresh, runAi]);

  // Pick up announcements fetched by the background worker while this page is open.
  useEffect(() => {
    if (!isExtension) return;
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== "local") return;
      if (changes.cache?.newValue) {
        cacheRef.current = changes.cache.newValue as SyncCache;
        setCache(cacheRef.current);
        void runAi();
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [runAi]);

  // Chrome keeps downloading the model in the background; switch over as soon as it's ready.
  useEffect(() => {
    if (builtin !== "downloading" || downloadProgress !== null) return;
    const timer = setInterval(async () => {
      const status = await builtinStatus();
      if (status !== "downloading") {
        builtinRef.current = status;
        setBuiltin(status);
        if (status === "available") void runAi();
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [builtin, downloadProgress, runAi]);

  const updateSettings = (patch: Partial<Settings>) => {
    const prev = settingsRef.current;
    const next = { ...prev, ...patch };
    settingsRef.current = next;
    setSettings(next);
    void store.set("settings", next);
    if (patch.mockMode !== undefined && patch.mockMode !== prev.mockMode) void refresh(next);
    else if (
      (patch.aiEnabled && !prev.aiEnabled) ||
      (patch.apiKey !== undefined && patch.apiKey !== prev.apiKey) ||
      (patch.aiEngine && patch.aiEngine !== prev.aiEngine) ||
      patch.hiddenCourseIds
    ) void runAi();
  };

  const setRead = (ids: string[], read: boolean) => {
    const next = new Set(readIds);
    ids.forEach((id) => (read ? next.add(id) : next.delete(id)));
    setReadIds(next);
    void store.set("readIds", [...next]);
  };

  const setDone = (id: string, done: boolean) => {
    const next = new Set(doneIds);
    if (done) next.add(id); else next.delete(id);
    setDoneIds(next);
    void store.set("doneItemIds", [...next]).then(() => {
      // The no-AI digest is just a list of open items, so keep it in step with the checkboxes.
      if (activeEngine(settingsRef.current, builtinRef.current).id === "basic" && !cacheRef.current.mock) void runDigest(true);
    });
  };

  const clearCache = async () => {
    await store.clearAll();
    summariesRef.current = {};
    setSummaries({}); setDigest(null); setReadIds(new Set()); setDoneIds(new Set());
    setCache({ courses: [], announcements: [], lastSync: null, mock: false });
    void refresh();
  };

  const jumpTo = (id: string) => {
    setFilters(NO_FILTERS);
    setHighlight(id);
    requestAnimationFrame(() => document.getElementById(`a-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    setTimeout(() => setHighlight(null), 2000);
  };

  // ----- derived data -----
  const now = Date.now();
  const engine = activeEngine(settings, builtin);
  const aiOn = settings.aiEnabled;
  const showSetup = settings.aiEnabled && settings.aiEngine === "builtin" && (builtin === "downloadable" || builtin === "downloading");
  // Sample summaries stay visible until a real AI replaces them.
  const summaryOf = (a: Announcement) => summaries[summaryKey(a)];

  const actionItems = useMemo(() => {
    if (!settings.aiEnabled) return [];
    return visible.flatMap((a) => {
      const s = summaries[summaryKey(a)];
      if (!s) return [];
      const recent = now - Date.parse(a.created) < 14 * DAY;
      return s.actionItems.filter((it) => !isPastEvent(it, now) && (it.due ? dueTime(it.due) > now - 14 * DAY : recent));
    });
  }, [visible, summaries, settings.aiEnabled, now]);

  const feed = useMemo(() => visible.filter((a) => {
    if (filters.course !== "all" && a.courseId !== filters.course) return false;
    // Use the unread set from when the filter was switched on, so a card doesn't vanish while you read it.
    if (filters.unread && !unreadSnapshot.has(a.id)) return false;
    const items = summaries[summaryKey(a)]?.actionItems ?? [];
    if (filters.deadline && !items.some((i) => i.due)) return false;
    if (filters.week) {
      const postedThisWeek = now - Date.parse(a.created) < 7 * DAY;
      const dueThisWeek = items.some((i) => i.due && dueTime(i.due) > now - DAY && dueTime(i.due) < now + 7 * DAY);
      if (!postedThisWeek && !dueThisWeek) return false;
    }
    return true;
  }), [visible, filters, unreadSnapshot, summaries, now]);

  const unreadCount = visible.filter((a) => !readIds.has(a.id)).length;
  const digestToShow = digest;

  const actionHint =
    !settings.aiEnabled ? "Summaries are off. Turn them on in Settings to pull deadlines out of announcements automatically." :
    summarizing ? "Reading your announcements for deadlines…" : null;

  if (!loaded) return null;

  return (
    <div className="min-h-screen">
      <div className="border-b-4 border-gold-400 bg-gradient-to-r from-brand-800 via-brand-700 to-brand-800 text-white dark:from-brand-950 dark:via-brand-900 dark:to-brand-950">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
        <div className="mr-auto min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gold-400 text-brand-900 shadow-sm ring-2 ring-gold-200/40" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
            </span>
            Announcement Hub
            {cache.mock && <span className="rounded-full border border-gold-300/60 bg-gold-400/15 px-2 py-0.5 text-xs font-medium text-gold-200">Sample data</span>}
          </h1>
          <p className="mt-0.5 text-sm text-white/75">
            {cache.courses.length - [...hidden].filter((id) => courses.has(id)).length} courses · {unreadCount} unread
            {cache.lastSync && <> · updated {formatPosted(cache.lastSync)}</>}
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => void refresh()} disabled={syncing}>
          <svg viewBox="0 0 24 24" className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M21 12a9 9 0 1 1-2.64-6.36M21 4v5h-5" /></svg>
          {syncing ? "Refreshing…" : "Refresh"}
        </button>
        <button className="btn-on-red" onClick={() => setShowSettings(true)}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></svg>
          Settings
        </button>
      </header>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {!isExtension && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-gold-300 bg-gold-50 p-3 text-sm text-gold-900 dark:border-gold-800 dark:bg-gold-950/40 dark:text-gold-100">
          <span className="flex-1">
            <b>Demo with sample data.</b> Install the free Chrome extension to see your real Blackboard announcements.
          </span>
          <a className="btn btn-primary" href="/">Get the extension</a>
        </div>
      )}
      <div className="mt-4 space-y-2" aria-live="polite">
        {syncError && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            <span className="flex-1">{syncError.msg}</span>
            {syncError.loginNeeded && <a className="btn" href={`${BLACKBOARD_BASE}/`} target="_blank" rel="noreferrer">Open Blackboard ↗</a>}
          </div>
        )}
        {partialErrors.length > 0 && (
          <div className="rounded-lg border border-gold-200 bg-gold-50 p-3 text-sm text-gold-900 dark:border-gold-900 dark:bg-gold-950/50 dark:text-gold-200">
            Some courses couldn't be loaded: {partialErrors.join("; ")}
          </div>
        )}
        {aiError && (
          <div className="flex items-start gap-3 rounded-lg border border-gold-200 bg-gold-50 p-3 text-sm text-gold-900 dark:border-gold-900 dark:bg-gold-950/50 dark:text-gold-200">
            <span className="flex-1">AI: {aiError}</span>
            <button className="text-xs underline" onClick={() => setAiError(null)}>Dismiss</button>
          </div>
        )}
        {showSetup && (
          <BuiltinSetupCard
            status={builtin}
            progress={downloadProgress}
            onStart={() => void startBuiltinDownload()}
          />
        )}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {settings.aiEnabled && (digestToShow || digesting || visible.length > 0) && (
          <div className="lg:col-start-1 lg:row-start-1">
            <DigestCard
              digest={digestToShow}
              loading={digesting}
              onRegenerate={engine.id !== "basic" && visible.length > 0 && !summarizing ? () => void runDigest(true) : null}
            />
          </div>
        )}

        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-4">
            <ActionPanel items={actionItems} courses={courses} colors={colors} doneIds={doneIds} onToggleDone={setDone} onJump={jumpTo} emptyHint={actionHint} />
          </div>
        </aside>

        <main className="min-w-0 lg:col-start-1">
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter announcements">
            <select
              className="chip chip-off cursor-pointer pr-2"
              value={filters.course}
              onChange={(e) => setFilters({ ...filters, course: e.target.value })}
              aria-label="Course"
            >
              <option value="all">All courses</option>
              {cache.courses.filter((c) => !hidden.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {([["unread", "Unread"], ["deadline", "Has deadline"], ["week", "This week"]] as const).map(([k, label]) => (
              <button
                key={k}
                className={`chip ${filters[k] ? "chip-on" : "chip-off"}`}
                aria-pressed={filters[k]}
                onClick={() => {
                  if (k === "unread" && !filters.unread) setUnreadSnapshot(new Set(visible.filter((a) => !readIds.has(a.id)).map((a) => a.id)));
                  setFilters({ ...filters, [k]: !filters[k] });
                }}
              >
                {label}
              </button>
            ))}
            {unreadCount > 0 && (
              <button
                className="ml-auto text-xs text-stone-500 hover:underline dark:text-stone-400"
                onClick={() => {
                  setRead(feed.map((a) => a.id), true);
                  setUnreadSnapshot(new Set());
                }}
              >
                Mark shown as read
              </button>
            )}
          </div>

          <div className="mt-3 space-y-3">
            {syncing && visible.length === 0 &&
              [0, 1, 2].map((i) => (
                <div key={i} className="card space-y-2 p-4">
                  <div className="skeleton h-3 w-1/3" /><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3.5 w-full" />
                </div>
              ))}
            {!syncing && visible.length === 0 && !syncError && (
              <p className="card p-6 text-center text-sm text-stone-500 dark:text-stone-400">No announcements yet.</p>
            )}
            {visible.length > 0 && feed.length === 0 && (
              <p className="card p-6 text-center text-sm text-stone-500 dark:text-stone-400">
                Nothing matches these filters. <button className="text-brand-700 underline dark:text-brand-300" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
              </p>
            )}
            {feed.map((a) => (
              <div key={a.id} id={`a-${a.id}`} className={`rounded-xl transition ${highlight === a.id ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-stone-50 dark:ring-offset-stone-950" : ""}`}>
                <AnnouncementCard
                  a={a}
                  course={courses.get(a.courseId)}
                  color={colors.get(a.courseId) ?? "#64748b"}
                  summary={settings.aiEnabled ? summaryOf(a) : undefined}
                  summarizing={summarizing}
                  aiOn={aiOn}
                  read={readIds.has(a.id)}
                  onToggleRead={(r) => setRead([a.id], r)}
                />
              </div>
            ))}
          </div>
        </main>
      </div>

      <footer className="mt-10 text-center text-xs text-stone-400 dark:text-stone-500">
        Unofficial student tool, not affiliated with Mapúa University or Anthology/Blackboard.
        {settings.aiEnabled && engine.id === "claude" && " Announcement text is sent to Anthropic's Claude API for summaries."}
        {settings.aiEnabled && engine.id === "builtin" && " Summaries are made on this computer by Chrome's built-in AI. Nothing is sent anywhere."}
      </footer>
      </div>

      {showSettings && (
        <SettingsPanel
          builtin={builtin}
          settings={settings}
          courses={cache.courses}
          colors={colors}
          onChange={updateSettings}
          onClearCache={() => void clearCache()}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
