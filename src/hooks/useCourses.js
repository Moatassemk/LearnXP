import { useCallback, useEffect, useMemo, useState } from 'react';
import { courses as builtInCourses } from '../data/learningData.js';
import { draftFromCourse, toCourse, visibleCustomCourses } from '../utils/customCourses.js';
import { listMyCourses, listPublishedCourses } from '../services/coursesApi.js';
import { fetchReviewSummaries } from '../services/reviews.js';

// Published courses for everyone, plus the signed-in teacher's own drafts. The server owns both lists.
const loadCourses = async (user) => {
  const [published, mine] = await Promise.all([
    listPublishedCourses().catch(() => []),
    user.role === 'instructor' ? listMyCourses() : Promise.resolve([]),
  ]);
  const seen = new Set();
  const merged = [];
  for (const course of [...mine, ...published]) {
    if (seen.has(course.id)) continue;
    seen.add(course.id);
    merged.push(draftFromCourse(course));
  }
  return merged;
};

export function useCourses(user) {
  const [drafts, setDrafts] = useState([]);
  const [ratings, setRatings] = useState({});
  const [state, setState] = useState({ loading: Boolean(user), error: null });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const merged = await loadCourses(user);
        if (active) { setDrafts(merged); setState({ loading: false, error: null }); }
      } catch (error) {
        if (active) setState({ loading: false, error: error.message || 'Could not load courses.' });
      }
    })();
    return () => { active = false; };
  }, [user]);

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setState(previous => ({ ...previous, loading: true }));
    try {
      setDrafts(await loadCourses(user));
      setState({ loading: false, error: null });
    } catch (error) {
      setState({ loading: false, error: error.message || 'Could not load courses.' });
    }
  }, [user]);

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

  return { customCourses, courses, ratings, loading: state.loading, error: state.error, refresh, upsert, removeLocal };
}
