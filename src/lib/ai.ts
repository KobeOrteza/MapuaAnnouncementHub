// Optional engine: the Claude API, using the student's own API key.
//  - claude-haiku-5-5: one call per announcement -> TL;DR, urgency, action items
//  - claude-sonnet-5-5: one call for the whole week -> "This Week" digest
// The key is stored locally and sent only to api.anthropic.com.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  AnnouncementSummarySchema, DigestSchema, DIGEST_SYSTEM, SUMMARY_SYSTEM,
  digestUserMessage, summaryUserMessage, toSummary,
} from "./prompts";
import type { ActionItem, Announcement, Course, Digest, Summary } from "./types";

const SUMMARY_MODEL = "claude-haiku-5-5";
const DIGEST_MODEL = "claude-sonnet-5-5";

export class AiError extends Error {}

function client(apiKey: string) {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 3 });
}

function friendly(e: unknown): AiError {
  if (e instanceof Anthropic.AuthenticationError) return new AiError("Your Claude API key was rejected. Check it in Settings.");
  if (e instanceof Anthropic.PermissionDeniedError) return new AiError("This API key isn't allowed to use the model. Check your Anthropic Console.");
  if (e instanceof Anthropic.RateLimitError) return new AiError("Rate limit reached. Summaries will continue on the next refresh.");
  if (e instanceof Anthropic.APIConnectionError) return new AiError("Couldn't reach the Claude API. Check your internet connection.");
  if (e instanceof Anthropic.APIError) return new AiError(`Claude API error (${e.status ?? "?"}): ${e.message}`);
  return e instanceof AiError ? e : new AiError((e as Error)?.message ?? String(e));
}

export async function claudeSummarize(apiKey: string, a: Announcement, course: Course | undefined): Promise<Summary> {
  try {
    const res = await client(apiKey).messages.parse({
      model: SUMMARY_MODEL,
      max_tokens: 4000,
      system: SUMMARY_SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(AnnouncementSummarySchema) },
      messages: [{ role: "user", content: summaryUserMessage(a, course) }],
    });
    if (res.stop_reason === "refusal") throw new AiError("The AI declined to summarize this announcement.");
    if (res.stop_reason === "max_tokens") throw new AiError("The summary was cut off. Try refreshing.");
    if (!res.parsed_output) throw new AiError("The AI returned a summary in an unexpected format.");
    return toSummary(a, res.parsed_output, "ai");
  } catch (e) {
    throw friendly(e);
  }
}

export async function claudeDigest(
  apiKey: string, key: string, announcements: Announcement[], courses: Course[],
  summaries: Record<string, Summary>, openItems: ActionItem[],
): Promise<Digest> {
  try {
    const res = await client(apiKey).beta.messages.parse({
      model: DIGEST_MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: DIGEST_SYSTEM,
      output_config: { effort: "low", format: betaZodOutputFormat(DigestSchema) },
      messages: [{ role: "user", content: digestUserMessage(announcements, courses, summaries, openItems) }],
    });
    if (res.stop_reason === "refusal") throw new AiError("The AI declined to write this week's digest.");
    if (!res.parsed_output) throw new AiError("The digest came back in an unexpected format.");
    return { key, generatedAt: new Date().toISOString(), headline: res.parsed_output.headline, bullets: res.parsed_output.bullets, source: "ai" };
  } catch (e) {
    throw friendly(e);
  }
}
