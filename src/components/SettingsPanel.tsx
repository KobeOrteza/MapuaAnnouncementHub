import { useEffect, useRef, useState } from "react";
import type { BuiltinStatus } from "../lib/builtinAi";
import { isExtension } from "../lib/storage";
import type { AiEngine, Course, Settings } from "../lib/types";

const ENGINES: { id: AiEngine; label: string; hint: string; badge?: string }[] = [
  {
    id: "builtin",
    label: "Chrome's built-in AI",
    badge: "Free",
    hint: "Runs on your computer. No API key, no cost, and announcements never leave your laptop.",
  },
  {
    id: "basic",
    label: "Quick summaries (no AI)",
    hint: "Instant and works on any computer. Uses simple rules to find dates and deadlines, so it's less accurate.",
  },
  {
    id: "claude",
    label: "Claude API",
    hint: "Most accurate, but needs your own API key (a few cents per term) and sends announcement text to Anthropic.",
  },
];

interface Props {
  builtin: BuiltinStatus;
  settings: Settings;
  courses: Course[];
  colors: Map<string, string>;
  onChange: (patch: Partial<Settings>) => void;
  onClearCache: () => void;
  onClose: () => void;
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-stone-300 transition peer-checked:bg-brand-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 dark:bg-stone-700 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4"
      />
    </label>
  );
}

export function SettingsPanel({ builtin, settings, courses, colors, onChange, onClearCache, onClose }: Props) {
  const [keyDraft, setKeyDraft] = useState(settings.apiKey);
  const [showKey, setShowKey] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const hidden = new Set(settings.hiddenCourseIds);

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const saveKey = () => onChange({ apiKey: keyDraft.trim() });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-stone-900/40 backdrop-blur-[1px]" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl outline-none dark:bg-stone-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="settings-title" className="text-lg font-semibold">Settings</h2>
          <button className="btn" onClick={onClose} aria-label="Close settings">Done</button>
        </div>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Data source</h3>
        <Toggle
          checked={settings.mockMode}
          onChange={(v) => onChange({ mockMode: v })}
          label="Use sample (mock) data"
          hint={isExtension
            ? "Shows made-up courses and announcements so you can try everything without logging in."
            : "This preview isn't running as an extension, so only sample data works here."}
        />

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Summaries</h3>
        <Toggle checked={settings.aiEnabled} onChange={(v) => onChange({ aiEnabled: v })} label="Summarize announcements" hint="TL;DRs, action items and the weekly digest." />

        {settings.aiEnabled && (
          <fieldset className="mt-1 space-y-2">
            <legend className="sr-only">Summary engine</legend>
            {ENGINES.map((e) => (
              <label
                key={e.id}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition ${settings.aiEngine === e.id ? "border-gold-400 bg-gold-50 dark:border-gold-700 dark:bg-gold-950/40" : "border-stone-200 hover:border-gold-300 dark:border-stone-700"}`}
              >
                <input type="radio" name="engine" className="mt-0.5 h-4 w-4 accent-brand-700" checked={settings.aiEngine === e.id} onChange={() => onChange({ aiEngine: e.id })} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {e.label}
                    {e.badge && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-200">{e.badge}</span>}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-stone-500 dark:text-stone-400">{e.hint}</span>
                  {e.id === "builtin" && settings.aiEngine === "builtin" && (
                    <span className="mt-1 block text-xs font-medium">
                      {builtin === "available" && <span className="text-emerald-700 dark:text-emerald-400">✓ Ready on this computer</span>}
                      {(builtin === "downloadable" || builtin === "downloading") && <span className="text-gold-700 dark:text-gold-300">Needs a one-time download. Use the "Turn on (free)" card on the main page.</span>}
                      {(builtin === "unavailable" || builtin === "unsupported") && (
                        <span className="text-brand-700 dark:text-brand-300">
                          Not available here (needs a recent Chrome on a computer with enough memory and storage). Using quick summaries instead.
                        </span>
                      )}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {settings.aiEnabled && settings.aiEngine === "claude" && (
        <>
        <div className="mt-3 rounded-lg bg-gold-50 p-3 text-xs leading-relaxed text-gold-900 dark:bg-gold-950/50 dark:text-gold-200">
          <b>Privacy:</b> with Claude, each announcement's title, text and course name are sent to Anthropic's API to be summarized.
          Your announcements, read status and checkmarks are still stored only in this browser.
        </div>

        <label className="mt-4 block text-sm font-medium" htmlFor="api-key">Claude API key</label>
        <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
          Create one at{" "}
          <a className="text-brand-700 underline dark:text-brand-300" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
            console.anthropic.com
          </a>
          . It's stored only in this browser and sent only to api.anthropic.com.
        </p>
        <div className="mt-2 flex gap-2">
          <input
            id="api-key"
            type={showKey ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-..."
            className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-stone-700 dark:bg-stone-950"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            onBlur={saveKey}
            onKeyDown={(e) => e.key === "Enter" && saveKey()}
          />
          <button className="btn" onClick={() => setShowKey(!showKey)}>{showKey ? "Hide" : "Show"}</button>
        </div>
        {settings.apiKey && <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Key saved.</p>}
        </>
        )}

        {isExtension && (
          <>
            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Background checks</h3>
            <label className="flex items-center justify-between gap-4 py-2">
              <span className="text-sm font-medium">Check for new announcements</span>
              <select
                className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm dark:border-stone-700 dark:bg-stone-950"
                value={settings.autoRefreshHours}
                onChange={(e) => onChange({ autoRefreshHours: Number(e.target.value) })}
              >
                <option value={0}>Never</option>
                <option value={1}>Every hour</option>
                <option value={3}>Every 3 hours</option>
                <option value={6}>Every 6 hours</option>
                <option value={12}>Every 12 hours</option>
              </select>
            </label>
            <Toggle
              checked={settings.notifications}
              onChange={(v) => onChange({ notifications: v })}
              label="Notify me about new announcements"
              hint="Works while you're logged in to Blackboard in this browser. Background checks never use the AI."
            />
          </>
        )}

        {courses.length > 0 && (
          <>
            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Courses</h3>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Untick a course to hide it (for example an organization page).</p>
            <ul className="mt-2 space-y-1">
              {courses.map((c) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-1 py-1 text-sm hover:bg-stone-50 dark:hover:bg-stone-800">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={!hidden.has(c.id)}
                      onChange={(e) => {
                        const next = new Set(hidden);
                        if (e.target.checked) next.delete(c.id); else next.add(c.id);
                        onChange({ hiddenCourseIds: [...next] });
                      }}
                    />
                    <span className="h-2 w-2 rounded-full" style={{ background: colors.get(c.id) }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="text-xs text-stone-400">{c.courseId}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Data</h3>
        <button
          className="btn mt-2"
          onClick={() => {
            if (confirm("Clear cached announcements, summaries, read status and checkmarks? Your settings and API key are kept.")) onClearCache();
          }}
        >
          Clear cached data
        </button>
      </div>
    </div>
  );
}
