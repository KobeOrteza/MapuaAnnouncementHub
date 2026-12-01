// Option A transport: reuse the student's existing Blackboard login. No password is ever handled.
//
// 1. Try a direct request from the extension (host permission lets the browser attach the
//    Blackboard session cookie).
// 2. If Blackboard rejects that (401/403) or the request fails, run the same request inside an
//    open, logged-in mapua.blackboard.com tab, exactly as Blackboard's own page would.

import { BLACKBOARD_BASE, BlackboardError, type Transport } from "./blackboardClient";

async function direct(path: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(BLACKBOARD_BASE + path, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const isJson = (res.headers.get("content-type") ?? "").includes("json");
  return { status: res.status, body: res.ok && isJson ? await res.json() : null };
}

async function viaTab(path: string): Promise<{ status: number; body: unknown }> {
  const tabs = await chrome.tabs.query({ url: `${BLACKBOARD_BASE}/*` });
  const tab = tabs.find((t) => t.id !== undefined && !t.discarded);
  if (!tab?.id) {
    throw new BlackboardError("Open mapua.blackboard.com in a tab and log in, then refresh.", "not_logged_in");
  }
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    args: [path],
    func: async (p: string) => {
      // Absolute URL: a relative fetch from some Ultra pages failed in testing.
      const r = await fetch(location.origin + p, { credentials: "include", headers: { Accept: "application/json" } });
      const isJson = (r.headers.get("content-type") ?? "").includes("json");
      return { status: r.status, body: r.ok && isJson ? await r.json() : null };
    },
  });
  return injection.result as { status: number; body: unknown };
}

let preferTab = false;

export const sessionTransport: Transport = async (path) => {
  let res: { status: number; body: unknown } | null = null;
  if (!preferTab) {
    try {
      res = await direct(path);
    } catch {
      res = null;
    }
    // A login redirect comes back as 200 HTML, so "ok but not JSON" also means "not logged in here".
    if (!res || res.status === 401 || res.status === 403 || (res.status === 200 && res.body === null)) {
      res = null;
    }
  }
  if (!res) {
    res = await viaTab(path);
    if (res.status === 200 && res.body !== null) preferTab = true;
  }
  if (res.status === 401 || res.status === 403 || (res.status === 200 && res.body === null)) {
    throw new BlackboardError("You're not logged in to Blackboard. Log in at mapua.blackboard.com, then refresh.", "not_logged_in", res.status);
  }
  if (res.status < 200 || res.status >= 300) {
    throw new BlackboardError(`Blackboard returned HTTP ${res.status} for ${path}`, "http", res.status);
  }
  return res.body;
};
