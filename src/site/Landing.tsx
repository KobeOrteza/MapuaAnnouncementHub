import { useState } from "react";

const ZIP = "/mapua-announcement-hub-extension.zip";
const REPO = "https://github.com/KobeOrteza/MapuaAnnouncementHub";

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[13px] text-brand-800 dark:bg-stone-800 dark:text-gold-200">{text}</code>
      <button
        className="rounded-md border border-stone-300 px-1.5 py-0.5 text-[11px] text-stone-600 hover:border-gold-400 hover:bg-gold-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
        onClick={() => {
          navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

const FEATURES = [
  { title: "One page for every course", body: "All announcements from this term's courses in one feed, newest first, color-coded by course. No more opening each course one by one." },
  { title: "Free AI summaries", body: "A short TL;DR for each post, written by Chrome's built-in AI on your own laptop. No API key, no cost, nothing sent to anyone." },
  { title: "Deadlines in one list", body: "Exams, submissions, and class changes are pulled out into Overdue / Due today / Upcoming, with checkboxes to tick off." },
  { title: "Never asks for your password", body: "It uses the Blackboard login already in your browser. Your data stays in your browser, and the code is open on GitHub." },
];

const STEPS: { title: string; body: React.ReactNode }[] = [
  { title: "Download and unzip", body: <>Download the .zip and double-click it. You'll get a folder called <b>Announcement Hub extension</b>. Keep it somewhere it won't be deleted, like Documents.</> },
  { title: "Open Chrome's extensions page", body: <>In Chrome (or Edge), go to <CopyText text="chrome://extensions" /> and turn on <b>Developer mode</b> in the top-right corner.</> },
  { title: "Load the folder", body: <>Click <b>Load unpacked</b> and select the <b>Announcement Hub extension</b> folder. Then pin it from the puzzle-piece menu.</> },
  { title: "Log in and open it", body: <>Log in to <a className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-300" href="https://mapua.blackboard.com" target="_blank" rel="noreferrer">mapua.blackboard.com</a> as usual, click the extension's icon, and press <b>Turn on (free)</b> for AI summaries.</> },
];

const FAQ = [
  { q: "Is this official?", a: "No. It's an unofficial project made by a student. It isn't affiliated with Mapúa University or Anthology/Blackboard." },
  { q: "Is it safe?", a: "It never asks for, sees, or stores your password. It only reads your courses and announcements through Blackboard's own API while you're logged in, and keeps everything in your browser. The full source code is on GitHub." },
  { q: "Does it cost anything?", a: "No. Summaries use the AI model built into Chrome, which runs on your computer for free. Chrome downloads it once (a few GB). On older laptops that can't run it, you get quick summaries made without AI instead." },
  { q: "Why not just a website?", a: "Browsers don't let one website read another website's data, so only an extension can show your Blackboard announcements. This site is the download page and a demo." },
  { q: "Does it work on my phone?", a: "Not yet. Chrome extensions only run on laptops and desktops." },
  { q: "Why does Chrome say \"Developer mode\"?", a: "Extensions that aren't from the Chrome Web Store are installed this way. Chrome may remind you about it; that's normal." },
];

export function Landing() {
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <header className="border-b-4 border-gold-400 bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 text-white dark:from-brand-950 dark:via-brand-900 dark:to-brand-950">
        <div className="mx-auto max-w-5xl px-4 pb-14 pt-6 sm:px-6">
          <nav className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-bold">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gold-400 text-brand-900" aria-hidden>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
              </span>
              Announcement Hub
            </span>
            <a className="text-sm text-white/80 underline-offset-4 hover:text-gold-200 hover:underline" href={REPO} target="_blank" rel="noreferrer">GitHub ↗</a>
          </nav>

          <div className="mt-12 max-w-2xl">
            <span className="inline-block rounded-full border border-gold-300/60 bg-gold-400/15 px-3 py-1 text-xs font-medium text-gold-200">
              For Mapúa students · Unofficial · Free
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Every Blackboard announcement, <span className="text-gold-300">on one page.</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-white/85 sm:text-lg">
              A Chrome extension that gathers announcements from all your current courses, summarizes them with free on-device AI, and lists every deadline so you know exactly what to do next.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a className="btn btn-primary px-5 py-2.5 text-base" href={ZIP} download>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                Download for Chrome
              </a>
              <a className="btn-on-red px-5 py-2.5 text-base" href="/dashboard">Try the demo →</a>
            </div>
            <p className="mt-3 text-xs text-white/65">Works in Chrome and Edge on Windows, Mac, and ChromeOS laptops.</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Features */}
        <section className="mt-12 grid gap-4 sm:grid-cols-2" aria-label="Features">
          {FEATURES.map((f) => (
            <div key={f.title} className="card border-t-4 border-t-gold-400 p-5">
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{f.body}</p>
            </div>
          ))}
        </section>

        {/* Install */}
        <section className="mt-14" aria-labelledby="install-title">
          <h2 id="install-title" className="text-2xl font-bold tracking-tight">Install in 2 minutes</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card flex gap-4 p-5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-700 font-bold text-gold-200">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a className="btn btn-primary" href={ZIP} download>Download the extension (.zip)</a>
            <span className="text-sm text-stone-500 dark:text-stone-400">
              Got <i>"Manifest file is missing"</i>? You picked the wrong folder. Choose the one that contains <code className="text-xs">manifest.json</code>.
            </span>
          </div>
        </section>

        {/* FAQ */}
        <section className="mt-14" aria-labelledby="faq-title">
          <h2 id="faq-title" className="text-2xl font-bold tracking-tight">Questions</h2>
          <div className="mt-4 divide-y divide-stone-200 rounded-xl border border-stone-200 dark:divide-stone-800 dark:border-stone-800">
            {FAQ.map((f) => (
              <details key={f.q} className="group p-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">
                  {f.q}
                  <span className="text-gold-600 transition group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-stone-200 py-8 text-center text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
        <p>Unofficial student project. Not affiliated with Mapúa University or Anthology/Blackboard.</p>
        <p className="mt-1">
          <a className="underline underline-offset-2 hover:text-brand-700" href={REPO} target="_blank" rel="noreferrer">Source code on GitHub</a>
        </p>
      </footer>
    </div>
  );
}
