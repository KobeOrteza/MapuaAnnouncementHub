// Sample data for mock mode: lets you try the whole dashboard without logging in to Blackboard.
// Dates are generated relative to "now" so overdue / today / upcoming always look realistic.
// Each announcement ships with a canned "sample" summary so the UI works even without an API key;
// add an API key in Settings to have the real AI summarize these instead.

import type { ActionItem, Announcement, Course, Digest, Summary } from "./types";
import { summaryKey } from "./types";

const BASE = "https://mapua.blackboard.com";

function at(daysFromNow: number, hour = 9, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d;
}
const iso = (d: Date) => d.toISOString();
const dayName = (d: Date) => d.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" });

const courses: Course[] = [
  { id: "_90001_1", courseId: "CS0011-A1", name: "Data Structures and Algorithms" },
  { id: "_90002_1", courseId: "MATH023-B3", name: "Differential Equations" },
  { id: "_90003_1", courseId: "ENG015-C2", name: "Technical Writing" },
  { id: "_90004_1", courseId: "PHY031L-A4", name: "Physics for Engineers (Lab)" },
  { id: "_90005_1", courseId: "GED107-E1", name: "Ethics" },
].map((c) => ({ ...c, url: `${BASE}/ultra/courses/${c.id}/outline` }));

interface MockEntry {
  id: string;
  courseId: string;
  title: string;
  posted: Date;
  body: string;
  tldr: string;
  urgency: Summary["urgency"];
  items: Omit<ActionItem, "id" | "courseId" | "sourceAnnouncementId">[];
}

