import { useState } from "react";
import { formatDue, formatPosted } from "../lib/format";
import type { Announcement, Course, Summary } from "../lib/types";

interface Props {
  a: Announcement;
  course?: Course;
  color: string;
  summary?: Summary;
  summarizing: boolean;
  aiOn: boolean;
  read: boolean;
  onToggleRead: (read: boolean) => void;
}

export function AnnouncementCard({ a, course, color, summary, summarizing, aiOn, read, onToggleRead }: Props) {
  const [open, setOpen] = useState(false);
  const excerpt = a.bodyText.length > 220 ? a.bodyText.slice(0, 220).trimEnd() + "…" : a.bodyText;

  return (
    <article
      className={`card relative overflow-hidden pl-1 transition ${read ? "" : "ring-1 ring-gold-300 dark:ring-gold-800"}`}
      aria-label={`${course?.name ?? "Course"}: ${a.title}`}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} aria-hidden />
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color }}>
            <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />
            {course?.name ?? "Unknown course"}
          </span>
          <span aria-hidden>·</span>
          <time dateTime={a.created} title={new Date(a.created).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}>
            {formatPosted(a.created)}
          </time>
          {summary?.urgency === "high" && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">Urgent</span>
          )}
          {summary?.source === "sample" && (
            <span className="rounded-full bg-gold-100 px-2 py-0.5 text-gold-800 dark:bg-gold-950 dark:text-gold-300" title="Sample summary from mock data, not written by the AI">
              sample
            </span>
          )}
          {summary?.source === "basic" && (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600 dark:bg-stone-800 dark:text-stone-300" title="Quick summary made without AI. It upgrades automatically once Chrome's built-in AI is on.">
              quick summary
            </span>
          )}
        </div>

        <h3 className="mt-1.5 flex items-start gap-2 text-base font-semibold leading-snug">
          {!read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600 dark:bg-brand-400" title="Unread" />}
          <span>{a.title}</span>
        </h3>

        <div className="mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
          {summary ? (
            <p>
              <span className="mr-1.5 font-semibold text-brand-700 dark:text-brand-300">TL;DR</span>
              {summary.tldr}
            </p>
          ) : summarizing && aiOn ? (
            <div className="space-y-1.5" aria-label="Summarizing">
              <div className="skeleton h-3.5 w-11/12" />
              <div className="skeleton h-3.5 w-2/3" />
            </div>
          ) : (
            !open && <p className="text-stone-600 dark:text-stone-400">{excerpt}</p>
          )}
        </div>

        {summary && summary.actionItems.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {summary.actionItems.map((it) => (
              <li key={it.id} className="rounded-md bg-stone-100 px-2 py-1 text-xs text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                {it.due ? <b className="font-semibold">{formatDue(it.due)}{it.dueUncertain ? "?" : ""}: </b> : null}
                {it.task}
              </li>
            ))}
          </ul>
        )}

        {open && (
          <div className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-stone-50 p-3 text-sm leading-relaxed text-stone-800 dark:bg-stone-950 dark:text-stone-200">
            {a.bodyText || "(This announcement has no text.)"}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            className="btn"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
              if (!open && !read) onToggleRead(true);
            }}
          >
            {open ? "Hide full text" : "Show full text"}
          </button>
          <a className="btn" href={a.url} target="_blank" rel="noreferrer" onClick={() => !read && onToggleRead(true)}>
            Open original ↗
          </a>
          <button className="ml-auto text-xs text-stone-500 underline-offset-2 hover:underline dark:text-stone-400" onClick={() => onToggleRead(!read)}>
            Mark as {read ? "unread" : "read"}
          </button>
        </div>
      </div>
    </article>
  );
}
