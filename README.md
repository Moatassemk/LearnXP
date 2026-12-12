# LearnXP

LearnXP is a full-stack learning platform where **the server keeps score**. Learners take courses, complete lessons,
pass server-graded quizzes, keep notes and bookmarks, plan a finish date and earn XP, levels, streaks, achievements and
verifiable certificates. Teachers build courses in a studio, draft quiz questions with AI when configured, and see
real class analytics.

The important rule is simple: **a browser cannot award XP, a quiz pass or a course completion**. The API decides what
each action is worth, which keeps the leaderboard and progress numbers trustworthy. Optional integrations (email, AI
and Stripe) are explicit about their setup state when their keys are missing.

---

## At a glance

| Area | What you can do |
| --- | --- |
| **Learn** | Browse courses, read lessons, take quizzes, practise missed questions, review due material, keep notes, set weekly goals and a finish date, earn XP and certificates |
| **Teach** | Build and publish courses in a four-step studio, reuse question banks, import/export course files, draft questions with AI, see learner and question analytics, export a CSV |
| **Connect** | Ask lesson questions, join cohorts with due dates, compare on the leaderboard, use the community feed and live study rooms |
| **Account** | Recover/verify email, change the password, delete the account, choose extra quiz time, reading accessibility and weekly goals, support the project with Stripe when configured |

The UI is React 19 + Vite 8 with a hash router. The API is Express 5 + Mongoose on MongoDB. Tests use Vitest, Testing
Library and Supertest.

---

## Recently added

| Feature | Where to find it | What it does |
| --- | --- | --- |
| **Weekly goals** | Settings → Weekly lesson/XP goal; Dashboard | Set a target for lessons and XP. The server counts activity for the current week, and the counters restart on Monday. |
| **Streak freeze** | Dashboard / Profile streak | Protects one missed day every 30 days when activity resumes, so a single off day does not erase a streak. No XP is invented for the frozen day. |
| **Notes & bookmarks hub** | Notes in the sidebar (`/notes`) | Every note and bookmarked lesson in one searchable page, with a Markdown export. |
| **Study planner** | Course Details → Finish by; Dashboard | Pick a finish date per course. LearnXP shows how many steps are left, the weekly pace, and an overdue state. |
| **Reading accessibility** | Settings → Reading & accessibility | Text size, high contrast, dyslexia-friendly font and reduced motion. Saved for that account on the current device. |
| **Certificate sharing** | Certificate page | Copy the public verification link, open the signed verification page, or add the certificate to LinkedIn. |
| **Course import/export** | Course Builder → Review & publish → Course tools | Export a course as JSON, or import one into a draft. IDs, version and publication state are not carried over. Unpublish a live course before importing. |
| **AI question drafting** | Course Builder → Assessment | Draft quiz questions from a saved lesson. Drafts are inserted for review, never published automatically. Uses the teacher's AI quota. |
| **Supporter portal** | Premium page | Existing Stripe customers can open the customer portal to update payment details or view receipts. Without Stripe keys the page explains that checkout is not configured. |
| **Learner insights** | Teach → Learner insights | Inactive learners (7+ days), a 14-day enrolment trend, topic accuracy, question-discrimination flags and a CSV export of the roster and question table. |
| **Account preferences** | Settings | Extra quiz time for timed attempts, weekly goals, password change, email verification and permanent account deletion. |

---

## Quick start

You need **Node.js 20.19+ or 22.12+**, **npm** and **MongoDB 6+** (a local MongoDB or a connection string).

### 1. Start the API

```bash
cd server
cp .env.example .env        # edit if your MongoDB is not on the default local port
npm install
npm run seed                # demo teacher, learner and a published course
npm run dev                 # http://127.0.0.1:4000
```

### 2. Start the web app

In another terminal, from the project root:

```bash
npm install
npm run dev                 # http://127.0.0.1:5173
```

Vite proxies `/api` to `http://127.0.0.1:4000`. If the API uses another port:

```bash
VITE_PROXY_TARGET=http://127.0.0.1:4100 npm run dev
```

From the project root you can also run `npm run api` and `npm run seed` instead of changing into `server/`.

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Learner | `learner@learnxp.dev` | `Learn1234` |
| Teacher | `teacher@learnxp.dev` | `Teach1234` |

