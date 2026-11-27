# LearnXP

A learning platform where **the server keeps score**. Courses, lessons, server-graded quizzes, XP, levels, streaks,
achievements, certificates, learner reviews, practice from your mistakes, a leaderboard, and a teacher studio with
real analytics — built on React, Express and MongoDB.

Nothing a browser sends can award XP, a quiz pass or a course completion. That single rule shapes the whole app, and
it is what makes the numbers trustworthy enough to compare learners on.

---

## Why it is different

| What people expect | What LearnXP does |
| --- | --- |
| Quiz answers checked in the browser | Answers never leave the server; each question is graded by `POST /quiz/check`, the attempt by `/quiz/attempt` |
| "I finished" sent by the client | XP and passes are computed server-side from checked actions; the client may only edit notes, bookmarks, enrolments, saved courses and the achievements dot |
| Progress lost on a new device | Progress lives in MongoDB per account; the browser keeps a local copy so the UI is instant and survives offline |
| Ratings from anyone | Only learners who **started** the course can review it, one review each, and never the teacher who wrote it |
| "Review your answers" | A practice mode replays exactly the questions you missed, with explanations — and never awards XP |
| Dashboards that look like analytics | Teacher studio with enrolment, completion rate, average score, per-question difficulty, learner roster and course rating |

## Stack

React 19 + Vite 8 (hash router, no client-state library) · Express 5 + Mongoose · MongoDB 6+ · JWT in an `httpOnly`
cookie · Vitest 5 + Testing Library + Supertest · plain CSS with a dark theme.

```
LearnXP-Final-Polish-V2/
├─ src/                React app
│  ├─ pages/           Dashboard, Courses, CourseDetails, Lesson, Quiz, QuizResult, Practice, Certificate,
│  │                   LearningPath, Achievements, Leaderboard, Profile, Settings, Teach, CourseBuilder
│  ├─ components/      shared UI, ErrorBoundary, Toasts, CommandPalette
│  ├─ hooks/           useCourses, useProgress, useSettings, useRoute, useToasts
│  ├─ services/        api (the single door to the API), auth, courses, reviews, leaderboard, storage
│  ├─ state/           progress shape, reducer, event diffing, settings
│  └─ data/            bundled courses, lesson content, achievements
├─ server/
│  ├─ src/routes/      auth, courses, me (progress), reviews, leaderboard
│  ├─ src/lib/         progress rules, targets, grading, stats, serializers, validation
│  ├─ src/models/      User, Course, Progress, Review
│  └─ test/            API tests against a throwaway MongoDB database
└─ dist/               production build, served by the API in production
```

## Run it

1. **MongoDB** (6+), e.g. `docker run -d --name learnxp-mongo -p 127.0.0.1:27017:27017 -v learnxp-mongo-data:/data/db mongo:7`
2. **API**
   ```bash
   cd server
   cp .env.example .env        # optional: MONGO_URI / JWT_SECRET / INSTRUCTOR_CODE
   npm install
   npm run seed                # demo teacher, learner and a published course
   npm run dev                 # http://127.0.0.1:4000
   ```
3. **App** (another terminal, project root)
   ```bash
   npm install
   npm run dev                 # http://127.0.0.1:5173, /api is proxied to the API
   ```
   If the API runs on another port, start Vite with `VITE_PROXY_TARGET=http://127.0.0.1:<port>`.

Demo accounts: `learner@learnxp.dev / Learn1234` and `teacher@learnxp.dev / Teach1234`. Teacher sign-up needs the
instructor access code (`INSTRUCTOR_CODE`, default `TEACH2026`).

**Production:** `npm run build`, then `cd server && STATIC_DIR=../dist JWT_SECRET=<long random> npm start`. Express serves
`dist/` and the API from one origin, so the session cookie stays first-party. The server refuses to boot in production
without `JWT_SECRET`.

## What you can do

**Learner**
- Browse and filter courses (category, progress, saved), see ratings on every card.
- Read lessons with notes, bookmarks and key takeaways; complete lessons for XP (once each, decided by the API).
- Take timed or untimed quizzes with instant per-question feedback and explanations; the attempt is re-graded server-side.
- **Practice missed questions** after a quiz, with no XP and no score change.
- Earn levels, streaks, achievements and a certificate per completed course.
- Save courses for later, review the ones you have started, and compare on the leaderboard.
- Export your data, import a backup (notes and bookmarks only — never rewards), reset progress.

**Teacher**
- Four-step course studio: details, curriculum, assessment, review & publish.
- Autosave, optimistic concurrency (a stale tab gets a conflict banner instead of overwriting), server-side publish
  validation with field paths, and live-course protection (lesson titles keyed by learner progress cannot be renamed).
