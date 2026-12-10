import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutDashboard,
  BookOpen,
  Trophy,
  UserRound,
  Settings,
  Search,
  Bell,
  ChevronRight,
  Zap,
  Menu,
  X,
  Map as MapIcon,
  Medal,
  GraduationCap,
  Users,
  AlertTriangle,
  MessagesSquare,
  ShieldAlert,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { courses as builtInCourses } from "./data/learningData.js";
import { FINAL_QUIZ } from "./data/courseContent.js";
import { computeEarned, getStats } from "./data/achievements.js";
import { getLevelInfo, lessonKey, buildExport } from "./utils/progress.js";
import {
  changePassword as changePasswordRequest,
  deleteAccount as deleteAccountRequest,
  fetchSession,
  signOutRequest,
  updatePreferences as updatePreferencesRequest,
  updateProfile,
} from "./services/auth.js";
import { listNotifications } from "./services/notifications.js";
import { onSessionExpired } from "./services/api.js";
import { useCourses } from "./hooks/useCourses.js";
import {
  COURSE_PAGES,
  INSTRUCTOR_PAGES,
  pageTitle,
  routeToHash,
} from "./router.js";
import { useRoute, clearRoute } from "./hooks/useRoute.js";
import { useProgress } from "./hooks/useProgress.js";
import { useToasts } from "./hooks/useToasts.js";
import { SettingsProvider, useSettings } from "./hooks/useSettings.jsx";
import { eventsToToasts } from "./state/toastMessages.js";
import { Toasts } from "./components/Toasts.jsx";
import { CommandPalette } from "./components/CommandPalette.jsx";
import { NotFound, Redirect } from "./components/Routing.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { AuthPage } from "./pages/Auth.jsx";
import { Dashboard } from "./pages/Dashboard.jsx";
import { Courses } from "./pages/Courses.jsx";
import { Notes } from "./pages/Notes.jsx";
import { CourseDetails } from "./pages/CourseDetails.jsx";
import { Lesson } from "./pages/Lesson.jsx";
import { Quiz } from "./pages/Quiz.jsx";
import { QuizResult } from "./pages/QuizResult.jsx";
import { Practice } from "./pages/Practice.jsx";
import { Cohorts } from "./pages/Cohorts.jsx";
import { Chat } from "./pages/Chat.jsx";
import { ResetPassword, VerifyEmail } from "./pages/AccountAction.jsx";
import { Verify } from "./pages/Verify.jsx";
import "./styles.css";
import "./extras.css";
import "./studio.css";

// Pages used less often are loaded on demand, which keeps the first download small as the app grows.
const lazyPage = (loader, name) =>
  lazy(() => loader().then((module) => ({ default: module[name] })));
const Profile = lazyPage(() => import("./pages/Profile.jsx"), "Profile");
const NotificationsPage = lazyPage(
  () => import("./pages/Notifications.jsx"),
  "Notifications",
);
const Achievements = lazyPage(
  () => import("./pages/Achievements.jsx"),
  "Achievements",
);
const SettingsPage = lazyPage(
  () => import("./pages/Settings.jsx"),
  "SettingsPage",
);
const LearningPath = lazyPage(
  () => import("./pages/LearningPath.jsx"),
  "LearningPath",
);
const Leaderboard = lazyPage(
  () => import("./pages/Leaderboard.jsx"),
  "Leaderboard",
);
const Certificate = lazyPage(
  () => import("./pages/Certificate.jsx"),
  "Certificate",
);
const Teach = lazyPage(() => import("./pages/Teach.jsx"), "Teach");
const CourseBuilder = lazyPage(
  () => import("./pages/CourseBuilder.jsx"),
  "CourseBuilder",
);
const CommunityPage = lazyPage(
  () => import("./pages/Community.jsx"),
  "Community",
);
const ReportsPage = lazyPage(() => import("./pages/Reports.jsx"), "Reports");
const Pricing = lazyPage(() => import("./pages/Pricing.jsx"), "Pricing");

const LoadingScreen = ({ label = "Loading…" }) => (
  <div className="app-loading" role="status">
    <span className="brand-mark">
      <Zap size={18} fill="currentColor" />
    </span>
    <span>{label}</span>
  </div>
);