Teacher registration asks for the instructor access code. The default is `TEACH2026` (`INSTRUCTOR_CODE`).

### Production

```bash
npm run build
cd server
STATIC_DIR=../dist JWT_SECRET=<a-long-random-value> npm start
```

Express serves the built app and the API from one origin, so the session cookie stays first-party. The server refuses
to start in production without `JWT_SECRET`.

Before going live:

1. Set a real `JWT_SECRET`, a private `INSTRUCTOR_CODE`, and your production `MONGO_URI`.
2. Set `APP_ORIGIN` to the public HTTPS origin used in email links and Stripe redirects.
3. To create a moderator, set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then run `npm run seed`. Public registration can
   never create an admin.
4. Put the app behind HTTPS and test backups (`mongodump` + a restore into a scratch database).
5. Use `/api/health` as a liveness probe and `/api/health/ready` as a readiness probe (503 until MongoDB is connected).

For more than one API instance, chat needs a shared message bus; see **Known limitations**.

### Deployed URL on Vercel

Production is <https://learnxp-khaki.vercel.app>. The Vercel project deploys the `main` branch, so a push to `main`
is what ships. One serverless function (`api/index.js`) runs the Express app; `vercel.json` sends `/api/*` to it and
keeps client routes on `index.html`.

**Current state:** Production has a database. `MONGO_URI` points at an Atlas M0 cluster (database `learnxp`,
database user `learnxp`), the demo data is seeded, and the production deployment was rebuilt after the variable was
set. Sign-in with the demo accounts below works on the live URL, and Preview deployments carry the same database
settings, so they answer data routes too.

**Without a database, the URL is a working shell, not a working app.** MongoDB is a separate service and the
repository default points at `mongodb://127.0.0.1:27017/learnxp`, which only exists on a developer machine. In that
state:

| Request | What you get |
| --- | --- |
| `/`, `/courses`, `/settings`, any client route | The React app loads and renders |
| `/api/health` | `200` with `"database":"disconnected"` |
| `/api/courses`, sign-in, sign-up, any data route | `503` with `DB_UNAVAILABLE` |

So no account can be created and no course can be listed until a reachable MongoDB URI is set. To give another
deployment a database, add `MONGO_URI` in Vercel → Project → Settings → Environment Variables (a free Atlas M0
cluster works), allow `0.0.0.0/0` in the Atlas IP access list (serverless functions have no fixed IP), redeploy, then
run `MONGO_URI=<same-uri> npm run seed` once to create the demo accounts.

**Run the full app locally** (no Vercel, no hosted database needed):

```bash
# terminal 1 — database and API
cd server
cp .env.example .env          # keep the default local MONGO_URI
npm install
npm run seed                  # demo teacher, learner and one published course
npm run dev                   # http://127.0.0.1:4000

# terminal 2 — web app
npm install                   # from the project root
npm run dev                   # http://127.0.0.1:5173
```

`npm run api` and `npm run seed` from the root do the same two server steps. Local sign-in uses
`teacher@learnxp.dev` / `Teach1234` and `learner@learnxp.dev` / `Learn1234`.

---

## Configuration

### Core settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `HOST` | `127.0.0.1` | API bind address |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/learnxp` | MongoDB connection |
| `JWT_SECRET` | — | Signs sessions; required in production |
| `SESSION_DAYS` | `7` | Session lifetime |
| `INSTRUCTOR_CODE` | `TEACH2026` | Required to register a teacher |
| `CLIENT_ORIGIN` | local Vite origins | Allowed browser origins for CORS |
| `APP_ORIGIN` | — | Public origin used in email links and Stripe redirects |
| `STATIC_DIR` | — | Built app directory served by Express in production |
| `CERTIFICATE_SECRET` | `JWT_SECRET` | Signs public certificate tokens |

### Optional integrations

