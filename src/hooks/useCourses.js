import { useCallback, useEffect, useMemo, useState } from 'react';
import { courses as builtInCourses } from '../data/learningData.js';
import { draftFromCourse, toCourse, visibleCustomCourses } from '../utils/customCourses.js';
import { listMyCourses, listPublishedCoursePage } from '../services/coursesApi.js';
import { fetchReviewSummaries } from '../services/reviews.js';

const PAGE_SIZE = 12;

const mergeCourses = (mine, published) => {
  const seen = new Set();
  const merged = [];
  for (const course of [...mine, ...published]) {
    if (seen.has(course.id)) continue;
    seen.add(course.id);
    merged.push(draftFromCourse(course));
  }
  return merged;
};

// The first published page paints the browser, while the teacher's own drafts stay pinned above it.
const loadCourses = async (user, page = 1) => {
  const [publishedPage, mine] = await Promise.all([
    listPublishedCoursePage({ page, pageSize: PAGE_SIZE }).catch(() => ({ courses: [], page, hasMore: false })),
    user.role === 'instructor' ? listMyCourses() : Promise.resolve([]),
  ]);
  return { drafts: mergeCourses(mine, publishedPage.courses), pageInfo: { page: publishedPage.page || page, hasMore: Boolean(publishedPage.hasMore) } };
};

export function useCourses(user) {
  const [drafts, setDrafts] = useState([]);
  const [ratings, setRatings] = useState({});
  const [state, setState] = useState({ loading: Boolean(user), error: null });
  const [pageInfo, setPageInfo] = useState({ page: 1, hasMore: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const userId = user?.id;
  const userRole = user?.role;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const loaded = await loadCourses({ id: userId, role: userRole });
        if (active) { setDrafts(loaded.drafts); setPageInfo(loaded.pageInfo); setState({ loading: false, error: null }); }
      } catch (error) {
        if (active) setState({ loading: false, error: error.message || 'Could not load courses.' });
      }
    })();
    return () => { active = false; };
  }, [userId, userRole]);

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setState(previous => ({ ...previous, loading: true }));
    try {
      const loaded = await loadCourses(user);
      setDrafts(loaded.drafts);
      setPageInfo(loaded.pageInfo);
      setState({ loading: false, error: null });
    } catch (error) {
      setState({ loading: false, error: error.message || 'Could not load courses.' });
    }
  }, [user]);

  const loadMore = useCallback(async () => {
    if (!pageInfo.hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = pageInfo.page + 1;
      const result = await listPublishedCoursePage({ page: next, pageSize: PAGE_SIZE });
      setDrafts(previous => {
        const seen = new Set(previous.map(course => course.id));
        const additions = result.courses.filter(course => !seen.has(course.id)).map(draftFromCourse);
        return [...previous, ...additions];
      });
      setPageInfo({ page: result.page || next, hasMore: Boolean(result.hasMore) });
    } catch (error) {
      setState(previous => ({ ...previous, error: error.message || 'More courses could not be loaded.' }));
    } finally { setLoadingMore(false); }
  }, [pageInfo, loadingMore]);

  const customCourses = useMemo(() => visibleCustomCourses(drafts, user), [drafts, user]);

  // One batch request paints a rating on every card; a failure just means no stars, never a broken page.
  useEffect(() => {
    let active = true;
    const ids = [...builtInCourses, ...customCourses.map(toCourse)].map(course => course.id);
    fetchReviewSummaries(ids)
      .then(summaries => { if (active) setRatings(summaries || {}); })
      .catch(() => {});
    return () => { active = false; };
  }, [customCourses]);

  const courses = useMemo(() => [...builtInCourses, ...customCourses.map(toCourse)].map(course => ({ ...course, rating: ratings[course.id] || null })), [customCourses, ratings]);

  // Update one course in place after the studio saves it, without refetching everything.
  const upsert = useCallback((apiCourse) => {
    setDrafts(previous => {
      const draft = draftFromCourse(apiCourse);
      const index = previous.findIndex(course => course.id === draft.id);
      if (index === -1) return [...previous, draft];
      return previous.map(course => (course.id === draft.id ? { ...draft, stats: draft.stats || course.stats } : course));
    });
  }, []);

  const removeLocal = useCallback((id) => setDrafts(previous => previous.filter(course => course.id !== id)), []);

  return { customCourses, courses, ratings, loading: state.loading, error: state.error, hasMore: pageInfo.hasMore, loadingMore, loadMore, refresh, upsert, removeLocal };
}
