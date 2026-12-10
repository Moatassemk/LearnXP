import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Trophy,
  Flame,
  Zap,
  Check,
  ArrowRight,
  Clock3,
  CalendarClock,
} from "lucide-react";

import { achievements } from "../data/learningData.js";
import { PageHeading, Progress } from "../components/Common.jsx";
import { CalibrationPanel, MasteryMap } from "../components/Insights.jsx";
import { ReviewQueue } from "../components/ReviewQueue.jsx";
import {
  getCourseProgress,
  countCourseLessons,
  getStreak,
  lessonKey,
  isEnrolled,
  planPace,
} from "../utils/progress.js";
import { FINAL_QUIZ } from "../data/courseContent.js";
import { listMyCohorts } from "../services/cohorts.js";

const dueText = (dueAt) => {
  if (!dueAt) return "No due date";
  const days = Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86_400_000);
  if (days < 0)
    return `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  return `Due in ${days} day${days === 1 ? "" : "s"}`;
};

export function Dashboard({
  courses,
  user = { name: "Learner" },
  go,
  startLearning,
  progress,
  earned = {},
  levelInfo = { level: 1, name: "Starter", needed: 500, progress: 0 },
}) {
  const [assignments, setAssignments] = useState([]);
  useEffect(() => {
    if (user.role === "instructor") return undefined;
    let active = true;
    listMyCohorts()
      .then((items) => {
        if (active)
          setAssignments(
            items
              .filter((item) => !item.completed && item.dueAt)
              .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt)),
          );
      })
      .catch(() => {
        if (active) setAssignments([]);
      });
    return () => {
      active = false;
    };
  }, [user.role]);
  const {
    xp,
    completedLessons: completedLessonTitles,
    completedQuizzes: completedQuizTitles,
    completedCourses: completedCourseTitles,
    activityDates,
  } = progress;
  const completedLessons = completedLessonTitles.length,
    completedQuizzes = completedQuizTitles.length,
    completedCourses = completedCourseTitles.length;
  // Continue the course that is in progress; otherwise the first one not finished yet.
  const course =
    courses.find((c) => {
      const p = getCourseProgress(c, progress);
      return p > 0 && p < 100;
    }) ||
    courses.find(
      (c) => isEnrolled(c, progress) && getCourseProgress(c, progress) < 100,
    ) ||
    courses.find((c) => !c.draft && getCourseProgress(c, progress) < 100) ||
    courses[0];
  const nextLesson =
    course.lessonTitles.find(
      (title) => !completedLessonTitles.includes(lessonKey(course.key, title)),
    ) || FINAL_QUIZ;
  const plan = planPace(course, progress, progress.targets?.[course.key]);
  const week = progress.week || { lessons: 0, xp: 0 };
  const goalLessons = Number(user.weeklyGoalLessons) || 0;
  const goalXp = Number(user.weeklyGoalXp) || 0;
  const frozenDates = progress.frozenDates || [];
  const streak = getStreak([...activityDates, ...frozenDates]);
  const CourseIcon = course.icon;
  const dateKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const today = dateKey(new Date());
  const todayDone = activityDates.includes(today);
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const activity = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const key = dateKey(date);
    return {
      key,
      d: dayLabels[date.getDay()],
      active: activityDates.includes(key),
    };
  });
  const activeDays = activity.filter((day) => day.active).length;
  const courseDone = completedCourseTitles.includes(course.key);
  const courseProgress = getCourseProgress(course, progress);
  const courseLessonsDone = countCourseLessons(course, progress);
  return (
    <>
      <PageHeading
        eyebrow="YOUR LEARNING DASHBOARD"
        title={
          <>
            Welcome back, {(user.name || "Learner").trim().split(/\s+/)[0]}{" "}
            <span className="wave">👋</span>
          </>
        }
        subtitle="A little progress each day adds up. Ready to keep going?"
      >
        <button
          className="button button-secondary"
          onClick={() => go("Courses")}
        >
          <BookOpen size={16} /> Explore courses
        </button>
      </PageHeading>
      <section className="stats-grid">
        <div className="stat-card xp-stat">
          <div className="stat-top">
            <span className="stat-label">TOTAL EARNED XP</span>
            <span className="stat-icon xp-icon">
              <Zap size={17} fill="currentColor" />
            </span>
          </div>
          <div className="stat-value">
            {xp.toLocaleString()} <span>XP</span>
          </div>
          <div className="stat-foot">
            <span className="trend positive">Your progress</span>
            <span>saved to this account</span>
          </div>
          <div className="stat-sparkline">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
        <div className="stat-card level-stat">
          <div className="stat-top">
            <span className="stat-label">CURRENT LEVEL</span>
            <span className="stat-icon level-icon">
              <Trophy size={17} />
            </span>
          </div>
          <div className="stat-value">Level {levelInfo.level}</div>
          <div className="level-name">
            {levelInfo.name} <span>·</span> {levelInfo.needed} XP to Level{" "}
            {levelInfo.level + 1}
          </div>
          <Progress value={levelInfo.progress} color="white-progress" />
        </div>
        <div className="stat-card streak-stat">
          <div className="stat-top">
            <span className="stat-label">LESSONS COMPLETED</span>
            <span className="stat-icon streak-icon">
              <Flame size={18} fill="currentColor" />
            </span>
          </div>
          <div className="stat-value">
            {completedLessons} <span>lessons</span>
          </div>
          <div className="level-name">
            {streak > 0
              ? `🔥 ${streak}-day streak${streak > 1 ? " — keep it going!" : " — come back tomorrow!"}`
              : completedLessons > 0
                ? "Keep your momentum going"
                : "Complete your first lesson to begin"}
          </div>
        </div>
      </section>
      {(goalLessons > 0 || goalXp > 0) && (
        <section
          className="panel weekly-goals"
          aria-labelledby="weekly-goals-title"
        >
          <div className="section-header">
            <div>
              <div className="eyebrow">THIS WEEK</div>
              <h2 id="weekly-goals-title">Your weekly goal</h2>
              <p>
                {frozenDates.length
                  ? "A streak freeze has protected a missed day in your streak."
                  : "Steady sessions beat one long catch-up."}
              </p>
            </div>
            <button className="text-button" onClick={() => go("Settings")}>
              Change goal
            </button>
          </div>
          <div className="goal-list">
            {goalLessons > 0 && (
              <div className="goal-row">
                <div className="goal-row-head">
                  <span>Lessons completed</span>
                  <strong>
                    {Math.min(week.lessons, goalLessons)} / {goalLessons}
                  </strong>
                </div>
                <Progress
                  value={Math.min(100, (week.lessons / goalLessons) * 100)}
                />
                <small>
                  {week.lessons >= goalLessons
                    ? "Goal met — anything more is a bonus."
                    : `${goalLessons - week.lessons} lesson${goalLessons - week.lessons === 1 ? "" : "s"} to go this week.`}
                </small>
              </div>
            )}
            {goalXp > 0 && (
              <div className="goal-row">
                <div className="goal-row-head">
                  <span>XP earned</span>
                  <strong>
                    {Math.min(week.xp, goalXp).toLocaleString()} /{" "}
                    {goalXp.toLocaleString()}
                  </strong>
                </div>
                <Progress value={Math.min(100, (week.xp / goalXp) * 100)} />
                <small>
                  {week.xp >= goalXp
                    ? "XP goal reached."
                    : `${(goalXp - week.xp).toLocaleString()} XP to go this week.`}
                </small>
              </div>
            )}
          </div>
        </section>
      )}
      <ReviewQueue go={go} />
      {assignments.length > 0 && (
        <section
          className="panel assignments-panel"
          aria-labelledby="assignments-title"
        >
          <div className="section-header">
            <div>
              <div className="eyebrow">FROM YOUR COHORTS</div>
              <h2 id="assignments-title">Assignments due</h2>
              <p>Your teacher assigned these courses to your cohort.</p>
            </div>
            <button className="text-button" onClick={() => go("Cohorts")}>
              All cohorts <ArrowRight size={15} />
            </button>
          </div>
          <div className="assignment-list">
            {assignments.map((item) => (
              <div
                className={`assignment-row ${new Date(item.dueAt) < new Date() ? "assignment-overdue" : ""}`}
                key={item.id}
              >
                <span className="assignment-date">
                  <CalendarClock size={16} />
                  {dueText(item.dueAt)}
                </span>
                <div className="assignment-copy">
                  <strong>{item.courseTitle}</strong>
                  <span>
                    {item.name} · {item.teacher}
                  </span>
                </div>
                <button
                  className="button button-secondary"
                  onClick={() =>
                    go("Course Details", { courseId: item.courseId })
                  }
                >
                  Open course <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="dashboard-grid">
        <div className="panel progress-panel">
          <div className="section-header">
            <div>
              <h2>Your progress</h2>
              <p>You’re building a great learning habit.</p>
            </div>
            <button className="text-button" onClick={() => go("Profile")}>
              View stats <ArrowRight size={15} />
            </button>
          </div>
          <div className="overall-progress">
            <div
              className="donut"
              style={{
                background: `conic-gradient(var(--primary) 0 ${courseProgress}%,#ecebff ${courseProgress}% 100%)`,
              }}
            >
              <div>
                <strong>{courseProgress}%</strong>
                <span>completed</span>
              </div>
            </div>
            <div className="overall-copy">
              <strong>You{"'"}re on a roll!</strong>
              <p>
                You{"'"}ve completed <b>{completedLessons} lessons</b> so far.
                Keep the momentum going.
              </p>
              <div className="mini-metric">
                <span>Quizzes completed</span>
                <strong>{completedQuizzes}</strong>
              </div>
              <Progress value={Math.min(100, completedCourses * 100)} />
            </div>
          </div>
        </div>
        <div className="panel weekly-panel">
          <div className="section-header">
            <div>
              <h2>Weekly activity</h2>
              <p>
                {activeDays} active {activeDays === 1 ? "day" : "days"} in the
                last 7 days
              </p>
            </div>
            <span className="select-pill">Last 7 days</span>
          </div>
          <div className="activity-chart">
            {activity.map((v) => (
              <div className="chart-col" key={v.key}>
                <div
                  className={`chart-bar ${v.active ? "chart-highlight" : ""}`}
                  style={{ height: v.active ? "88%" : "10%" }}
                  title={
                    v.active
                      ? "Learning activity recorded"
                      : "No activity recorded"
                  }
                >
                  <span>{v.active ? "✓" : ""}</span>
                </div>
                <label>{v.d}</label>
              </div>
            ))}
          </div>
          <div className="daily-goal">
            <span className={`daily-goal-icon ${todayDone ? "goal-done" : ""}`}>
              {todayDone ? "✓" : "◎"}
            </span>
            <div>
              <strong>
                {todayDone ? "Daily goal completed" : "Your daily goal"}
              </strong>
              <p>
                {todayDone
                  ? "You made progress today. Great work!"
                  : "Complete a lesson or pass a quiz to make progress today."}
              </p>
            </div>
            <span className="goal-count">{todayDone ? "1 / 1" : "0 / 1"}</span>
          </div>
        </div>
      </section>
      <section className="panel continue-panel">
        <div className="section-header">
          <div>
            <div className="eyebrow">PICK UP WHERE YOU LEFT OFF</div>
            <h2>Continue learning</h2>
          </div>
          <button className="text-button" onClick={() => go("Courses")}>
            All courses <ArrowRight size={15} />
          </button>
        </div>
        <div className="continue-course">
          <div className="course-art react-art">
            <CourseIcon size={34} />
            <span className="art-orbit orbit-one" />
            <span className="art-orbit orbit-two" />
          </div>
          <div className="continue-info">
            <div className="course-meta">
              <span className="category-tag purple-tag">
                {course.category.toUpperCase()}
              </span>
              <span className="level-tag">{course.level}</span>
            </div>
            <h3>{course.title}</h3>
            <p>{course.description}</p>{" "}
            <div className="course-progress-row">
              <Progress value={courseProgress} />
              <span>
                {courseDone
                  ? "All lessons and quiz completed"
                  : `${courseLessonsDone} of ${course.lessons} lessons${completedQuizTitles.includes(course.quizId) ? " · quiz passed" : ""}`}
              </span>
            </div>
            {plan && (
              <p
                className={`study-plan-line ${plan.overdue ? "plan-overdue" : ""}`}
              >
                <CalendarClock size={14} /> {plan.label}{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => go("Course Details", { courseId: course.id })}
                >
                  Adjust target
                </button>
              </p>
            )}
          </div>
          <div className="continue-action">
            <span className="time-estimate">
              <Clock3 size={14} />{" "}
              {nextLesson === FINAL_QUIZ ? "Quiz ready" : "Next: " + nextLesson}
            </span>
            <button
              className="button button-primary"
              disabled={courseDone}
              onClick={() => startLearning(nextLesson, course)}
            >
              {courseDone
                ? "Course completed"
                : nextLesson === FINAL_QUIZ
                  ? "Take final quiz"
                  : "Continue learning"}{" "}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>
      <MasteryMap mastery={progress.topicMastery} />
      <CalibrationPanel stats={progress.confidenceStats} />
      <section className="panel achievements-panel">
        <div className="section-header">
          <div>
            <h2>Recent achievements</h2>
            <p>Celebrate the milestones you’ve reached.</p>
          </div>
          <button className="text-button" onClick={() => go("Achievements")}>
            View all <ArrowRight size={15} />
          </button>
        </div>
        <div className="achievement-row">
          {achievements.map((a) => {
            const unlocked = !!earned[a.key];
            return (
              <div
                className={`achievement-item ${unlocked ? "" : "achievement-locked"}`}
                key={a.title}
              >
                <div className={`achievement-icon ${a.color}`}>
                  {unlocked ? a.icon : "🔒"}
                </div>
                <div>
                  <strong>{a.title}</strong>
                  <span>{a.detail}</span>
                </div>
                {unlocked && <Check size={16} className="achievement-check" />}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
