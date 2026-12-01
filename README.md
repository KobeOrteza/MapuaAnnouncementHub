# Mapúa Announcement Hub

A Chrome/Edge extension that puts **every announcement from your current Blackboard courses on one page**, with **free AI summaries, no API key needed**:

- **Unified feed:** all courses, newest first, color-coded by course, with read/unread tracking
- **TL;DR** for each announcement, written by **Chrome's built-in AI** (Gemini Nano) right on your laptop: free, no API key, nothing sent anywhere
- **Action items:** deadlines, exams, submissions, and class changes pulled out of the announcements and sorted into *Overdue / Due today / Upcoming*, with checkboxes
- **"This week" digest:** a short briefing of what matters most
- **Filters:** by course, unread, has a deadline, this week
- **Background checks** every few hours, with a notification and a badge count when something new is posted
- **Sample-data mode** so you can try everything without logging in

> Unofficial student project, not affiliated with Mapúa University or Anthology/Blackboard.

---

## Install (about 2 minutes)

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
cd mapua-announcement-hub
npm install
npm run build
```

Then load the extension:

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the **`Load This Folder in Chrome`** folder (next to `mapua-announcement-hub`, not the project folder itself, which gives "Manifest file is missing or unreadable").
4. Pin **Mapúa Announcement Hub** from the puzzle-piece menu, then click its icon to open the dashboard.

After changing the code, run `npm run build` again and click the ↻ reload button on the extension's card in `chrome://extensions`.

## First run

1. Log in to <https://mapua.blackboard.com> in the same browser, as usual.
2. Click the extension icon. The dashboard fetches your current courses and their announcements.
3. Click **Turn on (free)** on the card at the top. Chrome downloads its built-in AI model once (a few GB). Until it finishes you get instant "quick summaries" made without AI; afterwards every announcement is summarized automatically.

If the dashboard says you're not logged in, open Blackboard in a tab, log in, and press **Refresh**.

---

## How it works

```
Blackboard (your logged-in session)
        │  REST API: users/me → my courses → each course's announcements
        ▼
src/lib/blackboardClient.ts   ← transport-agnostic API client (reusable for Option B)
src/lib/sessionTransport.ts   ← Option A: reuses your browser session, never your password
        ▼
chrome.storage.local          ← announcements, read state, checkmarks (stays on your device)
        ▼
src/lib/engines.ts            ← picks the summarizer: built-in AI → quick (no-AI) fallback, or Claude
src/lib/builtinAi.ts          ← Chrome's on-device AI (Prompt API, Gemini Nano): free, no key
src/lib/basic.ts              ← no-AI fallback: finds dates/deadlines with rules
src/lib/ai.ts                 ← optional Claude API engine (own key)
        ▼
dashboard (React + Tailwind)  ← unified feed, action items, digest, filters
src/background.ts             ← auto-refresh alarm, notifications, unread badge (never calls AI)
```

**Getting the data:** the extension calls Blackboard's public REST API (`/learn/api/public/v1/...`). It first tries a direct request, which the browser sends with your Blackboard session cookie. If Blackboard refuses that, it runs the same request inside your open Blackboard tab, the same way Blackboard's own page does. The extension never sees, asks for, or stores your password.