| Capability | Environment | Without it |
| --- | --- | --- |
| Email recovery and verification | `RESEND_API_KEY`, `EMAIL_FROM`, `APP_ORIGIN` | Links remain in the signed-in in-app inbox; no email is delivered |
| AI tutor and AI question drafting | `OPENAI_API_KEY`, `AI_MODEL` (must be in `AI_MODELS`) | AI routes return `503 AI_SETUP`; the UI explains that the feature is not configured |
| Supporter checkout and portal | `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Checkout returns `503 BILLING_SETUP`; the Premium page explains it |

For Stripe, create a **one-time** Price for the supporter period and point the webhook at
`https://<your-origin>/api/billing/webhook` for `checkout.session.completed`. The webhook verifies the Stripe signature
against the raw body before extending `premiumUntil` by `PREMIUM_DAYS` (default 30).

The customer portal is available only for an account that already has a Stripe customer id. A supporter who paid
through this deployment can click **Manage subscription** on the Premium page.

---

## What learners can do

- Browse and filter courses by category, level, progress and saved state, with ratings on the cards.
- Read lessons with notes, bookmarks and key takeaways. Complete a lesson once per course for XP.
- Take timed or untimed quizzes with instant feedback and explanations. The server grades the attempt again.
- Practise the exact questions missed in a quiz, without gaining XP or changing the score.
- Use the spaced-review queue: the server schedules every graded question on a 1–3–7–21–45 day curve.
- Record how confident they were in each answer, then see calibration and topic mastery on the dashboard.
- Set weekly lesson/XP goals and a finish date for a course. The dashboard shows the pace and progress.
- Keep every note and bookmark in the Notes hub, search them, and export them as Markdown.
- Earn levels, streaks, achievements and a signed certificate for each completed course.
- Share a certificate with a public verification link or add it to LinkedIn.
- Join cohorts with assignment instructions and due dates; the dashboard surfaces upcoming work.
- Compare on the leaderboard, follow the community feed, ask lesson questions and use live study rooms.
- Export account data, import notes/bookmarks from a backup (rewards never come from a file), reset progress,
  change the password or delete the account.
- Choose reading accessibility preferences: larger text, high contrast, dyslexia-friendly font and reduced motion.
- Use ⌘K / Ctrl+K to jump to any page, course or lesson; the app also has a dark theme and an installable PWA.

## What teachers can do

- Build a course in four steps: **Course details → Curriculum → Assessment → Review & publish**.
- Rely on autosave and optimistic concurrency: a stale tab gets a conflict instead of overwriting newer work.
- Reuse question banks, duplicate a course, and keep lesson titles stable once learners have progress in a live course.
- Draft quiz questions from a saved lesson with AI when the deployment has an AI key. Review every draft before
  publishing; the API validates and drops unusable questions.
- Export a course as a portable JSON file, or import a course file into a draft. The file carries content only — not
  ids, version or publication state.
- See enrolled learners, completion, average progress, pass rate, inactive learners, topic accuracy, a 14-day
  enrolment trend, per-question difficulty and discrimination, and the learner roster.
- Export the roster and question table as CSV.
- Create cohorts, set due dates/instructions, remind members and remove members.
- Moderate Q&A and community content reported on their courses.

## For moderators

- A global report queue for community posts, comments, lesson questions and answers.
- Search accounts and suspend or restore them. Suspended accounts are refused on their next request.
- Moderators are created only by the seed script with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

---

## How progress stays honest

- **Server-owned values:** `xp`, `completedLessons`, `completedQuizzes`, `completedCourses`, `completionDates`,
  `bestScores`, `lastAnswers`, `activityDates`, `week`, `frozenDates`, `confidenceStats` and `topicMastery`.
  A `PUT /api/me/progress` may change only `notes`, `bookmarks`, `seenAchievements`, `enrolledCourses`, `savedCourses`
  and the learner's planner `targets`; everything else in the body is ignored.
- **Weekly goals** live on the user account. The server counts lessons and XP into the current week; the browser never
  reports the totals.
- **Streak freeze:** when activity resumes after exactly one missed day, the server can add that day to the streak
  history once per 30-day window. It does not add XP.
- **Bundled courses** are known to the API through `server/src/lib/catalog.js`, so they follow the same grading rules
  as instructor courses.
- **Quiz attempts:** the API opens every attempt and chooses any deadline from the course's timer setting. The browser
  cannot set a deadline. At the deadline the server grades the answers it stored; a normal late submission is refused.
- **Certificates:** an HMAC-signed token points at the server record. The public verifier re-checks that the completion
  still exists, so editing the token cannot create a certificate.