export default function App() {
  const { route: appRoute } = useRoute();
  const [user, setUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [sessionNotice, setSessionNotice] = useState("");

  // The session lives in an httpOnly cookie; the server tells us who it belongs to.
  useEffect(() => {
    let active = true;
    fetchSession()
      .then((session) => {
        if (active) setUser(session);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Any request that comes back 401 means the session is gone: go back to the sign-in screen instead of leaving the
  // signed-in shell on screen while every page fails to load.
  const expireSession = useCallback(() => {
    setUser(null);
    setAuthMode("login");
    setSessionNotice("Your session has expired. Please sign in again.");
  }, []);
  useEffect(() => onSessionExpired(expireSession), [expireSession]);

  // Signed out always means the sign-in screen, so the tab says so: on a fresh visit, after signing out, and after an
  // expired session. The shell takes the title back as soon as someone is signed in.
  // The public verification page owns its title; every other signed-out view is the sign-in screen.
  useEffect(() => {
    if (!user && appRoute?.page !== "Verify")
      document.title = "Sign in · LearnXP";
  }, [user, appRoute?.page]);

  // A tab left open for hours only finds out its session ended on its next request, so ask again whenever it comes back
  // into view. Only a 401 counts (fetchSession returns null): an unreachable server must not sign anyone out.
  useEffect(() => {
    if (!user) return undefined;
    const revalidate = async () => {
      if (document.visibilityState === "hidden") return; // leaving the tab, not returning to it
      try {
        if (!(await fetchSession())) expireSession();
      } catch {
        /* offline: the next real request decides */
      }
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    return () => {
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, [user, expireSession]);

  // The expiry notice explains why the sign-in form appeared; it makes no sense once you ask to register instead.
  const changeAuthMode = useCallback((mode) => {
    setSessionNotice("");
    setAuthMode(mode);
  }, []);

  const handleAuthenticated = useCallback((signedIn) => {
    setSessionNotice("");
    setUser(signedIn);
    if (signedIn.role === "instructor")
      window.location.hash = routeToHash({ page: "Teach" }); // teachers start on their own home
  }, []);

  const signOut = useCallback(async () => {
    await signOutRequest();
    clearRoute();
    setUser(null);
    setAuthMode("login");
  }, []);

  const changeOwnPassword = useCallback(
    async (currentPassword, newPassword) => {
      await changePasswordRequest(currentPassword, newPassword);
      await signOut();
    },
    [signOut],
  );

  const removeOwnAccount = useCallback(
    async (password) => {
      await deleteAccountRequest(password);
      await signOut();
    },
    [signOut],
  );

  const updateUser = useCallback(async (updates) => {
    if (typeof updates?.name !== "string") return null;
    const next = await updateProfile(updates.name);
    setUser(next);
    return next;
  }, []);

  const updatePreferences = useCallback(async (preferences) => {
    const next = await updatePreferencesRequest(preferences);
    setUser(next);
    return next;
  }, []);

  // Public account and certificate links render before the sign-in gate.
  if (appRoute?.page === "Verify") return <Verify token={appRoute.token} />;
  if (appRoute?.page === "Reset Password")
    return <ResetPassword token={appRoute.token} />;
  if (appRoute?.page === "Verify Email")
    return <VerifyEmail token={appRoute.token} />;
  if (!sessionReady) return <LoadingScreen label="Starting LearnXP…" />;
  if (!user)
    return (
      <AuthPage
        mode={authMode}
        notice={sessionNotice}
        onModeChange={changeAuthMode}
        onAuthenticated={handleAuthenticated}
      />
    );
  return (
    <SettingsProvider key={user.id} userId={user.id}>
      <Shell
        key={user.id}
        user={user}
        onUpdateUser={updateUser}
        onUpdatePreferences={updatePreferences}
        onChangePassword={changeOwnPassword}
        onDeleteAccount={removeOwnAccount}
        onSignOut={signOut}
      />
    </SettingsProvider>
  );
}

function Shell({
  user,
  onUpdateUser,
  onUpdatePreferences,
  onChangePassword,
  onDeleteAccount,
  onSignOut,
}) {
  const { settings, replace: replaceSettings } = useSettings();
  const isTeacher = user.role === "instructor";
  const isAdmin = user.role === "admin";
  const isInstructor = isTeacher || isAdmin;
  const {
    customCourses,
    courses,
    ratings,
    loading: coursesLoading,
    error: coursesError,
    hasMore,
    loadingMore,
    loadMore,
    refresh: refreshCourses,
    upsert,
    removeLocal,
  } = useCourses(user);
  const myCourses = useMemo(
    () =>
      customCourses
        .filter((course) => course.instructorId === user.id)
        .map((course) => ({ ...course, rating: ratings[course.id] || null })),
    [customCourses, user.id, ratings],
  );

  const { toasts, push, dismiss } = useToasts();
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });
  const { progress, lastQuiz, actions } = useProgress(user.id, {
    courses,
    onEvents: (events) =>
      eventsToToasts(events, settingsRef.current).forEach(push),
    onSaveError: () =>
      push({
        kind: "error",
        text: "Couldn’t save your progress — browser storage may be full or blocked.",
        duration: 9000,
      }),
  });

  // ---- navigation ----
  const { route, hash, navigate } = useRoute();
  const memory = useRef({ courseId: builtInCourses[0].id, lesson: null }); // read only inside event handlers
  const [lastCourseId, setLastCourseId] = useState(builtInCourses[0].id); // read while rendering
  if (route?.courseId && route.courseId !== lastCourseId)
    setLastCourseId(route.courseId);
  useEffect(() => {
    if (route?.courseId) memory.current.courseId = route.courseId;
    if (route?.lesson) memory.current.lesson = route.lesson;
  }, [route?.courseId, route?.lesson]);
  const go = useCallback(
    (page, patch = {}) => {
      const needsCourse =
        COURSE_PAGES.includes(page) || page === "Learning Path";
      const lesson =
        page === "Lesson" ? (patch.lesson ?? memory.current.lesson) : undefined;
      if (page === "Lesson" && !lesson) {
        navigate({
          page: "Course Details",
          courseId: patch.courseId ?? memory.current.courseId,
        });
        return;
      }
      navigate({
        page,
        courseId: needsCourse
          ? (patch.courseId ?? memory.current.courseId)
          : undefined,
        lesson,
        editId: patch.editId ?? null,
      });
    },
    [navigate],
  );
  const goHome = useCallback(() => navigate({ page: "Dashboard" }), [navigate]);
  const openCourse = useCallback(
    (course) => go("Course Details", { courseId: course.id }),
    [go],
  );
  const startLearning = useCallback(
    (lessonTitle, course) => {
      const title =
        typeof lessonTitle === "string" ? lessonTitle : course.lessonTitles[0];
      actions.enroll(course);
      go(title === FINAL_QUIZ ? "Quiz" : "Lesson", {
        courseId: course.id,
        lesson: title,
      });
    },
    [actions, go],
  );

  const page = route?.page ?? "Not found";
  const course = route?.courseId
    ? courses.find((item) => item.id === route.courseId)
    : undefined;
  const learningPathCourse =
    course || courses.find((item) => item.id === lastCourseId) || courses[0];

  // Mobile menu is "open for this address": it closes by itself on any navigation, including the Back button.
  const [navOpenAt, setNavOpenAt] = useState(null);
  const mobileNav = navOpenAt === hash;
  const mainRef = useRef(null);
  const firstRender = useRef(true);
  const titleText = pageTitle(page);
  useEffect(() => {
    document.title = `${titleText} · LearnXP`;
    window.scrollTo(0, 0);
    if (!firstRender.current) mainRef.current?.focus({ preventScroll: true }); // moves screen-reader/keyboard focus to the new page
    firstRender.current = false;
  }, [hash, titleText]);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  useEffect(() => {
    let active = true;
    listNotifications()
      .then((data) => {
        if (active) setUnreadNotifications(data.unread);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.id, hash]);
  const [filter, setFilter] = useState("All");
  const [courseStatus, setCourseStatus] = useState("All");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
      if (event.key === "Escape") setNavOpenAt(null);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  // Opening the Achievements page clears the notification dot.
  useEffect(() => {
    if (page === "Achievements") actions.markAchievementsSeen();
  }, [page, actions]);

  const earned = computeEarned(progress);
  const currentLevel = getLevelInfo(progress.xp);
  const stats = getStats(progress);
  const initials = (user.name || "Learner")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");

  const finishQuiz = (target, result) => {
    actions.finishQuiz(target, result);
    go("Quiz Result", { courseId: target.id });
  };
  const resetProgress = async () => {
    if (!(await actions.reset())) {
      push({
        kind: "error",
        text: "Your progress could not be reset. Check your connection and try again.",
        duration: 9000,
      });
      return false;
    }
    push({ kind: "info", text: "Your progress was reset." });
    goHome();
    return true;
  };
  const importProgress = (imported, importedSettings) => {
    actions.importProgress(imported);
    if (importedSettings) replaceSettings(importedSettings);
    push({
      kind: "info",
      text: "Notes and bookmarks imported. XP and quiz passes stay with your account.",
    });
    goHome();
  };

  const navItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Courses", icon: BookOpen },
    { name: "Notes", icon: StickyNote },
    { name: "Learning Path", icon: MapIcon },
    { name: "Achievements", icon: Trophy },
    { name: "Leaderboard", icon: Medal },
    { name: "Cohorts", icon: Users },
    { name: "Community", icon: MessagesSquare },
    { name: "Chat", icon: MessagesSquare },
    { name: "Premium", icon: Sparkles },
    ...(isTeacher ? [{ name: "Teach", icon: GraduationCap }] : []),
    ...(isInstructor ? [{ name: "Reports", icon: ShieldAlert }] : []),
    { name: "Profile", icon: UserRound },
  ];
  const isActive = (name) =>
    page === name ||
    (name === "Teach" && page === "Course Builder") ||
    (name === "Courses" && COURSE_PAGES.includes(page));

  const renderPage = () => {
    if (!route) return <NotFound onHome={goHome} />;
    if (INSTRUCTOR_PAGES.includes(page) && !isInstructor)
      return <Redirect to={{ page: "Dashboard" }} navigate={navigate} />;
    if (COURSE_PAGES.includes(page) && coursesLoading && !course)
      return <LoadingScreen label="Loading course…" />;
    if (COURSE_PAGES.includes(page) && !course)
      return (
        <NotFound
          title="Course not available"
          message="This course doesn’t exist, or its instructor has unpublished it."
          onHome={goHome}
        />
      );

    switch (page) {
      case "Dashboard":
        return (
          <Dashboard
            user={user}
            go={go}
            startLearning={startLearning}
            progress={progress}
            courses={courses}
            earned={earned}
            levelInfo={currentLevel}
          />
        );
      case "Courses":
        return (
          <Courses
            filter={filter}
            setFilter={setFilter}
            status={courseStatus}
            setStatus={setCourseStatus}
            query={query}
            openCourse={openCourse}
            progress={progress}
            courses={courses}
            hasMore={hasMore}
            loadingMore={loadingMore}
            loadMore={loadMore}
          />
        );
      case "Notes":
        return <Notes progress={progress} courses={courses} go={go} />;
      case "Learning Path":
        return (
          <LearningPath
            go={go}
            startLearning={startLearning}
            course={learningPathCourse}
            courses={courses}
            progress={progress}
            onSelectCourse={(item) =>
              go("Learning Path", { courseId: item.id })
            }
          />
        );
      case "Course Details":
        return (
          <CourseDetails
            course={course}
            go={go}
            startLearning={startLearning}
            progress={progress}
            onEnroll={actions.enroll}
            onToggleSave={actions.toggleSave}
            onSetTarget={actions.setTarget}
          />
        );
      case "Lesson": {
        if (
          route.lesson !== FINAL_QUIZ &&
          !course.lessonTitles.includes(route.lesson)
        )
          return (
            <NotFound
              title="Lesson not found"
              message="This lesson doesn’t exist in the course (it may have been renamed or removed)."
              onHome={goHome}
            />
          );
        return (
          <Lesson
            course={course}
            lessonTitle={route.lesson}
            done={progress.completedLessons.includes(
              lessonKey(course.key, route.lesson),
            )}
            setDone={(title) => actions.completeLesson(course, title)}
            go={go}
            completedLessons={progress.completedLessons}
            notes={progress.notes}
            bookmarks={progress.bookmarks}
            onNoteChange={actions.setNote}
            onToggleBookmark={actions.toggleBookmark}
            onOpenLesson={(title) => startLearning(title, course)}
          />
        );
      }
      case "Quiz":
        return (
          <Quiz
            key={course.id}
            course={course}
            go={go}
            finishQuiz={(result) => finishQuiz(course, result)}
            storageKey={`learnxp-quiz:${user.id}:${course.key}`}
            extraTimePercent={user.extraTimePercent}
          />
        );
      case "Quiz Result":
        if (lastQuiz?.courseKey !== course.key)
          return (
            <Redirect
              to={{ page: "Course Details", courseId: course.id }}
              navigate={navigate}
            />
          );
        return (
          <QuizResult
            go={go}
            course={course}
            xpEarned={lastQuiz.xpEarned}
            score={lastQuiz.score}
            total={lastQuiz.total}
            passed={lastQuiz.passed}
            bestScore={lastQuiz.bestScore}
            courseCompleted={progress.completedCourses.includes(course.key)}
            topicBreakdown={lastQuiz.topicBreakdown}
            answerReview={lastQuiz.answerReview}
          />
        );
      case "Practice":
        return <Practice course={course} progress={progress} go={go} />;
      case "Certificate":
        return (
          <Certificate
            go={go}
            user={user}
            course={course}
            completedAt={progress.completionDates[course.key]}
            completed={progress.completedCourses.includes(course.key)}
          />
        );
      case "Teach":
        return (
          <Teach
            user={user}
            courses={myCourses}
            loading={coursesLoading}
            error={coursesError}
            refresh={refreshCourses}
            removeLocal={removeLocal}
            openBuilder={(id = null) => go("Course Builder", { editId: id })}
            previewCourse={openCourse}
            push={push}
          />
        );
      case "Course Builder": {
        if (
          route.editId &&
          coursesLoading &&
          !customCourses.some((item) => item.id === route.editId)
        )
          return <LoadingScreen label="Opening the course…" />;
        if (
          route.editId &&
          !customCourses.some(
            (item) => item.id === route.editId && item.instructorId === user.id,
          )
        )
          return (
            <NotFound
              title="Course not found"
              message="You can only edit courses you created."
              onHome={goHome}
            />
          );
        return (
          <CourseBuilder
            key={route.editId || "new"}
            user={user}
            editingId={route.editId}
            allCourses={courses}
            initialCourse={
              customCourses.find((item) => item.id === route.editId) || null
            }
            onSaved={(saved) => upsert(saved)}
            go={go}
            push={push}
          />
        );
      }
      case "Leaderboard":
        return <Leaderboard currentUser={user} />;
      case "Notifications":
        return <NotificationsPage go={go} />;
      case "Cohorts":
        return <Cohorts user={user} courses={courses} go={go} />;
      case "Community":
        return <CommunityPage user={user} courses={courses} />;
      case "Chat":
        return <Chat user={user} courses={courses} />;
      case "Reports":
        return <ReportsPage go={go} admin={isAdmin} user={user} />;
      case "Premium":
        return <Pricing user={user} />;
      case "Profile":
        return (
          <Profile
            user={user}
            isInstructor={isTeacher}
            onUpdateProfile={onUpdateUser}
            xp={progress.xp}
            levelInfo={currentLevel}
            completedLessons={stats.completedLessons}
            completedQuizzes={stats.completedQuizzes}
            completedCourses={stats.completedCourses}
            earned={earned}
            activityDates={progress.activityDates}
            frozenDates={progress.frozenDates}
          />
        );
      case "Achievements":
        return <Achievements earned={earned} stats={stats} />;
      case "Settings":
        return (
          <SettingsPage
            role={user.role}
            emailVerified={user.emailVerified}
            extraTimePercent={user.extraTimePercent}
            weeklyGoalLessons={user.weeklyGoalLessons}
            weeklyGoalXp={user.weeklyGoalXp}
            onExtraTimeChange={(value) =>
              onUpdatePreferences({ extraTimePercent: value })
            }
            onGoalChange={(patch) => onUpdatePreferences(patch)}
            onResetProgress={resetProgress}
            onImportProgress={importProgress}
            getExportData={() => buildExport(user, progress, settings)}
            onChangePassword={onChangePassword}
            onDeleteAccount={onDeleteAccount}
          />
        );
      default:
        return <NotFound onHome={goHome} />;
    }
  };

  return (
    <div className="app-shell">
      <button
        type="button"
        className="skip-link"
        onClick={() => mainRef.current?.focus()}
      >
        Skip to main content
      </button>
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <button className="brand" onClick={goHome}>
          <span className="brand-mark">
            <Zap size={18} fill="currentColor" />
          </span>
          <span>
            Learn<span className="brand-xp">XP</span>
          </span>
        </button>
        <div className="nav-label">LEARN</div>
        <nav aria-label="Main">
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              onClick={() => go(name)}
              aria-current={isActive(name) ? "page" : undefined}
              className={`nav-item ${isActive(name) ? "active" : ""}`}
            >
              <Icon size={18} />
              <span>{name}</span>
              {name === "Achievements" && (
                <span className="nav-count">
                  {Object.values(earned).filter(Boolean).length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={`nav-item ${page === "Settings" ? "active" : ""}`}
            aria-current={page === "Settings" ? "page" : undefined}
            onClick={() => go("Settings")}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>
          <div className="user-mini">
            <div className="avatar avatar-small">{initials}</div>
            <div className="user-mini-info">
              <strong>{user.name}</strong>
              <span>
                Level {currentLevel.level} · {currentLevel.name}
              </span>
              <span className="role-badge">
                {isAdmin ? "Moderator" : isTeacher ? "Teacher" : "Student"}
              </span>
            </div>
            <button
              className="signout-mini"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              ↗
            </button>
          </div>
        </div>
      </aside>
      {mobileNav && (
        <button
          className="mobile-scrim"
          onClick={() => setNavOpenAt(null)}
          aria-label="Close menu"
        />
      )}
      <main className="main-area" id="main-content" tabIndex={-1} ref={mainRef}>
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            onClick={() => setNavOpenAt(mobileNav ? null : hash)}
            aria-label="Toggle menu"
            aria-expanded={mobileNav}
          >
            {mobileNav ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb">
            <span>LearnXP</span>
            <ChevronRight size={14} />
            <strong>{titleText}</strong>
          </div>
          <div className="topbar-actions">
            <label className="top-search">
              <Search size={16} />
              <input
                aria-label="Search courses"
                placeholder="Search courses..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") go("Courses");
                }}
              />
              {query ? (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X size={14} />
                </button>
              ) : (
                <kbd>⌘ K</kbd>
              )}
            </label>
            <button
              className="icon-button notification"
              aria-label={
                unreadNotifications
                  ? `View notifications (${unreadNotifications} unread)`
                  : "View notifications"
              }
              title="Notifications"
              onClick={() => go("Notifications")}
            >
              <Bell size={18} />
              {unreadNotifications > 0 && <i />}
            </button>
            <button className="profile-trigger" onClick={() => go("Profile")}>
              <div className="avatar">{initials}</div>
              <span>{user.name}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </header>
        <div className="page-content">
          {coursesError && (
            <div className="panel notice-error sync-notice" role="alert">
              <AlertTriangle size={16} />
              <span>{coursesError}</span>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => refreshCourses()}
              >
                Retry
              </button>
            </div>
          )}
          <ErrorBoundary inline resetKey={hash}>
            <Suspense
              fallback={
                <div className="page-loading" role="status">
                  Loading…
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
      {paletteOpen && (
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          courses={courses}
          go={go}
          isInstructor={isTeacher}
        />
      )}
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