- Analytics per course: enrolled, completed, completion rate, average quiz score, per-question difficulty, learner
  roster and rating.

**Everyone**
- ⌘K / Ctrl+K command palette: jump to any page, course or individual lesson from the keyboard.
- Dark theme, responsive layout down to mobile, keyboard-navigable quiz and palette, reduced-motion and focus states.

## API

All routes are JSON. Identity comes only from the signed `httpOnly` cookie; the role always comes from the database.

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Liveness probe |
| POST | `/api/auth/register` | public | Create an account (teacher needs `instructorCode`) |
| POST | `/api/auth/login` | public | Sign in; generic error for wrong email/password |
| POST | `/api/auth/logout` | session | Clear the cookie |
| GET | `/api/auth/me` | session | The signed-in account (also the session probe) |
| PATCH | `/api/auth/me` | session | Rename yourself |
| GET | `/api/courses` | session | Published courses (`?search=&category=&level=`) |
| GET | `/api/courses/:idOrSlug` | session | One course (published, or your own draft) |
| POST | `/api/courses/:id/quiz/check` | session | Grade one answer (instant feedback) |
| POST | `/api/courses/:id/quiz/attempt` | session | Grade the attempt, record the pass and XP, return progress |
| GET | `/api/courses/:id/reviews` | session | Ratings and comments, plus your own review |
| PUT | `/api/courses/:id/review` | session | Rate a course you have started (one per learner) |
| DELETE | `/api/courses/:id/review` | session | Remove your review |
| GET | `/api/reviews?ids=a,b,c` | session | Rating summaries for course cards |
| GET | `/api/instructor/courses` | teacher | Your courses with analytics |
| POST | `/api/instructor/courses` | teacher | New empty draft |
| GET/PUT | `/api/instructor/courses/:id` | owner | Load / save (`{ course, version }`, 409 on a stale version) |
| POST | `/api/instructor/courses/:id/publish` | owner | Publish after server-side validation |
| POST | `/api/instructor/courses/:id/unpublish` | owner | Back to draft (progress is kept) |
| POST | `/api/instructor/courses/:id/duplicate` | owner | Copy as a new draft |
| DELETE | `/api/instructor/courses/:id` | owner | Delete |
| GET | `/api/instructor/courses/:id/stats` | owner | Enrolment, completion, per-question results, roster |
| GET | `/api/instructor/courses/:id/readiness` | owner | Read-only publish checklist |
| GET/PUT/DELETE | `/api/me/progress` | session | Read, update learner fields, reset |
| POST | `/api/me/lessons` | session | Complete a lesson (awards XP once) |
| GET | `/api/leaderboard` | session | Ranked learners, computed from progress |

Every failure has the same shape:

```json
{ "error": { "code": "BAD_REQUEST", "message": "This course isn’t ready for learners yet.",
             "fields": [{ "path": "lessons.1.lead", "message": "Lesson 2: write a short introduction." }] } }
```

## How the rules stay honest

- **Server-owned progress fields:** `xp`, `completedLessons`, `completedQuizzes`, `completedCourses`, `completionDates`,
  `bestScores`, `lastAnswers`, `activityDates`. A `PUT /api/me/progress` may change only `notes`, `bookmarks`,
  `seenAchievements`, `enrolledCourses` and `savedCourses`; everything else in the body is ignored.
- **Bundled courses** are known to the API through `server/src/lib/catalog.js`, so they are graded by the same rules as
  instructor courses instead of trusting the browser.
- **Sessions:** signed JWT, `httpOnly` + `SameSite=Lax` cookie, per-account lockout after repeated failures, origin check
  on mutations, helmet, strict JSON body limit, CORS allow-list.
- **Passwords:** scrypt hashing, never returned; unknown emails cost the same time as wrong passwords.
- **Reviews:** start-gate, one per learner, no self-review, rating 1–5, comment ≤ 600 characters.

## Tests and checks

```bash
npm test                    # 235 tests in 21 files: 192 client (jsdom + in-memory API double) and 43 API
npm run test:api            # the 43 API tests alone (Vitest + Supertest against MongoDB)
npm run lint                # ESLint, including React Compiler rules
npm run build               # production build
cd server && npx eslint src test
```

The API tests use their own throwaway database per file and drop it afterwards (`MONGO_URI_TEST` overrides the host).

## Known limitations

- Progress sync is last-write-wins per account; two devices editing at the same instant is not merged.
- Instructor analytics scan progress documents in memory — fine at course scale, worth moving to an aggregation pipeline
  as data grows.
- No email verification, password reset or account deletion yet.
- Card ratings are fetched when courses load, so a rating you have just saved appears on the card after the next refresh.
- A tab learns its session expired on its next request or when it regains focus.
