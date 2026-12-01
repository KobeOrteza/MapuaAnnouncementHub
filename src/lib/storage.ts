// Local-only storage. Inside the extension this is chrome.storage.local; when the dashboard is
// opened with `npm run dev` (no extension APIs) it falls back to localStorage so the UI can be
// developed in a normal browser tab with mock data.

import type { Digest, Settings, Summary, SyncCache } from "./types";

export const isExtension = typeof chrome !== "undefined" && !!chrome.storage?.local;

export interface StoreShape {
  settings: Settings;
  cache: SyncCache;
  summaries: Record<string, Summary>; // keyed by summaryKey()
  digest: Digest | null;
  readIds: string[];
  doneItemIds: string[];
  knownIds: string[]; // announcement ids already seen by the background checker
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  aiEnabled: true,
  aiEngine: "builtin",
  mockMode: !isExtension, // dev preview starts in mock mode; the real extension starts live
  autoRefreshHours: 3,
  notifications: true,
  hiddenCourseIds: [],
};

const DEFAULTS: StoreShape = {
  settings: DEFAULT_SETTINGS,
  cache: { courses: [], announcements: [], lastSync: null, mock: false },
  summaries: {},
  digest: null,
  readIds: [],
  doneItemIds: [],
  knownIds: [],
};

export async function get<K extends keyof StoreShape>(key: K): Promise<StoreShape[K]> {
  let value: unknown;
  if (isExtension) {
    value = (await chrome.storage.local.get(key))[key];
  } else {
    try {
      const raw = localStorage.getItem(`hub:${key}`);
      value = raw ? JSON.parse(raw) : undefined;
    } catch {
      value = undefined;
    }
  }
  if (value === undefined) return structuredClone(DEFAULTS[key]);
  if (key === "settings") return { ...DEFAULT_SETTINGS, ...(value as Settings) } as StoreShape[K];
  return value as StoreShape[K];
}

export async function set<K extends keyof StoreShape>(key: K, value: StoreShape[K]): Promise<void> {
  if (isExtension) {
    await chrome.storage.local.set({ [key]: value });
  } else {
    try {
      localStorage.setItem(`hub:${key}`, JSON.stringify(value));
    } catch {
      /* storage unavailable (private window); state just won't persist */
    }
  }
}

export async function clearAll(): Promise<void> {
  const settings = await get("settings");
  if (isExtension) await chrome.storage.local.clear();
  else {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("hub:")).forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
  }
  await set("settings", settings); // keep the user's settings (and API key)
}
