import type { Digest } from "../lib/types";

interface Props {
  digest: Digest | null;
  loading: boolean;
  onRegenerate: (() => void) | null;
}

export function DigestCard({ digest, loading, onRegenerate }: Props) {
  return (
    <section className="card border-gold-300 border-t-4 border-t-brand-700 bg-gradient-to-br from-gold-50 via-white to-white p-4 dark:border-gold-800 dark:border-t-brand-600 dark:from-gold-950/40 dark:via-stone-900 dark:to-stone-900" aria-labelledby="digest-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="digest-title" className="text-base font-semibold">
          This week <span className="font-normal text-stone-500 dark:text-stone-400">· AI digest</span>
        </h2>
        <div className="flex items-center gap-2">
          {digest?.source === "sample" && (
            <span className="rounded-full bg-gold-100 px-2 py-0.5 text-xs text-gold-800 dark:bg-gold-950 dark:text-gold-300">sample</span>
          )}
          {onRegenerate && (
            <button className="text-xs text-brand-700 hover:underline disabled:opacity-50 dark:text-brand-300" onClick={onRegenerate} disabled={loading}>
              {loading ? "Writing…" : "Regenerate"}
            </button>
          )}
        </div>
      </div>

      {loading && !digest ? (
        <div className="mt-3 space-y-2">
          <div className="skeleton h-4 w-3/4" />
          <div className="skeleton h-3.5 w-full" />
          <div className="skeleton h-3.5 w-5/6" />
          <div className="skeleton h-3.5 w-2/3" />
        </div>
      ) : digest ? (
        <div className={loading ? "opacity-60" : ""}>
          <p className="mt-2 font-medium leading-snug">{digest.headline}</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-stone-700 marker:text-gold-500 dark:text-stone-300">
            {digest.bullets.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
          <p className="mt-2 text-[11px] text-stone-400 dark:text-stone-500">
            Written {new Date(digest.generatedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">The digest will appear after your announcements are summarized.</p>
      )}
    </section>
  );
}
