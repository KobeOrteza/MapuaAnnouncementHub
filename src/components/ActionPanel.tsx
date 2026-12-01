import { useState } from "react";
import { bucketOf, dueTime, formatDue, TYPE_LABEL, type Bucket } from "../lib/format";
import type { ActionItem, Course } from "../lib/types";

interface Props {
  items: ActionItem[];
  courses: Map<string, Course>;
  colors: Map<string, string>;
  doneIds: Set<string>;
  onToggleDone: (id: string, done: boolean) => void;
  onJump: (announcementId: string) => void;
  emptyHint: string | null;
}

const SECTIONS: { bucket: Bucket; title: string; tone: string }[] = [
  { bucket: "overdue", title: "Overdue", tone: "text-red-700 dark:text-red-400" },
  { bucket: "today", title: "Due today", tone: "text-gold-700 dark:text-gold-400" },
  { bucket: "upcoming", title: "Upcoming", tone: "text-stone-700 dark:text-stone-300" },
  { bucket: "nodate", title: "No date given", tone: "text-stone-500 dark:text-stone-400" },
];

export function ActionPanel({ items, courses, colors, doneIds, onToggleDone, onJump, emptyHint }: Props) {
  const [showDone, setShowDone] = useState(false);
  const open = items.filter((i) => !doneIds.has(i.id));
  const done = items.filter((i) => doneIds.has(i.id));
  const sorted = (list: ActionItem[]) => [...list].sort((a, b) => (a.due ? dueTime(a.due) : Infinity) - (b.due ? dueTime(b.due) : Infinity));

  const Row = ({ it }: { it: ActionItem }) => {
    const isDone = doneIds.has(it.id);
    const color = colors.get(it.courseId) ?? "#64748b";
    return (
      <li className="flex gap-2.5 py-2">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
          checked={isDone}
          onChange={(e) => onToggleDone(it.id, e.target.checked)}
          aria-label={`Mark "${it.task}" as done`}
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm leading-snug ${isDone ? "text-stone-400 line-through dark:text-stone-500" : ""}`}>{it.task}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500 dark:text-stone-400">
            <span className="inline-flex items-center gap-1" style={{ color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} aria-hidden />
              {courses.get(it.courseId)?.name ?? "Course"}
            </span>
            {it.due && (
              <>
                <span aria-hidden>·</span>
                <span className="font-medium">{formatDue(it.due)}</span>
                {it.dueUncertain && <span title="The date was inferred from wording like 'this Friday'. Check the original.">(date unsure)</span>}
              </>
            )}
            <span aria-hidden>·</span>
            <span>{TYPE_LABEL[it.type]}</span>
            <button className="underline-offset-2 hover:underline" onClick={() => onJump(it.sourceAnnouncementId)}>
              source
            </button>
          </p>
        </div>
      </li>
    );
  };

  return (
    <section className="card p-4" aria-labelledby="actions-title">
      <div className="flex items-baseline justify-between">
        <h2 id="actions-title" className="text-base font-semibold">Action items</h2>
        <span className="text-xs text-stone-500 dark:text-stone-400">{open.length} open</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500 dark:text-stone-400">{emptyHint ?? "Nothing to do. No deadlines found in recent announcements."}</p>
      ) : (
        <>
          {SECTIONS.map(({ bucket, title, tone }) => {
            const list = sorted(open.filter((i) => bucketOf(i) === bucket));
            if (!list.length) return null;
            return (
              <div key={bucket} className="mt-3">
                <h3 className={`text-xs font-semibold uppercase tracking-wide ${tone}`}>
                  {title} <span className="font-normal">({list.length})</span>
                </h3>
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {list.map((it) => <Row key={it.id} it={it} />)}
                </ul>
              </div>
            );
          })}
          {open.length === 0 && <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">All caught up. 🎉</p>}
          {done.length > 0 && (
            <div className="mt-3 border-t border-stone-100 pt-2 dark:border-stone-800">
              <button className="text-xs text-stone-500 hover:underline dark:text-stone-400" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
                {showDone ? "Hide" : "Show"} done ({done.length})
              </button>
              {showDone && <ul className="divide-y divide-stone-100 dark:divide-stone-800">{sorted(done).map((it) => <Row key={it.id} it={it} />)}</ul>}
            </div>
          )}
        </>
      )}
      <p className="mt-3 text-[11px] leading-snug text-stone-400 dark:text-stone-500">
        AI-extracted. Always check the original announcement before relying on a date.
      </p>
    </section>
  );
}