- **Reviews:** only learners who started the course can review it, one review each, never their own course.
- **Q&A and community:** posting is gated on starting the course, upvotes are stored per account, and only the asker
  or an instructor can accept an answer.
- **Sessions:** signed JWT in an `httpOnly`, `SameSite=Lax` cookie; password lockout, origin checks on mutations,
  Helmet, JSON body limits and a CORS allow-list.
- **Local cache:** the browser keeps a copy of progress so the interface is instant and survives offline. The server's
  copy remains authoritative when the learner reconnects.

---

## Project structure

```
LearnXP-Final-Polish-V2/
├─ src/                         React app
│  ├─ pages/                    Dashboard, Courses, Notes, CourseDetails, Lesson, Quiz, QuizResult, Practice,
│  │                            Certificate, Cohorts, Community, Chat, Reports, Pricing, AccountAction,
│  │                            Notifications, Verify, LearningPath, Achievements, Leaderboard, Profile,
│  │                            Settings, Teach, CourseBuilder
│  ├─ components/               shared UI, ErrorBoundary, Toasts, CommandPalette, LessonQA, AiTutor,
│  │                            AdminUsers, Insights, ReviewQueue
│  ├─ hooks/                    useCourses, useProgress, useSettings, useRoute, useToasts
│  ├─ services/                 api, auth, coursesApi, reviews, qa, insights, cohorts, certificates,
│  │                            leaderboard, community, reports, notifications, questionBanks, ai, billing, storage
│  ├─ state/                    progress shape, reducer, event diffing, settings
│  ├─ data/                     bundled courses, lesson content, achievements
│  └─ utils/                    progress/planner rules, course transfer, insights CSV, custom course helpers
├─ server/
│  ├─ src/routes/               auth, courses, me (progress), reviews, qa, insights, cohorts, certificates,
│  │                            leaderboard, community, chat, reports, admin, ai, billing, question banks
│  ├─ src/lib/                  progress rules, targets, grading, stats, serializers, validation, action tokens,
│  │                            chat hub, request logging, cascade cleanup
│  ├─ src/models/               User, Course, Progress, Review, Question, Answer, ReviewItem, Cohort, Report, Post,
│  │                            Comment, ChatMessage, ActionToken, AiUsage, BillingEvent, Enrollment, Notification,
│  │                            QuestionBank, QuizAttempt
│  └─ test/                     API tests against a throwaway MongoDB database
└─ dist/                        production build, served by the API in production
```

### A useful mental model

- **`src/services/api.js`** is the only door to the API. Components do not call `fetch` directly.
- **`server/src/lib/progressRules.js`** decides XP, completions, weekly counters and streak freezes.
- **`server/src/routes/me.js`** and **`routes/courses.js`** accept actions; they do not trust totals from the browser.
- **`src/hooks/useProgress.js`** keeps the instant local copy and adopts the server's returned record.
- **`src/utils/progress.js`** contains display-only helpers such as levels, streaks, planner pace and import/export.

---

## API reference