**Current courses only:** a course is kept if your enrollment and the course are both available, and its term (or the course's own date range) covers today. Organization pages (like *CareerReadiness* or *EdTech_Resources*) are skipped. If the term data can't be read, it falls back to every available course. You can also hide any course in Settings.

**Tested against mapua.blackboard.com (Dec 1, 2026):** a student account can read `users/me`, its course memberships, terms, and course announcements. Term filtering picked exactly the current quarter's courses, and the "Open original" link opens the course's Ultra announcements page.

**Summaries (three engines, picked in Settings):**

| Engine | Cost / key | Where it runs | Quality |
|---|---|---|---|
| **Chrome's built-in AI** (default) | Free, no key | On your laptop. Announcements never leave it | Good |
| Quick summaries (no AI) | Free, no key | On your laptop, instant | Basic: rules that find dates, deadlines, exams, Zoom links |
| Claude API | Your own key, a few cents per term | Anthropic's servers | Best |

The built-in AI uses Chrome's [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) with a JSON schema, so each announcement comes back as `tldr`, `urgency`, and `action_items[]` (ISO dates in Asia/Manila time plus a `due_uncertain` flag). It needs Chrome 138 or newer on a computer with about 22 GB of free disk space and either more than 4 GB of GPU memory or 16 GB of RAM. Most recent laptops qualify; on ones that don't, the extension keeps using quick summaries. Results are cached by *announcement id + last-modified time*, so nothing is summarized twice, and a better engine automatically replaces a quick summary once it's available. Every summary links back to the original announcement, because AI can misread dates.

**Privacy:** announcements, read status, and checkmarks live in `chrome.storage.local` on your device. With the built-in AI or quick summaries, nothing leaves your computer. Only if you pick Claude are announcement texts sent to Anthropic, using your own key. There are no analytics or trackers.

## Testing it step by step

| Step | What to check | How |
|---|---|---|
| 1. Fetch | Courses + announcements load | Load the extension, log in to Blackboard, open the dashboard. Open DevTools on the dashboard page (right-click → Inspect) and run `await chrome.storage.local.get("cache")` to see the raw data. |
| 2. Feed | Unified, color-coded, read/unread | Click **Show full text** (marks read), **Mark as unread**, and **Open original ↗**. |
| 3. AI | TL;DRs, action items, digest | Click **Turn on (free)**. The progress bar fills, then cards switch from "quick summary" to AI summaries one by one and the digest is rewritten. |
| 4. Polish | Filters, notifications, dark mode, phone width | Try the filter chips. Set **Check for new announcements** to every hour. Switch your OS to dark mode. Resize the window narrow. |

**Without Blackboard:** turn on **Settings → Use sample (mock) data**. You'll see five made-up courses with ten announcements whose dates are relative to today, plus canned "sample" summaries. Once the built-in AI is on, it replaces the samples, so you can test summarization safely.

**UI development without loading the extension:**

```bash
npm run dev
```

Then open <http://localhost:5173/dashboard.html> (use the port Vite prints if it's different). Outside the extension it automatically uses sample data and `localStorage`.

## Limitations

- **It only runs while you're logged in.** Background checks are skipped quietly when your Blackboard session has expired.
- **The REST API must be reachable for students.** Some schools restrict parts of it. If courses load but announcements fail, the banner names the failing course. If nothing loads even while you're logged in, the school may have locked down REST access, and Option B (below) is the proper route.
- **"Open original" links** go to the course's Ultra announcements page (`/ultra/courses/{id}/announcements`).
- **AI dates are best-effort.** Wording like "this Friday" is resolved from the posted date and marked *(date unsure)*. Always confirm in the original.
- **The built-in AI is a small model.** It's good at TL;DRs and clear dates but can miss details in long or Taglish posts. Claude (optional) is more accurate.
- **If you use Claude, your API key is stored in the browser's extension storage.** That's fine for personal use. Don't share a built copy that contains your key.

## Moving to Option B (hosted web app for everyone)

Option A works for one student in one browser. To serve many students properly:

1. **Get approval first.** Talk to Mapúa ITSO / the Blackboard administrators.
2. Register an application on the **Anthology Developer Portal** (developer.anthology.com) to get an application key and secret.
3. Ask the Blackboard admin to add that application to `mapua.blackboard.com` (*System Admin → REST API Integrations*).
4. Implement **3-legged OAuth**: send students to `/learn/api/public/v1/oauth2/authorizationcode`, then exchange the code at `/learn/api/public/v1/oauth2/token` on your backend. Students sign in on Blackboard's own page, never yours.
5. Reuse `src/lib/blackboardClient.ts` unchanged, and pass a transport that adds the token:

   ```ts
   const client = createBlackboardClient(async (path) => {
     const res = await fetch(BLACKBOARD_BASE + path, { headers: { Authorization: `Bearer ${accessToken}` } });
     if (!res.ok) throw new BlackboardError(`HTTP ${res.status}`, "http", res.status);
     return res.json();
   });
   ```

6. Move `src/lib/ai.ts` to the server so one API key is kept secret there (drop `dangerouslyAllowBrowser`), and store summaries per announcement so students in the same course share them.

## Project layout

```
public/manifest.json         MV3 manifest (permissions: storage, alarms, notifications, scripting)
dashboard.html, src/main.tsx Dashboard entry
src/App.tsx                  State, sync and AI orchestration, layout
src/components/              AnnouncementCard, ActionPanel, DigestCard, SettingsPanel
src/background.ts            Service worker: alarms, notifications, badge
src/lib/blackboardClient.ts  Blackboard REST client (shared by Option A and B)
src/lib/sessionTransport.ts  Option A transport (logged-in session)
src/lib/prompts.ts           Shared prompts + output schemas
src/lib/builtinAi.ts         Chrome built-in AI engine
src/lib/basic.ts             No-AI fallback summarizer
src/lib/ai.ts                Optional Claude API engine
src/lib/mockData.ts          Sample courses/announcements/summaries
src/lib/storage.ts           chrome.storage.local (or localStorage in dev)
scripts/make-icons.mjs       Regenerates the PNG icons
```
