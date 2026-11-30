// Tiny hash router. The address bar is the source of truth for "where am I", which gives refresh, deep links and the
// browser Back/Forward buttons for free. Pages keep calling go('Page Name'); this module maps names <-> URLs.
//   route = { page, courseId, lesson, editId }
const enc = encodeURIComponent;
const dec = (value) => { try { return decodeURIComponent(value); } catch { return value; } };

export const DEFAULT_PAGE = 'Dashboard';
export const COURSE_PAGES = ['Course Details', 'Lesson', 'Quiz', 'Quiz Result', 'Practice', 'Certificate'];
export const INSTRUCTOR_PAGES = ['Teach', 'Course Builder', 'Reports'];

const SIMPLE = { Dashboard: '/dashboard', Courses: '/courses', Notes: '/notes', 'Learning Path': '/path', Achievements: '/achievements', Leaderboard: '/leaderboard', Cohorts: '/cohorts', Community: '/community', Chat: '/chat', Notifications: '/notifications', Reports: '/reports', Premium: '/premium', Profile: '/profile', Settings: '/settings', Teach: '/teach' };

export function routeToPath(route) {
  const { page, courseId, lesson, editId, token } = route;
  if (SIMPLE[page] && page !== 'Learning Path') return SIMPLE[page];
  switch (page) {
    case 'Learning Path': return courseId ? `/path/${enc(courseId)}` : '/path';
    case 'Course Details': return `/courses/${enc(courseId)}`;
    case 'Lesson': return `/courses/${enc(courseId)}/lessons/${enc(lesson)}`;
    case 'Quiz': return `/courses/${enc(courseId)}/quiz`;
    case 'Quiz Result': return `/courses/${enc(courseId)}/result`;
    case 'Practice': return `/courses/${enc(courseId)}/practice`;
    case 'Certificate': return `/courses/${enc(courseId)}/certificate`;
    case 'Course Builder': return editId ? `/teach/edit/${enc(editId)}` : '/teach/new';
    case 'Verify': return `/verify/${enc(token)}`;
    case 'Reset Password': return `/reset/${enc(token)}`;
    case 'Verify Email': return `/verify-email/${enc(token)}`;
    default: return SIMPLE.Dashboard;
  }
}

// Returns null for an address that matches nothing (the caller shows "page not found").
export function pathToRoute(path) {
  const parts = String(path || '').replace(/^#/, '').split('?')[0].split('/').filter(Boolean).map(dec);
  if (parts.length === 0) return { page: DEFAULT_PAGE };
  const [a, b, c, d] = parts;
  const simple = Object.entries(SIMPLE).find(([, p]) => p === `/${a}`);
  if (parts.length === 1 && simple) return { page: simple[0] };
  if (a === 'path' && parts.length === 2) return { page: 'Learning Path', courseId: b };
  if (a === 'courses' && b) {
    if (parts.length === 2) return { page: 'Course Details', courseId: b };
    if (parts.length === 3 && c === 'quiz') return { page: 'Quiz', courseId: b };
    if (parts.length === 3 && c === 'result') return { page: 'Quiz Result', courseId: b };
    if (parts.length === 3 && c === 'practice') return { page: 'Practice', courseId: b };
    if (parts.length === 3 && c === 'certificate') return { page: 'Certificate', courseId: b };
    if (parts.length === 4 && c === 'lessons' && d) return { page: 'Lesson', courseId: b, lesson: d };
  }
  if (a === 'verify' && b && parts.length === 2) return { page: 'Verify', token: b };
  if (a === 'reset' && b && parts.length === 2) return { page: 'Reset Password', token: b };
  if (a === 'verify-email' && b && parts.length === 2) return { page: 'Verify Email', token: b };
  if (a === 'teach' && b === 'new' && parts.length === 2) return { page: 'Course Builder', editId: null };
  if (a === 'teach' && b === 'edit' && c && parts.length === 3) return { page: 'Course Builder', editId: c };
  return null;
}

export const hashToRoute = (hash) => pathToRoute(String(hash || '').replace(/^#/, ''));
export const routeToHash = (route) => `#${routeToPath(route)}`;
export const sameRoute = (a, b) => routeToHash(a) === routeToHash(b);

// Breadcrumb / document title for a page.
export const pageTitle = (page) => ({ 'Course Details': 'Course Details', Lesson: 'Learning Space', 'Quiz Result': 'Quiz Results', 'Course Builder': 'Course Builder', Verify: 'Verify certificate' }[page] || page);