All routes return JSON under `/api`. Identity comes from the signed cookie; the role always comes from the database.
Failures share this shape:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "This course isn’t ready for learners yet.",
    "fields": [{ "path": "lessons.1.lead", "message": "Lesson 2: write a short introduction." }]
  }
}
```

### Health and account

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Liveness and integration/database diagnostics |
| GET | `/api/health/ready` | public | Readiness (503 until MongoDB is connected) |
| POST | `/api/auth/register` | public | Create an account (teachers need `instructorCode`) |
| POST | `/api/auth/login` | public | Sign in; wrong email and wrong password look the same |
| POST | `/api/auth/logout` | session | Clear the session cookie |
| GET | `/api/auth/me` | session | Current account; also used as the session probe |
| PATCH | `/api/auth/me` | session | Rename the account |
| PATCH | `/api/auth/me/preferences` | session | Save extra quiz time and weekly lesson/XP goals |
| PATCH | `/api/auth/me/password` | session | Change password and revoke other sessions |
| DELETE | `/api/auth/me` | session | Delete the account after password confirmation |
| POST | `/api/auth/forgot-password` | public | Send a reset link (same response for unknown emails) |
| POST | `/api/auth/reset-password` | public | Consume a reset token and set a new password |
| POST | `/api/auth/request-verification` | session | Send a verification link |
| POST | `/api/auth/verify-email` | public | Consume a verification token |

### Courses, learning and progress

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/api/courses` | session | Published courses with search/filter/page metadata |
| GET | `/api/courses/:idOrSlug` | session | One published database course, or your own draft |
| POST | `/api/courses/:id/quiz/check` | session | Grade one answer and return feedback |
| POST | `/api/courses/:id/quiz/start` | session | Open an attempt and issue any server deadline |
| PUT | `/api/courses/:id/quiz/attempt` | session | Save selected answers on an open attempt |
| POST | `/api/courses/:id/quiz/attempt` | session | Grade the named attempt once, record pass/XP |
| POST | `/api/courses/:id/quiz/expire` | session | Grade a timed attempt after its deadline |
| GET | `/api/me/quiz-attempts` | session | Recent attempts with stored answer review |
| GET | `/api/courses/:id/reviews` | session | Ratings/comments plus your own review |
| PUT | `/api/courses/:id/review` | started learner | Add or update one review |
| DELETE | `/api/courses/:id/review` | author | Remove your review |
| GET | `/api/reviews?ids=a,b,c` | session | Rating summaries for course cards |
| GET | `/api/courses/:id/questions?lesson=` | session | Lesson questions, answers and a `canPost` gate |
| POST | `/api/courses/:id/questions` | participant | Ask a question on a lesson |
| POST | `/api/questions/:id/answers` | participant | Answer a question |
| PUT | `/api/answers/:id/vote` | participant | Toggle your upvote |
| PUT | `/api/answers/:id/accept` | asker/instructor | Accept or clear the solving answer |
| GET | `/api/me/review-queue` | session | Due spaced-review cards resolved to questions |
| POST | `/api/me/review-queue/:id` | session | Grade one review card (no XP) |
| GET | `/api/me/certificates/:courseId` | session | Signed verification token after completion |
| GET | `/api/certificates/:token` | public | Verify a certificate without an account |
| GET/PUT/DELETE | `/api/me/progress` | session | Read, update learner fields, or reset progress |
| POST | `/api/me/lessons` | session | Complete a lesson once and award XP |
| GET | `/api/leaderboard` | session | Ranked learners computed from progress |
| POST | `/api/cohorts/join` | session | Join a cohort with its code |
| GET | `/api/me/cohorts` | session | Your cohorts, due dates and completion |
| DELETE | `/api/cohorts/:id/me` | session | Leave a cohort |

### Teaching, cohorts and insights

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/api/instructor/question-banks` | teacher | List or create reusable question banks |
| GET/PUT/DELETE | `/api/instructor/question-banks/:id` | owner | Read, replace or delete a bank |
| GET | `/api/instructor/courses` | teacher | Your courses with analytics |
| POST | `/api/instructor/courses` | teacher | Create an empty draft |
| GET/PUT | `/api/instructor/courses/:id` | owner | Load or save (`{ course, version }`; 409 on stale version) |
| POST | `/api/instructor/courses/:id/publish` | owner | Publish after server-side validation |
| POST | `/api/instructor/courses/:id/unpublish` | owner | Return to draft; learner progress is kept |
| POST | `/api/instructor/courses/:id/duplicate` | owner | Copy as a new draft |
| DELETE | `/api/instructor/courses/:id` | owner | Delete the course |
| GET | `/api/instructor/courses/:id/stats` | owner | Enrolment, completion, pass rate, activity, topics, 14-day trend |
| POST | `/api/cohorts` | teacher | Create a cohort and join code |
| GET | `/api/cohorts` | teacher | Your cohorts with group completion |
| GET/PATCH | `/api/cohorts/:id` | owner | Roster, due date and instructions |
| POST | `/api/cohorts/:id/remind` | owner | Notify every member |
| DELETE | `/api/cohorts/:id/members/:userId` | owner | Remove a member |
| DELETE | `/api/cohorts/:id` | owner | Delete the cohort |

### Community, chat and moderation

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/api/community` | session | Paginated feed or a new post |
| DELETE | `/api/community/:id` | author | Delete a post and its comments |
| PUT | `/api/community/:id/like` | session | Toggle a like |
| GET/POST | `/api/community/:id/comments` | session | Read or add comments |
| DELETE | `/api/community/:id/comments/:commentId` | author/owner/teacher | Delete a comment |
| POST | `/api/reports` | session | Report a course, question, answer, post or comment |
| GET | `/api/instructor/reports` | teacher | Report queue for your courses |
| PATCH | `/api/instructor/reports/:id` | owner | Resolve or dismiss a report |
| DELETE | `/api/instructor/reports/:id/content` | owner/moderator | Remove reported Q&A or community content |
| GET | `/api/chat/:room/messages` | session | Paginated history for `community` or a published course room |
| POST | `/api/chat/:room/messages` | session | Persist a message and publish it to the room |
| GET | `/api/chat/:room/stream` | session | SSE live messages and presence |
| GET | `/api/chat/:room/presence` | session | Current in-process presence count |
| GET | `/api/admin/users` | moderator | Search accounts (never returns password hashes) |
| PATCH | `/api/admin/users/:id` | moderator | Suspend or restore an account |