export function buildMock(): { courses: Course[]; announcements: Announcement[]; summaries: Record<string, Summary>; digest: Digest } {
  const projDue = at(4, 23, 59);
  const quizDay = at(2, 10, 30);
  const essayDue = at(-1, 23, 59);
  const labDay = at(1, 13, 0);
  const reportDue = at(6, 17, 0);
  const examDay = at(9, 8, 0);
  const reflectionDue = at(0, 23, 59);

  const entries: MockEntry[] = [
    {
      id: "_m1_1", courseId: "_90001_1", title: "Project 2 (Graph Algorithms) is now posted", posted: at(-1, 15),
      body: `Good afternoon, class!\n\nProject 2 is now available under Course Content > Projects. You will implement Dijkstra's algorithm and BFS on a city map dataset.\n\nDeadline: ${dayName(projDue)}, 11:59 PM. Submit a ZIP of your source code and a 1-page README through the Project 2 submission link. Groups of up to 3 are allowed — register your group in the Groups page before Thursday.\n\nLate submissions lose 10% per day.`,
      tldr: "Project 2 (Dijkstra + BFS on a city map) is out. Submit code + 1-page README as a ZIP; groups of up to 3 must register first.",
      urgency: "high",
      items: [
        { task: "Submit Project 2 ZIP (code + 1-page README)", due: iso(projDue), dueUncertain: false, type: "submission" },
        { task: "Register your Project 2 group (max 3)", due: iso(at(2, 23, 59)), dueUncertain: true, type: "deadline" },
      ],
    },
    {
      id: "_m2_1", courseId: "_90001_1", title: "Quiz 3 coverage", posted: at(-3, 10),
      body: `Quiz 3 will be on ${dayName(quizDay)} during our regular class time. Coverage: heaps, priority queues, and hash tables (Modules 6–7). Closed notes, 30 items, 45 minutes. Bring a pencil.`,
      tldr: "Quiz 3 is during class: heaps, priority queues, hash tables (Modules 6–7). Closed notes, 30 items.",
      urgency: "high",
      items: [{ task: "Quiz 3: heaps, priority queues, hash tables (Modules 6–7)", due: iso(quizDay), dueUncertain: false, type: "exam" }],
    },
    {
      id: "_m3_1", courseId: "_90002_1", title: "No face-to-face class this Wednesday", posted: at(-2, 7, 30),
      body: `Hi everyone. Our Wednesday session will be held ONLINE via MS Teams instead of face-to-face because of the campus event. The link is in the Course Room. Attendance will still be checked.\n\nPlease answer Problem Set 5 (items 1–15) before the session.`,
      tldr: "Wednesday's class moves online (MS Teams link in the Course Room); attendance still counts. Answer Problem Set 5, items 1–15, before class.",
      urgency: "medium",
      items: [
        { task: "Wednesday class is online via MS Teams (attendance checked)", due: iso(at(1, 13, 0)), dueUncertain: true, type: "class_change" },
        { task: "Answer Problem Set 5, items 1–15", due: iso(at(1, 13, 0)), dueUncertain: true, type: "deadline" },
      ],
    },
    {
      id: "_m4_1", courseId: "_90002_1", title: "Midterm exam schedule", posted: at(-5, 16),
      body: `The midterm exam is on ${dayName(examDay)}, 8:00 AM at room R401. Coverage: first-order ODEs, exact equations, integrating factors, and Laplace transforms. A formula sheet will be provided. Calculators allowed (non-programmable).`,
      tldr: "Midterm is at 8:00 AM in R401: first-order ODEs through Laplace transforms. Formula sheet provided; non-programmable calculators only.",
      urgency: "medium",
      items: [{ task: "Midterm exam, R401 (ODEs through Laplace transforms)", due: iso(examDay), dueUncertain: false, type: "exam" }],
    },
    {
      id: "_m5_1", courseId: "_90003_1", title: "Reminder: Process Essay final draft", posted: at(-4, 9),
      body: `This is a reminder that the final draft of your Process Essay is due on ${dayName(essayDue)} at 11:59 PM via Turnitin. Make sure your similarity index is below 20%. Format: APA 7th edition, 800–1,000 words.`,
      tldr: "Process Essay final draft goes to Turnitin: APA 7, 800–1,000 words, similarity under 20%.",
      urgency: "high",
      items: [{ task: "Submit Process Essay final draft on Turnitin (APA 7, 800–1,000 words)", due: iso(essayDue), dueUncertain: false, type: "submission" }],
    },
    {
      id: "_m6_1", courseId: "_90003_1", title: "Consultation hours", posted: at(-8, 11),
      body: "I'm available for consultation every Tuesday and Thursday, 3:00–5:00 PM, at the faculty room or via Teams chat. Feel free to drop by if you have questions about your essays.",
      tldr: "Consultation hours: Tue & Thu, 3–5 PM, at the faculty room or via Teams chat.",
      urgency: "low",
      items: [],
    },
    {
      id: "_m7_1", courseId: "_90004_1", title: "Experiment 5 – bring your materials", posted: at(0, 8, 15),
      body: `For Experiment 5 (Projectile Motion) on ${dayName(labDay)}, each group must bring: 1 ruler, carbon paper, and 5 sheets of bond paper. Read the lab manual pages 41–46 before coming. Pre-lab quiz at the start of the session.`,
      tldr: "Experiment 5 (Projectile Motion): bring a ruler, carbon paper, and 5 bond papers. Read manual pp. 41–46; pre-lab quiz at the start.",
      urgency: "high",
      items: [
        { task: "Bring ruler, carbon paper, 5 bond papers for Experiment 5", due: iso(labDay), dueUncertain: false, type: "reminder" },
        { task: "Pre-lab quiz (read lab manual pp. 41–46)", due: iso(labDay), dueUncertain: false, type: "exam" },
      ],
    },
    {
      id: "_m8_1", courseId: "_90004_1", title: "Experiment 4 report deadline extended", posted: at(-1, 18),
      body: `Due to the number of requests, the deadline for the Experiment 4 lab report is moved to ${dayName(reportDue)}, 5:00 PM. No further extensions.`,
      tldr: "Experiment 4 lab report deadline is extended. No further extensions.",
      urgency: "medium",
      items: [{ task: "Submit Experiment 4 lab report (extended deadline)", due: iso(reportDue), dueUncertain: false, type: "submission" }],
    },
    {
      id: "_m9_1", courseId: "_90005_1", title: "Reflection paper #3", posted: at(-6, 14),
      body: "Write a 500-word reflection on the case discussed in class (the bridge-collapse case). Submit tonight via the assignment link. Late papers will not be accepted.",
      tldr: "Write a 500-word reflection on the bridge-collapse case; late papers are not accepted.",
      urgency: "high",
      items: [{ task: "Submit Reflection Paper #3 (500 words, bridge-collapse case)", due: iso(reflectionDue), dueUncertain: true, type: "submission" }],
    },
    {
      id: "_m10_1", courseId: "_90005_1", title: "Welcome to the course!", posted: at(-40, 9),
      body: "Welcome to Ethics! Please read the course syllabus and the class policies posted in the Course Content area. Let's have a great term.",
      tldr: "Welcome post: read the syllabus and class policies in Course Content.",
      urgency: "low",
      items: [],
    },
  ];

  const announcements: Announcement[] = [];
  const summaries: Record<string, Summary> = {};
  for (const e of entries) {
    const a: Announcement = {
      id: e.id, courseId: e.courseId, title: e.title, bodyText: e.body,
      created: iso(e.posted), modified: iso(e.posted),
      url: `${BASE}/ultra/courses/${e.courseId}/announcements`,
    };
    announcements.push(a);
    summaries[summaryKey(a)] = {
      key: summaryKey(a), tldr: e.tldr, urgency: e.urgency, source: "sample",
      actionItems: e.items.map((it, i) => ({ ...it, id: `${e.id}#${i}`, courseId: e.courseId, sourceAnnouncementId: e.id })),
    };
  }
  announcements.sort((x, y) => y.created.localeCompare(x.created));

  const digest: Digest = {
    key: "sample",
    generatedAt: new Date().toISOString(),
    source: "sample",
    headline: "A heavy week: one overdue essay, a reflection paper due tonight, and two quizzes coming up.",
    bullets: [
      "Overdue: the Technical Writing Process Essay was due yesterday. Submit it on Turnitin as soon as you can.",
      "Tonight: Ethics Reflection Paper #3 (500 words). Late papers aren't accepted.",
      "Tomorrow: Physics Lab Experiment 5. Bring a ruler, carbon paper, and 5 bond papers, and read pp. 41–46 for the pre-lab quiz.",
      "Wednesday's Differential Equations class is online via MS Teams. Finish Problem Set 5 (items 1–15) before it.",
      "Data Structures: Quiz 3 is in 2 days (heaps, priority queues, hash tables). Project 2 is due in 4 days, and you need to register your group first.",
      "Good news: the Physics Experiment 4 report deadline was extended by about a week.",
    ],
  };

  return { courses, announcements, summaries, digest };
}
