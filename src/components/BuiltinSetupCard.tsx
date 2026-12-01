import type { BuiltinStatus } from "../lib/builtinAi";

interface Props {
  status: BuiltinStatus;
  /** 0–1 while a download started from this page is running, otherwise null */
  progress: number | null;
  onStart: () => void;
}

/** One-time prompt to download Chrome's free on-device AI model. */
export function BuiltinSetupCard({ status, progress, onStart }: Props) {
  const running = progress !== null;
  const pct = Math.round((progress ?? 0) * 100);
  return (
    <section className="card flex flex-col gap-3 border-gold-300 bg-gold-50/60 p-4 sm:flex-row sm:items-center dark:border-gold-800 dark:bg-gold-950/30" aria-labelledby="setup-title">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-700 text-gold-300" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" /><path d="M19 15l.8 1.9 1.9.8-1.9.8L19 20.4l-.8-1.9-1.9-.8 1.9-.8z" /></svg>
      </div>
      <div className="min-w-0 flex-1">
        <h2 id="setup-title" className="text-sm font-semibold">Turn on free AI summaries</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
          Chrome has a built-in AI that runs on your computer: no API key, no cost, and your announcements never leave your laptop.
          It needs a one-time download of a few GB, which can take anywhere from a few minutes to a few hours depending on your internet.
          Chrome keeps downloading in the background even if you close this tab, and you'll see quick summaries made without AI until it's done.
        </p>
        {(running || status === "downloading") && (
          <div className="mt-2">
            <div className="h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800" role="progressbar" aria-valuenow={running ? pct : undefined} aria-valuemin={0} aria-valuemax={100} aria-label="AI model download">
              <div className={`h-full rounded-full bg-gradient-to-r from-brand-600 to-gold-400 transition-all ${running ? "" : "w-1/3 animate-pulse"}`} style={running ? { width: `${Math.max(pct, 2)}%` } : undefined} />
            </div>
            <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
              {running
                ? `Downloading… ${pct}%. You can keep using the page or close it; summaries upgrade automatically when it's done.`
                : "Chrome is downloading the model in the background. You can keep using the page."}
            </p>
          </div>
        )}
      </div>
      {!running && (
        <button className="btn btn-primary shrink-0" onClick={onStart}>
          {status === "downloading" ? "Show progress" : "Turn on (free)"}
        </button>
      )}
    </section>
  );
}