### Billing and AI

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/api/billing/status` | session | Supporter status, premium expiry and setup state |
| POST | `/api/billing/checkout` | session | Create a Stripe Checkout session, or 503 when unconfigured |
| POST | `/api/billing/portal` | supporter | Open the Stripe customer portal; 400 without a customer record |
| POST | `/api/billing/webhook` | Stripe signature | Verify and apply `checkout.session.completed` |
| POST | `/api/ai/tutor` | session | Lesson-aware tutor answer, or 503 when unconfigured |
| POST | `/api/ai/draft-questions` | course owner | Draft quiz questions from a saved lesson, or 503 when unconfigured |

---

## Tests and checks

```bash
npm test                    # 403 client tests in 65 files (jsdom + in-memory API double)
npm run test:api            # 138 API tests in 26 files (Vitest + Supertest against MongoDB)
npm run lint                # client ESLint
cd server && npx eslint src test
npm run build               # production build
```

The API tests create their own throwaway database per test file and drop it afterwards. `MONGO_URI_TEST` can point
them at a different MongoDB host. They never use the development database.

---

## Known limitations

- Progress sync is last-write-wins per account. Two devices editing at the same instant are not merged.
- The planner target is saved immediately, but notes use a short debounce. Finishing a lesson straight after typing a
  note is normally safe; simultaneous edits from two tabs are not merged.
- Instructor analytics scan progress documents in memory. That is fine at course scale but should become an aggregation
  pipeline as data grows.
- Live chat and presence use an in-process SSE hub. Multiple API replicas need Redis/pub-sub or another shared bus.
  History is durable in MongoDB, but a learner connected to another replica will not receive a live frame.
- Email delivery is optional. Without `RESEND_API_KEY`, reset and verification links stay in the in-app inbox and are
  not delivered to a signed-out learner.
- AI tutoring and question drafting are implemented but inert until `OPENAI_API_KEY` and an allowed `AI_MODEL` are set.
  AI drafts must be reviewed; the API filters out malformed questions but cannot guarantee quality.
- Stripe checkout and the customer portal are implemented but inert until Stripe keys, a one-time Price and the webhook
  are configured. A portal session also needs an account with a Stripe customer id.
- Course import/export is JSON content only. Import replaces the draft's details, lessons and quiz; a published course
  must be unpublished first. Course ids, version history and publication state are not transferred.
- Course browsing loads 12 published courses per request and appends with **Load more**. Filtering applies to the
  loaded set rather than every server page.
- Reading accessibility preferences are stored on the current device for each account. Weekly goals and extra quiz time
  are stored on the server; reading preferences are not synced between devices.
- Account suspension is checked on every authenticated request, but an already-issued cookie is not revoked at the JWT
  layer; the next request is refused.
- The installable PWA is the mobile distribution path. There is no React Native/Capacitor wrapper, app-store listing or
  push-notification service in this repository.
- Topic mastery is a recency-weighted average, not a psychometric model. Question discrimination is hidden until a
  question has at least five attempts.
- Cohorts report completion and reminders; they do not freeze a course version at assignment time.
- Card ratings are fetched when courses load, so a rating you just saved appears on the card after the next refresh.
- A tab learns that its session expired on its next request or when it regains focus.
- Certificates are a prototype feature and are not an accredited qualification.
