// Default engine: Chrome's built-in AI (Gemini Nano through the Prompt API).
// Free, no API key, and it runs entirely on the student's computer: announcements never leave it.
// Chrome downloads the model once (a few GB); after that it works offline.
// Docs: https://developer.chrome.com/docs/ai/prompt-api

import { z } from "zod";
import {
  AnnouncementSummarySchema, DigestSchema, DIGEST_SYSTEM, SUMMARY_SYSTEM,
  digestUserMessage, summaryUserMessage, toSummary,
} from "./prompts";
import type { ActionItem, Announcement, Course, Digest, Summary } from "./types";

export type BuiltinStatus = "unsupported" | "unavailable" | "downloadable" | "downloading" | "available";

// Minimal typings for the Prompt API (not in TypeScript's DOM lib yet).
interface LMSession {
  prompt(input: string, opts?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  clone(): Promise<LMSession>;
  destroy(): void;
}
interface LMMonitor { addEventListener(type: "downloadprogress", cb: (e: { loaded: number }) => void): void }
interface LMStatic {
  availability(opts?: object): Promise<"unavailable" | "downloadable" | "downloading" | "available">;
  create(opts?: {
    expectedInputs?: object[];
    expectedOutputs?: object[];
    initialPrompts?: { role: "system" | "user" | "assistant"; content: string }[];
    monitor?: (m: LMMonitor) => void;
  }): Promise<LMSession>;
}
const LM = (): LMStatic | undefined => (globalThis as { LanguageModel?: LMStatic }).LanguageModel;

const LANG = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

const SUMMARY_JSON = z.toJSONSchema(AnnouncementSummarySchema);
const DIGEST_JSON = z.toJSONSchema(DigestSchema);

export class BuiltinAiError extends Error {}

export async function builtinStatus(): Promise<BuiltinStatus> {
  const lm = LM();
  if (!lm) return "unsupported";
  try {
    return await lm.availability(LANG);
  } catch {
    return "unavailable";
  }
}

/**
 * Starts (or resumes) the one-time model download. Chrome requires this to be called from a click.
 * Resolves when the model is ready.
 */
export async function downloadBuiltinModel(onProgress: (fraction: number) => void): Promise<void> {
  const lm = LM();
  if (!lm) throw new BuiltinAiError("This browser doesn't have Chrome's built-in AI.");
  const session = await lm.create({
    ...LANG,
    monitor: (m) => m.addEventListener("downloadprogress", (e) => onProgress(e.loaded)),
  });
  session.destroy();
}

// One base session per task with the instructions loaded; each announcement gets a fresh clone,
// so earlier announcements never eat into the small on-device context window.
const bases = new Map<string, Promise<LMSession>>();
function base(system: string): Promise<LMSession> {
  if (!bases.has(system)) {
    const lm = LM();
    if (!lm) return Promise.reject(new BuiltinAiError("Chrome's built-in AI isn't available."));
    const p = lm.create({ ...LANG, initialPrompts: [{ role: "system", content: system }] });
    p.catch(() => bases.delete(system));
    bases.set(system, p);
  }
  return bases.get(system)!;
}

async function ask<T>(system: string, input: string, schema: object, parser: z.ZodType<T>): Promise<T> {
  const session = await (await base(system)).clone();
  try {
    const raw = await session.prompt(input, { responseConstraint: schema });
    const parsed = parser.safeParse(JSON.parse(raw));
    if (!parsed.success) throw new BuiltinAiError("The built-in AI returned an unexpected format.");
    return parsed.data;
  } finally {
    session.destroy();
  }
}

const isTooLong = (e: unknown) => /quota|too large|too long|exceed/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`);

export async function builtinSummarize(a: Announcement, course: Course | undefined): Promise<Summary> {
  // Gemini Nano has a small context window, so very long announcements are trimmed.
  for (const maxChars of [6000, 2500]) {
    try {
      const out = await ask(SUMMARY_SYSTEM, summaryUserMessage(a, course, maxChars), SUMMARY_JSON, AnnouncementSummarySchema);
      return toSummary(a, out, "builtin");
    } catch (e) {
      if (!isTooLong(e) || maxChars === 2500) throw e instanceof BuiltinAiError ? e : new BuiltinAiError((e as Error).message);
    }
  }
  throw new BuiltinAiError("Announcement too long for the built-in AI.");
}

export async function builtinDigest(
  key: string, announcements: Announcement[], courses: Course[],
  summaries: Record<string, Summary>, openItems: ActionItem[],
): Promise<Digest> {
  for (const max of [25, 10]) {
    try {
      const out = await ask(DIGEST_SYSTEM, digestUserMessage(announcements, courses, summaries, openItems.slice(0, 20), max), DIGEST_JSON, DigestSchema);
      return { key, generatedAt: new Date().toISOString(), headline: out.headline, bullets: out.bullets.slice(0, 8), source: "builtin" };
    } catch (e) {
      if (!isTooLong(e) || max === 10) throw e instanceof BuiltinAiError ? e : new BuiltinAiError((e as Error).message);
    }
  }
  throw new BuiltinAiError("Too much to summarize for the built-in AI.");
}
